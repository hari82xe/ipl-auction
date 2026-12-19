import type {
  AiLotState,
  AiTeamLotStatus,
  AuctionFormat,
  AuctionResult,
  AuctionSettings,
  AuctionState,
  Player,
  Squad,
  Team,
  TeamCode,
} from '../../shared/types';
import {
  buildDefaultRetentionIds,
  DEFAULT_RETENTION_SLOTS_LAKH,
  HARD_MAX_BID_LAKH,
  MEGA_2025_BUDGET_LAKH,
} from './ipl2024Squads';
import {
  apply2025MegaRetentions,
  applyVerified2026Retentions,
  buildQueueOrder,
  createId,
  emitStore,
  loadDb,
  saveDb,
  savePreferences,
} from './localDb';
import { AI_TEAM_STRATEGIES, IPL_2026_PRE_AUCTION_PURSES } from './seedData';

export function formatCurrencyLakh(lakh: number): string {
  if (lakh >= 100) {
    const cr = lakh / 100;
    return `₹${Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  return `₹${Math.round(lakh)} L`;
}

export function getNextBidIncrement(currentLakh: number): number {
  if (currentLakh < 100) return 5;
  if (currentLakh < 200) return 10;
  if (currentLakh < 500) return 20;
  if (currentLakh < 1000) return 25;
  return 50;
}

export function computeTeamStrengths(players: Player[]): {
  battingStrength: number;
  bowlingStrength: number;
} {
  if (players.length === 0) return { battingStrength: 0, bowlingStrength: 0 };
  const topBat = [...players].sort((a, b) => b.battingRating - a.battingRating).slice(0, 7);
  const topBowl = [...players].sort((a, b) => b.bowlingRating - a.bowlingRating).slice(0, 6);
  const batAvg = topBat.reduce((s, p) => s + p.battingRating, 0) / topBat.length;
  const bowlAvg = topBowl.reduce((s, p) => s + p.bowlingRating, 0) / topBowl.length;
  return {
    battingStrength: Math.round(batAvg),
    bowlingStrength: Math.round(bowlAvg),
  };
}

export function autoBuildPlayingXI(squadPlayers: Player[]): {
  playingXI: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  impactPlayerId: string | null;
} {
  if (squadPlayers.length === 0) {
    return { playingXI: [], captainId: null, viceCaptainId: null, impactPlayerId: null };
  }

  const overall = (p: Player) =>
    p.role === 'Batsman' || p.role === 'Wicketkeeper'
      ? p.battingRating * 1.1 + p.fieldingRating * 0.1
      : p.role === 'Bowler'
        ? p.bowlingRating * 1.1 + p.fieldingRating * 0.1
        : p.battingRating * 0.62 + p.bowlingRating * 0.58;

  const sorted = [...squadPlayers].sort((a, b) => overall(b) - overall(a));
  const picked: Player[] = [];
  const pickedIds = new Set<string>();
  let overseasCount = 0;

  const canAdd = (p: Player) => {
    if (pickedIds.has(p.id)) return false;
    if (picked.length >= 11) return false;
    if (p.isOverseas && overseasCount >= 4) return false;
    return true;
  };
  const add = (p: Player) => {
    picked.push(p);
    pickedIds.add(p.id);
    if (p.isOverseas) overseasCount += 1;
  };

  const wk = sorted.find((p) => p.role === 'Wicketkeeper' && canAdd(p));
  if (wk) add(wk);
  for (const p of sorted.filter((x) => x.role === 'Batsman')) {
    if (picked.filter((x) => x.role === 'Batsman').length >= 3) break;
    if (canAdd(p)) add(p);
  }
  for (const p of sorted.filter((x) => x.role === 'All-Rounder')) {
    if (picked.filter((x) => x.role === 'All-Rounder').length >= 2) break;
    if (canAdd(p)) add(p);
  }
  for (const p of sorted.filter((x) => x.role === 'Bowler')) {
    if (picked.filter((x) => x.role === 'Bowler').length >= 3) break;
    if (canAdd(p)) add(p);
  }
  for (const p of sorted) {
    if (picked.length >= 11) break;
    if (canAdd(p)) add(p);
  }
  if (picked.length < Math.min(11, sorted.length)) {
    for (const p of sorted) {
      if (picked.length >= 11) break;
      if (!pickedIds.has(p.id)) {
        picked.push(p);
        pickedIds.add(p.id);
      }
    }
  }

  const roleOrder: Record<string, number> = {
    Batsman: 0,
    Wicketkeeper: 1,
    'All-Rounder': 2,
    Bowler: 3,
  };
  picked.sort((a, b) => {
    const ra = roleOrder[a.role] ?? 4;
    const rb = roleOrder[b.role] ?? 4;
    if (ra !== rb) return ra - rb;
    return b.battingRating - a.battingRating;
  });

  const captainCandidate = [...picked].sort(
    (a, b) => b.pressureRating + (b.isStar ? 6 : 0) - (a.pressureRating + (a.isStar ? 6 : 0)),
  )[0];
  const viceCandidate = picked.find((p) => p.id !== captainCandidate?.id) ?? null;
  const bench = sorted.find((p) => !pickedIds.has(p.id)) ?? null;

  return {
    playingXI: picked.map((p) => p.id),
    captainId: captainCandidate?.id ?? null,
    viceCaptainId: viceCandidate?.id ?? null,
    impactPlayerId: bench?.id ?? null,
  };
}

export function getTeamSquadCounts(squadPlayers: Player[]) {
  return {
    total: squadPlayers.length,
    overseas: squadPlayers.filter((p) => p.isOverseas).length,
    batsmen: squadPlayers.filter((p) => p.role === 'Batsman').length,
    bowlers: squadPlayers.filter((p) => p.role === 'Bowler').length,
    allRounders: squadPlayers.filter((p) => p.role === 'All-Rounder').length,
    wicketkeepers: squadPlayers.filter((p) => p.role === 'Wicketkeeper').length,
  };
}

const RESERVE_PER_SLOT_LAKH = 35; // Smart reserve: ₹35 L per remaining required slot

export function getMaxLegalBid(
  team: Team,
  squadPlayers: Player[],
  settings: AuctionSettings,
): number {
  const slotsRemainingBefore = Math.max(0, settings.minSquadSize - squadPlayers.length);
  const reserveAfterThisBuy =
    Math.max(0, slotsRemainingBefore - 1) * Math.max(RESERVE_PER_SLOT_LAKH, settings.basePricePresets.uncapped);
  const purseCap = Math.max(0, team.purseRemainingLakh - reserveAfterThisBuy);
  return Math.min(purseCap, settings.maxPlayerPriceLakh || HARD_MAX_BID_LAKH);
}

/** Warns the user before placing an expensive bid that could endanger squad completion. */
export function getExpensiveBidWarning(
  team: Team,
  squadPlayers: Player[],
  settings: AuctionSettings,
  bidAmountLakh: number,
): string | null {
  const slotsAfter = Math.max(0, settings.minSquadSize - squadPlayers.length - 1);
  const purseAfter = team.purseRemainingLakh - bidAmountLakh;
  const avgAfter = slotsAfter > 0 ? purseAfter / slotsAfter : purseAfter;

  if (bidAmountLakh >= 1600) {
    return `Major spend (${formatCurrencyLakh(bidAmountLakh)}) — near ₹20 Cr cap!`;
  }
  if (slotsAfter >= 5 && avgAfter < 150) {
    return `Caution: leaves ${formatCurrencyLakh(avgAfter)}/slot for ${slotsAfter} remaining slots.`;
  }
  if (team.purseRemainingLakh > 0 && bidAmountLakh / team.purseRemainingLakh >= 0.34) {
    return `Uses ${Math.round((bidAmountLakh / team.purseRemainingLakh) * 100)}% of your remaining purse.`;
  }
  return null;
}

/**
 * Deterministic lot-scoped random jitter so AI ceilings remain stable
 * across sequential ticks during a single player's bidding war.
 */
function seededJitter(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Realistic 6-tier independent AI evaluation.
 * Evaluates purse, squad counts, weaknesses, overseas cap, stats, age,
 * valuation tier, and franchise-specific strategy without inflating every player.
 */
export function evaluateAiBidDecision(
  player: Player,
  team: Team,
  squadPlayers: Player[],
  settings: AuctionSettings,
  round: number,
  nextBidAmount: number,
): { maxWillingLakh: number; status: AiLotState; reason: string } {
  const counts = getTeamSquadCounts(squadPlayers);
  if (counts.total >= settings.maxSquadSize) {
    return { maxWillingLakh: 0, status: 'squad_full', reason: 'Squad full' };
  }
  if (player.isOverseas && counts.overseas >= settings.maxOverseas) {
    return { maxWillingLakh: 0, status: 'os_full', reason: 'OS limit reached' };
  }

  const hardMax = settings.maxPlayerPriceLakh || HARD_MAX_BID_LAKH;
  if (nextBidAmount > hardMax) {
    return { maxWillingLakh: hardMax, status: 'cap_reached', reason: '₹20 Cr cap' };
  }

  const maxLegal = getMaxLegalBid(team, squadPlayers, settings);
  if (maxLegal < player.basePriceLakh || team.purseRemainingLakh < nextBidAmount) {
    return { maxWillingLakh: 0, status: 'cap_reached', reason: 'Purse reserve' };
  }

  const strat = AI_TEAM_STRATEGIES[team.code];

  // Overall & career-stat bonus
  const primarySkill =
    player.role === 'Batsman' || player.role === 'Wicketkeeper'
      ? player.battingRating
      : player.role === 'Bowler'
        ? player.bowlingRating
        : Math.max(player.battingRating, player.bowlingRating) * 0.65 +
          Math.min(player.battingRating, player.bowlingRating) * 0.45;

  const statBonus =
    player.role === 'Bowler'
      ? (player.career.economy > 0 && player.career.economy <= 7.6 ? 1.09 : player.career.economy >= 9.4 ? 0.92 : 1.0)
      : player.career.strikeRate >= 148 && player.career.battingAvg >= 28
        ? 1.11
        : player.career.strikeRate >= 138
          ? 1.04
          : player.career.battingAvg < 20
            ? 0.91
            : 1.0;

  // Realistic calibrated 6-tier valuation (NO player exceeds ₹20 Cr hard cap)
  let marketLakh = player.basePriceLakh;
  switch (player.valuationTier) {
    case 'elite_intl':
      marketLakh = primarySkill >= 92 ? 1150 + (primarySkill - 92) * 140 : 620 + (primarySkill - 84) * 78;
      break;
    case 'established_intl':
      marketLakh = 240 + Math.max(0, primarySkill - 75) * 40;
      break;
    case 'established_indian':
      marketLakh = primarySkill >= 88 ? 820 + (primarySkill - 88) * 140 : 190 + Math.max(0, primarySkill - 76) * 45;
      break;
    case 'promising_domestic':
      marketLakh = 55 + Math.max(0, primarySkill - 70) * 20;
      break;
    case 'young_uncapped':
      marketLakh = 20 + Math.max(0, primarySkill - 64) * 9;
      break;
    case 'lower_profile':
    default:
      marketLakh = player.basePriceLakh * 1.05;
      break;
  }

  // Age & experience factor
  let ageFactor = 1.0;
  if (player.age <= 24) ageFactor = strat.youthBias;
  else if (player.age <= 30) ageFactor = 1.06;
  else if (player.age >= 36) ageFactor = 0.84;

  // Franchise need & weakness analysis
  let needFactor = 0.95;
  let needReason = 'Depth option';
  if (player.role === 'Wicketkeeper') {
    if (counts.wicketkeepers === 0) {
      needFactor = 1.32;
      needReason = 'Needs WK';
    } else if (counts.wicketkeepers === 1) {
      needFactor = 1.05;
      needReason = 'Backup WK';
    } else if (counts.wicketkeepers >= 3) {
      needFactor = 0.45;
      needReason = 'WK covered';
    } else {
      needFactor = 0.72;
      needReason = 'Has 2 WKs';
    }
  } else if (player.role === 'Batsman') {
    if (counts.batsmen < 4) {
      needFactor = 1.2;
      needReason = 'Needs batter';
    } else if (counts.batsmen >= 8) {
      needFactor = 0.5;
      needReason = 'Batting full';
    } else {
      needReason = 'Core batter';
    }
  } else if (player.role === 'Bowler') {
    if (counts.bowlers < 5) {
      needFactor = 1.22 * strat.bowlingBias;
      needReason = 'Needs bowler';
    } else if (counts.bowlers >= 9) {
      needFactor = 0.5;
      needReason = 'Bowling full';
    } else {
      needFactor = 0.96 * strat.bowlingBias;
      needReason = 'Attack depth';
    }
  } else if (player.role === 'All-Rounder') {
    if (counts.allRounders < 3) {
      needFactor = 1.25;
      needReason = 'Needs all-rounder';
    } else if (counts.allRounders >= 6) {
      needFactor = 0.6;
      needReason = 'ARs covered';
    } else {
      needFactor = 1.04;
      needReason = 'Balance fit';
    }
  }

  // Personality & star bias
  const starFactor = player.isStar ? strat.starBias : 1.0;
  const jitter = 0.8 + seededJitter(`${team.id}:${player.id}:r${round}`) * 0.42;

  // Occasional organic non-interest / withdrawal
  const interestRoll = seededJitter(`int:${team.id}:${player.id}:r${round}`);
  if (
    interestRoll < strat.withdrawChance &&
    counts.total >= Math.min(10, settings.minSquadSize - 4) &&
    !player.isStar
  ) {
    return { maxWillingLakh: 0, status: 'passed', reason: 'Passing lot' };
  }

  // Budget conservation: prioritize squad completion over unnecessary bidding wars
  const slotsLeft = Math.max(1, settings.minSquadSize - counts.total);
  const avgPerSlot = team.purseRemainingLakh / slotsLeft;
  const maxShare =
    player.valuationTier === 'elite_intl' || player.isStar
      ? slotsLeft >= 7 ? 0.34 : 0.42
      : player.valuationTier === 'established_intl' || player.valuationTier === 'established_indian'
        ? 0.24
        : 0.12;

  const softBudgetCap = Math.min(
    hardMax,
    maxLegal,
    Math.max(player.basePriceLakh, avgPerSlot * (player.isStar ? 2.6 : 1.5)),
    Math.max(player.basePriceLakh, team.purseRemainingLakh * maxShare),
  );

  let willing =
    Math.round((marketLakh * statBonus * ageFactor * needFactor * starFactor * strat.aggression * jitter) / 5) * 5;

  // Keep lower-profile and ordinary uncapped players realistic and allow occasional unsold players
  if (player.valuationTier === 'lower_profile') {
    if (seededJitter(`unsold:${team.id}:${player.id}:r${round}`) > 0.58) {
      return { maxWillingLakh: 0, status: 'passed', reason: 'Passing lot' };
    }
    willing = Math.min(willing, Math.round(player.basePriceLakh * 1.25));
  } else if (player.valuationTier === 'young_uncapped' && primarySkill < 73) {
    willing = Math.min(willing, 95);
  }

  // Strict absolute ₹20 Cr cap + smart reserve cap
  willing = Math.min(willing, hardMax, Math.floor(softBudgetCap / 5) * 5);

  if (willing < player.basePriceLakh) {
    // Allow cheap pickups when team still needs slots filled
    if (
      counts.total < settings.minSquadSize &&
      player.basePriceLakh <= 50 &&
      maxLegal >= player.basePriceLakh &&
      seededJitter(`fill:${team.id}:${player.id}`) > 0.42
    ) {
      return {
        maxWillingLakh: player.basePriceLakh,
        status: nextBidAmount <= player.basePriceLakh ? 'bidding' : 'cap_reached',
        reason: 'Slot filler',
      };
    }
    return { maxWillingLakh: 0, status: 'passed', reason: needReason };
  }

  if (willing < nextBidAmount) {
    return { maxWillingLakh: willing, status: 'cap_reached', reason: 'Max value hit' };
  }

  return { maxWillingLakh: willing, status: 'bidding', reason: needReason };
}

function appendLog(
  state: AuctionState,
  message: string,
  type: 'bid' | 'sold' | 'unsold' | 'info',
): void {
  state.aiLogs.unshift({
    id: createId('log'),
    message,
    timestamp: new Date().toISOString(),
    type,
  });
  if (state.aiLogs.length > 80) {
    state.aiLogs = state.aiLogs.slice(0, 80);
  }
}

export function syncAuctionCounts(state: AuctionState, players: Player[]): void {
  state.soldCount = players.filter((p) => p.auctionStatus === 'sold').length;
  state.unsoldCount = players.filter((p) => p.auctionStatus === 'unsold').length;
  state.remainingCount = players.filter(
    (p) => p.auctionStatus === 'available' || p.auctionStatus === 'live',
  ).length;
  state.updatedAt = new Date().toISOString();
}

export function computeAiLotStatuses(
  db: ReturnType<typeof loadDb>,
  player: Player | null,
): AiTeamLotStatus[] {
  const state = db.auction;
  if (!player) return [];
  const nextBid =
    state.highestBidderTeamId === null
      ? player.basePriceLakh
      : state.currentBidLakh + getNextBidIncrement(state.currentBidLakh);

  return db.teams
    .filter((t) => t.id !== state.userTeamId)
    .map((team) => {
      if (state.highestBidderTeamId === team.id) {
        return {
          teamId: team.id,
          teamCode: team.code,
          status: 'leading' as AiLotState,
          reason: 'Highest bidder',
        };
      }
      const sq = db.players.filter((p) => p.teamId === team.id);
      const evalRes = evaluateAiBidDecision(
        player,
        team,
        sq,
        state.settings,
        state.round,
        nextBid,
      );
      return {
        teamId: team.id,
        teamCode: team.code,
        status: evalRes.status === 'bidding' ? 'thinking' : evalRes.status,
        reason: evalRes.reason,
      };
    });
}

export function getAuctionSnapshot() {
  const db = loadDb();
  const currentPlayer = db.auction.currentPlayerId
    ? db.players.find((p) => p.id === db.auction.currentPlayerId) ?? null
    : null;
  if (currentPlayer && db.auction.aiLotStatuses.length === 0 && db.auction.userTeamId) {
    db.auction.aiLotStatuses = computeAiLotStatuses(db, currentPlayer);
  }
  return {
    state: db.auction,
    currentPlayer,
    players: db.players,
    teams: db.teams,
    squads: db.squads,
    results: [...db.auctionResults].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

/**
 * Independently picks exactly 4 eligible players for an AI-controlled franchise
 * from its original 2024 IPL squad based on player ratings, role balance,
 * overseas flexibility (max 2 overseas retained), and team strategy profile.
 */
export function selectAiFourRetentions(players: Player[], teamCode: TeamCode): string[] {
  const candidates = players.filter((p) => p.original2024TeamCode === teamCode);
  if (candidates.length <= 4) {
    return candidates.map((p) => p.id);
  }
  const strat = AI_TEAM_STRATEGIES[teamCode];

  const scorePlayer = (p: Player): number => {
    const bat = p.battingRating;
    const bowl = p.bowlingRating;
    let base = Math.max(bat, bowl) * 0.78 + Math.min(bat, bowl) * 0.22;
    if (p.role === 'All-Rounder') base = bat * 0.56 + bowl * 0.56 + 6;
    if (p.role === 'Wicketkeeper') base += 2.5;
    if (p.category === 'Marquee') base += 9;
    else if (p.valuationTier === 'elite_intl') base += 8;
    else if (p.valuationTier === 'established_indian') base += 5.5;
    else if (p.valuationTier === 'established_intl') base += 4;
    if (!p.isOverseas) base += 4.5; // Value strong Indian core in Mega Auctions
    // Subtle franchise strategy alignment
    if (p.role === 'Bowler' || p.role === 'All-Rounder') {
      base += (strat.bowlingBias - 1) * 20;
    }
    if (p.isStar) base += (strat.starBias - 1) * 18;
    if (p.age <= 25) base += (strat.youthBias - 1) * 18;
    if (p.career.matches >= 40) base += 3.5;
    if (p.age >= 22 && p.age <= 32) base += 2;
    return base;
  };

  const ranked = [...candidates].sort((a, b) => scorePlayer(b) - scorePlayer(a));
  const picked: Player[] = [];
  const roleCount: Record<string, number> = {};
  let overseasCount = 0;

  // Pass 1: pick top 4 balancing role diversity and capping overseas at 2
  for (const p of ranked) {
    if (picked.length >= 4) break;
    if (p.isOverseas && overseasCount >= 2) continue;
    if ((roleCount[p.role] ?? 0) >= 2 && picked.length >= 2) continue;
    picked.push(p);
    roleCount[p.role] = (roleCount[p.role] ?? 0) + 1;
    if (p.isOverseas) overseasCount += 1;
  }

  // Pass 2: fill any remaining slot up to 4 cleanly
  for (const p of ranked) {
    if (picked.length >= 4) break;
    if (picked.some((x) => x.id === p.id)) continue;
    if (p.isOverseas && overseasCount >= 2) continue;
    picked.push(p);
    if (p.isOverseas) overseasCount += 1;
  }

  for (const p of ranked) {
    if (picked.length >= 4) break;
    if (picked.some((x) => x.id === p.id)) continue;
    picked.push(p);
  }

  return picked.slice(0, 4).map((p) => p.id);
}

/**
 * Generates and saves independent AI 4-player retentions for all 9 non-user franchises.
 * Preserves the user's chosen franchise retention list untouched.
 */
export function generateAiRetentionsForOtherTeams(userTeamCode: TeamCode): AuctionState {
  const db = loadDb();
  const state = db.auction;
  if (state.retentionsConfirmed || (state.status === 'active' && state.userTeamId)) {
    return state;
  }
  const nextSelections: Record<TeamCode, string[]> = { ...state.retentionSelections };
  for (const t of db.teams) {
    if (t.code === userTeamCode) continue;
    nextSelections[t.code] = selectAiFourRetentions(db.players, t.code);
  }
  state.retentionSelections = nextSelections;
  apply2025MegaRetentions(
    db.teams,
    db.players,
    db.squads,
    state.retentionSelections,
    state.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH,
    state.settings.startingPurseLakh || MEGA_2025_BUDGET_LAKH,
  );
  state.queuePlayerIds = buildQueueOrder(db.players);
  state.currentPlayerId = state.queuePlayerIds[0] ?? null;
  syncAuctionCounts(state, db.players);
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return state;
}

export function toggleTeamRetentionPlayer(
  teamCode: TeamCode,
  playerId: string,
  allowedUserTeamCode?: TeamCode,
): AuctionState {
  const db = loadDb();
  const state = db.auction;

  if (state.retentionsConfirmed || (state.status === 'active' && state.userTeamId)) {
    throw new Error('Retentions are locked once the auction has started.');
  }
  const lockedCode = state.userTeamCode ?? allowedUserTeamCode;
  if (!lockedCode) {
    throw new Error('Please select your franchise first before editing retentions.');
  }
  if (teamCode !== lockedCode) {
    throw new Error(
      `Permission denied: You can only manage retentions for your selected franchise (${lockedCode}). ${teamCode} is AI-controlled.`,
    );
  }

  const current = [...(state.retentionSelections[teamCode] ?? [])];
  const idx = current.indexOf(playerId);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    if (current.length >= 4) {
      throw new Error(`${teamCode} can retain at most 4 players. Remove one retained player first.`);
    }
    const p = db.players.find((x) => x.id === playerId);
    if (!p) throw new Error('Player not found.');
    if (p.original2024TeamCode !== teamCode) {
      throw new Error(`${p.name} was not part of ${teamCode}'s original 2024 squad.`);
    }
    if (current.includes(playerId)) {
      throw new Error(`${p.name} is already retained.`);
    }
    current.push(playerId);
  }
  state.retentionSelections = { ...state.retentionSelections, [teamCode]: current };
  apply2025MegaRetentions(
    db.teams,
    db.players,
    db.squads,
    state.retentionSelections,
    state.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH,
    state.settings.startingPurseLakh || MEGA_2025_BUDGET_LAKH,
  );
  state.queuePlayerIds = buildQueueOrder(db.players);
  state.currentPlayerId = state.queuePlayerIds[0] ?? null;
  syncAuctionCounts(state, db.players);
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return state;
}

export function updateRetentionSlotCosts(costs: [number, number, number, number]): AuctionState {
  const db = loadDb();
  if (db.auction.retentionsConfirmed || (db.auction.status === 'active' && db.auction.userTeamId)) {
    throw new Error('Retention slot costs cannot be changed after the auction has started.');
  }
  const clean: [number, number, number, number] = [
    Math.max(100, Math.min(3500, Math.round(costs[0] || 1800))),
    Math.max(100, Math.min(3000, Math.round(costs[1] || 1400))),
    Math.max(100, Math.min(2500, Math.round(costs[2] || 1100))),
    Math.max(100, Math.min(2000, Math.round(costs[3] || 800))),
  ];
  db.auction.settings.retentionSlotsLakh = clean;
  apply2025MegaRetentions(
    db.teams,
    db.players,
    db.squads,
    db.auction.retentionSelections,
    clean,
    db.auction.settings.startingPurseLakh || MEGA_2025_BUDGET_LAKH,
  );
  syncAuctionCounts(db.auction, db.players);
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return db.auction;
}

export function resetRetentionsToDefault(userTeamCode?: TeamCode): AuctionState {
  const db = loadDb();
  if (db.auction.retentionsConfirmed || (db.auction.status === 'active' && db.auction.userTeamId)) {
    throw new Error('Retentions are locked once the auction has started.');
  }
  const defaults = buildDefaultRetentionIds(db.players);
  if (userTeamCode) {
    // Only reset the user's selected franchise; keep AI retentions independently managed
    const next: Record<TeamCode, string[]> = { ...db.auction.retentionSelections };
    next[userTeamCode] = defaults[userTeamCode] ?? [];
    for (const t of db.teams) {
      if (t.code === userTeamCode) continue;
      if ((next[t.code] ?? []).length !== 4) {
        next[t.code] = selectAiFourRetentions(db.players, t.code);
      }
    }
    db.auction.retentionSelections = next;
  } else {
    db.auction.retentionSelections = defaults;
  }
  db.auction.settings.retentionSlotsLakh = [...DEFAULT_RETENTION_SLOTS_LAKH];
  apply2025MegaRetentions(
    db.teams,
    db.players,
    db.squads,
    db.auction.retentionSelections,
    db.auction.settings.retentionSlotsLakh,
    MEGA_2025_BUDGET_LAKH,
  );
  db.auction.queuePlayerIds = buildQueueOrder(db.players);
  db.auction.currentPlayerId = db.auction.queuePlayerIds[0] ?? null;
  syncAuctionCounts(db.auction, db.players);
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return db.auction;
}

/**
 * Lock the user's ONE chosen franchise & auction format, enforce 4-player retentions
 * for IPL 2025 Mega Auction, then enter the Auction Room.
 * All other 9 franchises become AI-controlled.
 */
export function selectUserTeamAndStart(teamId: string, format: AuctionFormat): AuctionState {
  const db = loadDb();
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Selected franchise not found.');

  if (format === 'ipl_2025_mega') {
    const userRetCount = (db.auction.retentionSelections[team.code] ?? []).length;
    if (userRetCount !== 4) {
      throw new Error(
        `Please retain exactly 4 players for your selected franchise (${team.code}) before starting the auction. Currently selected: ${userRetCount}/4.`,
      );
    }
    // Independently generate AI retentions (exact 4 players) for the other 9 franchises
    const nextSelections: Record<TeamCode, string[]> = { ...db.auction.retentionSelections };
    for (const t of db.teams) {
      if (t.code === team.code) continue;
      nextSelections[t.code] = selectAiFourRetentions(db.players, t.code);
    }
    db.auction.retentionSelections = nextSelections;

    for (const t of db.teams) {
      const count = (db.auction.retentionSelections[t.code] ?? []).length;
      if (count !== 4) {
        throw new Error(
          `${t.code} currently has ${count} retained player(s). Every franchise must retain exactly 4 players before starting the IPL 2025 Mega Auction.`,
        );
      }
    }
    if (!db.auction.retentionsConfirmed || db.auction.format !== 'ipl_2025_mega') {
      apply2025MegaRetentions(
        db.teams,
        db.players,
        db.squads,
        db.auction.retentionSelections,
        db.auction.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH,
        db.auction.settings.startingPurseLakh || MEGA_2025_BUDGET_LAKH,
      );
      db.auctionResults = [];
      db.auction.round = 1;
      db.auction.queuePlayerIds = buildQueueOrder(db.players);
      db.auction.currentPlayerId = db.auction.queuePlayerIds[0] ?? null;
      db.auction.retentionsConfirmed = true;
    }
  } else if (db.auction.format !== format || db.auction.soldCount === db.players.length) {
    if (format === 'ipl_2026_mini') {
      applyVerified2026Retentions(db.teams, db.players, db.squads);
      db.auctionResults = [];
      db.auction.round = 1;
      db.auction.queuePlayerIds = buildQueueOrder(db.players);
      db.auction.currentPlayerId = db.auction.queuePlayerIds[0] ?? null;
    } else {
      resetToMegaEqualInternal(db);
    }
  }

  db.auction.format = format;
  db.auction.userTeamId = team.id;
  db.auction.userTeamCode = team.code;
  db.auction.userPassedLot = false;
  db.auction.status = 'active';

  const currentPlayer = db.auction.currentPlayerId
    ? db.players.find((p) => p.id === db.auction.currentPlayerId) ?? null
    : null;
  if (currentPlayer) {
    currentPlayer.auctionStatus = 'live';
    db.auction.currentBidLakh =
      db.auction.bidHistory.length > 0 ? db.auction.currentBidLakh : currentPlayer.basePriceLakh;
  }
  db.auction.aiLotStatuses = computeAiLotStatuses(db, currentPlayer);

  appendLog(
    db.auction,
    `You control ${team.name} (${team.code}). Remaining 9 franchises are AI-controlled.`,
    'info',
  );
  syncAuctionCounts(db.auction, db.players);
  savePreferences({
    selectedUserTeamId: team.id,
    lastAuctionTeamId: team.id,
    auctionFormat: format,
  });
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return db.auction;
}

export function clearSelectedUserTeam(): AuctionState {
  const db = loadDb();
  const hasProgress =
    db.auctionResults.length > 0 ||
    db.auction.bidHistory.length > 0 ||
    db.auction.soldCount > (db.auction.format === 'ipl_2025_mega' ? 40 : 0);
  if (db.auction.userTeamId && db.auction.status === 'active' && hasProgress) {
    throw new Error(
      `Cannot switch teams during an active auction (${db.auction.userTeamCode} is locked). Use Reset Auction to start a new auction with a different franchise.`,
    );
  }
  db.auction.userTeamId = null;
  db.auction.userTeamCode = null;
  db.auction.status = 'idle';
  db.auction.retentionsConfirmed = false;
  savePreferences({ selectedUserTeamId: null });
  saveDb(db);
  emitStore('auction');
  return db.auction;
}

export function userPassCurrentLot(): AuctionState {
  const db = loadDb();
  const state = db.auction;
  if (!state.currentPlayerId) return state;
  const player = db.players.find((p) => p.id === state.currentPlayerId);
  state.userPassedLot = true;
  if (player && state.userTeamCode) {
    appendLog(state, `${state.userTeamCode} (You) passed on ${player.name}.`, 'info');
  }
  saveDb(db);
  emitStore('auction');
  return state;
}

export function selectNextPlayer(playerId?: string): AuctionState {
  const db = loadDb();
  const state = db.auction;

  if (state.currentPlayerId && state.currentPlayerId !== playerId) {
    const prev = db.players.find((p) => p.id === state.currentPlayerId);
    if (prev && prev.auctionStatus === 'live') {
      prev.auctionStatus = 'available';
    }
  }

  let target: Player | undefined;
  if (playerId) {
    target = db.players.find((p) => p.id === playerId && p.auctionStatus !== 'sold');
  } else {
    const byId = new Map(db.players.map((p) => [p.id, p]));
    for (const qid of state.queuePlayerIds) {
      const candidate = byId.get(qid);
      if (candidate && (candidate.auctionStatus === 'available' || candidate.auctionStatus === 'live')) {
        target = candidate;
        break;
      }
    }
    if (!target) {
      target = db.players.find((p) => p.auctionStatus === 'available');
    }
  }

  if (!target) {
    state.currentPlayerId = null;
    state.currentBidLakh = 0;
    state.highestBidderTeamId = null;
    state.highestBidderTeamCode = null;
    state.bidHistory = [];
    state.userPassedLot = false;
    state.aiLotStatuses = [];
    state.status = 'completed';
    appendLog(state, 'All queued players processed. Auction round completed.', 'info');
    syncAuctionCounts(state, db.players);
    saveDb(db);
    emitStore('auction');
    return state;
  }

  target.auctionStatus = 'live';
  state.currentPlayerId = target.id;
  state.currentBidLakh = target.basePriceLakh;
  state.highestBidderTeamId = null;
  state.highestBidderTeamCode = null;
  state.bidHistory = [];
  state.userPassedLot = false;
  state.status = 'active';
  state.aiLotStatuses = computeAiLotStatuses(db, target);
  appendLog(
    state,
    `Now on the block: ${target.name} (${target.role}, ${target.country}) · Base ${formatCurrencyLakh(target.basePriceLakh)}.`,
    'info',
  );
  syncAuctionCounts(state, db.players);
  saveDb(db);
  emitStore('auction');
  return state;
}

export function placeBid(
  teamId: string,
  customAmountLakh?: number,
  source: 'manual' | 'ai' = 'manual',
): AuctionState {
  const db = loadDb();
  const state = db.auction;
  if (!state.currentPlayerId) throw new Error('No player is currently on the block.');

  // Strict User-vs-9-AI lock: manual bids require an active user franchise and must match it exactly
  if (source === 'manual') {
    if (!state.userTeamId || !state.userTeamCode) {
      throw new Error('Select your franchise before placing a bid.');
    }
    if (teamId !== state.userTeamId) {
      throw new Error(`Permission denied: You can only place bids for your selected franchise (${state.userTeamCode}).`);
    }
  }

  const player = db.players.find((p) => p.id === state.currentPlayerId);
  if (!player) throw new Error('Active player not found.');
  if (player.auctionStatus === 'sold' && player.teamId) {
    throw new Error(`${player.name} is already owned by ${player.teamCode}. Duplicate purchases are blocked.`);
  }

  const team = db.teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Franchise not found.');

  const squadPlayers = db.players.filter((p) => p.teamId === team.id);
  if (squadPlayers.length >= state.settings.maxSquadSize) {
    throw new Error(`${team.code} has reached the maximum squad size (${state.settings.maxSquadSize}).`);
  }
  if (
    player.isOverseas &&
    squadPlayers.filter((p) => p.isOverseas).length >= state.settings.maxOverseas
  ) {
    throw new Error(`${team.code} has reached the overseas limit (${state.settings.maxOverseas}).`);
  }
  if (state.highestBidderTeamId === team.id) {
    throw new Error(`${team.code} already holds the highest bid.`);
  }

  const nextMinBid =
    state.highestBidderTeamId === null
      ? player.basePriceLakh
      : state.currentBidLakh + getNextBidIncrement(state.currentBidLakh);

  const bidAmount =
    typeof customAmountLakh === 'number' && Number.isFinite(customAmountLakh)
      ? Math.round(customAmountLakh)
      : nextMinBid;

  if (bidAmount < nextMinBid) {
    throw new Error(`Bid must be at least ${formatCurrencyLakh(nextMinBid)}.`);
  }

  const hardMax = state.settings.maxPlayerPriceLakh || HARD_MAX_BID_LAKH;
  if (bidAmount > hardMax) {
    throw new Error(`Hard price cap: No player can be sold above ${formatCurrencyLakh(hardMax)}.`);
  }

  const maxLegal = getMaxLegalBid(team, squadPlayers, state.settings);
  if (bidAmount > team.purseRemainingLakh) {
    throw new Error(`${team.code} only has ${formatCurrencyLakh(team.purseRemainingLakh)} remaining.`);
  }
  if (bidAmount > maxLegal) {
    throw new Error(
      `${team.code} must reserve purse for remaining minimum slots (max bid ${formatCurrencyLakh(maxLegal)}).`,
    );
  }

  player.auctionStatus = 'live';
  state.status = 'active';
  if (source === 'manual') state.userPassedLot = false;
  state.currentBidLakh = bidAmount;
  state.highestBidderTeamId = team.id;
  state.highestBidderTeamCode = team.code;
  state.bidHistory.unshift({
    id: createId('bid'),
    teamId: team.id,
    teamCode: team.code,
    amountLakh: bidAmount,
    timestamp: new Date().toISOString(),
    source,
  });

  state.aiLotStatuses = computeAiLotStatuses(db, player);
  appendLog(
    state,
    `${team.code}${source === 'manual' ? ' (You)' : ' (AI)'} bids ${formatCurrencyLakh(bidAmount)} for ${player.name}.`,
    'bid',
  );
  state.updatedAt = new Date().toISOString();
  saveDb(db);
  emitStore('auction');
  return state;
}

function finalizeInternal(
  db: ReturnType<typeof loadDb>,
  action: 'sold' | 'unsold',
): AuctionResult {
  const state = db.auction;
  if (!state.currentPlayerId) throw new Error('No player is currently on the block.');

  const player = db.players.find((p) => p.id === state.currentPlayerId);
  if (!player) throw new Error('Player not found.');

  let result: AuctionResult;

  if (action === 'sold') {
    if (!state.highestBidderTeamId || !state.highestBidderTeamCode) {
      throw new Error('Cannot mark SOLD without a winning bid.');
    }
    const winTeamId = state.highestBidderTeamId;
    const winTeamCode = state.highestBidderTeamCode;
    const finalPrice = state.currentBidLakh;

    player.auctionStatus = 'sold';
    player.acquisitionType = 'auction_buy';
    player.soldPriceLakh = finalPrice;
    player.teamId = winTeamId;
    player.teamCode = winTeamCode;
    player.auctionRound = state.round;

    const team = db.teams.find((t) => t.id === winTeamId);
    const teamPlayers = db.players.filter((p) => p.teamId === winTeamId);
    const strengths = computeTeamStrengths(teamPlayers);
    if (team) {
      team.purseRemainingLakh = Math.max(0, team.purseRemainingLakh - finalPrice);
      team.battingStrength = strengths.battingStrength;
      team.bowlingStrength = strengths.bowlingStrength;
    }

    const squad = db.squads.find((s) => s.teamId === winTeamId);
    if (squad) {
      if (!squad.playerIds.includes(player.id)) {
        squad.playerIds.push(player.id);
      }
      const auto = autoBuildPlayingXI(teamPlayers);
      if (squad.playingXI.length !== 11) {
        squad.playingXI = auto.playingXI;
        squad.captainId = squad.captainId ?? auto.captainId;
        squad.viceCaptainId = squad.viceCaptainId ?? auto.viceCaptainId;
        squad.impactPlayerId = squad.impactPlayerId ?? auto.impactPlayerId;
      }
      squad.updatedAt = new Date().toISOString();
    }

    result = {
      id: createId('ares'),
      playerId: player.id,
      playerName: player.name,
      role: player.role,
      category: player.category,
      country: player.country,
      isOverseas: player.isOverseas,
      basePriceLakh: player.basePriceLakh,
      finalPriceLakh: finalPrice,
      winningTeamId: winTeamId,
      winningTeamCode: winTeamCode,
      status: 'sold',
      round: state.round,
      bidCount: state.bidHistory.length,
      timestamp: new Date().toISOString(),
    };
    db.auctionResults.push(result);
    appendLog(
      state,
      `SOLD! ${player.name} to ${winTeamCode} for ${formatCurrencyLakh(finalPrice)}.`,
      'sold',
    );
  } else {
    player.auctionStatus = 'unsold';
    player.soldPriceLakh = null;
    player.teamId = null;
    player.teamCode = null;
    player.acquisitionType = 'pool';
    player.auctionRound = state.round;

    result = {
      id: createId('ares'),
      playerId: player.id,
      playerName: player.name,
      role: player.role,
      category: player.category,
      country: player.country,
      isOverseas: player.isOverseas,
      basePriceLakh: player.basePriceLakh,
      finalPriceLakh: null,
      winningTeamId: null,
      winningTeamCode: null,
      status: 'unsold',
      round: state.round,
      bidCount: state.bidHistory.length,
      timestamp: new Date().toISOString(),
    };
    db.auctionResults.push(result);
    appendLog(state, `UNSOLD: ${player.name} passes to the next round.`, 'unsold');
  }

  state.queuePlayerIds = state.queuePlayerIds.filter((id) => id !== player.id);
  state.currentPlayerId = null;
  state.currentBidLakh = 0;
  state.highestBidderTeamId = null;
  state.highestBidderTeamCode = null;
  state.bidHistory = [];
  state.userPassedLot = false;
  state.aiLotStatuses = [];

  syncAuctionCounts(state, db.players);
  if (state.remainingCount === 0) {
    state.status = 'completed';
    appendLog(state, 'Auction round complete. All queued players processed.', 'info');
  }
  return result;
}

export function finalizeCurrentPlayer(action: 'sold' | 'unsold'): AuctionResult {
  const db = loadDb();
  const result = finalizeInternal(db, action);
  saveDb(db);
  emitStore(action === 'sold' ? 'auction:sold' : 'auction:unsold', result);
  emitStore('auction');
  emitStore('teams');
  return result;
}

/**
 * Triggers ONE competitive AI bid exclusively from the 9 AI-controlled franchises.
 * Never bids on behalf of the user's selected franchise.
 */
export function runSingleAiRoundBid(): {
  action: 'bid' | 'none_interested';
  bidderCode?: string;
  amountLakh?: number;
} {
  const db = loadDb();
  const state = db.auction;
  if (!state.currentPlayerId) return { action: 'none_interested' };
  const player = db.players.find((p) => p.id === state.currentPlayerId);
  if (!player) return { action: 'none_interested' };

  const nextBidAmount =
    state.highestBidderTeamId === null
      ? player.basePriceLakh
      : state.currentBidLakh + getNextBidIncrement(state.currentBidLakh);

  const eligible: { team: Team; score: number }[] = [];
  const nextStatuses: AiTeamLotStatus[] = [];

  for (const team of db.teams) {
    if (team.id === state.userTeamId) continue; // User controls their own franchise
    if (team.id === state.highestBidderTeamId) {
      nextStatuses.push({
        teamId: team.id,
        teamCode: team.code,
        status: 'leading',
        reason: 'Highest bidder',
      });
      continue;
    }
    const squadPlayers = db.players.filter((p) => p.teamId === team.id);
    const evalRes = evaluateAiBidDecision(
      player,
      team,
      squadPlayers,
      state.settings,
      state.round,
      nextBidAmount,
    );
    nextStatuses.push({
      teamId: team.id,
      teamCode: team.code,
      status: evalRes.status,
      reason: evalRes.reason,
    });
    if (evalRes.maxWillingLakh >= nextBidAmount) {
      eligible.push({
        team,
        score: evalRes.maxWillingLakh - nextBidAmount + Math.random() * 55,
      });
    }
  }

  state.aiLotStatuses = nextStatuses;
  saveDb(db);

  if (eligible.length > 0) {
    eligible.sort((a, b) => b.score - a.score);
    const winner = eligible[0]!.team;
    placeBid(winner.id, nextBidAmount, 'ai');
    return { action: 'bid', bidderCode: winner.code, amountLakh: nextBidAmount };
  }

  emitStore('auction');
  return { action: 'none_interested' };
}

export function runAiStepForCurrentPlayer(): {
  action: 'bid' | 'sold' | 'unsold' | 'selected';
  result?: AuctionResult;
} {
  const db = loadDb();
  const state = db.auction;
  if (!state.currentPlayerId) {
    selectNextPlayer();
    return { action: 'selected' };
  }
  const step = runSingleAiRoundBid();
  if (step.action === 'bid') {
    return { action: 'bid' };
  }
  if (state.highestBidderTeamId) {
    const res = finalizeCurrentPlayer('sold');
    return { action: 'sold', result: res };
  }
  const res = finalizeCurrentPlayer('unsold');
  return { action: 'unsold', result: res };
}

function simSingleInternal(db: ReturnType<typeof loadDb>, playerId?: string): AuctionResult {
  const state = db.auction;
  if (playerId || !state.currentPlayerId) {
    const prev = state.currentPlayerId
      ? db.players.find((p) => p.id === state.currentPlayerId)
      : undefined;
    if (prev && prev.auctionStatus === 'live' && prev.id !== playerId) {
      prev.auctionStatus = 'available';
    }
    const target = playerId
      ? db.players.find((p) => p.id === playerId && p.auctionStatus !== 'sold')
      : db.players.find((p) => p.auctionStatus === 'available' || p.auctionStatus === 'live');
    if (!target) throw new Error('No players available for auction.');
    target.auctionStatus = 'live';
    state.currentPlayerId = target.id;
    state.currentBidLakh = target.basePriceLakh;
    state.highestBidderTeamId = null;
    state.highestBidderTeamCode = null;
    state.bidHistory = [];
  }

  const player = db.players.find((p) => p.id === state.currentPlayerId)!;
  let safety = 0;
  while (safety < 80) {
    safety += 1;
    const nextBidAmount =
      state.highestBidderTeamId === null
        ? player.basePriceLakh
        : state.currentBidLakh + getNextBidIncrement(state.currentBidLakh);

    const contenders = db.teams.filter((t) => {
      if (t.id === state.highestBidderTeamId) return false;
      const sq = db.players.filter((p) => p.teamId === t.id);
      const evalRes = evaluateAiBidDecision(
        player,
        t,
        sq,
        state.settings,
        state.round,
        nextBidAmount,
      );
      return evalRes.maxWillingLakh >= nextBidAmount;
    });
    if (contenders.length === 0) break;
    const chosen = contenders[Math.floor(Math.random() * contenders.length)]!;
    state.highestBidderTeamId = chosen.id;
    state.highestBidderTeamCode = chosen.code;
    state.currentBidLakh = nextBidAmount;
    state.bidHistory.unshift({
      id: createId('bid'),
      teamId: chosen.id,
      teamCode: chosen.code,
      amountLakh: nextBidAmount,
      timestamp: new Date().toISOString(),
      source: 'ai',
    });
  }

  state.status = 'active';
  return finalizeInternal(db, state.highestBidderTeamId ? 'sold' : 'unsold');
}

export function simulateSinglePlayerAuction(playerId?: string): AuctionResult {
  const db = loadDb();
  const result = simSingleInternal(db, playerId);
  saveDb(db);
  emitStore(result.status === 'sold' ? 'auction:sold' : 'auction:unsold', result);
  emitStore('auction');
  emitStore('teams');
  return result;
}

export function simulateFullAiAuction(): { soldCount: number; unsoldCount: number } {
  const db = loadDb();
  const state = db.auction;
  state.mode = 'ai';

  let sold = 0;
  let unsold = 0;

  for (let i = 0; i < 360; i++) {
    const available = db.players.filter(
      (p) => p.auctionStatus === 'available' || p.auctionStatus === 'live',
    );
    if (available.length === 0) break;
    const nextId =
      state.queuePlayerIds.find((id) => available.some((p) => p.id === id)) ??
      available[0]!.id;
    const res = simSingleInternal(db, nextId);
    if (res.status === 'sold') sold += 1;
    else unsold += 1;
  }

  // Auto-select balanced Playing XI for all 10 teams
  for (const sq of db.squads) {
    const teamPlayers = db.players.filter((p) => p.teamId === sq.teamId);
    const auto = autoBuildPlayingXI(teamPlayers);
    const strengths = computeTeamStrengths(teamPlayers);
    sq.playerIds = teamPlayers.map((p) => p.id);
    sq.playingXI = auto.playingXI;
    sq.captainId = auto.captainId;
    sq.viceCaptainId = auto.viceCaptainId;
    sq.impactPlayerId = auto.impactPlayerId;
    sq.updatedAt = new Date().toISOString();
    const team = db.teams.find((t) => t.id === sq.teamId);
    if (team) {
      team.battingStrength = strengths.battingStrength;
      team.bowlingStrength = strengths.bowlingStrength;
    }
  }

  state.status = 'completed';
  state.currentPlayerId = null;
  syncAuctionCounts(state, db.players);
  appendLog(state, `Auction completed: ${sold} players sold, ${unsold} unsold.`, 'info');
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return { soldCount: sold, unsoldCount: unsold };
}

/**
 * Loads the complete verified post-auction IPL 2026 squads
 * (Retained + Traded + Dec 16, 2025 Abu Dhabi Auction Buys).
 */
export function loadVerified2026FinalSquads(): void {
  const db = loadDb();
  const teamByCode = new Map(db.teams.map((t) => [t.code, t]));
  const spentByTeam = new Map<string, number>();
  const now = new Date().toISOString();
  db.auctionResults = [];

  for (const p of db.players) {
    if (p.origin2026TeamCode && p.origin2026Acquisition) {
      const team = teamByCode.get(p.origin2026TeamCode);
      if (team) {
        const price = p.origin2026PriceLakh ?? p.basePriceLakh;
        p.teamId = team.id;
        p.teamCode = team.code;
        p.soldPriceLakh = price;
        p.auctionStatus = 'sold';
        p.acquisitionType = p.origin2026Acquisition;
        p.auctionRound = p.origin2026Acquisition === 'auction_buy' ? 1 : 0;
        if (p.origin2026Acquisition === 'auction_buy') {
          spentByTeam.set(team.code, (spentByTeam.get(team.code) ?? 0) + price);
          db.auctionResults.push({
            id: createId('ares'),
            playerId: p.id,
            playerName: p.name,
            role: p.role,
            category: p.category,
            country: p.country,
            isOverseas: p.isOverseas,
            basePriceLakh: p.basePriceLakh,
            finalPriceLakh: price,
            winningTeamId: team.id,
            winningTeamCode: team.code,
            status: 'sold',
            round: 1,
            bidCount: 1,
            timestamp: now,
          });
        }
        continue;
      }
    }
    p.teamId = null;
    p.teamCode = null;
    p.soldPriceLakh = null;
    p.auctionStatus = 'unsold';
    p.acquisitionType = 'pool';
  }

  for (const t of db.teams) {
    const prePurse = IPL_2026_PRE_AUCTION_PURSES[t.code] ?? 2000;
    const spent = spentByTeam.get(t.code) ?? 0;
    t.purseTotalLakh = 12500;
    t.purseRemainingLakh = Math.max(0, prePurse - spent);
  }

  for (const sq of db.squads) {
    const teamPlayers = db.players.filter((p) => p.teamId === sq.teamId);
    const auto = autoBuildPlayingXI(teamPlayers);
    const strengths = computeTeamStrengths(teamPlayers);
    sq.playerIds = teamPlayers.map((p) => p.id);
    sq.playingXI = auto.playingXI;
    sq.captainId = auto.captainId;
    sq.viceCaptainId = auto.viceCaptainId;
    sq.impactPlayerId = auto.impactPlayerId;
    sq.updatedAt = now;
    const t = db.teams.find((x) => x.id === sq.teamId);
    if (t) {
      t.battingStrength = strengths.battingStrength;
      t.bowlingStrength = strengths.bowlingStrength;
    }
  }

  db.auction.format = 'ipl_2026_mini';
  db.auction.status = 'completed';
  db.auction.currentPlayerId = null;
  db.auction.queuePlayerIds = [];
  db.auction.bidHistory = [];
  db.auction.highestBidderTeamId = null;
  db.auction.highestBidderTeamCode = null;
  syncAuctionCounts(db.auction, db.players);
  appendLog(
    db.auction,
    'Loaded verified post-auction IPL 2026 squads (Retained, Traded, and Abu Dhabi Auction Buys).',
    'info',
  );
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
}

function resetToMegaEqualInternal(db: ReturnType<typeof loadDb>): void {
  const purse = db.auction.settings.startingPurseLakh;
  for (const p of db.players) {
    p.soldPriceLakh = null;
    p.teamId = null;
    p.teamCode = null;
    p.auctionStatus = 'available';
    p.acquisitionType = 'pool';
    p.auctionRound = 1;
  }
  for (const t of db.teams) {
    t.purseTotalLakh = purse;
    t.purseRemainingLakh = purse;
    t.battingStrength = 0;
    t.bowlingStrength = 0;
  }
  for (const s of db.squads) {
    s.playerIds = [];
    s.playingXI = [];
    s.captainId = null;
    s.viceCaptainId = null;
    s.impactPlayerId = null;
    s.updatedAt = new Date().toISOString();
  }
  db.auctionResults = [];
  const queueIds = buildQueueOrder(db.players);
  db.auction.format = 'mega_equal_100cr';
  db.auction.round = 1;
  db.auction.queuePlayerIds = queueIds;
  db.auction.currentPlayerId = queueIds[0] ?? null;
  db.auction.currentBidLakh = 0;
  db.auction.highestBidderTeamId = null;
  db.auction.highestBidderTeamCode = null;
  db.auction.bidHistory = [];
  db.auction.userPassedLot = false;
  db.auction.aiLotStatuses = [];
  syncAuctionCounts(db.auction, db.players);
}

export function resetTo2026MiniAuction(): AuctionState {
  const db = loadDb();
  applyVerified2026Retentions(db.teams, db.players, db.squads);
  db.auctionResults = [];
  const queueIds = buildQueueOrder(db.players);
  db.auction.format = 'ipl_2026_mini';
  db.auction.status = db.auction.userTeamId ? 'active' : 'idle';
  db.auction.round = 1;
  db.auction.queuePlayerIds = queueIds;
  db.auction.currentPlayerId = queueIds[0] ?? null;
  const current = queueIds[0] ? db.players.find((p) => p.id === queueIds[0]) ?? null : null;
  if (current) {
    current.auctionStatus = 'live';
    db.auction.currentBidLakh = current.basePriceLakh;
  }
  db.auction.highestBidderTeamId = null;
  db.auction.highestBidderTeamCode = null;
  db.auction.bidHistory = [];
  db.auction.userPassedLot = false;
  db.auction.aiLotStatuses = computeAiLotStatuses(db, current);
  syncAuctionCounts(db.auction, db.players);
  appendLog(
    db.auction,
    `IPL 2026 Mini-Auction reset · Retained/traded players locked · ${queueIds.length} players ready.`,
    'info',
  );
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return db.auction;
}

export function requeueUnsoldPlayers(): AuctionState {
  const db = loadDb();
  const state = db.auction;
  const unsold = db.players.filter((p) => p.auctionStatus === 'unsold');
  if (unsold.length === 0) {
    throw new Error('There are no unsold players to return to the auction.');
  }
  for (const p of unsold) {
    p.auctionStatus = 'available';
    p.auctionRound = state.round + 1;
  }
  state.round += 1;
  state.queuePlayerIds = unsold.map((p) => p.id);
  state.currentPlayerId = unsold[0]!.id;
  unsold[0]!.auctionStatus = 'live';
  state.currentBidLakh = unsold[0]!.basePriceLakh;
  state.highestBidderTeamId = null;
  state.highestBidderTeamCode = null;
  state.bidHistory = [];
  state.userPassedLot = false;
  state.status = 'active';
  state.aiLotStatuses = computeAiLotStatuses(db, unsold[0]!);
  appendLog(state, `Round ${state.round} opened with ${unsold.length} returning unsold players.`, 'info');
  syncAuctionCounts(state, db.players);
  saveDb(db);
  emitStore('auction');
  return state;
}

export function resetAuctionOnly(format?: AuctionFormat): AuctionState {
  const db = loadDb();
  const targetFormat = format ?? db.auction.format;
  if (targetFormat === 'ipl_2025_mega') {
    apply2025MegaRetentions(
      db.teams,
      db.players,
      db.squads,
      db.auction.retentionSelections,
      db.auction.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH,
      db.auction.settings.startingPurseLakh || MEGA_2025_BUDGET_LAKH,
    );
    db.auctionResults = [];
    const queueIds = buildQueueOrder(db.players);
    db.auction.format = 'ipl_2025_mega';
    db.auction.status = db.auction.userTeamId ? 'active' : 'idle';
    db.auction.retentionsConfirmed = Boolean(db.auction.userTeamId);
    db.auction.round = 1;
    db.auction.queuePlayerIds = queueIds;
    db.auction.currentPlayerId = queueIds[0] ?? null;
    const current = queueIds[0] ? db.players.find((p) => p.id === queueIds[0]) ?? null : null;
    if (current) {
      current.auctionStatus = 'live';
      db.auction.currentBidLakh = current.basePriceLakh;
    }
    db.auction.highestBidderTeamId = null;
    db.auction.highestBidderTeamCode = null;
    db.auction.bidHistory = [];
    db.auction.userPassedLot = false;
    db.auction.aiLotStatuses = computeAiLotStatuses(db, current);
    syncAuctionCounts(db.auction, db.players);
    appendLog(
      db.auction,
      `IPL 2025 Mega Auction reset · 4 retentions per team locked · ₹120 Cr budget · Max bid ₹20 Cr.`,
      'info',
    );
    saveDb(db);
    emitStore('auction');
    emitStore('teams');
    return db.auction;
  }
  if (targetFormat === 'ipl_2026_mini') {
    return resetTo2026MiniAuction();
  }
  resetToMegaEqualInternal(db);
  db.auction.status = db.auction.userTeamId ? 'active' : 'idle';
  const current = db.auction.currentPlayerId
    ? db.players.find((p) => p.id === db.auction.currentPlayerId) ?? null
    : null;
  if (current) {
    current.auctionStatus = 'live';
    db.auction.currentBidLakh = current.basePriceLakh;
  }
  db.auction.aiLotStatuses = computeAiLotStatuses(db, current);
  appendLog(
    db.auction,
    `Mega Auction reset. All 10 franchises start equal with ${formatCurrencyLakh(db.auction.settings.startingPurseLakh)}.`,
    'info',
  );
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return db.auction;
}

export function updateAuctionSettings(patch: Partial<AuctionSettings>): AuctionState {
  const db = loadDb();
  const state = db.auction;
  const next: AuctionSettings = {
    startingPurseLakh: Math.max(
      2000,
      Math.min(25000, Math.round(patch.startingPurseLakh ?? state.settings.startingPurseLakh)),
    ),
    maxPlayerPriceLakh: Math.max(
      500,
      Math.min(HARD_MAX_BID_LAKH, Math.round(patch.maxPlayerPriceLakh ?? state.settings.maxPlayerPriceLakh ?? HARD_MAX_BID_LAKH)),
    ),
    retentionSlotsLakh: patch.retentionSlotsLakh ?? state.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH,
    minSquadSize: Math.max(11, Math.min(20, Math.round(patch.minSquadSize ?? state.settings.minSquadSize))),
    maxSquadSize: Math.max(15, Math.min(30, Math.round(patch.maxSquadSize ?? state.settings.maxSquadSize))),
    maxOverseas: Math.max(4, Math.min(12, Math.round(patch.maxOverseas ?? state.settings.maxOverseas))),
    basePricePresets: {
      topInternational: Math.round(
        patch.basePricePresets?.topInternational ?? state.settings.basePricePresets.topInternational,
      ),
      established: Math.round(
        patch.basePricePresets?.established ?? state.settings.basePricePresets.established,
      ),
      domestic: Math.round(
        patch.basePricePresets?.domestic ?? state.settings.basePricePresets.domestic,
      ),
      young: Math.round(
        patch.basePricePresets?.young ?? state.settings.basePricePresets.young,
      ),
      uncapped: Math.round(
        patch.basePricePresets?.uncapped ?? state.settings.basePricePresets.uncapped,
      ),
    },
  };
  if (next.maxSquadSize < next.minSquadSize) next.maxSquadSize = next.minSquadSize;
  state.settings = next;
  if (state.soldCount === 0 && state.format === 'mega_equal_100cr') {
    for (const t of db.teams) {
      t.purseTotalLakh = next.startingPurseLakh;
      t.purseRemainingLakh = next.startingPurseLakh;
    }
  }
  appendLog(state, 'Auction settings updated.', 'info');
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return state;
}

export function saveTeamSquad(
  teamId: string,
  payload: {
    playingXI: string[];
    captainId: string | null;
    viceCaptainId: string | null;
    impactPlayerId: string | null;
  },
): Squad {
  const db = loadDb();
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Franchise not found.');
  const ownedIds = new Set(db.players.filter((p) => p.teamId === team.id).map((p) => p.id));

  const uniqueXI = Array.from(new Set(payload.playingXI.filter((id) => ownedIds.has(id))));
  if (uniqueXI.length > 11) {
    throw new Error('Playing XI cannot have more than 11 players.');
  }
  const overseasInXI = uniqueXI.filter(
    (pid) => db.players.find((p) => p.id === pid)?.isOverseas,
  ).length;
  if (overseasInXI > 4) {
    throw new Error('Playing XI can include at most 4 overseas players.');
  }

  const validCap =
    payload.captainId && uniqueXI.includes(payload.captainId)
      ? payload.captainId
      : uniqueXI[0] ?? null;
  const validVC =
    payload.viceCaptainId && uniqueXI.includes(payload.viceCaptainId) && payload.viceCaptainId !== validCap
      ? payload.viceCaptainId
      : uniqueXI.find((id) => id !== validCap) ?? null;
  const validImpact =
    payload.impactPlayerId &&
    ownedIds.has(payload.impactPlayerId) &&
    !uniqueXI.includes(payload.impactPlayerId)
      ? payload.impactPlayerId
      : null;

  let squad = db.squads.find((s) => s.teamId === team.id);
  if (!squad) {
    squad = {
      id: `squad-${team.code.toLowerCase()}`,
      teamId: team.id,
      teamCode: team.code,
      playerIds: Array.from(ownedIds),
      playingXI: uniqueXI,
      captainId: validCap,
      viceCaptainId: validVC,
      impactPlayerId: validImpact,
      updatedAt: new Date().toISOString(),
    };
    db.squads.push(squad);
  } else {
    squad.playerIds = Array.from(ownedIds);
    squad.playingXI = uniqueXI;
    squad.captainId = validCap;
    squad.viceCaptainId = validVC;
    squad.impactPlayerId = validImpact;
    squad.updatedAt = new Date().toISOString();
  }

  const activePlayers = db.players.filter((p) =>
    uniqueXI.length > 0 ? uniqueXI.includes(p.id) : ownedIds.has(p.id),
  );
  const strengths = computeTeamStrengths(activePlayers);
  team.battingStrength = strengths.battingStrength;
  team.bowlingStrength = strengths.bowlingStrength;

  saveDb(db);
  emitStore('teams');
  return squad;
}

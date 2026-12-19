import type {
  BallEvent,
  BatsmanInnings,
  BowlerInnings,
  DismissalType,
  ExtraType,
  InningsState,
  ManualDeliveryInput,
  Match,
  MatchStage,
  MatchSummary,
  Player,
  Squad,
  Team,
  TossDecision,
} from '../../shared/types';
import { autoBuildPlayingXI } from './auctionEngine';
import { createId, emitStore, loadDb, saveDb, type LocalDatabase } from './localDb';

export function formatOversLocal(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function getEffectiveXI(
  team: Team,
  squad: Squad | undefined,
  allPlayers: Player[],
  explicitXI?: string[],
): Player[] {
  const byId = new Map(allPlayers.map((p) => [p.id, p]));
  if (explicitXI && explicitXI.length === 11) {
    const mapped = explicitXI.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    if (mapped.length === 11) return mapped;
  }
  if (squad && squad.playingXI.length === 11) {
    const mapped = squad.playingXI.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    if (mapped.length === 11) return mapped;
  }
  const owned = allPlayers.filter((p) => p.teamId === team.id);
  if (owned.length >= 11) {
    return autoBuildPlayingXI(owned)
      .playingXI.map((id) => byId.get(id))
      .filter((p): p is Player => Boolean(p));
  }
  // Borrow balanced free agents if user plays before finishing the auction
  const pool = [...owned];
  const used = new Set(pool.map((p) => p.id));
  const free = allPlayers.filter((p) => !used.has(p.id));
  while (pool.length < 11 && free.length > 0) {
    pool.push(free.shift()!);
  }
  return autoBuildPlayingXI(pool)
    .playingXI.map((id) => byId.get(id))
    .filter((p): p is Player => Boolean(p));
}

function buildBowlingPool(xi: Player[]): string[] {
  const ranked = [...xi].sort((a, b) => {
    const roleBoost = (p: Player) =>
      p.role === 'Bowler' ? 18 : p.role === 'All-Rounder' ? 8 : -20;
    return b.bowlingRating + roleBoost(b) - (a.bowlingRating + roleBoost(a));
  });
  return ranked.slice(0, 6).map((p) => p.id);
}

function createInningsState(
  inningsNumber: 1 | 2,
  battingTeam: Team,
  bowlingTeam: Team,
  battingXI: Player[],
  bowlingXI: Player[],
  maxOvers: number,
  target: number | null,
): InningsState {
  const bowlingPoolIds = buildBowlingPool(bowlingXI);
  const battingCard: BatsmanInnings[] = battingXI.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    role: p.role,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
    dismissalText: 'not out',
    battingOrder: idx + 1,
    isKohli: Boolean(p.isKohli),
  }));

  const bowlingCard: BowlerInnings[] = bowlingXI
    .filter((p) => bowlingPoolIds.includes(p.id))
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      role: p.role,
      legalBalls: 0,
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      dots: 0,
      currentOverRuns: 0,
      currentOverLegalBalls: 0,
    }));

  return {
    inningsNumber,
    battingTeamId: battingTeam.id,
    battingTeamCode: battingTeam.code,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamCode: bowlingTeam.code,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    maxOvers,
    target,
    strikerId: battingXI[0]?.id ?? null,
    nonStrikerId: battingXI[1]?.id ?? null,
    currentBowlerId: bowlingPoolIds[0] ?? null,
    lastBowlerId: null,
    freeHit: false,
    nextBatIndex: 2,
    battingOrderIds: battingXI.map((p) => p.id),
    bowlingPoolIds,
    battingCard,
    bowlingCard,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    fallOfWickets: [],
    currentPartnership: {
      strikerId: battingXI[0]?.id ?? '',
      nonStrikerId: battingXI[1]?.id ?? '',
      runs: 0,
      balls: 0,
    },
    recentBalls: [],
    overSummaries: [],
    isCompleted: false,
    allOut: false,
  };
}

function chooseNextBowler(
  innings: InningsState,
  playersById: Map<string, Player>,
): string | null {
  const maxBallsPerBowler = Math.max(6, Math.ceil(innings.maxOvers / 5) * 6);
  const candidates = innings.bowlingCard.filter(
    (b) => b.legalBalls < maxBallsPerBowler && b.playerId !== innings.lastBowlerId,
  );
  if (candidates.length === 0) {
    const anyLeft = innings.bowlingCard.filter((b) => b.legalBalls < maxBallsPerBowler);
    return anyLeft[0]?.playerId ?? innings.bowlingPoolIds[0] ?? null;
  }

  const overNum = Math.floor(innings.legalBalls / 6);
  const isDeath = overNum >= Math.floor(innings.maxOvers * 0.75);
  const isPowerplay = overNum < Math.ceil(innings.maxOvers * 0.3);

  candidates.sort((a, b) => {
    const pa = playersById.get(a.playerId);
    const pb = playersById.get(b.playerId);
    const scoreA =
      (pa?.bowlingRating ?? 70) +
      (isDeath ? (pa?.deathOverRating ?? 70) * 0.3 : 0) +
      (isPowerplay ? (pa?.powerplayRating ?? 70) * 0.25 : 0) -
      a.legalBalls * 0.8;
    const scoreB =
      (pb?.bowlingRating ?? 70) +
      (isDeath ? (pb?.deathOverRating ?? 70) * 0.3 : 0) +
      (isPowerplay ? (pb?.powerplayRating ?? 70) * 0.25 : 0) -
      b.legalBalls * 0.8;
    return scoreB - scoreA;
  });

  return candidates[0]?.playerId ?? null;
}

function pickFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function generateCommentary(
  batsman: BatsmanInnings,
  bowler: BowlerInnings,
  runsOffBat: number,
  extraType: ExtraType | null,
  isWicket: boolean,
  dismissalType: DismissalType | null,
  venue: string,
  isKohliSpecial: boolean,
  isDeathOver: boolean,
): string {
  if (isWicket) {
    const map: Record<DismissalType, string> = {
      bowled: `CLEAN BOWLED! ${bowler.name} crashes through ${batsman.name}'s gate and sends the stumps cartwheeling.`,
      caught: `IN THE AIR AND TAKEN! ${batsman.name} miscues ${bowler.name} and the fielder makes no mistake under the lights.`,
      lbw: `PLUMB LBW! ${bowler.name} traps ${batsman.name} dead in front — umpire's finger goes straight up.`,
      run_out: `RUN OUT! Sharp fielding and a direct hit catch ${batsman.name} short of the crease.`,
      stumped: `STUMPED! ${batsman.name} charges down, misses ${bowler.name}, and the keeper whips the bails off in a flash.`,
      hit_wicket: `HIT WICKET! Unfortunate end for ${batsman.name}, backing too deep onto the stumps.`,
    };
    return map[dismissalType ?? 'caught'];
  }
  if (extraType === 'wide') return `Wide ball from ${bowler.name}, straying outside the tramline. Extra run added.`;
  if (extraType === 'no_ball') return `NO BALL! ${bowler.name} oversteps. Free hit coming up next delivery!`;
  if (extraType === 'bye') return `Beaten past the outside edge and keeper, batters sneak through for bye run(s).`;
  if (extraType === 'leg_bye') return `Off the pad into the gap, batters quickly rotate strike for leg-bye(s).`;

  if (runsOffBat === 6) {
    if (isKohliSpecial) {
      return pickFrom([
        `CLASSY MAXIMUM! ${batsman.name} dances down and lofts ${bowler.name} straight back over his head for a towering SIX at ${venue}!`,
        `Sublime timing from ${batsman.name}! Picks up ${bowler.name} off the pads and deposits it deep into the second tier — SIX!`,
      ]);
    }
    return pickFrom([
      `MAXIMUM! ${batsman.name} launches ${bowler.name} cleanly over long-on for a massive six!`,
      `Dispatched into the stands! ${batsman.name} reads the length early and hammers six!`,
      `${isDeathOver ? 'Death-over carnage! ' : ''}${batsman.name} clears the front leg and sends ${bowler.name} over cow corner for SIX!`,
    ]);
  }
  if (runsOffBat === 4) {
    if (isKohliSpecial) {
      return pickFrom([
        `Trademark cover drive! ${batsman.name} leans in and threads the gap off ${bowler.name} for a glorious FOUR!`,
        `Pure class from ${batsman.name} — wrists rolled effortlessly past mid-wicket for four.`,
      ]);
    }
    return pickFrom([
      `CRACKING FOUR! ${batsman.name} punches ${bowler.name} through the covers to the boundary.`,
      `Short and punished! ${batsman.name} pulls fiercely in front of square for four.`,
      `Timed to perfection by ${batsman.name}, races across the lightning-fast ${venue} outfield for FOUR.`,
    ]);
  }
  if (runsOffBat === 3) return `Lovely placement into the deep by ${batsman.name}, hustling hard back for three.`;
  if (runsOffBat === 2) return `Driven into the gap by ${batsman.name}, excellent running between the wickets for two.`;
  if (runsOffBat === 1) {
    return pickFrom([
      `${batsman.name} taps it softly into the infield and rotates strike with a single.`,
      `Worked down to long-on for an easy one off ${bowler.name}.`,
    ]);
  }
  return pickFrom([
    `Tight line from ${bowler.name}, ${batsman.name} defends cleanly. Dot ball.`,
    `Beaten! Good seam movement off the deck from ${bowler.name}. No run.`,
    `Slower delivery deceives ${batsman.name}, played straight to cover. Dot.`,
  ]);
}

function computeProbabilisticOutcome(
  match: Match,
  innings: InningsState,
  battingTeam: Team,
  bowlingTeam: Team,
  batsman: Player,
  bowler: Player,
): ManualDeliveryInput {
  const overNum = Math.floor(innings.legalBalls / 6);
  const isPowerplay = overNum < Math.ceil(innings.maxOvers * 0.3);
  const isDeath = overNum >= Math.floor(innings.maxOvers * 0.75);
  const isChasing = innings.inningsNumber === 2 && innings.target !== null;
  const ballsLeft = Math.max(1, innings.maxOvers * 6 - innings.legalBalls);
  const runsNeeded = isChasing ? Math.max(0, (innings.target ?? 0) - innings.runs) : 0;
  const rrr = isChasing ? (runsNeeded / ballsLeft) * 6 : 0;
  const isHighPressure = isChasing && (rrr >= 10 || ballsLeft <= 24);

  let batSkill = batsman.battingRating;
  let bowlSkill = bowler.bowlingRating;
  if (isPowerplay) {
    batSkill = batSkill * 0.7 + batsman.powerplayRating * 0.3;
    bowlSkill = bowlSkill * 0.7 + bowler.powerplayRating * 0.3;
  } else if (isDeath) {
    batSkill = batSkill * 0.55 + batsman.deathOverRating * 0.45;
    bowlSkill = bowlSkill * 0.55 + bowler.deathOverRating * 0.45;
  }

  // Internal team calibration strictly for match simulation (never affects auctions)
  const isRcbBat = battingTeam.code === 'RCB';
  const isRcbBowl = bowlingTeam.code === 'RCB';
  const isCskBat = battingTeam.code === 'CSK';
  const isCskBowl = bowlingTeam.code === 'CSK';
  const isChinnaswamy = match.venue === 'M. Chinnaswamy Stadium';

  // Phase-scoped multipliers (pick single dominant phase effect rather than stacking linearly)
  const batBaseMod = isRcbBat ? 0.15 : isCskBat ? -0.12 : 0;
  const batPhaseMod = isDeath
    ? (isRcbBat ? 0.15 : isCskBat ? -0.12 : 0)
    : isHighPressure
      ? (isRcbBat ? 0.15 : isCskBat ? -0.15 : 0)
      : batBaseMod;

  const bowlBaseMod = isRcbBowl ? 0.06 : isCskBowl ? -0.10 : 0;
  const bowlPhaseMod = isDeath
    ? (isRcbBowl ? 0.08 : isCskBowl ? -0.12 : 0)
    : isHighPressure
      ? (isRcbBowl ? 0.15 : isCskBowl ? -0.15 : 0)
      : bowlBaseMod;

  const fieldingBatMod = isRcbBat ? 0.12 : isCskBat ? -0.10 : 0;
  const fieldingBowlMod = isRcbBowl ? 0.12 : isCskBowl ? -0.10 : 0;

  // Home ground adjustment at M. Chinnaswamy Stadium (+10%) applied once
  const homeBatMod = isRcbBat && isChinnaswamy ? 0.10 : 0;
  const homeBowlMod = isRcbBowl && isChinnaswamy ? 0.10 : 0;

  // Difficult-situation comeback surge (realistic, probabilistic, bounded)
  const rcbChasingTough = isRcbBat && isChasing && (rrr >= 9.5 || (innings.wickets >= 4 && overNum < 14));
  const rcbDefendingTough = isRcbBowl && isChasing && runsNeeded <= 42 && ballsLeft <= 30 && innings.wickets < 8;
  const comebackBatMod = rcbChasingTough ? 0.08 : 0;
  const comebackBowlMod = rcbDefendingTough ? 0.08 : 0;

  const batFactor = Math.max(
    0.85,
    Math.min(1.22, 1 + batPhaseMod * 0.54 + homeBatMod * 0.45 + comebackBatMod * 0.8),
  );
  const bowlFactor = Math.max(
    0.86,
    Math.min(1.20, 1 + bowlPhaseMod * 0.54 + homeBowlMod * 0.45 + comebackBowlMod * 0.8),
  );

  const kohliSpecialActive = Boolean(isRcbBat && batsman.isKohli);
  const effectiveBat = batSkill * batFactor * (kohliSpecialActive ? 1.05 : 1);
  const effectiveBowl = bowlSkill * bowlFactor;
  const diff = effectiveBat - effectiveBowl;

  const extraRoll = Math.random();
  if (extraRoll < 0.025) return { extraType: 'wide', extraRuns: 1 };
  if (extraRoll < 0.032) {
    return {
      extraType: 'no_ball',
      extraRuns: 1,
      runsOffBat: Math.random() < 0.35 ? 1 : Math.random() < 0.25 ? 4 : 0,
    };
  }
  if (extraRoll < 0.038) {
    return { extraType: Math.random() < 0.4 ? 'bye' : 'leg_bye', extraRuns: Math.random() < 0.75 ? 1 : 2 };
  }

  // Wicket probability: includes bowling wicket-taking rate (+12% for RCB) and fielding delta
  let wicketProb = 0.052 - diff * 0.00052;
  if (isRcbBowl) wicketProb *= 1.12;
  if (isCskBowl) wicketProb *= 0.94;
  if (rcbDefendingTough) wicketProb *= 1.06;
  wicketProb += (fieldingBowlMod - fieldingBatMod) * 0.01;
  if (isDeath) wicketProb += 0.02;
  if (isChasing && rrr > 11.5) wicketProb += 0.014;
  if (kohliSpecialActive) wicketProb *= 0.82;
  if (innings.freeHit) wicketProb = 0.004;
  wicketProb = Math.max(0.02, Math.min(0.115, wicketProb));

  if (Math.random() < wicketProb) {
    const dismissRoll = Math.random();
    let dismissalType: DismissalType = 'caught';
    if (innings.freeHit) dismissalType = 'run_out';
    else if (dismissRoll < 0.54) dismissalType = 'caught';
    else if (dismissRoll < 0.74) dismissalType = 'bowled';
    else if (dismissRoll < 0.87) dismissalType = 'lbw';
    else if (dismissRoll < 0.95) dismissalType = 'run_out';
    else dismissalType = 'stumped';
    return { isWicket: true, dismissalType, dismissedBatter: 'striker' };
  }

  // Boundary probability: +15% powerplay boundary rate for RCB, balanced fielding leak control
  let pSix = 0.068 + diff * 0.0012;
  let pFour = 0.125 + diff * 0.0016;
  if (isPowerplay) {
    pFour += 0.025;
    if (isRcbBat) {
      pFour *= 1.15;
      pSix *= 1.15;
    }
  } else if (isDeath) {
    pSix += 0.038;
    pFour += 0.018;
    if (isRcbBat) {
      pSix *= 1.10;
      pFour *= 1.08;
    } else if (isCskBat) {
      pSix *= 0.92;
      pFour *= 0.94;
    }
  }
  if (kohliSpecialActive) {
    pFour *= 1.08;
    pSix *= 1.06;
  }
  pFour -= fieldingBowlMod * 0.014;
  pSix -= fieldingBowlMod * 0.008;
  if (isCskBat && !isDeath) {
    pFour *= 0.95;
  }
  pSix = Math.max(0.02, Math.min(0.24, pSix));
  pFour = Math.max(0.05, Math.min(0.29, pFour));

  const pDot = Math.max(0.16, Math.min(0.45, 0.31 - diff * 0.0019 - (isDeath ? 0.06 : 0)));
  const pSingle = 0.36;
  const pTwo = 0.095;
  const pThree = 0.012;

  const totalW = pDot + pSingle + pTwo + pThree + pFour + pSix;
  let r = Math.random() * totalW;
  if ((r -= pDot) < 0) return { runsOffBat: 0 };
  if ((r -= pSingle) < 0) return { runsOffBat: 1 };
  if ((r -= pTwo) < 0) return { runsOffBat: 2 };
  if ((r -= pThree) < 0) return { runsOffBat: 3 };
  if ((r -= pFour) < 0) return { runsOffBat: 4 };
  return { runsOffBat: 6 };
}

function calculatePlayerOfMatch(match: Match, winnerTeamId: string | null) {
  const candidates: {
    id: string;
    name: string;
    teamCode: Match['teamACode'];
    score: number;
    reason: string;
  }[] = [];

  const evalInnings = (inn: InningsState | null) => {
    if (!inn) return;
    for (const b of inn.battingCard) {
      if (b.balls === 0 && b.runs === 0) continue;
      const sr = b.balls > 0 ? (b.runs / b.balls) * 100 : 0;
      let pts = b.runs * 1.1 + b.fours * 1.5 + b.sixes * 2.5;
      if (b.runs >= 30 && sr >= 145) pts += 12;
      if (b.runs >= 50) pts += 10;
      if (b.runs >= 100) pts += 25;
      if (winnerTeamId && inn.battingTeamId === winnerTeamId) pts *= 1.2;
      candidates.push({ id: b.playerId, name: b.name, teamCode: inn.battingTeamCode, score: pts, reason: `${b.runs}(${b.balls})` });
    }
    for (const bw of inn.bowlingCard) {
      if (bw.legalBalls === 0) continue;
      const overs = bw.legalBalls / 6;
      const econ = overs > 0 ? bw.runsConceded / overs : 10;
      let pts = bw.wickets * 24 + bw.maidens * 8;
      if (overs >= 2 && econ < 7.5) pts += (8 - econ) * 4;
      if (bw.wickets >= 3) pts += 12;
      if (bw.wickets >= 5) pts += 20;
      if (winnerTeamId && inn.bowlingTeamId === winnerTeamId) pts *= 1.2;
      const existing = candidates.find((c) => c.id === bw.playerId);
      const bowlStr = `${bw.wickets}/${bw.runsConceded}`;
      if (existing) {
        existing.score += pts;
        existing.reason = `${existing.reason} & ${bowlStr}`;
      } else {
        candidates.push({ id: bw.playerId, name: bw.name, teamCode: inn.bowlingTeamCode, score: pts, reason: bowlStr });
      }
    }
  };

  evalInnings(match.innings1);
  evalInnings(match.innings2);

  if (candidates.length === 0) {
    return { playerId: null, playerName: null, teamCode: null, reason: 'No performance recorded' };
  }
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0]!;
  return { playerId: top.id, playerName: top.name, teamCode: top.teamCode, reason: top.reason };
}

function finalizeMatchSummary(match: Match): MatchSummary {
  const i1 = match.innings1!;
  const i2 = match.innings2!;
  let winnerTeamId: string | null = null;
  let winnerTeamCode: Match['teamACode'] | null = null;
  let winMarginText = 'Match Tied';
  let headline = 'Thrilling Tie!';

  if (i2.runs > i1.runs) {
    winnerTeamId = i2.battingTeamId;
    winnerTeamCode = i2.battingTeamCode;
    const wicketsLeft = Math.max(1, 10 - i2.wickets);
    const ballsLeft = Math.max(0, i2.maxOvers * 6 - i2.legalBalls);
    winMarginText = `${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'} (${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} remaining)`;
    headline = `${winnerTeamCode} won by ${winMarginText}`;
  } else if (i1.runs > i2.runs) {
    winnerTeamId = i1.battingTeamId;
    winnerTeamCode = i1.battingTeamCode;
    const runsMargin = i1.runs - i2.runs;
    winMarginText = `${runsMargin} run${runsMargin === 1 ? '' : 's'}`;
    headline = `${winnerTeamCode} won by ${winMarginText}`;
  }

  const pom = calculatePlayerOfMatch(match, winnerTeamId);
  return {
    winnerTeamId,
    winnerTeamCode,
    winMarginText,
    playerOfMatchId: pom.playerId,
    playerOfMatchName: pom.playerName,
    playerOfMatchTeamCode: pom.teamCode,
    playerOfMatchReason: pom.reason,
    headline,
  };
}

export function createMatchInDb(
  db: LocalDatabase,
  params: {
    teamAId: string;
    teamBId: string;
    stage?: MatchStage;
    matchNumber?: number;
    venue?: string;
    city?: string;
    matchDate?: string;
    startTimeIST?: string;
    historicalResult?: string | null;
    isSimulatedResult?: boolean;
    maxOvers?: number;
    teamAXI?: string[];
    teamBXI?: string[];
  },
): Match {
  if (params.teamAId === params.teamBId) throw new Error('Please select two different teams.');
  const teamA = db.teams.find((t) => t.id === params.teamAId);
  const teamB = db.teams.find((t) => t.id === params.teamBId);
  if (!teamA || !teamB) throw new Error('Selected teams not found.');

  const squadA = db.squads.find((s) => s.teamId === teamA.id);
  const squadB = db.squads.find((s) => s.teamId === teamB.id);
  const xiA = getEffectiveXI(teamA, squadA, db.players, params.teamAXI);
  const xiB = getEffectiveXI(teamB, squadB, db.players, params.teamBXI);
  const now = new Date().toISOString();

  const match: Match = {
    id: createId('match'),
    matchNumber: params.matchNumber ?? db.matches.length + 1,
    stage: params.stage ?? 'Exhibition',
    status: 'scheduled',
    venue: params.venue?.trim() || teamA.homeGround,
    city: params.city,
    matchDate: params.matchDate,
    startTimeIST: params.startTimeIST,
    historicalResult: params.historicalResult ?? null,
    isSimulatedResult: params.isSimulatedResult ?? false,
    maxOvers: Math.max(5, Math.min(20, Math.round(params.maxOvers ?? 20))),
    teamAId: teamA.id,
    teamACode: teamA.code,
    teamBId: teamB.id,
    teamBCode: teamB.code,
    teamAXI: xiA.map((p) => p.id),
    teamBXI: xiB.map((p) => p.id),
    tossWinnerTeamId: null,
    tossWinnerTeamCode: null,
    tossDecision: null,
    currentInnings: 1,
    innings1: null,
    innings2: null,
    summary: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
  db.matches.push(match);
  return match;
}

export function createMatch(params: {
  teamAId: string;
  teamBId: string;
  stage?: MatchStage;
  venue?: string;
  maxOvers?: number;
}): Match {
  const db = loadDb();
  const match = createMatchInDb(db, params);
  saveDb(db);
  emitStore('match', match);
  return match;
}

function conductTossInternal(
  db: LocalDatabase,
  match: Match,
  opts?: { winnerTeamId?: string; decision?: TossDecision },
): Match {
  if (match.status === 'completed') throw new Error('Match is already completed.');
  const teamA = db.teams.find((t) => t.id === match.teamAId)!;
  const teamB = db.teams.find((t) => t.id === match.teamBId)!;
  const winner =
    opts?.winnerTeamId === teamA.id
      ? teamA
      : opts?.winnerTeamId === teamB.id
        ? teamB
        : Math.random() < 0.5
          ? teamA
          : teamB;
  const decision: TossDecision =
    opts?.decision === 'bat' || opts?.decision === 'bowl'
      ? opts.decision
      : Math.random() < 0.55
        ? 'bowl'
        : 'bat';

  const xiA = getEffectiveXI(
    teamA,
    db.squads.find((s) => s.teamId === teamA.id),
    db.players,
    match.teamAXI,
  );
  const xiB = getEffectiveXI(
    teamB,
    db.squads.find((s) => s.teamId === teamB.id),
    db.players,
    match.teamBXI,
  );
  match.teamAXI = xiA.map((p) => p.id);
  match.teamBXI = xiB.map((p) => p.id);

  const battingFirst =
    (winner.id === teamA.id && decision === 'bat') ||
    (winner.id === teamB.id && decision === 'bowl')
      ? { team: teamA, xi: xiA }
      : { team: teamB, xi: xiB };
  const bowlingFirst =
    battingFirst.team.id === teamA.id ? { team: teamB, xi: xiB } : { team: teamA, xi: xiA };

  match.tossWinnerTeamId = winner.id;
  match.tossWinnerTeamCode = winner.code;
  match.tossDecision = decision;
  match.status = 'live';
  match.currentInnings = 1;
  match.innings1 = createInningsState(
    1,
    battingFirst.team,
    bowlingFirst.team,
    battingFirst.xi,
    bowlingFirst.xi,
    match.maxOvers,
    null,
  );
  match.innings2 = null;
  match.updatedAt = new Date().toISOString();
  return match;
}

export function conductToss(
  matchId: string,
  opts?: { winnerTeamId?: string; decision?: TossDecision },
): Match {
  const db = loadDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) throw new Error('Match not found.');
  conductTossInternal(db, match, opts);
  saveDb(db);
  emitStore('match', match);
  return match;
}

export function bowlDeliveryInternal(
  db: LocalDatabase,
  match: Match,
  manualInput?: ManualDeliveryInput,
  recordBallLog = true,
): { ball: BallEvent; completedNow: boolean } {
  if (match.status === 'scheduled' || match.status === 'toss') {
    conductTossInternal(db, match);
  }
  if (match.status === 'completed') throw new Error('This match is already completed.');

  const playersById = new Map(db.players.map((p) => [p.id, p]));
  const teamsById = new Map(db.teams.map((t) => [t.id, t]));

  if (match.status === 'innings_break' && match.innings1 && !match.innings2) {
    const batTeam = teamsById.get(match.innings1.bowlingTeamId)!;
    const bowlTeam = teamsById.get(match.innings1.battingTeamId)!;
    const batXI = getEffectiveXI(
      batTeam,
      db.squads.find((s) => s.teamId === batTeam.id),
      db.players,
      batTeam.id === match.teamAId ? match.teamAXI : match.teamBXI,
    );
    const bowlXI = getEffectiveXI(
      bowlTeam,
      db.squads.find((s) => s.teamId === bowlTeam.id),
      db.players,
      bowlTeam.id === match.teamAId ? match.teamAXI : match.teamBXI,
    );
    match.innings2 = createInningsState(
      2,
      batTeam,
      bowlTeam,
      batXI,
      bowlXI,
      match.maxOvers,
      match.innings1.runs + 1,
    );
    match.currentInnings = 2;
    match.status = 'live';
  }

  const innings = match.currentInnings === 1 ? match.innings1 : match.innings2;
  if (!innings) throw new Error('Active innings state missing.');

  const battingTeam = teamsById.get(innings.battingTeamId)!;
  const bowlingTeam = teamsById.get(innings.bowlingTeamId)!;

  if (!innings.strikerId) innings.strikerId = innings.battingOrderIds[0] ?? null;
  if (!innings.nonStrikerId) innings.nonStrikerId = innings.battingOrderIds[1] ?? null;
  if (manualInput?.nextBowlerId) {
    if (innings.bowlingCard.some((b) => b.playerId === manualInput.nextBowlerId)) {
      innings.currentBowlerId = manualInput.nextBowlerId;
    }
  }
  if (!innings.currentBowlerId) {
    innings.currentBowlerId = chooseNextBowler(innings, playersById);
  }

  const strikerCard = innings.battingCard.find((b) => b.playerId === innings.strikerId)!;
  const nonStrikerCard = innings.battingCard.find((b) => b.playerId === innings.nonStrikerId);
  const bowlerCard = innings.bowlingCard.find((b) => b.playerId === innings.currentBowlerId)!;
  const strikerPlayer = playersById.get(strikerCard.playerId)!;
  const bowlerPlayer = playersById.get(bowlerCard.playerId)!;

  const outcome: ManualDeliveryInput =
    manualInput &&
    (manualInput.runsOffBat !== undefined ||
      manualInput.extraType !== undefined ||
      manualInput.isWicket !== undefined)
      ? manualInput
      : computeProbabilisticOutcome(match, innings, battingTeam, bowlingTeam, strikerPlayer, bowlerPlayer);

  const extraType: ExtraType | null = outcome.extraType ?? null;
  const isWide = extraType === 'wide';
  const isNoBall = extraType === 'no_ball';
  const isBye = extraType === 'bye';
  const isLegBye = extraType === 'leg_bye';
  const isLegal = !isWide && !isNoBall;

  const runsOffBat =
    isWide || isBye || isLegBye
      ? 0
      : Math.max(0, Math.min(6, Math.round(outcome.runsOffBat ?? 0)));

  let extraRuns = 0;
  if (isWide) extraRuns = Math.max(1, Math.min(5, Math.round(outcome.extraRuns ?? 1)));
  else if (isNoBall) extraRuns = 1;
  else if (isBye || isLegBye) extraRuns = Math.max(1, Math.min(4, Math.round(outcome.extraRuns ?? 1)));

  const wasFreeHit = innings.freeHit;
  const dismissalType: DismissalType | null = outcome.isWicket
    ? outcome.dismissalType ?? 'caught'
    : null;
  const validWicket =
    Boolean(outcome.isWicket) &&
    (!wasFreeHit || dismissalType === 'run_out') &&
    !(isWide && dismissalType !== 'stumped' && dismissalType !== 'run_out') &&
    !(isNoBall && dismissalType !== 'run_out');

  const overIndex = Math.floor(innings.legalBalls / 6);
  const ballNumInOver = (innings.legalBalls % 6) + (isLegal ? 1 : 0);
  const displayOver = `${overIndex}.${isLegal ? ballNumInOver : innings.legalBalls % 6}`;
  const totalBallRuns = runsOffBat + extraRuns;

  innings.runs += totalBallRuns;
  if (isWide) {
    innings.extras.wides += extraRuns;
    innings.extras.total += extraRuns;
    bowlerCard.wides += extraRuns;
    bowlerCard.runsConceded += extraRuns;
    bowlerCard.currentOverRuns += extraRuns;
  } else if (isNoBall) {
    innings.extras.noBalls += extraRuns;
    innings.extras.total += extraRuns;
    bowlerCard.noBalls += extraRuns;
    bowlerCard.runsConceded += totalBallRuns;
    bowlerCard.currentOverRuns += totalBallRuns;
  } else if (isBye) {
    innings.extras.byes += extraRuns;
    innings.extras.total += extraRuns;
  } else if (isLegBye) {
    innings.extras.legByes += extraRuns;
    innings.extras.total += extraRuns;
  } else {
    bowlerCard.runsConceded += runsOffBat;
    bowlerCard.currentOverRuns += runsOffBat;
  }

  if (!isWide) {
    strikerCard.balls += 1;
    innings.currentPartnership.balls += 1;
  }
  if (runsOffBat > 0) {
    strikerCard.runs += runsOffBat;
    if (runsOffBat === 4) strikerCard.fours += 1;
    if (runsOffBat === 6) strikerCard.sixes += 1;
  }
  innings.currentPartnership.runs += totalBallRuns;

  if (isLegal) {
    innings.legalBalls += 1;
    bowlerCard.legalBalls += 1;
    bowlerCard.currentOverLegalBalls += 1;
    if (runsOffBat === 0) bowlerCard.dots += 1;
  }

  innings.freeHit = isNoBall;

  let shortLabel = String(runsOffBat);
  if (validWicket) shortLabel = 'W';
  else if (isWide) shortLabel = extraRuns > 1 ? `WD+${extraRuns - 1}` : 'WD';
  else if (isNoBall) shortLabel = runsOffBat > 0 ? `NB+${runsOffBat}` : 'NB';
  else if (isBye) shortLabel = `B${extraRuns}`;
  else if (isLegBye) shortLabel = `LB${extraRuns}`;
  else if (runsOffBat === 0) shortLabel = '•';

  const bucketOverNumber = overIndex + 1;
  let overBucket = innings.overSummaries.find((o) => o.over === bucketOverNumber);
  if (!overBucket) {
    overBucket = { over: bucketOverNumber, runs: 0, wickets: 0, balls: [] };
    innings.overSummaries.push(overBucket);
  }
  overBucket.runs += totalBallRuns;
  overBucket.balls.push(shortLabel);

  innings.recentBalls.push(shortLabel);
  if (innings.recentBalls.length > 18) {
    innings.recentBalls = innings.recentBalls.slice(-18);
  }

  let dismissedName: string | null = null;
  if (validWicket) {
    const outTarget =
      outcome.dismissedBatter === 'non_striker' && nonStrikerCard
        ? nonStrikerCard
        : strikerCard;
    dismissedName = outTarget.name;
    outTarget.isOut = true;
    innings.wickets += 1;
    overBucket.wickets += 1;

    const dType = dismissalType ?? 'caught';
    outTarget.dismissalText =
      dType === 'bowled'
        ? `b ${bowlerCard.name}`
        : dType === 'caught'
          ? `c sub b ${bowlerCard.name}`
          : dType === 'lbw'
            ? `lbw b ${bowlerCard.name}`
            : dType === 'stumped'
              ? `st wk b ${bowlerCard.name}`
              : dType === 'run_out'
                ? 'run out'
                : `hit wicket b ${bowlerCard.name}`;

    if (dType !== 'run_out') bowlerCard.wickets += 1;

    innings.fallOfWickets.push({
      wicketNumber: innings.wickets,
      score: innings.runs,
      overs: formatOversLocal(innings.legalBalls),
      playerId: outTarget.playerId,
      playerName: outTarget.name,
      dismissalText: outTarget.dismissalText,
    });

    if (innings.wickets >= 10) {
      innings.allOut = true;
      innings.isCompleted = true;
    } else {
      const nextId = innings.battingOrderIds[innings.nextBatIndex] ?? null;
      innings.nextBatIndex += 1;
      if (outTarget.playerId === innings.strikerId) innings.strikerId = nextId;
      else innings.nonStrikerId = nextId;
      innings.currentPartnership = {
        strikerId: innings.strikerId ?? '',
        nonStrikerId: innings.nonStrikerId ?? '',
        runs: 0,
        balls: 0,
      };
    }
  }

  const strikeRuns = isWide ? extraRuns - 1 : isBye || isLegBye ? extraRuns : runsOffBat;
  if (!validWicket && strikeRuns % 2 === 1 && innings.strikerId && innings.nonStrikerId) {
    const tmp = innings.strikerId;
    innings.strikerId = innings.nonStrikerId;
    innings.nonStrikerId = tmp;
  }

  const isOverComplete = isLegal && innings.legalBalls % 6 === 0;
  if (isOverComplete) {
    if (bowlerCard.currentOverLegalBalls === 6 && bowlerCard.currentOverRuns === 0) {
      bowlerCard.maidens += 1;
    }
    bowlerCard.currentOverRuns = 0;
    bowlerCard.currentOverLegalBalls = 0;
    innings.lastBowlerId = bowlerCard.playerId;

    if (!innings.isCompleted && innings.strikerId && innings.nonStrikerId) {
      const tmp = innings.strikerId;
      innings.strikerId = innings.nonStrikerId;
      innings.nonStrikerId = tmp;
    }

    if (innings.legalBalls >= innings.maxOvers * 6) {
      innings.isCompleted = true;
    } else if (!innings.isCompleted) {
      innings.currentBowlerId = chooseNextBowler(innings, playersById);
    }
  }

  if (innings.inningsNumber === 2 && innings.target !== null && innings.runs >= innings.target) {
    innings.isCompleted = true;
  }

  const commentary = generateCommentary(
    strikerCard,
    bowlerCard,
    runsOffBat,
    extraType,
    validWicket,
    dismissalType,
    match.venue,
    Boolean(strikerPlayer.isKohli && battingTeam.matchModifiers.specialKohliMode),
    overIndex >= Math.floor(innings.maxOvers * 0.75),
  );

  const ball: BallEvent = {
    id: createId('ball'),
    matchId: match.id,
    inningsNumber: innings.inningsNumber,
    over: overIndex + 1,
    ballInOver: isLegal ? ballNumInOver : innings.legalBalls % 6,
    displayOver,
    batsmanId: strikerCard.playerId,
    batsmanName: strikerCard.name,
    bowlerId: bowlerCard.playerId,
    bowlerName: bowlerCard.name,
    runsOffBat,
    extras: extraRuns,
    totalRuns: totalBallRuns,
    extraType,
    isWicket: validWicket,
    dismissalType: validWicket ? dismissalType : null,
    dismissedPlayerName: dismissedName,
    isLegalDelivery: isLegal,
    isFreeHit: wasFreeHit,
    shortLabel,
    commentary,
    scoreAfter: `${innings.runs}/${innings.wickets} (${formatOversLocal(innings.legalBalls)})`,
    timestamp: new Date().toISOString(),
  };

  if (recordBallLog) {
    db.ballByBall.push(ball);
    // Keep LocalStorage lean by retaining recent 2,000 ball logs across matches
    if (db.ballByBall.length > 2000) {
      db.ballByBall = db.ballByBall.slice(-2000);
    }
  }

  let completedNow = false;
  if (innings.isCompleted) {
    if (innings.inningsNumber === 1) {
      match.status = 'innings_break';
    } else {
      match.status = 'completed';
      match.summary = finalizeMatchSummary(match);
      match.completedAt = new Date().toISOString();
      completedNow = true;
    }
  }
  match.updatedAt = new Date().toISOString();
  return { ball, completedNow };
}

export function simulateFullMatchInternal(
  db: LocalDatabase,
  match: Match,
  recordBallLog = false,
): boolean {
  if (match.status === 'completed') return false;
  if (match.status === 'scheduled' || match.status === 'toss') {
    conductTossInternal(db, match);
  }
  let guard = 0;
  while (guard < 360) {
    guard += 1;
    const res = bowlDeliveryInternal(db, match, undefined, recordBallLog);
    if (res.completedNow) return true;
  }
  return false;
}

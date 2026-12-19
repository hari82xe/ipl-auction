import type {
  MatchMode,
  Player,
  PlayerCategory,
  PlayerRole,
  TeamDetailsView,
} from '../../shared/types';
import {
  syncAuctionCounts,
} from './auctionEngine';
import {
  createId,
  emitStore,
  loadDb,
  saveDb,
} from './localDb';
import { getLeaderboards } from './tournamentEngine';

export function getBootstrapData() {
  const db = loadDb();
  const recentResults = [...db.auctionResults]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 12);

  return {
    teams: db.teams,
    playerCount: db.players.length,
    auction: db.auction,
    recentResults,
    matches: [...db.matches].sort((a, b) => a.matchNumber - b.matchNumber),
    tournament: db.tournament,
    pointsTable: db.pointsTable,
    leaderboards: getLeaderboards(),
  };
}

export function getTeamsDetailed(): TeamDetailsView[] {
  const db = loadDb();
  return db.teams.map((t) => buildTeamDetail(db, t.id)!);
}

export function buildTeamDetail(
  db = loadDb(),
  teamId: string,
): TeamDetailsView | null {
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const teamPlayers = db.players.filter((p) => p.teamId === team.id);
  const squad = db.squads.find((s) => s.teamId === team.id) ?? {
    id: `squad-${team.code.toLowerCase()}`,
    teamId: team.id,
    teamCode: team.code,
    playerIds: teamPlayers.map((p) => p.id),
    playingXI: [],
    captainId: null,
    viceCaptainId: null,
    impactPlayerId: null,
    updatedAt: new Date().toISOString(),
  };
  return {
    ...team,
    squad,
    players: teamPlayers,
    counts: {
      total: teamPlayers.length,
      batsmen: teamPlayers.filter((p) => p.role === 'Batsman').length,
      bowlers: teamPlayers.filter((p) => p.role === 'Bowler').length,
      allRounders: teamPlayers.filter((p) => p.role === 'All-Rounder').length,
      wicketkeepers: teamPlayers.filter((p) => p.role === 'Wicketkeeper').length,
      overseas: teamPlayers.filter((p) => p.isOverseas).length,
    },
  };
}

export function getMatchDetail(matchId: string) {
  const db = loadDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) return null;
  const teamA = db.teams.find((t) => t.id === match.teamAId) ?? null;
  const teamB = db.teams.find((t) => t.id === match.teamBId) ?? null;
  const commentary = db.ballByBall
    .filter((b) => b.matchId === match.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return { match, teamA, teamB, commentary };
}

export function getTournamentSnapshot() {
  const db = loadDb();
  return {
    tournament: db.tournament,
    pointsTable: db.pointsTable,
    matches: [...db.matches].sort((a, b) => a.matchNumber - b.matchNumber),
    teams: db.teams,
    leaderboards: getLeaderboards(),
  };
}

export function addPlayerLocal(input: {
  name: string;
  country: string;
  age: number;
  role: PlayerRole;
  category: PlayerCategory;
  battingStyle: 'Right-hand bat' | 'Left-hand bat';
  bowlingStyle: string;
  basePriceLakh: number;
  battingRating: number;
  bowlingRating: number;
  fieldingRating: number;
}): Player {
  const name = input.name.trim();
  if (name.length < 2) throw new Error('Please enter a valid player name.');
  const db = loadDb();
  const duplicate = db.players.find(
    (p) => p.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`Player "${name}" already exists in the IPL ARENA pool.`);
  }
  const clamp = (n: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(n) ? n : min)));
  const bat = clamp(input.battingRating, 30, 98);
  const bowl = clamp(input.bowlingRating, 30, 98);
  const field = clamp(input.fieldingRating, 30, 98);
  const country = input.country.trim() || 'India';
  const isOverseas = country.toLowerCase() !== 'india';
  const mainSkill =
    input.role === 'Bowler' ? bowl : input.role === 'All-Rounder' ? Math.round((bat + bowl) * 0.55) : bat;

  const newPlayer: Player = {
    id: createId('player'),
    name,
    country,
    isOverseas,
    age: clamp(input.age, 16, 48),
    role: input.role,
    category: input.category,
    battingStyle: input.battingStyle === 'Left-hand bat' ? 'Left-hand bat' : 'Right-hand bat',
    bowlingStyle: input.bowlingStyle.trim() || 'None',
    basePriceLakh: clamp(input.basePriceLakh, 20, 500),
    soldPriceLakh: null,
    teamId: null,
    teamCode: null,
    auctionStatus: 'available',
    auctionRound: db.auction.round,
    acquisitionType: 'pool',
    origin2026TeamCode: null,
    origin2026Acquisition: null,
    origin2026PriceLakh: null,
    valuationTier: isOverseas
      ? mainSkill >= 85
        ? 'elite_intl'
        : 'established_intl'
      : input.category === 'Uncapped'
        ? mainSkill >= 71
          ? 'promising_domestic'
          : 'young_uncapped'
        : 'established_indian',
    career: {
      matches: input.category === 'Uncapped' ? 8 : 34,
      runs: input.role === 'Bowler' ? 120 : 880,
      battingAvg: input.role === 'Bowler' ? 10.5 : 27.4,
      strikeRate: input.role === 'Bowler' ? 108.0 : 136.5,
      wickets: input.role === 'Batsman' || input.role === 'Wicketkeeper' ? 0 : 28,
      economy: input.role === 'Batsman' || input.role === 'Wicketkeeper' ? 0 : 8.15,
    },
    battingRating: bat,
    bowlingRating: bowl,
    fieldingRating: field,
    powerplayRating: clamp(Math.round(bat * 0.55 + bowl * 0.45), 35, 98),
    deathOverRating: clamp(input.role === 'Bowler' ? bowl : bat, 35, 98),
    pressureRating: clamp(Math.round((bat + field) * 0.5), 35, 98),
    isStar: bat >= 88 || bowl >= 88,
    jerseyNumber: Math.floor(Math.random() * 99) + 1,
  };

  db.players.push(newPlayer);
  db.auction.queuePlayerIds.push(newPlayer.id);
  syncAuctionCounts(db.auction, db.players);
  saveDb(db);
  emitStore('auction');
  return newPlayer;
}

export function updatePlayerLocal(
  id: string,
  patch: Partial<
    Pick<
      Player,
      | 'name'
      | 'country'
      | 'age'
      | 'role'
      | 'category'
      | 'battingStyle'
      | 'bowlingStyle'
      | 'basePriceLakh'
      | 'battingRating'
      | 'bowlingRating'
      | 'fieldingRating'
    >
  >,
): Player {
  const db = loadDb();
  const p = db.players.find((x) => x.id === id);
  if (!p) throw new Error('Player not found.');
  const clamp = (n: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(n)));

  if (patch.name?.trim()) p.name = patch.name.trim();
  if (patch.country?.trim()) {
    p.country = patch.country.trim();
    p.isOverseas = p.country.toLowerCase() !== 'india';
  }
  if (patch.age !== undefined) p.age = clamp(patch.age, 16, 48);
  if (patch.role) p.role = patch.role;
  if (patch.category) p.category = patch.category;
  if (patch.battingStyle) p.battingStyle = patch.battingStyle;
  if (patch.bowlingStyle !== undefined) p.bowlingStyle = patch.bowlingStyle.trim() || 'None';
  if (patch.basePriceLakh !== undefined) p.basePriceLakh = clamp(patch.basePriceLakh, 20, 500);
  if (patch.battingRating !== undefined) p.battingRating = clamp(patch.battingRating, 30, 98);
  if (patch.bowlingRating !== undefined) p.bowlingRating = clamp(patch.bowlingRating, 30, 98);
  if (patch.fieldingRating !== undefined) p.fieldingRating = clamp(patch.fieldingRating, 30, 98);

  saveDb(db);
  emitStore('auction');
  emitStore('teams');
  return p;
}

export function deletePlayerLocal(id: string): void {
  const db = loadDb();
  const existing = db.players.find((p) => p.id === id);
  if (!existing) throw new Error('Player not found.');
  if (existing.teamId && existing.soldPriceLakh) {
    const team = db.teams.find((t) => t.id === existing.teamId);
    if (team) team.purseRemainingLakh += existing.soldPriceLakh;
    const sq = db.squads.find((s) => s.teamId === existing.teamId);
    if (sq) {
      sq.playerIds = sq.playerIds.filter((pid) => pid !== id);
      sq.playingXI = sq.playingXI.filter((pid) => pid !== id);
    }
  }
  db.players = db.players.filter((p) => p.id !== id);
  db.auction.queuePlayerIds = db.auction.queuePlayerIds.filter((qid) => qid !== id);
  if (db.auction.currentPlayerId === id) db.auction.currentPlayerId = null;
  syncAuctionCounts(db.auction, db.players);
  saveDb(db);
  emitStore('auction');
  emitStore('teams');
}

export function updateTeamMatchModeLocal(teamId: string, matchMode: MatchMode): void {
  const db = loadDb();
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Team not found.');
  team.matchMode = matchMode;
  if (matchMode === 'champion') {
    team.matchModifiers = {
      battingBoost: 0.12,
      bowlingBoost: 0.1,
      boundaryBoost: 0.14,
      deathOverBoost: 0.12,
      fieldingBoost: 0.1,
      pressureHandling: 0.15,
      homeGroundBonus: team.code === 'RCB' ? 0.08 : 0.05,
      specialKohliMode: true,
    };
  } else if (matchMode === 'weak') {
    team.matchModifiers = {
      battingBoost: -0.09,
      bowlingBoost: -0.09,
      boundaryBoost: -0.08,
      deathOverBoost: -0.11,
      fieldingBoost: -0.08,
      pressureHandling: -0.1,
      homeGroundBonus: 0,
      specialKohliMode: false,
    };
  } else {
    team.matchModifiers = {
      battingBoost: 0,
      bowlingBoost: 0,
      boundaryBoost: 0,
      deathOverBoost: 0,
      fieldingBoost: 0,
      pressureHandling: 0,
      homeGroundBonus: 0,
      specialKohliMode: false,
    };
  }
  saveDb(db);
  emitStore('teams');
}

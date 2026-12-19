import type {
  AuctionFormat,
  AuctionResult,
  AuctionState,
  BallEvent,
  Match,
  Player,
  PlayerStatistics,
  PointsTableEntry,
  Squad,
  Team,
  TeamCode,
  Tournament,
} from '../../shared/types';
import {
  buildDefaultRetentionIds,
  DEFAULT_RETENTION_SLOTS_LAKH,
  getOriginal2024TeamCode,
  MEGA_2025_BUDGET_LAKH,
} from './ipl2024Squads';
import { IPL_2025_LEAGUE_FIXTURES } from './ipl2025Fixtures';
import {
  buildSeedPlayers,
  DEFAULT_AUCTION_SETTINGS,
  INITIAL_TEAMS,
  IPL_2026_PRE_AUCTION_PURSES,
} from './seedData';

export const STORAGE_KEY = 'ipl_arena_db_v3';
export const PREFS_KEY = 'ipl_arena_prefs_v3';
export const SESSION_KEY = 'ipl_arena_session_v3';

export interface UserPreferences {
  lastAuctionTeamId: string;
  selectedUserTeamId: string | null;
  auctionFormat: AuctionFormat;
  soundMuted: boolean;
  voiceEnabled: boolean;
  soundVolume: number;
  ambienceEnabled: boolean;
  auctionPace: 'slow' | 'normal' | 'fast';
  preferredOvers: number;
  preferredMatchMode: 'auto' | 'manual';
  preferredTournamentFormat: 'single_round_robin' | 'double_round_robin';
}

export interface LocalDatabase {
  version: number;
  teams: Team[];
  players: Player[];
  auction: AuctionState;
  auctionResults: AuctionResult[];
  squads: Squad[];
  matches: Match[];
  ballByBall: BallEvent[];
  tournament: Tournament;
  pointsTable: PointsTableEntry[];
  playerStatistics: PlayerStatistics[];
}

export type StoreEventType =
  | 'auction'
  | 'auction:sold'
  | 'auction:unsold'
  | 'teams'
  | 'match'
  | 'match:completed'
  | 'tournament'
  | 'stats'
  | 'all';

type Listener = (detail?: unknown) => void;
const listeners = new Map<StoreEventType, Set<Listener>>();

export function subscribeStore(event: StoreEventType, fn: Listener): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

export function emitStore(event: StoreEventType, detail?: unknown): void {
  listeners.get(event)?.forEach((fn) => fn(detail));
  if (event !== 'all') {
    listeners.get('all')?.forEach((fn) => fn(detail));
  }
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(val: T): T {
  return typeof structuredClone === 'function'
    ? structuredClone(val)
    : JSON.parse(JSON.stringify(val));
}

function buildInitialSquads(teams: Team[]): Squad[] {
  const now = new Date().toISOString();
  return teams.map((t) => ({
    id: `squad-${t.code.toLowerCase()}`,
    teamId: t.id,
    teamCode: t.code,
    playerIds: [],
    playingXI: [],
    captainId: null,
    viceCaptainId: null,
    impactPlayerId: null,
    updatedAt: now,
  }));
}

function buildInitialPointsTable(teams: Team[]): PointsTableEntry[] {
  return teams.map((t) => ({
    id: `pts-${t.code.toLowerCase()}`,
    teamId: t.id,
    teamCode: t.code,
    teamName: t.name,
    played: 0,
    won: 0,
    lost: 0,
    tied: 0,
    noResult: 0,
    points: 0,
    runsFor: 0,
    ballsFor: 0,
    runsAgainst: 0,
    ballsAgainst: 0,
    netRunRate: 0,
    recentForm: [],
  }));
}

export function buildQueueOrder(players: Player[]): string[] {
  const tierRank: Record<string, number> = {
    elite_intl: 0,
    established_intl: 1,
    established_indian: 2,
    promising_domestic: 3,
    young_uncapped: 4,
    lower_profile: 5,
  };
  return [...players]
    .filter((p) => p.auctionStatus === 'available' || p.auctionStatus === 'live')
    .sort((a, b) => {
      const ra = tierRank[a.valuationTier] ?? 5;
      const rb = tierRank[b.valuationTier] ?? 5;
      if (ra !== rb) return ra - rb;
      if (b.isStar !== a.isStar) return b.isStar ? 1 : -1;
      return b.basePriceLakh - a.basePriceLakh;
    })
    .map((p) => p.id);
}

function computeStrengthsSimple(players: Player[]): { bat: number; bowl: number } {
  if (players.length === 0) return { bat: 0, bowl: 0 };
  const topBat = [...players].sort((a, b) => b.battingRating - a.battingRating).slice(0, 7);
  const topBowl = [...players].sort((a, b) => b.bowlingRating - a.bowlingRating).slice(0, 6);
  return {
    bat: Math.round(topBat.reduce((s, p) => s + p.battingRating, 0) / topBat.length),
    bowl: Math.round(topBowl.reduce((s, p) => s + p.bowlingRating, 0) / topBowl.length),
  };
}

function pickXIQuick(players: Player[]): {
  playingXI: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  impactPlayerId: string | null;
} {
  if (players.length === 0) {
    return { playingXI: [], captainId: null, viceCaptainId: null, impactPlayerId: null };
  }
  const score = (p: Player) =>
    p.role === 'Batsman' || p.role === 'Wicketkeeper'
      ? p.battingRating * 1.1
      : p.role === 'Bowler'
        ? p.bowlingRating * 1.1
        : p.battingRating * 0.62 + p.bowlingRating * 0.58;
  const sorted = [...players].sort((a, b) => score(b) - score(a));
  const picked: Player[] = [];
  const ids = new Set<string>();
  let os = 0;
  const canAdd = (p: Player) => !ids.has(p.id) && picked.length < 11 && (!p.isOverseas || os < 4);
  const add = (p: Player) => {
    picked.push(p);
    ids.add(p.id);
    if (p.isOverseas) os += 1;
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
  const cap = picked[0] ?? null;
  const vc = picked[1] ?? null;
  const imp = sorted.find((p) => !ids.has(p.id)) ?? null;
  return {
    playingXI: picked.map((p) => p.id),
    captainId: cap?.id ?? null,
    viceCaptainId: vc?.id ?? null,
    impactPlayerId: imp?.id ?? null,
  };
}

/**
 * Applies the custom client 4-player retention rule for the IPL 2025 Mega Auction.
 * Every team starts at ₹120 Cr and deducts configured retention slot costs.
 * Retained players are locked into their 2025 squads and excluded from the auction pool.
 */
export function apply2025MegaRetentions(
  teams: Team[],
  players: Player[],
  squads: Squad[],
  retentionSelections: Record<TeamCode, string[]>,
  slotCosts: [number, number, number, number] = DEFAULT_RETENTION_SLOTS_LAKH,
  budgetLakh: number = MEGA_2025_BUDGET_LAKH,
): void {
  const now = new Date().toISOString();
  const teamByCode = new Map(teams.map((t) => [t.code, t]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const retainedGlobally = new Set<string>();

  // Reset all players to pool cleanly first
  for (const p of players) {
    p.teamId = null;
    p.teamCode = null;
    p.soldPriceLakh = null;
    p.auctionStatus = 'available';
    p.acquisitionType = 'pool';
    p.auctionRound = 1;
    if (!p.original2024TeamCode) {
      p.original2024TeamCode = getOriginal2024TeamCode(p.name);
    }
  }

  for (const t of teams) {
    t.purseTotalLakh = budgetLakh;
    t.purseRemainingLakh = budgetLakh;
    const selectedIds = (retentionSelections[t.code] ?? []).slice(0, 4);
    let spent = 0;

    selectedIds.forEach((pid, idx) => {
      if (retainedGlobally.has(pid)) return;
      const p = playerById.get(pid);
      if (!p) return;
      const cost = Math.max(0, slotCosts[idx] ?? slotCosts[3] ?? 800);
      p.teamId = t.id;
      p.teamCode = t.code;
      p.soldPriceLakh = cost;
      p.auctionStatus = 'sold';
      p.acquisitionType = 'retained';
      p.auctionRound = 0;
      spent += cost;
      retainedGlobally.add(pid);
    });

    t.purseRemainingLakh = Math.max(0, budgetLakh - spent);
  }

  for (const sq of squads) {
    const teamPlayers = players.filter((p) => p.teamId === sq.teamId);
    const xi = pickXIQuick(teamPlayers);
    sq.playerIds = teamPlayers.map((p) => p.id);
    sq.playingXI = xi.playingXI;
    sq.captainId = xi.captainId;
    sq.viceCaptainId = xi.viceCaptainId;
    sq.impactPlayerId = xi.impactPlayerId;
    sq.updatedAt = now;
    const t = teamByCode.get(sq.teamCode);
    if (t) {
      const str = computeStrengthsSimple(teamPlayers);
      t.battingStrength = str.bat;
      t.bowlingStrength = str.bowl;
    }
  }
}

/**
 * Legacy helper retained for optional 2026 Mini-Auction preset.
 */
export function applyVerified2026Retentions(
  teams: Team[],
  players: Player[],
  squads: Squad[],
): void {
  const teamByCode = new Map(teams.map((t) => [t.code, t]));
  const now = new Date().toISOString();

  for (const t of teams) {
    const preAuctionPurse = IPL_2026_PRE_AUCTION_PURSES[t.code] ?? 2000;
    t.purseTotalLakh = 12500;
    t.purseRemainingLakh = preAuctionPurse;
  }

  for (const p of players) {
    if (
      p.origin2026TeamCode &&
      (p.origin2026Acquisition === 'retained' || p.origin2026Acquisition === 'traded')
    ) {
      const team = teamByCode.get(p.origin2026TeamCode);
      if (team) {
        p.teamId = team.id;
        p.teamCode = team.code;
        p.soldPriceLakh = p.origin2026PriceLakh ?? p.basePriceLakh;
        p.auctionStatus = 'sold';
        p.acquisitionType = p.origin2026Acquisition;
        p.auctionRound = 0;
        continue;
      }
    }
    p.teamId = null;
    p.teamCode = null;
    p.soldPriceLakh = null;
    p.auctionStatus = 'available';
    p.acquisitionType = 'pool';
    p.auctionRound = 1;
  }

  for (const sq of squads) {
    const teamPlayers = players.filter((p) => p.teamId === sq.teamId);
    const xi = pickXIQuick(teamPlayers);
    sq.playerIds = teamPlayers.map((p) => p.id);
    sq.playingXI = xi.playingXI;
    sq.captainId = xi.captainId;
    sq.viceCaptainId = xi.viceCaptainId;
    sq.impactPlayerId = xi.impactPlayerId;
    sq.updatedAt = now;
    const t = teams.find((x) => x.id === sq.teamId);
    if (t) {
      const str = computeStrengthsSimple(teamPlayers);
      t.battingStrength = str.bat;
      t.bowlingStrength = str.bowl;
    }
  }
}

export function buildOfficial2025Matches(teams: Team[]): Match[] {
  const teamByCode = new Map(teams.map((t) => [t.code, t]));
  const now = new Date().toISOString();
  return IPL_2025_LEAGUE_FIXTURES.map((fx) => {
    const home = teamByCode.get(fx.homeCode)!;
    const away = teamByCode.get(fx.awayCode)!;
    return {
      id: `match-2025-${fx.matchNumber}`,
      matchNumber: fx.matchNumber,
      stage: 'League',
      status: 'scheduled',
      venue: fx.venue,
      city: fx.city,
      matchDate: fx.date,
      startTimeIST: fx.timeIST,
      historicalResult: fx.historicalResult ?? null,
      isSimulatedResult: false,
      maxOvers: 20,
      teamAId: home.id,
      teamACode: home.code,
      teamBId: away.id,
      teamBCode: away.code,
      teamAXI: [],
      teamBXI: [],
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
  });
}

export function buildInitialAuction(
  players: Player[],
  format: AuctionFormat = 'ipl_2025_mega',
  retentionSelections?: Record<TeamCode, string[]>,
): AuctionState {
  const queueIds = buildQueueOrder(players);
  const retainedCount = players.filter(
    (p) => p.acquisitionType === 'retained' || p.acquisitionType === 'traded',
  ).length;
  const selections = retentionSelections ?? buildDefaultRetentionIds(players);
  return {
    id: 'auction-season-2025',
    status: 'idle',
    mode: 'manual',
    format,
    userTeamId: null,
    userTeamCode: null,
    userPassedLot: false,
    retentionSelections: selections,
    retentionsConfirmed: false,
    aiLotStatuses: [],
    round: 1,
    currentPlayerId: queueIds[0] ?? null,
    currentBidLakh: 0,
    highestBidderTeamId: null,
    highestBidderTeamCode: null,
    bidHistory: [],
    settings: clone(DEFAULT_AUCTION_SETTINGS),
    queuePlayerIds: queueIds,
    soldCount: retainedCount,
    unsoldCount: 0,
    remainingCount: queueIds.length,
    aiLogs: [
      {
        id: createId('log'),
        message: `IPL 2025 Mega Auction ready · ₹120 Cr budget · ${retainedCount} players retained (4 per team) · ${queueIds.length} players in pool · Max bid ₹20 Cr.`,
        timestamp: new Date().toISOString(),
        type: 'info',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function buildInitialTournament(leagueMatchIds: string[] = []): Tournament {
  return {
    id: 'tournament-2025',
    name: 'TATA IPL 2025',
    seasonYear: 2025,
    status: leagueMatchIds.length > 0 ? 'league' : 'not_started',
    format: 'double_round_robin',
    totalLeagueMatches: leagueMatchIds.length || IPL_2025_LEAGUE_FIXTURES.length,
    completedLeagueMatches: 0,
    leagueMatchIds,
    qualifier1Id: null,
    eliminatorId: null,
    qualifier2Id: null,
    finalId: null,
    championTeamId: null,
    championTeamCode: null,
    runnerUpTeamId: null,
    runnerUpTeamCode: null,
    orangeCapPlayerId: null,
    purpleCapPlayerId: null,
    updatedAt: new Date().toISOString(),
  };
}

export function createSeedDatabase(): LocalDatabase {
  const teams = clone(INITIAL_TEAMS);
  const players = buildSeedPlayers().map((p) => ({
    ...p,
    original2024TeamCode: getOriginal2024TeamCode(p.name),
  }));
  const squads = buildInitialSquads(teams);
  const defaultRetentions = buildDefaultRetentionIds(players);
  apply2025MegaRetentions(
    teams,
    players,
    squads,
    defaultRetentions,
    DEFAULT_RETENTION_SLOTS_LAKH,
    MEGA_2025_BUDGET_LAKH,
  );
  const matches = buildOfficial2025Matches(teams);

  return {
    version: 3,
    teams,
    players,
    auction: buildInitialAuction(players, 'ipl_2025_mega', defaultRetentions),
    auctionResults: [],
    squads,
    matches,
    ballByBall: [],
    tournament: buildInitialTournament(matches.map((m) => m.id)),
    pointsTable: buildInitialPointsTable(teams),
    playerStatistics: [],
  };
}

let cachedDb: LocalDatabase | null = null;
let storageRecovered = false;

export function wasStorageRecovered(): boolean {
  return storageRecovered;
}

function isValidDatabase(obj: unknown): obj is LocalDatabase {
  if (!obj || typeof obj !== 'object') return false;
  const d = obj as Partial<LocalDatabase>;
  return (
    d.version === 3 &&
    Array.isArray(d.teams) &&
    d.teams.length === 10 &&
    Array.isArray(d.players) &&
    d.players.length > 0 &&
    Boolean(d.auction && typeof d.auction === 'object') &&
    Array.isArray(d.auctionResults) &&
    Array.isArray(d.squads) &&
    Array.isArray(d.matches) &&
    Array.isArray(d.ballByBall) &&
    Boolean(d.tournament && typeof d.tournament === 'object') &&
    Array.isArray(d.pointsTable) &&
    Array.isArray(d.playerStatistics)
  );
}

export function loadDb(): LocalDatabase {
  if (cachedDb) return cachedDb;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidDatabase(parsed)) {
        cachedDb = parsed;
        return cachedDb;
      }
      storageRecovered = true;
    }
  } catch {
    storageRecovered = true;
  }
  const fresh = createSeedDatabase();
  cachedDb = fresh;
  saveDb(fresh);
  return fresh;
}

export function saveDb(db: LocalDatabase): void {
  cachedDb = db;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    try {
      const trimmed: LocalDatabase = {
        ...db,
        ballByBall: db.ballByBall.slice(-1200),
      };
      cachedDb = trimmed;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Keep running in memory if storage is blocked/full
    }
  }
}

export function resetAllData(): LocalDatabase {
  const fresh = createSeedDatabase();
  saveDb(fresh);
  emitStore('auction');
  emitStore('teams');
  emitStore('match');
  emitStore('tournament');
  emitStore('stats');
  return fresh;
}

export function getPreferences(): UserPreferences {
  const defaults: UserPreferences = {
    lastAuctionTeamId: 'team-rcb',
    selectedUserTeamId: null,
    auctionFormat: 'ipl_2025_mega',
    soundMuted: false,
    voiceEnabled: true,
    soundVolume: 0.75,
    ambienceEnabled: true,
    auctionPace: 'normal',
    preferredOvers: 20,
    preferredMatchMode: 'auto',
    preferredTournamentFormat: 'double_round_robin',
  };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      lastAuctionTeamId:
        typeof parsed.lastAuctionTeamId === 'string'
          ? parsed.lastAuctionTeamId
          : defaults.lastAuctionTeamId,
      selectedUserTeamId:
        typeof parsed.selectedUserTeamId === 'string' ? parsed.selectedUserTeamId : null,
      auctionFormat:
        parsed.auctionFormat === 'mega_equal_100cr' || parsed.auctionFormat === 'ipl_2026_mini'
          ? parsed.auctionFormat
          : 'ipl_2025_mega',
      soundMuted: Boolean(parsed.soundMuted),
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : defaults.voiceEnabled,
      soundVolume:
        typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
          ? Math.max(0, Math.min(1, parsed.soundVolume))
          : defaults.soundVolume,
      ambienceEnabled:
        typeof parsed.ambienceEnabled === 'boolean'
          ? parsed.ambienceEnabled
          : defaults.ambienceEnabled,
      auctionPace:
        parsed.auctionPace === 'slow' || parsed.auctionPace === 'fast'
          ? parsed.auctionPace
          : 'normal',
      preferredOvers:
        parsed.preferredOvers === 5 || parsed.preferredOvers === 10 || parsed.preferredOvers === 20
          ? parsed.preferredOvers
          : defaults.preferredOvers,
      preferredMatchMode:
        parsed.preferredMatchMode === 'manual' ? 'manual' : 'auto',
      preferredTournamentFormat:
        parsed.preferredTournamentFormat === 'single_round_robin'
          ? 'single_round_robin'
          : 'double_round_robin',
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(patch: Partial<UserPreferences>): UserPreferences {
  const next = { ...getPreferences(), ...patch };
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors on preference writes
  }
  return next;
}

export function getSessionState(): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function setSessionValue(key: string, value: string): void {
  try {
    const current = getSessionState();
    current[key] = value;
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(current));
  } catch {
    // Ignore sessionStorage errors
  }
}

export function getStorageUsageKB(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? '';
    return Number((raw.length / 1024).toFixed(1));
  } catch {
    return 0;
  }
}

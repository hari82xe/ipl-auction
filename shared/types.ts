export type TeamCode =
  | 'RCB'
  | 'CSK'
  | 'MI'
  | 'KKR'
  | 'SRH'
  | 'RR'
  | 'DC'
  | 'PBKS'
  | 'GT'
  | 'LSG';

export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type PlayerCategory =
  | 'Marquee'
  | 'Batsman'
  | 'Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'Uncapped';

export type AuctionStatus = 'available' | 'live' | 'sold' | 'unsold';

export type MatchMode = 'champion' | 'weak' | 'neutral';

export type MatchStage =
  | 'League'
  | 'Qualifier 1'
  | 'Eliminator'
  | 'Qualifier 2'
  | 'Final'
  | 'Exhibition';

export type MatchStatus = 'scheduled' | 'toss' | 'live' | 'innings_break' | 'completed';

export type TossDecision = 'bat' | 'bowl';

export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket';

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye';

export type CollectionName =
  | 'Users'
  | 'Teams'
  | 'Players'
  | 'Auctions'
  | 'AuctionResults'
  | 'Squads'
  | 'Matches'
  | 'BallByBall'
  | 'Tournament'
  | 'PointsTable'
  | 'PlayerStatistics';

export type AcquisitionType = 'retained' | 'traded' | 'auction_buy' | 'pool';

export type ValuationTier =
  | 'elite_intl'
  | 'established_intl'
  | 'established_indian'
  | 'promising_domestic'
  | 'young_uncapped'
  | 'lower_profile';

export type AuctionFormat = 'ipl_2025_mega' | 'ipl_2026_mini' | 'mega_equal_100cr';

export type AiLotState =
  | 'thinking'
  | 'bidding'
  | 'leading'
  | 'passed'
  | 'cap_reached'
  | 'os_full'
  | 'squad_full';

export interface PlayerCareerStats {
  matches: number;
  runs: number;
  battingAvg: number;
  strikeRate: number;
  wickets: number;
  economy: number;
}

export interface AiTeamStrategy {
  label: string;
  aggression: number; // 0.85 - 1.15 multiplier
  youthBias: number; // 0.90 - 1.18
  starBias: number; // 0.92 - 1.18
  bowlingBias: number; // 0.92 - 1.15
  withdrawChance: number; // occasional organic withdrawal
  summary: string;
}

export interface TeamMatchModifiers {
  battingBoost: number;
  bowlingBoost: number;
  boundaryBoost: number;
  deathOverBoost: number;
  fieldingBoost: number;
  pressureHandling: number;
  homeGroundBonus: number;
  specialKohliMode: boolean;
}

export interface Team {
  id: string;
  code: TeamCode;
  name: string;
  shortName: string;
  city: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  purseTotalLakh: number;
  purseRemainingLakh: number;
  matchMode: MatchMode;
  matchModifiers: TeamMatchModifiers;
  titles: number;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  battingStrength: number;
  bowlingStrength: number;
}

export interface Player {
  id: string;
  name: string;
  country: string;
  isOverseas: boolean;
  age: number;
  role: PlayerRole;
  category: PlayerCategory;
  battingStyle: 'Right-hand bat' | 'Left-hand bat';
  bowlingStyle: string;
  basePriceLakh: number;
  soldPriceLakh: number | null;
  teamId: string | null;
  teamCode: TeamCode | null;
  auctionStatus: AuctionStatus;
  auctionRound: number;
  // Provenance & acquisition distinction
  acquisitionType: AcquisitionType;
  original2024TeamCode?: TeamCode | null;
  origin2026TeamCode: TeamCode | null;
  origin2026Acquisition: 'retained' | 'traded' | 'auction_buy' | null;
  origin2026PriceLakh: number | null;
  valuationTier: ValuationTier;
  career: PlayerCareerStats;
  // Core ratings (45-96 scale)
  battingRating: number;
  bowlingRating: number;
  fieldingRating: number;
  powerplayRating: number;
  deathOverRating: number;
  pressureRating: number;
  isStar: boolean;
  isKohli?: boolean;
  jerseyNumber: number;
}

export interface AuctionSettings {
  startingPurseLakh: number; // default 12000 (₹120 Cr for IPL 2025 Mega Auction)
  maxPlayerPriceLakh: number; // hard ceiling 2000 (₹20 Cr)
  retentionSlotsLakh: [number, number, number, number]; // default [1800, 1400, 1100, 800]
  minSquadSize: number; // default 15
  maxSquadSize: number; // default 25
  maxOverseas: number; // default 8
  basePricePresets: {
    topInternational: number; // 200 (₹2 Cr)
    established: number; // 150 (₹1.5 Cr)
    domestic: number; // 100 (₹1 Cr)
    young: number; // 50 (₹50 L)
    uncapped: number; // 20 (₹20 L)
  };
}

export interface BidEntry {
  id: string;
  teamId: string;
  teamCode: TeamCode;
  amountLakh: number;
  timestamp: string;
  source: 'manual' | 'ai';
}

export interface AiTeamLotStatus {
  teamId: string;
  teamCode: TeamCode;
  status: AiLotState;
  reason: string;
}

export interface AuctionState {
  id: string;
  status: 'idle' | 'active' | 'paused' | 'completed';
  mode: 'manual' | 'ai';
  format: AuctionFormat;
  userTeamId: string | null;
  userTeamCode: TeamCode | null;
  userPassedLot: boolean;
  retentionSelections: Record<TeamCode, string[]>;
  retentionsConfirmed: boolean;
  aiLotStatuses: AiTeamLotStatus[];
  round: number;
  currentPlayerId: string | null;
  currentBidLakh: number;
  highestBidderTeamId: string | null;
  highestBidderTeamCode: TeamCode | null;
  bidHistory: BidEntry[];
  settings: AuctionSettings;
  queuePlayerIds: string[];
  soldCount: number;
  unsoldCount: number;
  remainingCount: number;
  aiLogs: { id: string; message: string; timestamp: string; type: 'bid' | 'sold' | 'unsold' | 'info' }[];
  updatedAt: string;
}

export interface AuctionResult {
  id: string;
  playerId: string;
  playerName: string;
  role: PlayerRole;
  category: PlayerCategory;
  country: string;
  isOverseas: boolean;
  basePriceLakh: number;
  finalPriceLakh: number | null;
  winningTeamId: string | null;
  winningTeamCode: TeamCode | null;
  status: 'sold' | 'unsold';
  round: number;
  bidCount: number;
  timestamp: string;
}

export interface Squad {
  id: string;
  teamId: string;
  teamCode: TeamCode;
  playerIds: string[];
  playingXI: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  impactPlayerId: string | null;
  updatedAt: string;
}

export interface BatsmanInnings {
  playerId: string;
  name: string;
  role: PlayerRole;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText: string;
  battingOrder: number;
  isKohli?: boolean;
}

export interface BowlerInnings {
  playerId: string;
  name: string;
  role: PlayerRole;
  legalBalls: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  dots: number;
  currentOverRuns: number;
  currentOverLegalBalls: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overs: string;
  playerId: string;
  playerName: string;
  dismissalText: string;
}

export interface Partnership {
  strikerId: string;
  nonStrikerId: string;
  runs: number;
  balls: number;
}

export interface ExtrasBreakdown {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  total: number;
}

export interface InningsState {
  inningsNumber: 1 | 2;
  battingTeamId: string;
  battingTeamCode: TeamCode;
  bowlingTeamId: string;
  bowlingTeamCode: TeamCode;
  runs: number;
  wickets: number;
  legalBalls: number;
  maxOvers: number;
  target: number | null;
  strikerId: string | null;
  nonStrikerId: string | null;
  currentBowlerId: string | null;
  lastBowlerId: string | null;
  freeHit: boolean;
  nextBatIndex: number;
  battingOrderIds: string[];
  bowlingPoolIds: string[];
  battingCard: BatsmanInnings[];
  bowlingCard: BowlerInnings[];
  extras: ExtrasBreakdown;
  fallOfWickets: FallOfWicket[];
  currentPartnership: Partnership;
  recentBalls: string[];
  overSummaries: { over: number; runs: number; wickets: number; balls: string[] }[];
  isCompleted: boolean;
  allOut: boolean;
}

export interface BallEvent {
  id: string;
  matchId: string;
  inningsNumber: 1 | 2;
  over: number;
  ballInOver: number;
  displayOver: string;
  batsmanId: string;
  batsmanName: string;
  bowlerId: string;
  bowlerName: string;
  runsOffBat: number;
  extras: number;
  totalRuns: number;
  extraType: ExtraType | null;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  dismissedPlayerName: string | null;
  isLegalDelivery: boolean;
  isFreeHit: boolean;
  shortLabel: string;
  commentary: string;
  scoreAfter: string;
  timestamp: string;
}

export interface MatchSummary {
  winnerTeamId: string | null;
  winnerTeamCode: TeamCode | null;
  winMarginText: string;
  playerOfMatchId: string | null;
  playerOfMatchName: string | null;
  playerOfMatchTeamCode: TeamCode | null;
  playerOfMatchReason: string;
  headline: string;
}

export interface Match {
  id: string;
  matchNumber: number;
  stage: MatchStage;
  status: MatchStatus;
  venue: string;
  city?: string;
  matchDate?: string; // YYYY-MM-DD (official IPL 2025 fixture date)
  startTimeIST?: string; // e.g. 7:30 PM IST
  historicalResult?: string | null; // Official real-world 2025 reference result
  isSimulatedResult?: boolean; // Explicitly marks simulated outcomes
  maxOvers: number;
  teamAId: string;
  teamACode: TeamCode;
  teamBId: string;
  teamBCode: TeamCode;
  teamAXI: string[];
  teamBXI: string[];
  tossWinnerTeamId: string | null;
  tossWinnerTeamCode: TeamCode | null;
  tossDecision: TossDecision | null;
  currentInnings: 1 | 2;
  innings1: InningsState | null;
  innings2: InningsState | null;
  summary: MatchSummary | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface ManualDeliveryInput {
  runsOffBat?: number;
  extraType?: ExtraType | null;
  extraRuns?: number;
  isWicket?: boolean;
  dismissalType?: DismissalType | null;
  dismissedBatter?: 'striker' | 'non_striker';
  nextBowlerId?: string;
}

export interface Tournament {
  id: string;
  name: string;
  seasonYear: number;
  status: 'not_started' | 'league' | 'playoffs' | 'completed';
  format: 'single_round_robin' | 'double_round_robin';
  totalLeagueMatches: number;
  completedLeagueMatches: number;
  leagueMatchIds: string[];
  qualifier1Id: string | null;
  eliminatorId: string | null;
  qualifier2Id: string | null;
  finalId: string | null;
  championTeamId: string | null;
  championTeamCode: TeamCode | null;
  runnerUpTeamId: string | null;
  runnerUpTeamCode: TeamCode | null;
  orangeCapPlayerId: string | null;
  purpleCapPlayerId: string | null;
  updatedAt: string;
}

export interface PointsTableEntry {
  id: string;
  teamId: string;
  teamCode: TeamCode;
  teamName: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  ballsFor: number;
  runsAgainst: number;
  ballsAgainst: number;
  netRunRate: number;
  recentForm: ('W' | 'L' | 'T')[];
}

export interface PlayerStatistics {
  id: string;
  playerId: string;
  playerName: string;
  teamId: string | null;
  teamCode: TeamCode | null;
  role: PlayerRole;
  matches: number;
  inningsBatted: number;
  runs: number;
  ballsFaced: number;
  notOuts: number;
  fours: number;
  sixes: number;
  highestScore: number;
  highestScoreNotOut: boolean;
  fifties: number;
  hundreds: number;
  average: number;
  strikeRate: number;
  inningsBowled: number;
  ballsBowled: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  economy: number;
  bowlingAverage: number;
  playerOfMatchAwards: number;
}

export interface UserAccount {
  id: string;
  username: string;
  role: 'admin' | 'viewer';
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface TeamDetailsView extends Team {
  squad: Squad;
  players: Player[];
  counts: {
    total: number;
    batsmen: number;
    bowlers: number;
    allRounders: number;
    wicketkeepers: number;
    overseas: number;
  };
}

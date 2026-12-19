import type {
  InningsState,
  ManualDeliveryInput,
  Match,
  PlayerStatistics,
  PointsTableEntry,
  Team,
  TossDecision,
  Tournament,
} from '../../shared/types';
import { IPL_2025_PLAYOFF_SLOTS } from './ipl2025Fixtures';
import {
  buildInitialTournament,
  buildOfficial2025Matches,
  emitStore,
  loadDb,
  saveDb,
  type LocalDatabase,
} from './localDb';
import {
  bowlDeliveryInternal,
  conductToss as conductTossRaw,
  createMatchInDb,
  simulateFullMatchInternal,
} from './matchEngine';

export interface RankedItem<T> {
  rank: number;
  tied: boolean;
  item: T;
}

/** Standard competition ranking (e.g. 1, 2, 2, 4) for Orange & Purple Cap leaderboards. */
export function rankWithTies<T>(items: T[], getPrimaryValue: (item: T) => number): RankedItem<T>[] {
  const counts = new Map<number, number>();
  for (const it of items) {
    const val = getPrimaryValue(it);
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  let currentRank = 1;
  return items.map((item, idx) => {
    const val = getPrimaryValue(item);
    if (idx > 0 && val !== getPrimaryValue(items[idx - 1]!)) {
      currentRank = idx + 1;
    }
    return {
      rank: currentRank,
      tied: (counts.get(val) ?? 0) > 1,
      item,
    };
  });
}

function sortPointsTable(entries: PointsTableEntry[]): PointsTableEntry[] {
  return [...entries].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (Math.abs(b.netRunRate - a.netRunRate) > 0.0001) return b.netRunRate - a.netRunRate;
    if (b.won !== a.won) return b.won - a.won;
    return a.teamCode.localeCompare(b.teamCode);
  });
}

function applyInningsToStanding(
  row: PointsTableEntry,
  batInnings: InningsState,
  bowlInnings: InningsState,
  maxOvers: number,
) {
  row.runsFor += batInnings.runs;
  row.ballsFor += batInnings.allOut ? maxOvers * 6 : batInnings.legalBalls;
  row.runsAgainst += bowlInnings.runs;
  row.ballsAgainst += bowlInnings.allOut ? maxOvers * 6 : bowlInnings.legalBalls;
}

export function recomputeStandingsAndStatsInDb(db: LocalDatabase): void {
  const playerById = new Map(db.players.map((p) => [p.id, p]));
  const standingsMap = new Map<string, PointsTableEntry>();
  for (const t of db.teams) {
    standingsMap.set(t.id, {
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
    });
  }

  const teamTotals = new Map<string, { played: number; won: number; lost: number }>();
  for (const t of db.teams) teamTotals.set(t.id, { played: 0, won: 0, lost: 0 });

  const statsMap = new Map<string, PlayerStatistics>();
  const ensureStat = (
    playerId: string,
    name: string,
    teamId: string,
    teamCode: Team['code'],
  ): PlayerStatistics => {
    const existing = statsMap.get(playerId);
    if (existing) return existing;
    const p = playerById.get(playerId);
    const created: PlayerStatistics = {
      id: `pstat-${playerId}`,
      playerId,
      playerName: p?.name ?? name,
      teamId: p?.teamId ?? teamId,
      teamCode: p?.teamCode ?? teamCode,
      role: p?.role ?? 'Batsman',
      matches: 0,
      inningsBatted: 0,
      runs: 0,
      ballsFaced: 0,
      notOuts: 0,
      fours: 0,
      sixes: 0,
      highestScore: 0,
      highestScoreNotOut: false,
      fifties: 0,
      hundreds: 0,
      average: 0,
      strikeRate: 0,
      inningsBowled: 0,
      ballsBowled: 0,
      runsConceded: 0,
      wickets: 0,
      maidens: 0,
      bestBowlingWickets: 0,
      bestBowlingRuns: 0,
      economy: 0,
      bowlingAverage: 0,
      playerOfMatchAwards: 0,
    };
    statsMap.set(playerId, created);
    return created;
  };

  const completedMatches = [...db.matches]
    .filter((m) => m.status === 'completed' && m.innings1 && m.innings2 && m.summary)
    .sort((a, b) => (a.completedAt ?? a.updatedAt).localeCompare(b.completedAt ?? b.updatedAt));

  let completedLeague = 0;

  for (const m of completedMatches) {
    m.isSimulatedResult = true;
    const i1 = m.innings1!;
    const i2 = m.innings2!;
    const summary = m.summary!;

    const tmA = teamTotals.get(m.teamAId);
    const tmB = teamTotals.get(m.teamBId);
    if (tmA) tmA.played += 1;
    if (tmB) tmB.played += 1;
    if (summary.winnerTeamId === m.teamAId) {
      if (tmA) tmA.won += 1;
      if (tmB) tmB.lost += 1;
    } else if (summary.winnerTeamId === m.teamBId) {
      if (tmB) tmB.won += 1;
      if (tmA) tmA.lost += 1;
    }

    if (m.stage === 'League') {
      completedLeague += 1;
      const r1 = standingsMap.get(i1.battingTeamId);
      const r2 = standingsMap.get(i2.battingTeamId);
      if (r1 && r2) {
        r1.played += 1;
        r2.played += 1;
        applyInningsToStanding(r1, i1, i2, m.maxOvers);
        applyInningsToStanding(r2, i2, i1, m.maxOvers);
        if (summary.winnerTeamId === r1.teamId) {
          r1.won += 1;
          r1.points += 2;
          r1.recentForm.push('W');
          r2.lost += 1;
          r2.recentForm.push('L');
        } else if (summary.winnerTeamId === r2.teamId) {
          r2.won += 1;
          r2.points += 2;
          r2.recentForm.push('W');
          r1.lost += 1;
          r1.recentForm.push('L');
        } else {
          r1.tied += 1;
          r2.tied += 1;
          r1.points += 1;
          r2.points += 1;
          r1.recentForm.push('T');
          r2.recentForm.push('T');
        }
      }
    }

    const participated = new Set<string>();
    const processInnings = (inn: InningsState) => {
      for (const b of inn.battingCard) {
        const st = ensureStat(b.playerId, b.name, inn.battingTeamId, inn.battingTeamCode);
        if (!participated.has(b.playerId)) {
          st.matches += 1;
          participated.add(b.playerId);
        }
        if (b.balls > 0 || b.isOut) {
          st.inningsBatted += 1;
          st.runs += b.runs;
          st.ballsFaced += b.balls;
          st.fours += b.fours;
          st.sixes += b.sixes;
          if (!b.isOut) st.notOuts += 1;
          if (b.runs >= 100) st.hundreds += 1;
          else if (b.runs >= 50) st.fifties += 1;
          if (
            b.runs > st.highestScore ||
            (b.runs === st.highestScore && !b.isOut && !st.highestScoreNotOut)
          ) {
            st.highestScore = b.runs;
            st.highestScoreNotOut = !b.isOut;
          }
        }
      }
      for (const bw of inn.bowlingCard) {
        const st = ensureStat(bw.playerId, bw.name, inn.bowlingTeamId, inn.bowlingTeamCode);
        if (!participated.has(bw.playerId)) {
          st.matches += 1;
          participated.add(bw.playerId);
        }
        if (bw.legalBalls > 0) {
          st.inningsBowled += 1;
          st.ballsBowled += bw.legalBalls;
          st.runsConceded += bw.runsConceded;
          st.wickets += bw.wickets;
          st.maidens += bw.maidens;
          if (
            bw.wickets > st.bestBowlingWickets ||
            (bw.wickets === st.bestBowlingWickets &&
              (st.bestBowlingWickets === 0 || bw.runsConceded < st.bestBowlingRuns))
          ) {
            st.bestBowlingWickets = bw.wickets;
            st.bestBowlingRuns = bw.runsConceded;
          }
        }
      }
    };

    processInnings(i1);
    processInnings(i2);
    if (summary.playerOfMatchId) {
      const potm = statsMap.get(summary.playerOfMatchId);
      if (potm) potm.playerOfMatchAwards += 1;
    }
  }

  db.pointsTable = sortPointsTable(
    Array.from(standingsMap.values()).map((row) => {
      const oversFor = row.ballsFor / 6;
      const oversAgainst = row.ballsAgainst / 6;
      const rrFor = oversFor > 0 ? row.runsFor / oversFor : 0;
      const rrAgainst = oversAgainst > 0 ? row.runsAgainst / oversAgainst : 0;
      return {
        ...row,
        netRunRate: Number((rrFor - rrAgainst).toFixed(3)),
        recentForm: row.recentForm.slice(-5),
      };
    }),
  );

  db.playerStatistics = Array.from(statsMap.values()).map((s) => {
    const dismissals = Math.max(0, s.inningsBatted - s.notOuts);
    const average = dismissals > 0 ? s.runs / dismissals : s.runs;
    const strikeRate = s.ballsFaced > 0 ? (s.runs / s.ballsFaced) * 100 : 0;
    const overs = s.ballsBowled / 6;
    const economy = overs > 0 ? s.runsConceded / overs : 0;
    const bowlingAverage = s.wickets > 0 ? s.runsConceded / s.wickets : 0;
    return {
      ...s,
      average: Number(average.toFixed(2)),
      strikeRate: Number(strikeRate.toFixed(2)),
      economy: Number(economy.toFixed(2)),
      bowlingAverage: Number(bowlingAverage.toFixed(2)),
    };
  });

  for (const t of db.teams) {
    const totals = teamTotals.get(t.id);
    t.matchesPlayed = totals?.played ?? 0;
    t.matchesWon = totals?.won ?? 0;
    t.matchesLost = totals?.lost ?? 0;
  }

  const tournament = db.tournament;
  tournament.completedLeagueMatches = completedLeague;
  const orange = [...db.playerStatistics].sort((a, b) => b.runs - a.runs)[0];
  const purple = [...db.playerStatistics].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
  tournament.orangeCapPlayerId = orange && orange.runs > 0 ? orange.playerId : null;
  tournament.purpleCapPlayerId = purple && purple.wickets > 0 ? purple.playerId : null;

  if (tournament.finalId) {
    const fm = db.matches.find((m) => m.id === tournament.finalId);
    if (fm?.status === 'completed' && fm.summary?.winnerTeamId) {
      tournament.status = 'completed';
      tournament.championTeamId = fm.summary.winnerTeamId;
      tournament.championTeamCode = fm.summary.winnerTeamCode;
      tournament.runnerUpTeamId =
        fm.summary.winnerTeamId === fm.teamAId ? fm.teamBId : fm.teamAId;
      tournament.runnerUpTeamCode =
        fm.summary.winnerTeamId === fm.teamAId ? fm.teamBCode : fm.teamACode;
    }
  } else if (tournament.qualifier1Id && tournament.eliminatorId && !tournament.qualifier2Id) {
    const q1 = db.matches.find((m) => m.id === tournament.qualifier1Id);
    const elim = db.matches.find((m) => m.id === tournament.eliminatorId);
    if (q1?.status === 'completed' && elim?.status === 'completed' && q1.summary && elim.summary) {
      const q1Winner = q1.summary.winnerTeamId ?? q1.teamAId;
      const q1Loser = q1Winner === q1.teamAId ? q1.teamBId : q1.teamAId;
      const elimWinner = elim.summary.winnerTeamId ?? elim.teamAId;
      const q2Slot = IPL_2025_PLAYOFF_SLOTS.find((s) => s.stage === 'Qualifier 2');
      const q2 = createMatchInDb(db, {
        teamAId: q1Loser,
        teamBId: elimWinner,
        stage: 'Qualifier 2',
        matchNumber: tournament.totalLeagueMatches + 3,
        venue: q2Slot?.venue ?? 'Narendra Modi Stadium',
        city: q2Slot?.city ?? 'Ahmedabad',
        matchDate: q2Slot?.date ?? '2025-06-01',
        startTimeIST: q2Slot?.timeIST ?? '7:30 PM IST',
        maxOvers: 20,
      });
      tournament.qualifier2Id = q2.id;
      tournament.status = 'playoffs';
    }
  } else if (tournament.qualifier1Id && tournament.qualifier2Id && !tournament.finalId) {
    const q1 = db.matches.find((m) => m.id === tournament.qualifier1Id);
    const q2 = db.matches.find((m) => m.id === tournament.qualifier2Id);
    if (q1?.status === 'completed' && q2?.status === 'completed' && q1.summary && q2.summary) {
      const q1Winner = q1.summary.winnerTeamId ?? q1.teamAId;
      const q2Winner = q2.summary.winnerTeamId ?? q2.teamAId;
      const finalSlot = IPL_2025_PLAYOFF_SLOTS.find((s) => s.stage === 'Final');
      const finalMatch = createMatchInDb(db, {
        teamAId: q1Winner,
        teamBId: q2Winner,
        stage: 'Final',
        matchNumber: tournament.totalLeagueMatches + 4,
        venue: finalSlot?.venue ?? 'Narendra Modi Stadium',
        city: finalSlot?.city ?? 'Ahmedabad',
        matchDate: finalSlot?.date ?? '2025-06-03',
        startTimeIST: finalSlot?.timeIST ?? '7:30 PM IST',
        maxOvers: 20,
      });
      tournament.finalId = finalMatch.id;
      tournament.status = 'playoffs';
    }
  }

  tournament.updatedAt = new Date().toISOString();
}

export function bowlMatchDelivery(matchId: string, manualInput?: ManualDeliveryInput) {
  const db = loadDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) throw new Error('Match not found.');
  const out = bowlDeliveryInternal(db, match, manualInput, true);
  if (out.completedNow) recomputeStandingsAndStatsInDb(db);
  saveDb(db);
  emitStore('match', match);
  if (out.completedNow) {
    emitStore('match:completed', match);
    emitStore('tournament');
    emitStore('stats');
  }
  return out;
}

export function simulateMatchOver(matchId: string) {
  const db = loadDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) throw new Error('Match not found.');
  let legalCount = 0;
  let guard = 0;
  let completedNow = false;
  while (legalCount < 6 && guard < 18) {
    guard += 1;
    const out = bowlDeliveryInternal(db, match, undefined, true);
    if (out.ball.isLegalDelivery) legalCount += 1;
    if (out.completedNow) {
      completedNow = true;
      break;
    }
    if (match.status === 'innings_break') break;
    if (out.ball.isLegalDelivery && out.ball.ballInOver === 6) break;
  }
  if (completedNow) recomputeStandingsAndStatsInDb(db);
  saveDb(db);
  emitStore('match', match);
  if (completedNow) {
    emitStore('match:completed', match);
    emitStore('tournament');
    emitStore('stats');
  }
  return { match, completedNow };
}

export function simulateEntireMatch(matchId: string): Match {
  const db = loadDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) throw new Error('Match not found.');
  const done = simulateFullMatchInternal(db, match, true);
  if (done) recomputeStandingsAndStatsInDb(db);
  saveDb(db);
  emitStore('match', match);
  if (done) {
    emitStore('match:completed', match);
    emitStore('tournament');
    emitStore('stats');
  }
  return match;
}

export function conductMatchToss(
  matchId: string,
  opts?: { winnerTeamId?: string; decision?: TossDecision },
) {
  return conductTossRaw(matchId, opts);
}

function generateScheduleInDb(
  db: LocalDatabase,
  format: 'single_round_robin' | 'double_round_robin',
): void {
  const exhibitions = db.matches.filter((m) => m.stage === 'Exhibition');

  if (format === 'double_round_robin') {
    const officialMatches = buildOfficial2025Matches(db.teams);
    db.matches = [...exhibitions, ...officialMatches];
    db.tournament = {
      ...buildInitialTournament(officialMatches.map((m) => m.id)),
      status: 'league',
      format: 'double_round_robin',
      updatedAt: new Date().toISOString(),
    };
    recomputeStandingsAndStatsInDb(db);
    return;
  }

  db.matches = exhibitions;
  const pairs: [Team, Team][] = [];
  for (let i = 0; i < db.teams.length; i++) {
    for (let j = i + 1; j < db.teams.length; j++) {
      pairs.push([db.teams[i]!, db.teams[j]!]);
    }
  }
  const leagueMatchIds: string[] = [];
  pairs.forEach(([teamA, teamB], idx) => {
    const m = createMatchInDb(db, {
      teamAId: teamA.id,
      teamBId: teamB.id,
      stage: 'League',
      matchNumber: idx + 1,
      venue: teamA.homeGround,
      maxOvers: 20,
    });
    leagueMatchIds.push(m.id);
  });

  db.tournament = {
    ...buildInitialTournament(leagueMatchIds),
    status: 'league',
    format,
    totalLeagueMatches: leagueMatchIds.length,
    leagueMatchIds,
    updatedAt: new Date().toISOString(),
  };
  recomputeStandingsAndStatsInDb(db);
}

export function generateTournamentSchedule(
  format: 'single_round_robin' | 'double_round_robin' = 'double_round_robin',
): Tournament {
  const db = loadDb();
  generateScheduleInDb(db, format);
  saveDb(db);
  emitStore('tournament');
  emitStore('match');
  return db.tournament;
}

function generatePlayoffsInDb(db: LocalDatabase): void {
  if (db.tournament.qualifier1Id && db.tournament.eliminatorId) return;
  const sorted = sortPointsTable(db.pointsTable);
  if (sorted.length < 4) throw new Error('Need at least 4 teams in the standings.');
  const t1 = db.teams.find((t) => t.id === sorted[0]!.teamId)!;
  const t2 = db.teams.find((t) => t.id === sorted[1]!.teamId)!;
  const t3 = db.teams.find((t) => t.id === sorted[2]!.teamId)!;
  const t4 = db.teams.find((t) => t.id === sorted[3]!.teamId)!;

  const q1Slot = IPL_2025_PLAYOFF_SLOTS.find((s) => s.stage === 'Qualifier 1');
  const elimSlot = IPL_2025_PLAYOFF_SLOTS.find((s) => s.stage === 'Eliminator');

  const q1 = createMatchInDb(db, {
    teamAId: t1.id,
    teamBId: t2.id,
    stage: 'Qualifier 1',
    matchNumber: db.tournament.totalLeagueMatches + 1,
    venue: q1Slot?.venue ?? 'Maharaja Yadavindra Singh International Cricket Stadium',
    city: q1Slot?.city ?? 'Mullanpur',
    matchDate: q1Slot?.date ?? '2025-05-29',
    startTimeIST: q1Slot?.timeIST ?? '7:30 PM IST',
    maxOvers: 20,
  });
  const elim = createMatchInDb(db, {
    teamAId: t3.id,
    teamBId: t4.id,
    stage: 'Eliminator',
    matchNumber: db.tournament.totalLeagueMatches + 2,
    venue: elimSlot?.venue ?? 'Maharaja Yadavindra Singh International Cricket Stadium',
    city: elimSlot?.city ?? 'Mullanpur',
    matchDate: elimSlot?.date ?? '2025-05-30',
    startTimeIST: elimSlot?.timeIST ?? '7:30 PM IST',
    maxOvers: 20,
  });
  db.tournament.qualifier1Id = q1.id;
  db.tournament.eliminatorId = elim.id;
  db.tournament.status = 'playoffs';
  db.tournament.updatedAt = new Date().toISOString();
}

export function simulateNextTournamentMatch(): Match {
  const db = loadDb();
  if (db.tournament.status === 'not_started') {
    generateScheduleInDb(db, 'double_round_robin');
  }
  const nextLeague = db.matches
    .filter((m) => m.stage === 'League' && m.status !== 'completed')
    .sort((a, b) => a.matchNumber - b.matchNumber)[0];

  if (nextLeague) {
    simulateFullMatchInternal(db, nextLeague, false);
    recomputeStandingsAndStatsInDb(db);
    if (
      db.tournament.completedLeagueMatches >= db.tournament.totalLeagueMatches &&
      !db.tournament.qualifier1Id
    ) {
      generatePlayoffsInDb(db);
    }
    saveDb(db);
    emitStore('tournament');
    emitStore('stats');
    emitStore('match');
    return nextLeague;
  }

  if (!db.tournament.qualifier1Id || !db.tournament.eliminatorId) {
    generatePlayoffsInDb(db);
  }
  const order = [
    db.tournament.qualifier1Id,
    db.tournament.eliminatorId,
    db.tournament.qualifier2Id,
    db.tournament.finalId,
  ].filter((id): id is string => Boolean(id));

  for (const pid of order) {
    const pm = db.matches.find((m) => m.id === pid);
    if (pm && pm.status !== 'completed') {
      simulateFullMatchInternal(db, pm, true);
      recomputeStandingsAndStatsInDb(db);
      saveDb(db);
      emitStore('tournament');
      emitStore('stats');
      emitStore('match');
      return pm;
    }
  }
  throw new Error('All tournament matches and playoffs are already completed.');
}

export function simulateEntireLeague(): Tournament {
  const db = loadDb();
  if (db.tournament.status === 'not_started') {
    generateScheduleInDb(db, 'double_round_robin');
  }
  const pending = db.matches
    .filter((m) => m.stage === 'League' && m.status !== 'completed')
    .sort((a, b) => a.matchNumber - b.matchNumber);

  for (const m of pending) {
    simulateFullMatchInternal(db, m, false);
  }
  recomputeStandingsAndStatsInDb(db);
  if (!db.tournament.qualifier1Id) {
    generatePlayoffsInDb(db);
  }
  saveDb(db);
  emitStore('tournament');
  emitStore('stats');
  emitStore('match');
  return db.tournament;
}

export function resetTournamentOnly(): Tournament {
  const db = loadDb();
  db.matches = [];
  db.ballByBall = [];
  db.playerStatistics = [];
  db.tournament = buildInitialTournament();
  recomputeStandingsAndStatsInDb(db);
  saveDb(db);
  emitStore('tournament');
  emitStore('stats');
  emitStore('match');
  return db.tournament;
}

export function deleteMatchById(matchId: string): void {
  const db = loadDb();
  db.matches = db.matches.filter((m) => m.id !== matchId);
  db.ballByBall = db.ballByBall.filter((b) => b.matchId !== matchId);
  recomputeStandingsAndStatsInDb(db);
  saveDb(db);
  emitStore('tournament');
  emitStore('stats');
  emitStore('match');
}

export function getLeaderboards() {
  const stats = loadDb().playerStatistics;
  const orangeCap = [...stats]
    .filter((s) => s.runs > 0)
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate);
  const purpleCap = [...stats]
    .filter((s) => s.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
  const mostSixes = [...stats]
    .filter((s) => s.sixes > 0)
    .sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)
    .slice(0, 15);
  const mostFours = [...stats]
    .filter((s) => s.fours > 0)
    .sort((a, b) => b.fours - a.fours || b.runs - a.runs)
    .slice(0, 15);
  const minBallsSR = stats.some((s) => s.ballsFaced >= 40) ? 40 : 10;
  const bestStrikeRate = [...stats]
    .filter((s) => s.ballsFaced >= minBallsSR)
    .sort((a, b) => b.strikeRate - a.strikeRate || b.runs - a.runs)
    .slice(0, 15);
  const minBallsEcon = stats.some((s) => s.ballsBowled >= 48) ? 48 : 12;
  const bestEconomy = [...stats]
    .filter((s) => s.ballsBowled >= minBallsEcon)
    .sort((a, b) => a.economy - b.economy || b.wickets - a.wickets)
    .slice(0, 15);

  return {
    all: stats,
    orangeCap,
    purpleCap,
    orangeCapRanked: rankWithTies(orangeCap, (s) => s.runs),
    purpleCapRanked: rankWithTies(purpleCap, (s) => s.wickets),
    mostSixes,
    mostFours,
    bestStrikeRate,
    bestEconomy,
  };
}

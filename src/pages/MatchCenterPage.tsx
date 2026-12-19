import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calendar, FastForward, MapPin, Play, RotateCcw, Search } from 'lucide-react';
import { formatOvers } from '../lib/format';
import { IPL_2025_PLAYOFF_SLOTS } from '../store/ipl2025Fixtures';
import { loadDb, subscribeStore } from '../store/localDb';
import {
  generateTournamentSchedule,
  simulateEntireMatch,
} from '../store/tournamentEngine';
import { MediaBanner } from '../components/MediaBanner';
import { TeamLogo } from '../components/TeamLogo';

const AERIAL_STADIUM = '/src/assets/images/stadium_pitch_aerial_1797660919095.jpg';

function formatFixtureDate(isoDate?: string): string {
  if (!isoDate) return 'TBD';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function MatchCenterPage() {
  const navigate = useNavigate();
  const [snap, setSnap] = useState(() => {
    const db = loadDb();
    return { teams: db.teams, matches: db.matches, tournament: db.tournament };
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'upcoming' | 'completed' | 'playoffs'>('all');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [simulatingId, setSimulatingId] = useState<string | null>(null);

  const refresh = () => {
    const db = loadDb();
    setSnap({ teams: [...db.teams], matches: [...db.matches], tournament: db.tournament });
  };

  useEffect(() => {
    const unsubM = subscribeStore('match', refresh);
    const unsubT = subscribeStore('tournament', refresh);
    return () => {
      unsubM();
      unsubT();
    };
  }, []);

  const handleLoadOfficialSchedule = () => {
    setError(null);
    try {
      generateTournamentSchedule('double_round_robin');
      setNotice('Official TATA IPL 2025 schedule (70 league fixtures) loaded.');
      window.setTimeout(() => setNotice(null), 3500);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load official 2025 fixtures.');
    }
  };

  const handleQuickSim = (e: React.MouseEvent, matchId: string) => {
    e.stopPropagation();
    setError(null);
    setSimulatingId(matchId);
    try {
      simulateEntireMatch(matchId);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulatingId(null);
    }
  };

  const counts = useMemo(() => {
    const leagueOrPlayoff = snap.matches.filter((m) => m.stage !== 'Exhibition');
    return {
      all: leagueOrPlayoff.length,
      upcoming: leagueOrPlayoff.filter((m) => m.status !== 'completed').length,
      completed: leagueOrPlayoff.filter((m) => m.status === 'completed').length,
      playoffs: leagueOrPlayoff.filter((m) => m.stage !== 'League').length,
    };
  }, [snap.matches]);

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snap.matches
      .filter((m) => m.stage !== 'Exhibition')
      .filter((m) => {
        if (tab === 'upcoming') return m.status !== 'completed';
        if (tab === 'completed') return m.status === 'completed';
        if (tab === 'playoffs') return m.stage !== 'League';
        return true;
      })
      .filter((m) => {
        if (teamFilter === 'ALL') return true;
        return m.teamACode === teamFilter || m.teamBCode === teamFilter;
      })
      .filter((m) => {
        if (!q) return true;
        return (
          m.teamACode.toLowerCase().includes(q) ||
          m.teamBCode.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q) ||
          (m.city ?? '').toLowerCase().includes(q) ||
          String(m.matchNumber).includes(q)
        );
      })
      .sort((a, b) => a.matchNumber - b.matchNumber);
  }, [snap.matches, tab, teamFilter, search]);

  const playoffSlotsCreated = snap.matches.filter(
    (m) =>
      m.stage === 'Qualifier 1' ||
      m.stage === 'Eliminator' ||
      m.stage === 'Qualifier 2' ||
      m.stage === 'Final',
  );

  return (
    <div className="space-y-6">
      <MediaBanner
        src={AERIAL_STADIUM}
        alt="Aerial view of floodlit circular cricket stadium"
        heightClass="min-h-[175px]"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-[#E5B94C]">
              Official TATA IPL 2025 Schedule · 70 League Matches + 4 Playoffs
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F8F7FB]">
              IPL 2025 Match Center
            </h1>
            <p className="text-sm text-[#C2C1D4]">
              Every official league fixture with real dates, IST times, stadiums, and cities.
              Simulate matches ball-by-ball or instantly — simulated outcomes are clearly separated
              from real-world 2025 reference results.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/tournament')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold hover:bg-[#F0C860] cursor-pointer whitespace-nowrap"
            >
              <span>Points Table & Playoffs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleLoadOfficialSchedule}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#3A3954] bg-[#12121D]/90 text-xs text-[#C9C8D6] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset 2025 Schedule</span>
            </button>
          </div>
        </div>
      </MediaBanner>

      {notice && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 text-xs text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/40 bg-[#1C1014] text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Official Playoff Venues Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {IPL_2025_PLAYOFF_SLOTS.map((slot) => {
          const liveMatch = playoffSlotsCreated.find((m) => m.stage === slot.stage);
          return (
            <div
              key={slot.stage}
              onClick={() => liveMatch && navigate(`/match/${liveMatch.id}`)}
              className={`rounded-xl bg-[#101018] border p-3.5 space-y-1 transition-colors ${
                liveMatch
                  ? 'border-[#E5B94C]/45 hover:border-[#E5B94C] cursor-pointer'
                  : 'border-[#232334]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#E5B94C]">{slot.stage}</span>
                <span className="text-[10px] font-mono text-[#8E8DA3] tabular-nums">
                  {formatFixtureDate(slot.date)}
                </span>
              </div>
              <div className="text-xs text-[#D8D7E4] font-medium truncate">
                {liveMatch ? `${liveMatch.teamACode} vs ${liveMatch.teamBCode}` : 'TBD after League'}
              </div>
              <div className="text-[11px] text-[#7D7C91] truncate">
                {slot.venue}, {slot.city}
              </div>
            </div>
          );
        })}
      </section>

      {/* Filter Toolbar + Fixtures List */}
      <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#232334] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161622] rounded-lg w-fit">
            {(
              [
                ['all', `All (${counts.all})`],
                ['upcoming', `Upcoming (${counts.upcoming})`],
                ['completed', `Completed (${counts.completed})`],
                ['playoffs', `Playoffs (${counts.playoffs})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  tab === key ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7D7C91] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team, venue, city..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#161622] border border-[#26263A] text-xs text-[#F4F3F8] focus:outline-none focus:border-[#E5B94C] w-52"
              />
            </div>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter fixtures by team"
              className="px-3 py-1.5 rounded-lg bg-[#161622] border border-[#26263A] text-xs text-[#F4F3F8]"
            >
              <option value="ALL">All 10 Franchises</option>
              {snap.teams.map((t) => (
                <option key={t.id} value={t.code}>
                  {t.code} — {t.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredMatches.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#A6A5B8]">No IPL 2025 fixtures match your filter.</p>
            {counts.all === 0 && (
              <button
                type="button"
                onClick={handleLoadOfficialSchedule}
                className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
              >
                Load Official 2025 Fixtures
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#1A1A28] max-h-[680px] overflow-y-auto">
            {filteredMatches.map((m) => {
              const scoreA =
                m.innings1?.battingTeamCode === m.teamACode
                  ? `${m.innings1.runs}/${m.innings1.wickets} (${formatOvers(m.innings1.legalBalls)})`
                  : m.innings2?.battingTeamCode === m.teamACode
                    ? `${m.innings2.runs}/${m.innings2.wickets} (${formatOvers(m.innings2.legalBalls)})`
                    : null;
              const scoreB =
                m.innings1?.battingTeamCode === m.teamBCode
                  ? `${m.innings1.runs}/${m.innings1.wickets} (${formatOvers(m.innings1.legalBalls)})`
                  : m.innings2?.battingTeamCode === m.teamBCode
                    ? `${m.innings2.runs}/${m.innings2.wickets} (${formatOvers(m.innings2.legalBalls)})`
                    : null;

              return (
                <div
                  key={m.id}
                  onClick={() => navigate(`/match/${m.id}`)}
                  className="px-5 py-4 hover:bg-[#141422] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8E8DA3]">
                      <span className="font-mono text-[#E5B94C] font-semibold tabular-nums">
                        {m.stage === 'League' ? `Match #${m.matchNumber}` : m.stage}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#7D7C91]" />
                        <span>
                          {formatFixtureDate(m.matchDate)}
                          {m.startTimeIST ? ` · ${m.startTimeIST}` : ''}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#7D7C91] shrink-0" />
                        <span className="truncate">
                          {m.venue}
                          {m.city ? `, ${m.city}` : ''}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <div className="flex items-center gap-2">
                        <TeamLogo code={m.teamACode} size={26} />
                        <span className="font-display text-lg font-bold tracking-wide text-[#F8F7FB]">
                          {m.teamACode}
                        </span>
                        {scoreA && (
                          <span className="font-mono text-xs text-[#E5B94C] tabular-nums">
                            {scoreA}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#66657A]">vs</span>
                      <div className="flex items-center gap-2">
                        <TeamLogo code={m.teamBCode} size={26} />
                        <span className="font-display text-lg font-bold tracking-wide text-[#F8F7FB]">
                          {m.teamBCode}
                        </span>
                        {scoreB && (
                          <span className="font-mono text-xs text-[#E5B94C] tabular-nums">
                            {scoreB}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Clear separation between Simulated result and Historical 2025 reference */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px]">
                      {m.status === 'completed' && m.summary && (
                        <span className="text-emerald-400 font-medium">
                          Simulated: {m.summary.headline}
                        </span>
                      )}
                      {m.historicalResult && (
                        <span className="text-[#7D7C91]">
                          Real 2025 ref: {m.historicalResult}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {m.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={simulatingId === m.id}
                        onClick={(e) => handleQuickSim(e, m.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3A3954] bg-[#161624] hover:border-[#7C3AED] text-[#C4B5FD] text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-40"
                      >
                        <FastForward className="w-3 h-3" />
                        <span>{simulatingId === m.id ? 'Simming...' : 'Quick Sim'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/match/${m.id}`);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        m.status === 'completed'
                          ? 'border border-[#2C2B40] text-[#D8D7E4] hover:border-[#E5B94C]'
                          : 'bg-[#E5B94C] text-[#0B0A08] hover:bg-[#F0C860]'
                      }`}
                    >
                      {m.status === 'completed' ? (
                        <>
                          <span>Scorecard</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>{m.status === 'live' ? 'Resume Live' : 'Play / Sim'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

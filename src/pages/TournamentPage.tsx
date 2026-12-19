import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FastForward, Play, RotateCcw, Trophy } from 'lucide-react';
import { formatOvers } from '../lib/format';
import { getPreferences, savePreferences, subscribeStore } from '../store/localDb';
import { getTournamentSnapshot } from '../store/queries';
import {
  generateTournamentSchedule,
  resetTournamentOnly,
  simulateEntireLeague,
  simulateNextTournamentMatch,
} from '../store/tournamentEngine';
import { MediaBanner } from '../components/MediaBanner';
import { TeamLogo } from '../components/TeamLogo';

const TROPHY_IMG = '/src/assets/images/trophy_championship_1797660917061.jpg';

export function TournamentPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getTournamentSnapshot());
  const [error, setError] = useState<string | null>(null);
  const [format, setFormat] = useState<'single_round_robin' | 'double_round_robin'>(
    () => getPreferences().preferredTournamentFormat,
  );
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'pending' | 'completed'>('all');

  useEffect(() => {
    const refresh = () => setData(getTournamentSnapshot());
    return subscribeStore('tournament', refresh);
  }, []);

  const act = (fn: () => unknown) => {
    setError(null);
    try {
      fn();
      setData(getTournamentSnapshot());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const { tournament, pointsTable, matches } = data;
  const leagueMatches = matches.filter((m) => m.stage === 'League');
  const playoffMatchById = (id: string | null) =>
    id ? matches.find((m) => m.id === id) ?? null : null;

  const q1 = playoffMatchById(tournament.qualifier1Id);
  const elim = playoffMatchById(tournament.eliminatorId);
  const q2 = playoffMatchById(tournament.qualifier2Id);
  const finalMatch = playoffMatchById(tournament.finalId);

  const visibleLeague = leagueMatches.filter((m) => {
    if (scheduleFilter === 'pending') return m.status !== 'completed';
    if (scheduleFilter === 'completed') return m.status === 'completed';
    return true;
  });

  return (
    <div className="space-y-6">
      <MediaBanner src={TROPHY_IMG} alt="Gold T20 championship trophy" heightClass="min-h-[200px]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#E5B94C]">
              Season {tournament.seasonYear} · {tournament.completedLeagueMatches} /{' '}
              {tournament.totalLeagueMatches} League Matches Played
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F8F7FB]">
              {tournament.championTeamCode
                ? `${tournament.championTeamCode} — IPL ARENA Champions`
                : 'Tournament & Playoffs'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {tournament.status === 'not_started' && (
              <>
                <select
                  value={format}
                  onChange={(e) => {
                    const next =
                      e.target.value === 'double_round_robin'
                        ? 'double_round_robin'
                        : 'single_round_robin';
                    setFormat(next);
                    savePreferences({ preferredTournamentFormat: next });
                  }}
                  aria-label="Tournament schedule format"
                  className="px-3 py-2 rounded-lg bg-[#14141F] border border-[#3A3954] text-xs text-white"
                >
                  <option value="double_round_robin">Official 70-Match IPL 2025 Schedule</option>
                  <option value="single_round_robin">45-Match Quick League (Single RR)</option>
                </select>
                <button
                  type="button"
                  onClick={() => act(() => generateTournamentSchedule(format))}
                  className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold hover:bg-[#F0C860] cursor-pointer whitespace-nowrap"
                >
                  Generate Schedule
                </button>
              </>
            )}

            {tournament.status !== 'completed' && tournament.status !== 'not_started' && (
              <>
                <button
                  type="button"
                  onClick={() => act(() => simulateNextTournamentMatch())}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold hover:bg-[#F0C860] cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Simulate Next Match</span>
                </button>
                {tournament.status === 'league' && (
                  <button
                    type="button"
                    onClick={() => act(() => simulateEntireLeague())}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>Sim Entire League</span>
                  </button>
                )}
              </>
            )}

            {tournament.status !== 'not_started' && (
              <button
                type="button"
                onClick={() => act(() => resetTournamentOnly())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2E2E44] bg-[#101018] text-xs text-[#A6A5B8] hover:text-red-300 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </MediaBanner>

      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/40 bg-[#1C1014] text-sm text-red-300">
          {error}
        </div>
      )}

      {(q1 || elim || q2 || finalMatch) && (
        <section className="rounded-2xl bg-[#101018] border border-[#232334] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold tracking-wide flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#E5B94C]" />
              <span>Playoffs Bracket</span>
            </h2>
            {tournament.championTeamCode && (
              <span className="text-sm font-semibold text-[#E5B94C]">
                Champion: {tournament.championTeamCode}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              { label: 'Qualifier 1 (1st vs 2nd)', match: q1 },
              { label: 'Eliminator (3rd vs 4th)', match: elim },
              { label: 'Qualifier 2', match: q2 },
              { label: 'Grand Final', match: finalMatch },
            ].map(({ label, match }) => (
              <div
                key={label}
                onClick={() => match && navigate(`/match/${match.id}`)}
                className={`rounded-xl border p-4 space-y-3 ${
                  match
                    ? 'bg-[#151422] border-[#2E2D44] hover:border-[#E5B94C]/60 cursor-pointer'
                    : 'bg-[#0E0E15] border-[#1F1F2E] opacity-60'
                }`}
              >
                <div className="text-xs font-medium text-[#E5B94C]">{label}</div>
                {match ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-semibold">
                        <TeamLogo code={match.teamACode} size={22} />
                        {match.teamACode}
                      </span>
                      <span className="font-mono text-xs text-[#C9C8D6] tabular-nums">
                        {match.innings1?.battingTeamCode === match.teamACode
                          ? `${match.innings1.runs}/${match.innings1.wickets}`
                          : match.innings2?.battingTeamCode === match.teamACode
                            ? `${match.innings2.runs}/${match.innings2.wickets}`
                            : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-semibold">
                        <TeamLogo code={match.teamBCode} size={22} />
                        {match.teamBCode}
                      </span>
                      <span className="font-mono text-xs text-[#C9C8D6] tabular-nums">
                        {match.innings1?.battingTeamCode === match.teamBCode
                          ? `${match.innings1.runs}/${match.innings1.wickets}`
                          : match.innings2?.battingTeamCode === match.teamBCode
                            ? `${match.innings2.runs}/${match.innings2.wickets}`
                            : '—'}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#232334] text-[11px] text-[#9E9DB3]">
                      {match.status === 'completed'
                        ? match.summary?.headline
                        : 'Click to open match & simulate'}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-[#66657A] py-4">Awaiting previous result</div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold tracking-wide">Official Points Table</h2>
          <span className="text-xs text-[#8E8DA3]">Top 4 qualify for playoffs</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                <th className="py-3 px-5 text-left font-medium">Pos</th>
                <th className="py-3 px-4 text-left font-medium">Franchise</th>
                <th className="py-3 px-3 text-right font-medium">M</th>
                <th className="py-3 px-3 text-right font-medium">W</th>
                <th className="py-3 px-3 text-right font-medium">L</th>
                <th className="py-3 px-3 text-right font-medium">T</th>
                <th className="py-3 px-4 text-right font-medium">NRR</th>
                <th className="py-3 px-4 text-right font-medium">Pts</th>
                <th className="py-3 px-5 text-right font-medium">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A28]">
              {pointsTable.map((row, idx) => (
                <tr
                  key={row.id}
                  onClick={() => navigate(`/teams/${row.teamId}`)}
                  className={`hover:bg-[#141420] cursor-pointer transition-colors ${
                    idx < 4 ? 'bg-[#12121E]/60' : ''
                  }`}
                >
                  <td className="py-3 px-5 font-mono text-xs tabular-nums text-[#E5B94C]">
                    {idx + 1}
                    {idx < 4 ? ' Q' : ''}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <TeamLogo code={row.teamCode} size={26} />
                      <span className="font-medium text-[#F4F3F8]">{row.teamName}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#C9C8D6]">
                    {row.played}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-emerald-400">
                    {row.won}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#A6A5B8]">
                    {row.lost}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#8E8DA3]">
                    {row.tied}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#D8D7E4]">
                    {row.netRunRate >= 0
                      ? `+${row.netRunRate.toFixed(3)}`
                      : row.netRunRate.toFixed(3)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-sm font-semibold tabular-nums text-[#E5B94C]">
                    {row.points}
                  </td>
                  <td className="py-3 px-5">
                    <div className="flex items-center justify-end gap-1 font-mono text-[11px]">
                      {row.recentForm.length === 0 ? (
                        <span className="text-[#66657A]">—</span>
                      ) : (
                        row.recentForm.map((f, i) => (
                          <span
                            key={i}
                            className={`w-5 h-5 rounded flex items-center justify-center font-semibold ${
                              f === 'W'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : f === 'L'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-zinc-700 text-zinc-200'
                            }`}
                          >
                            {f}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold tracking-wide">
            League Schedule ({visibleLeague.length})
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#161622] rounded-lg">
            {([
              ['all', 'All'],
              ['pending', 'Upcoming'],
              ['completed', 'Completed'],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScheduleFilter(k)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  scheduleFilter === k ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visibleLeague.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#8E8DA3]">
            {tournament.status === 'not_started'
              ? 'Click "Generate Schedule" above to create the full IPL league fixture list.'
              : 'No matches match this filter.'}
          </div>
        ) : (
          <div className="divide-y divide-[#1A1A28] max-h-[460px] overflow-y-auto">
            {visibleLeague.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/match/${m.id}`)}
                className="px-6 py-3.5 hover:bg-[#141422] transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-[#7D7C91] w-8 tabular-nums">
                    #{m.matchNumber}
                  </span>
                  <div className="flex items-center gap-2">
                    <TeamLogo code={m.teamACode} size={22} />
                    <span className="font-semibold text-sm">{m.teamACode}</span>
                  </div>
                  <span className="text-xs text-[#66657A]">vs</span>
                  <div className="flex items-center gap-2">
                    <TeamLogo code={m.teamBCode} size={22} />
                    <span className="font-semibold text-sm">{m.teamBCode}</span>
                  </div>
                  <span className="hidden md:inline text-xs text-[#7D7C91]">
                    · {m.matchDate ? `${m.matchDate} · ` : ''}{m.venue}{m.city ? `, ${m.city}` : ''}
                  </span>
                </div>

                <div className="text-xs font-mono tabular-nums">
                  {m.status === 'completed' ? (
                    <span className="text-emerald-400">
                      {m.summary?.headline} ({m.innings1?.runs}/{m.innings1?.wickets} vs{' '}
                      {m.innings2?.runs}/{m.innings2?.wickets} · {formatOvers(m.innings2?.legalBalls ?? 0)} ov)
                    </span>
                  ) : (
                    <span className="text-[#E5B94C]">Play / Simulate →</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

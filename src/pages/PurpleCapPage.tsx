import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatOvers } from '../lib/format';
import { subscribeStore } from '../store/localDb';
import { getLeaderboards } from '../store/tournamentEngine';
import { MediaBanner } from '../components/MediaBanner';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

const BOWL_IMG = '/src/assets/images/cricket_bowler_action_1797660918862.jpg';

export function PurpleCapPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getLeaderboards());

  useEffect(() => {
    const refresh = () => setData(getLeaderboards());
    return subscribeStore('stats', refresh);
  }, []);

  const ranked = data.purpleCapRanked;
  const leader = ranked[0]?.item ?? null;

  return (
    <div className="space-y-6">
      <MediaBanner src={BOWL_IMG} alt="Purple Cap bowling leader" heightClass="min-h-[195px]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {leader && (
              <PlayerAvatar
                player={{
                  name: leader.playerName,
                  role: leader.role,
                  jerseyNumber: 0,
                  teamCode: leader.teamCode,
                  isKohli: leader.playerName === 'Virat Kohli',
                }}
                size="lg"
                className="ring-2 ring-[#A78BFA]/70 shrink-0"
              />
            )}
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-[#A78BFA]">
                IPL 2025 · Purple Cap Standings
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white truncate leading-tight">
                {leader ? leader.playerName : 'Purple Cap Leaderboard'}
              </h1>
              <div className="font-mono text-sm text-[#DDD6FE] tabular-nums">
                {leader
                  ? `${leader.wickets} wkts · ${formatOvers(leader.ballsBowled)} ov · Econ ${leader.economy.toFixed(2)} · Best ${leader.bestBowlingWickets}/${leader.bestBowlingRuns}`
                  : 'Simulate matches in Match Center to track live wicket-takers'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/orange-cap')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#F59E0B]/50 bg-[#1F180D]/90 text-xs font-medium text-[#FDE68A] hover:border-[#F59E0B] cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <span>Orange Cap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </MediaBanner>

      <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-wide text-[#F8F7FB]">
              Most Wickets ({ranked.length})
            </h2>
            <p className="text-xs text-[#8E8DA3]">
              Tied wicket totals share the same rank (e.g. 1, 2, 2, 4).
            </p>
          </div>
        </div>

        {ranked.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#A6A5B8]">No bowling statistics recorded yet.</p>
            <button
              type="button"
              onClick={() => navigate('/match')}
              className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
            >
              Simulate Matches in Match Center
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">Rank</th>
                  <th className="py-3 px-4 text-left font-medium">Player</th>
                  <th className="py-3 px-4 text-left font-medium">Team</th>
                  <th className="py-3 px-3 text-right font-medium">Mat</th>
                  <th className="py-3 px-3 text-right font-medium">Wkts</th>
                  <th className="py-3 px-3 text-right font-medium">Econ</th>
                  <th className="py-3 px-3 text-right font-medium">Avg</th>
                  <th className="py-3 px-5 text-right font-medium">Best</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {ranked.map(({ rank, tied, item: s }) => (
                  <tr
                    key={s.id}
                    className={`hover:bg-[#141420] transition-colors ${
                      rank === 1 ? 'bg-[#19142B]/60' : ''
                    }`}
                  >
                    <td className="py-3 px-5 font-mono text-xs font-semibold tabular-nums text-[#A78BFA]">
                      {rank}
                      {tied ? '=' : ''}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          player={{
                            name: s.playerName,
                            role: s.role,
                            jerseyNumber: 0,
                            teamCode: s.teamCode,
                            isKohli: s.playerName === 'Virat Kohli',
                          }}
                          size="sm"
                        />
                        <div>
                          <div className="font-medium text-[#F4F3F8]">{s.playerName}</div>
                          <div className="text-[11px] text-[#7D7C91]">{s.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-2 text-xs text-[#C9C8D6]">
                        {s.teamCode && <TeamLogo code={s.teamCode} size={22} />}
                        <span>{s.teamCode ?? 'FA'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                      {s.matches}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-sm font-bold text-[#A78BFA] tabular-nums">
                      {s.wickets}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                      {s.economy.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                      {s.bowlingAverage.toFixed(2)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-[#F4F3F8] tabular-nums">
                      {s.bestBowlingWickets}/{s.bestBowlingRuns}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

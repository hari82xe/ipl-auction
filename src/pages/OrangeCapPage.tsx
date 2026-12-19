import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { subscribeStore } from '../store/localDb';
import { getLeaderboards } from '../store/tournamentEngine';
import { MediaBanner } from '../components/MediaBanner';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

const BAT_IMG = '/src/assets/images/cricket_batsman_action_1797660917230.jpg';

export function OrangeCapPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getLeaderboards());

  useEffect(() => {
    const refresh = () => setData(getLeaderboards());
    return subscribeStore('stats', refresh);
  }, []);

  const ranked = data.orangeCapRanked;
  const leader = ranked[0]?.item ?? null;

  return (
    <div className="space-y-6">
      <MediaBanner src={BAT_IMG} alt="Orange Cap batting leader" heightClass="min-h-[195px]">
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
                className="ring-2 ring-[#F59E0B]/70 shrink-0"
              />
            )}
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-[#F59E0B]">
                IPL 2025 · Orange Cap Standings
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white truncate leading-tight">
                {leader ? leader.playerName : 'Orange Cap Leaderboard'}
              </h1>
              <div className="font-mono text-sm text-[#FDE68A] tabular-nums">
                {leader
                  ? `${leader.runs} runs · ${leader.matches} mat · HS ${leader.highestScore}${leader.highestScoreNotOut ? '*' : ''} · Avg ${leader.average.toFixed(1)} · SR ${leader.strikeRate.toFixed(1)}`
                  : 'Simulate matches in Match Center to track live run-scorers'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/purple-cap')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#A78BFA]/50 bg-[#1A152C]/90 text-xs font-medium text-[#DDD6FE] hover:border-[#A78BFA] cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <span>Purple Cap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </MediaBanner>

      <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-wide text-[#F8F7FB]">
              Most Runs ({ranked.length})
            </h2>
            <p className="text-xs text-[#8E8DA3]">
              Tied run totals share the same rank (e.g. 1, 2, 2, 4).
            </p>
          </div>
        </div>

        {ranked.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#A6A5B8]">No batting statistics recorded yet.</p>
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
                  <th className="py-3 px-3 text-right font-medium">Runs</th>
                  <th className="py-3 px-3 text-right font-medium">HS</th>
                  <th className="py-3 px-3 text-right font-medium">Avg</th>
                  <th className="py-3 px-3 text-right font-medium">SR</th>
                  <th className="py-3 px-3 text-right font-medium">4s</th>
                  <th className="py-3 px-5 text-right font-medium">6s</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {ranked.map(({ rank, tied, item: s }) => (
                  <tr
                    key={s.id}
                    className={`hover:bg-[#141420] transition-colors ${
                      rank === 1 ? 'bg-[#1F180D]/60' : ''
                    }`}
                  >
                    <td className="py-3 px-5 font-mono text-xs font-semibold tabular-nums text-[#F59E0B]">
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
                    <td className="py-3 px-3 text-right font-mono text-sm font-bold text-[#F59E0B] tabular-nums">
                      {s.runs}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#F4F3F8] tabular-nums">
                      {s.highestScore}
                      {s.highestScoreNotOut ? '*' : ''}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                      {s.average.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                      {s.strikeRate.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                      {s.fours}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs text-[#A78BFA] tabular-nums">
                      {s.sixes}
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

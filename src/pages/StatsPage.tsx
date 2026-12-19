import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatOvers } from '../lib/format';
import { subscribeStore } from '../store/localDb';
import { getLeaderboards } from '../store/tournamentEngine';
import { MediaBanner } from '../components/MediaBanner';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

const BAT_IMG = '/src/assets/images/cricket_batsman_action_1797660917230.jpg';
const BOWL_IMG = '/src/assets/images/cricket_bowler_action_1797660918862.jpg';

type BoardKey = 'orangeCap' | 'purpleCap' | 'mostSixes' | 'mostFours' | 'bestStrikeRate' | 'bestEconomy';

const BOARDS: { key: BoardKey; label: string }[] = [
  { key: 'orangeCap', label: 'Orange Cap' },
  { key: 'purpleCap', label: 'Purple Cap' },
  { key: 'mostSixes', label: 'Most Sixes' },
  { key: 'mostFours', label: 'Most Fours' },
  { key: 'bestStrikeRate', label: 'Best Strike Rate' },
  { key: 'bestEconomy', label: 'Best Economy' },
];

export function StatsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getLeaderboards());
  const [board, setBoard] = useState<BoardKey>('orangeCap');

  useEffect(() => {
    const refresh = () => setData(getLeaderboards());
    return subscribeStore('stats', refresh);
  }, []);

  const orange = data.orangeCap[0];
  const purple = data.purpleCap[0];
  const rows = data[board];
  const isBowling = board === 'purpleCap' || board === 'bestEconomy';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
          Player Statistics & Leaderboards
        </h1>
        <p className="text-sm text-[#9E9DB3]">
          Live batting and bowling records updated automatically after every completed match.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div
          onClick={() => navigate('/orange-cap')}
          className="cursor-pointer rounded-2xl transition-transform hover:scale-[1.005]"
        >
        <MediaBanner src={BAT_IMG} alt="Cricket batter hitting cover drive" heightClass="min-h-[210px]">
          <div className="flex items-center gap-4">
            {orange && (
              <PlayerAvatar
                player={{
                  name: orange.playerName,
                  role: orange.role,
                  jerseyNumber: 0,
                  teamCode: orange.teamCode,
                  isKohli: orange.playerName === 'Virat Kohli',
                }}
                size="lg"
                className="ring-2 ring-[#F59E0B]/60"
              />
            )}
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-semibold text-[#F59E0B]">Orange Cap Leader</div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-white truncate">
                {orange ? orange.playerName : 'No data yet'}
              </div>
              <div className="font-mono text-sm text-[#FDE68A] tabular-nums">
                {orange
                  ? `${orange.runs} runs · ${orange.matches} mat · SR ${orange.strikeRate} · ${orange.fours}×4 · ${orange.sixes}×6`
                  : 'Simulate a match to populate batting leaderboards'}
              </div>
            </div>
          </div>
        </MediaBanner>
        </div>

        <div
          onClick={() => navigate('/purple-cap')}
          className="cursor-pointer rounded-2xl transition-transform hover:scale-[1.005]"
        >
        <MediaBanner src={BOWL_IMG} alt="Fast bowler leaping in delivery stride" heightClass="min-h-[210px]">
          <div className="flex items-center gap-4">
            {purple && (
              <PlayerAvatar
                player={{
                  name: purple.playerName,
                  role: purple.role,
                  jerseyNumber: 0,
                  teamCode: purple.teamCode,
                  isKohli: purple.playerName === 'Virat Kohli',
                }}
                size="lg"
                className="ring-2 ring-[#A78BFA]/60"
              />
            )}
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-semibold text-[#A78BFA]">Purple Cap Leader</div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-white truncate">
                {purple ? purple.playerName : 'No data yet'}
              </div>
              <div className="font-mono text-sm text-[#DDD6FE] tabular-nums">
                {purple
                  ? `${purple.wickets} wkts · ${formatOvers(purple.ballsBowled)} ov · Econ ${purple.economy} · Best ${purple.bestBowlingWickets}/${purple.bestBowlingRuns}`
                  : 'Simulate a match to populate bowling leaderboards'}
              </div>
            </div>
          </div>
        </MediaBanner>
        </div>
      </div>

      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center gap-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161622] rounded-lg">
            {BOARDS.map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={() => setBoard(b.key)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  board === b.key
                    ? 'bg-[#252438] text-[#E5B94C]'
                    : 'text-[#9E9DB3] hover:text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#8E8DA3]">
            Complete matches in the Match Center or Tournament to populate player records.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">#</th>
                  <th className="py-3 px-4 text-left font-medium">Player</th>
                  <th className="py-3 px-3 text-right font-medium">Mat</th>
                  {isBowling ? (
                    <>
                      <th className="py-3 px-3 text-right font-medium">O</th>
                      <th className="py-3 px-3 text-right font-medium">Wkts</th>
                      <th className="py-3 px-3 text-right font-medium">Econ</th>
                      <th className="py-3 px-3 text-right font-medium">Avg</th>
                      <th className="py-3 px-5 text-right font-medium">Best</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-3 text-right font-medium">Runs</th>
                      <th className="py-3 px-3 text-right font-medium">HS</th>
                      <th className="py-3 px-3 text-right font-medium">Avg</th>
                      <th className="py-3 px-3 text-right font-medium">SR</th>
                      <th className="py-3 px-5 text-right font-medium">4s / 6s</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {rows.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-[#141420]">
                    <td className="py-3 px-5 font-mono text-xs text-[#E5B94C] tabular-nums">
                      {idx + 1}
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
                        {s.teamCode && <TeamLogo code={s.teamCode} size={20} />}
                        <div>
                          <div className="font-medium text-[#F4F3F8]">{s.playerName}</div>
                          <div className="text-xs text-[#7D7C91]">
                            {s.teamCode ?? 'FA'} · {s.role}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                      {s.matches}
                    </td>
                    {isBowling ? (
                      <>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                          {formatOvers(s.ballsBowled)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-sm font-semibold text-[#A78BFA] tabular-nums">
                          {s.wickets}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                          {s.economy.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                          {s.bowlingAverage.toFixed(1)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs text-[#F4F3F8] tabular-nums">
                          {s.bestBowlingWickets}/{s.bestBowlingRuns}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-3 text-right font-mono text-sm font-semibold text-[#E5B94C] tabular-nums">
                          {s.runs}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#F4F3F8] tabular-nums">
                          {s.highestScore}
                          {s.highestScoreNotOut ? '*' : ''}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                          {s.average.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#A78BFA] tabular-nums">
                          {s.strikeRate.toFixed(1)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                          {s.fours} / {s.sixes}
                        </td>
                      </>
                    )}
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

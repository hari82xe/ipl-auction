import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Gavel, Play, Trophy, Users } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency } from '../lib/format';
import { subscribeStore, wasStorageRecovered } from '../store/localDb';
import { getBootstrapData } from '../store/queries';
import { MediaBanner } from '../components/MediaBanner';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TEAM_PALETTE, TeamLogo } from '../components/TeamLogo';

const HERO_STADIUM = '/src/assets/images/hero_stadium_1797660917604.jpg';

export function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getBootstrapData());

  useEffect(() => {
    const refresh = () => setData(getBootstrapData());
    return subscribeStore('all', refresh);
  }, []);

  const purseData = data.teams.map((t) => ({
    code: t.code,
    remainingCr: Number((t.purseRemainingLakh / 100).toFixed(2)),
    color: TEAM_PALETTE[t.code]?.border ?? '#E5B94C',
  }));

  const orangeLeader = data.leaderboards.orangeCap[0];
  const purpleLeader = data.leaderboards.purpleCap[0];
  const completedMatches = data.matches.filter((m) => m.status === 'completed').length;

  return (
    <div className="space-y-8">
      {wasStorageRecovered() && (
        <div className="px-4 py-3 rounded-xl border border-[#E5B94C]/40 bg-[#1B170F] text-xs text-[#F8E2A6]">
          Saved browser data was unreadable and has been safely restored to a fresh Season 2025 state.
        </div>
      )}

      <MediaBanner src={HERO_STADIUM} alt="Floodlit night cricket stadium" heightClass="min-h-[260px]">
        <div className="max-w-2xl space-y-4">
          <div className="text-xs font-medium text-[#E5B94C] tracking-wide">
            Season 2025 · 10 Franchises · {data.playerCount} Players
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[0.98] text-[#F8F7FB]">
            Build your squad. Own the night.
          </h1>
          <p className="text-sm sm:text-base text-[#C2C1D4] max-w-xl leading-relaxed">
            Retain four players from each original 2024 squad, bid against nine smart AI rivals
            in the IPL 2025 Mega Auction (₹120 Cr purse, ₹20 Cr cap), and play the official 70-match
            2025 schedule and playoffs.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/auction')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-sm font-semibold hover:bg-[#F0C860] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gavel className="w-4 h-4" />
              <span>Enter Auction Room</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/match')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#3A3954] bg-[#131220]/90 text-[#F4F3F8] text-sm font-medium hover:border-[#7C3AED] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>Launch Match Simulator</span>
            </button>
          </div>
        </div>
      </MediaBanner>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#101018] border border-[#232334] p-5 space-y-1.5">
          <div className="text-xs text-[#8E8DA3]">Auction Progress</div>
          <div className="font-mono text-2xl font-semibold text-[#F4F3F8] tabular-nums">
            {data.auction.soldCount} / {data.playerCount}
          </div>
          <div className="text-xs text-[#7D7C91] tabular-nums">
            {data.auction.unsoldCount} unsold · {data.auction.remainingCount} queued
          </div>
        </div>

        <div className="rounded-xl bg-[#101018] border border-[#232334] p-5 space-y-1.5">
          <div className="text-xs text-[#8E8DA3]">Tournament Stage</div>
          <div className="font-display text-2xl font-bold text-[#E5B94C] tracking-wide capitalize">
            {data.tournament.championTeamCode
              ? `${data.tournament.championTeamCode} Champion`
              : data.tournament.status.replace('_', ' ')}
          </div>
          <div className="text-xs text-[#7D7C91] tabular-nums">
            {completedMatches} matches completed
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/orange-cap')}
          className="rounded-xl bg-[#101018] border border-[#232334] hover:border-[#F59E0B]/50 transition-colors p-5 flex items-center gap-3.5 text-left cursor-pointer"
        >
          {orangeLeader && (
            <PlayerAvatar
              player={{
                name: orangeLeader.playerName,
                role: orangeLeader.role,
                jerseyNumber: 0,
                teamCode: orangeLeader.teamCode,
                isKohli: orangeLeader.playerName === 'Virat Kohli',
              }}
              size="md"
              className="ring-1 ring-[#F59E0B]/50"
            />
          )}
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-[#8E8DA3]">Orange Cap Leader</div>
            <div className="text-lg font-semibold text-[#F4F3F8] truncate">
              {orangeLeader ? orangeLeader.playerName : 'Awaiting matches'}
            </div>
            <div className="text-xs text-[#F59E0B] font-mono tabular-nums truncate">
              {orangeLeader
                ? `${orangeLeader.runs} runs · ${orangeLeader.teamCode ?? ''} · SR ${orangeLeader.strikeRate}`
                : 'Top run-scorer'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/purple-cap')}
          className="rounded-xl bg-[#101018] border border-[#232334] hover:border-[#A78BFA]/50 transition-colors p-5 flex items-center gap-3.5 text-left cursor-pointer"
        >
          {purpleLeader && (
            <PlayerAvatar
              player={{
                name: purpleLeader.playerName,
                role: purpleLeader.role,
                jerseyNumber: 0,
                teamCode: purpleLeader.teamCode,
                isKohli: purpleLeader.playerName === 'Virat Kohli',
              }}
              size="md"
              className="ring-1 ring-[#A78BFA]/50"
            />
          )}
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-[#8E8DA3]">Purple Cap Leader</div>
            <div className="text-lg font-semibold text-[#F4F3F8] truncate">
              {purpleLeader ? purpleLeader.playerName : 'Awaiting matches'}
            </div>
            <div className="text-xs text-[#A78BFA] font-mono tabular-nums truncate">
              {purpleLeader
                ? `${purpleLeader.wickets} wkts · ${purpleLeader.teamCode ?? ''} · Econ ${purpleLeader.economy}`
                : 'Leading wicket-taker'}
            </div>
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-6 rounded-2xl bg-[#101018] border border-[#232334] flex flex-col">
          <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold tracking-wide text-[#F4F3F8]">
              Standings Snapshot
            </h2>
            <button
              type="button"
              onClick={() => navigate('/tournament')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5B94C] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Full Table</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-4 text-left font-medium">#</th>
                  <th className="py-3 px-4 text-left font-medium">Team</th>
                  <th className="py-3 px-3 text-right font-medium">P</th>
                  <th className="py-3 px-3 text-right font-medium">W</th>
                  <th className="py-3 px-3 text-right font-medium">L</th>
                  <th className="py-3 px-3 text-right font-medium">NRR</th>
                  <th className="py-3 px-4 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1C2B]">
                {data.pointsTable.slice(0, 6).map((row, idx) => (
                  <tr
                    key={row.id}
                    onClick={() => navigate(`/teams/${row.teamId}`)}
                    className="hover:bg-[#151522] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs text-[#8E8DA3] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <TeamLogo code={row.teamCode} size={24} />
                        <span className="font-medium text-[#F4F3F8]">{row.teamCode}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#C2C1D4] tabular-nums">
                      {row.played}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-emerald-400 tabular-nums">
                      {row.won}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#A6A5B8] tabular-nums">
                      {row.lost}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#C2C1D4] tabular-nums">
                      {row.netRunRate >= 0 ? `+${row.netRunRate.toFixed(3)}` : row.netRunRate.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-sm font-semibold text-[#E5B94C] tabular-nums">
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 rounded-2xl bg-[#101018] border border-[#232334] flex flex-col">
          <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-semibold tracking-wide text-[#F4F3F8]">
              Remaining Franchise Purse (Cr)
            </h2>
            <button
              type="button"
              onClick={() => navigate('/teams')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>All Squads</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-5 h-[280px] flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={purseData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <XAxis dataKey="code" stroke="#7D7C91" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#7D7C91" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    background: '#13131E',
                    border: '1px solid #2A2A40',
                    borderRadius: 8,
                    color: '#F4F3F8',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown) => [`₹${Number(value).toFixed(2)} Cr`, 'Remaining Purse']}
                />
                <Bar dataKey="remainingCr" radius={[6, 6, 0, 0]}>
                  {purseData.map((entry) => (
                    <Cell key={entry.code} fill={entry.color} fillOpacity={0.9} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 rounded-2xl bg-[#101018] border border-[#232334]">
          <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold tracking-wide">
              Recent Auction Hammers
            </h2>
            <button
              type="button"
              onClick={() => navigate('/auction')}
              className="text-xs font-medium text-[#E5B94C] hover:underline cursor-pointer"
            >
              View Auction Log
            </button>
          </div>
          {data.recentResults.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-3">
              <p className="text-sm text-[#8E8DA3]">
                No players have gone under the hammer yet. Start manually or run an AI auction across all 10 franchises.
              </p>
              <button
                type="button"
                onClick={() => navigate('/auction')}
                className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
              >
                Open Auction Room
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#1C1C2B]">
              {data.recentResults.slice(0, 6).map((r) => (
                <div key={r.id} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      player={{
                        name: r.playerName,
                        role: r.role,
                        jerseyNumber: 0,
                        teamCode: r.winningTeamCode,
                        isKohli: r.playerName === 'Virat Kohli',
                      }}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-[#F4F3F8] truncate">{r.playerName}</div>
                      <div className="text-xs text-[#8E8DA3] truncate">
                        {r.role} · {r.country} · Base {formatCurrency(r.basePriceLakh)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {r.status === 'sold' && r.winningTeamCode ? (
                      <>
                        <TeamLogo code={r.winningTeamCode} size={24} />
                        <span className="font-mono text-sm font-semibold text-[#E5B94C] tabular-nums">
                          {formatCurrency(r.finalPriceLakh)}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-[#8E8DA3]">Unsold</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-4 rounded-2xl bg-[#101018] border border-[#232334] p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold tracking-wide">Season Workflow</h2>
          <div className="space-y-3">
            {[
              { icon: Gavel, title: '01. Run 2025 Mega Auction', desc: 'Retain 4 players per team and bid with ₹120 Cr (max ₹20 Cr/player).', to: '/auction' },
              { icon: Users, title: '02. Finalize Playing XI', desc: 'Assign captains, vice-captains, and impact players.', to: '/teams' },
              { icon: Trophy, title: '03. Simulate Full Tournament', desc: 'League schedule, official NRR table, and 4-team playoffs.', to: '/tournament' },
            ].map(({ icon: Icon, title, desc, to }) => (
              <button
                key={to}
                type="button"
                onClick={() => navigate(to)}
                className="w-full text-left p-4 rounded-xl border border-[#232334] bg-[#14141F] hover:border-[#E5B94C]/50 transition-colors flex items-start gap-3 cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#E5B94C] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F3F8]">{title}</div>
                  <div className="text-xs text-[#8E8DA3] mt-0.5">{desc}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

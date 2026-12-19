import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Shield } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import { loadVerified2026FinalSquads } from '../store/auctionEngine';
import { subscribeStore } from '../store/localDb';
import { getTeamsDetailed } from '../store/queries';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

export function TeamsPage() {
  const navigate = useNavigate();
  const [teams, setTeams] = useState(() => getTeamsDetailed());
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setTeams(getTeamsDetailed());
    const unsub1 = subscribeStore('teams', refresh);
    const unsub2 = subscribeStore('auction', refresh);
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  const handleLoad2026 = () => {
    loadVerified2026FinalSquads();
    setTeams(getTeamsDetailed());
    setNotice('Loaded verified post-auction IPL 2026 squads (Retained, Traded, and Auction Buys).');
    window.setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            IPL Franchises & Squads
          </h1>
          <p className="text-sm text-[#9E9DB3]">
            Review all ten franchise rosters, retained cores, auction purchases, and season balances.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoad2026}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#3A3954] bg-[#14141F] hover:border-[#E5B94C] text-xs font-medium text-[#F4F3F8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shield className="w-3.5 h-3.5 text-[#E5B94C]" />
          <span>Load Verified 2026 Final Squads</span>
        </button>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {teams.map((t) => {
          const spentPct =
            t.purseTotalLakh > 0
              ? Math.min(100, Math.round(((t.purseTotalLakh - t.purseRemainingLakh) / t.purseTotalLakh) * 100))
              : 0;
          const retainedCount = t.players.filter(
            (p) => p.acquisitionType === 'retained' || p.acquisitionType === 'traded',
          ).length;
          const boughtCount = t.players.filter((p) => p.acquisitionType === 'auction_buy').length;

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => navigate(`/teams/${t.id}`)}
              className="text-left rounded-2xl bg-[#101018] border border-[#232334] hover:border-[#E5B94C]/55 p-6 transition-colors space-y-5 cursor-pointer flex flex-col"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamLogo code={t.code} size={46} />
                  <div className="min-w-0">
                    <div className="font-display text-xl font-bold tracking-wide text-[#F4F3F8] truncate">
                      {t.name}
                    </div>
                    <div className="text-xs text-[#8E8DA3] truncate">{t.homeGround}</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#7D7C91] shrink-0 mt-1" />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E8DA3]">Remaining Purse</span>
                  <span className="font-mono font-semibold text-[#E5B94C] tabular-nums">
                    {formatCurrency(t.purseRemainingLakh)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#1E1E2E] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${100 - spentPct}%`, backgroundColor: t.accentColor }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                <div>
                  <div className="text-[#7D7C91]">Squad</div>
                  <div className="font-mono text-sm font-semibold text-[#F4F3F8] tabular-nums mt-0.5">
                    {t.counts.total} ({t.counts.overseas} OS)
                  </div>
                </div>
                <div>
                  <div className="text-[#7D7C91]">Retained</div>
                  <div className="font-mono text-sm font-semibold text-sky-300 tabular-nums mt-0.5">
                    {retainedCount}
                  </div>
                </div>
                <div>
                  <div className="text-[#7D7C91]">Auction Buy</div>
                  <div className="font-mono text-sm font-semibold text-[#E5B94C] tabular-nums mt-0.5">
                    {boughtCount}
                  </div>
                </div>
              </div>

              {t.players.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  {[...t.players]
                    .sort((a, b) => (b.soldPriceLakh ?? 0) - (a.soldPriceLakh ?? 0))
                    .slice(0, 4)
                    .map((p) => (
                      <div key={p.id} className="flex items-center gap-1.5 min-w-0" title={p.name}>
                        <PlayerAvatar player={p} size="sm" />
                      </div>
                    ))}
                  <span className="text-[11px] text-[#7D7C91] truncate ml-1">
                    {[...t.players]
                      .sort((a, b) => (b.soldPriceLakh ?? 0) - (a.soldPriceLakh ?? 0))
                      .slice(0, 2)
                      .map((p) => p.name.split(' ').pop())
                      .join(', ')}
                    {t.players.length > 2 ? ` +${t.players.length - 2}` : ''}
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-[#1D1D2C] flex items-center justify-between text-xs text-[#8E8DA3] mt-auto">
                <span>
                  Bat <span className="font-mono text-[#E5B94C] tabular-nums">{t.battingStrength || '—'}</span> · Bowl{' '}
                  <span className="font-mono text-[#A78BFA] tabular-nums">{t.bowlingStrength || '—'}</span>
                </span>
                <span className="font-mono text-[#9E9DB3] tabular-nums">
                  {t.matchesPlayed > 0
                    ? `${t.matchesWon}W – ${t.matchesLost}L`
                    : `${t.titles} ${t.titles === 1 ? 'Title' : 'Titles'}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Save } from 'lucide-react';
import type { TeamDetailsView } from '../../shared/types';
import { formatCurrency } from '../lib/format';
import { saveTeamSquad } from '../store/auctionEngine';
import { loadDb } from '../store/localDb';
import { buildTeamDetail } from '../store/queries';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

export function TeamDetailPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const navigate = useNavigate();

  const [team, setTeam] = useState<TeamDetailsView | null>(() =>
    teamId ? buildTeamDetail(loadDb(), teamId) : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [playingXI, setPlayingXI] = useState<string[]>(team?.squad.playingXI ?? []);
  const [captainId, setCaptainId] = useState<string | null>(team?.squad.captainId ?? null);
  const [viceCaptainId, setViceCaptainId] = useState<string | null>(team?.squad.viceCaptainId ?? null);
  const [impactPlayerId, setImpactPlayerId] = useState<string | null>(team?.squad.impactPlayerId ?? null);

  useEffect(() => {
    if (!teamId) return;
    const detail = buildTeamDetail(loadDb(), teamId);
    setTeam(detail);
    setPlayingXI(detail?.squad.playingXI ?? []);
    setCaptainId(detail?.squad.captainId ?? null);
    setViceCaptainId(detail?.squad.viceCaptainId ?? null);
    setImpactPlayerId(detail?.squad.impactPlayerId ?? null);
  }, [teamId]);

  const toggleXI = (playerId: string, isOverseas: boolean) => {
    setNotice(null);
    setError(null);
    if (playingXI.includes(playerId)) {
      setPlayingXI((prev) => prev.filter((id) => id !== playerId));
      if (captainId === playerId) setCaptainId(null);
      if (viceCaptainId === playerId) setViceCaptainId(null);
      return;
    }
    if (playingXI.length >= 11) {
      setError('Playing XI is already full (11 players). Remove someone first.');
      return;
    }
    const osCount = playingXI.filter(
      (id) => team?.players.find((p) => p.id === id)?.isOverseas,
    ).length;
    if (isOverseas && osCount >= 4) {
      setError('Maximum 4 overseas players allowed in the Playing XI.');
      return;
    }
    setPlayingXI((prev) => [...prev, playerId]);
    if (impactPlayerId === playerId) setImpactPlayerId(null);
  };

  const handleSave = () => {
    if (!team) return;
    setError(null);
    setNotice(null);
    try {
      saveTeamSquad(team.id, { playingXI, captainId, viceCaptainId, impactPlayerId });
      const updated = buildTeamDetail(loadDb(), team.id);
      setTeam(updated);
      setNotice('Squad configuration saved to browser storage.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save squad.');
    }
  };

  if (!team) {
    return (
      <div className="p-10 text-center space-y-3">
        <p className="text-sm text-[#9E9DB3]">Franchise not found.</p>
        <button
          type="button"
          onClick={() => navigate('/teams')}
          className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
        >
          Back to Teams
        </button>
      </div>
    );
  }

  const osInXI = playingXI.filter(
    (id) => team.players.find((p) => p.id === id)?.isOverseas,
  ).length;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/teams')}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A6A5B8] hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Franchises</span>
      </button>

      <div className="rounded-2xl bg-[#101018] border border-[#232334] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <TeamLogo code={team.code} size={64} />
          <div className="space-y-1">
            <div className="text-xs text-[#E5B94C] font-medium">
              {team.city} · {team.homeGround}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {team.name}
            </h1>
            <div className="text-xs text-[#9E9DB3]">
              Remaining Purse <span className="font-mono text-[#E5B94C] tabular-nums">{formatCurrency(team.purseRemainingLakh)}</span> ·{' '}
              Batting <span className="font-mono text-[#F4F3F8] tabular-nums">{team.battingStrength}</span> ·{' '}
              Bowling <span className="font-mono text-[#F4F3F8] tabular-nums">{team.bowlingStrength}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={team.players.length === 0}
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-sm font-semibold hover:bg-[#F0C860] disabled:opacity-40 cursor-pointer whitespace-nowrap"
        >
          <Save className="w-4 h-4" />
          <span>Save Playing XI</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Squad', val: team.counts.total },
          { label: 'Batsmen', val: team.counts.batsmen },
          { label: 'Bowlers', val: team.counts.bowlers },
          { label: 'All-Rounders', val: team.counts.allRounders },
          { label: 'Wicketkeepers', val: team.counts.wicketkeepers },
          { label: 'Overseas', val: team.counts.overseas },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-[#101018] border border-[#232334] p-4">
            <div className="text-xs text-[#8E8DA3]">{item.label}</div>
            <div className="font-mono text-2xl font-semibold text-[#F4F3F8] tabular-nums mt-1">
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 text-sm text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/40 bg-[#1C1014] text-sm text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold tracking-wide">
            Squad Roster & Playing XI Selector
          </h2>
          <div className="text-xs font-mono text-[#A6A5B8] tabular-nums">
            XI Selected: <strong className="text-[#E5B94C]">{playingXI.length}/11</strong> · Overseas in XI: <strong className="text-[#F4F3F8]">{osInXI}/4</strong>
          </div>
        </div>

        {team.players.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm text-[#9E9DB3]">
              No players acquired by {team.code} yet. Run the auction to build this squad.
            </p>
            <button
              type="button"
              onClick={() => navigate('/auction')}
              className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
            >
              Go to Auction Room
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">XI</th>
                  <th className="py-3 px-4 text-left font-medium">Player</th>
                  <th className="py-3 px-4 text-left font-medium">Role</th>
                  <th className="py-3 px-4 text-left font-medium">Source</th>
                  <th className="py-3 px-3 text-right font-medium">Bat / Bowl</th>
                  <th className="py-3 px-4 text-right font-medium">Price</th>
                  <th className="py-3 px-5 text-right font-medium">Designation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {[...team.players]
                  .sort((a, b) => (b.soldPriceLakh ?? 0) - (a.soldPriceLakh ?? 0))
                  .map((p) => {
                    const inXI = playingXI.includes(p.id);
                    const isC = captainId === p.id;
                    const isVC = viceCaptainId === p.id;
                    const isImp = impactPlayerId === p.id;
                    const sourceLabel =
                      p.acquisitionType === 'retained'
                        ? { text: 'Retained', cls: 'text-sky-300' }
                        : p.acquisitionType === 'traded'
                          ? { text: 'Traded', cls: 'text-purple-300' }
                          : { text: 'Auction Buy', cls: 'text-[#E5B94C]' };

                    return (
                      <tr key={p.id} className="hover:bg-[#141420] transition-colors">
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => toggleXI(p.id, p.isOverseas)}
                            aria-label={`Toggle ${p.name} in Playing XI`}
                            className={`w-6 h-6 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                              inXI
                                ? 'bg-[#E5B94C] border-[#E5B94C] text-[#0B0A08]'
                                : 'border-[#3A3954] bg-transparent hover:border-[#E5B94C]'
                            }`}
                          >
                            {inXI && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <PlayerAvatar player={p} size="md" />
                            <div>
                              <div className="font-medium text-[#F4F3F8]">
                                {p.name}
                                {isC ? ' (C)' : isVC ? ' (VC)' : isImp ? ' (IMP)' : ''}
                              </div>
                              <div className="text-xs text-[#7D7C91]">
                                {p.country}
                                {p.isOverseas ? ' · Overseas' : ''} · {p.battingStyle}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#A6A5B8]">{p.role}</td>
                        <td className="py-3 px-4 text-xs font-medium">
                          <span className={sourceLabel.cls}>{sourceLabel.text}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                          {p.battingRating} / {p.bowlingRating}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                          {formatCurrency(p.soldPriceLakh ?? p.basePriceLakh)}
                        </td>
                        <td className="py-3 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={!inXI}
                            onClick={() => setCaptainId(p.id)}
                            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer disabled:opacity-30 ${
                              isC ? 'bg-[#E5B94C] text-[#0B0A08]' : 'border border-[#2E2E44] text-[#9E9DB3] hover:text-white'
                            }`}
                          >
                            C
                          </button>
                          <button
                            type="button"
                            disabled={!inXI}
                            onClick={() => setViceCaptainId(p.id)}
                            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer disabled:opacity-30 ${
                              isVC ? 'bg-[#7C3AED] text-white' : 'border border-[#2E2E44] text-[#9E9DB3] hover:text-white'
                            }`}
                          >
                            VC
                          </button>
                          <button
                            type="button"
                            disabled={inXI}
                            onClick={() => setImpactPlayerId(isImp ? null : p.id)}
                            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer disabled:opacity-30 ${
                              isImp ? 'bg-sky-500 text-[#08121B]' : 'border border-[#2E2E44] text-[#9E9DB3] hover:text-white'
                            }`}
                          >
                            IMP
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

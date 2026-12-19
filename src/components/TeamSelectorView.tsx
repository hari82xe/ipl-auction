import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Check, Gavel, RotateCcw, Shield, Users } from 'lucide-react';
import type { AuctionFormat, Player, Team, TeamCode } from '../../shared/types';
import { formatCurrency } from '../lib/format';
import {
  DEFAULT_RETENTION_SLOTS_LAKH,
  HARD_MAX_BID_LAKH,
  MEGA_2025_BUDGET_LAKH,
} from '../store/ipl2024Squads';
import { AI_TEAM_STRATEGIES, IPL_2026_PRE_AUCTION_PURSES } from '../store/seedData';
import { MediaBanner } from './MediaBanner';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamLogo } from './TeamLogo';

const GAVEL_BANNER = '/src/assets/images/auction_gavel_1797660917185.jpg';

interface TeamSelectorViewProps {
  teams: Team[];
  players: Player[];
  initialFormat: AuctionFormat;
  initialTeamId: string | null;
  retentionSelections: Record<TeamCode, string[]>;
  retentionSlotsLakh: [number, number, number, number];
  onSelectPreviewTeam: (teamCode: TeamCode) => void;
  onToggleRetention: (teamCode: TeamCode, playerId: string, userTeamCode: TeamCode) => void;
  onUpdateSlotCosts: (costs: [number, number, number, number]) => void;
  onResetRetentions: (userTeamCode: TeamCode) => void;
  onStart: (teamId: string, format: AuctionFormat) => void;
  onLoadFinal2026: () => void;
}

export function TeamSelectorView({
  teams,
  players,
  initialFormat,
  initialTeamId,
  retentionSelections,
  retentionSlotsLakh,
  onSelectPreviewTeam,
  onToggleRetention,
  onUpdateSlotCosts,
  onResetRetentions,
  onStart,
  onLoadFinal2026,
}: TeamSelectorViewProps) {
  const [selectedId, setSelectedId] = useState<string>(initialTeamId ?? 'team-rcb');
  const [format, setFormat] = useState<AuctionFormat>(initialFormat || 'ipl_2025_mega');
  const [showRetentionMgr, setShowRetentionMgr] = useState<boolean>(true);
  const [showAiReadOnly, setShowAiReadOnly] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedTeam = teams.find((t) => t.id === selectedId) ?? teams[0]!;
  const slots = retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH;
  const totalRetentionCost = slots[0] + slots[1] + slots[2] + slots[3];
  const remainingAfterRetentions = Math.max(0, MEGA_2025_BUDGET_LAKH - totalRetentionCost);

  const selectedTeamRetainedIds = retentionSelections[selectedTeam.code] ?? [];
  const otherAiTeams = useMemo(
    () => teams.filter((t) => t.id !== selectedTeam.id),
    [teams, selectedTeam.id],
  );

  const retentionValidity = useMemo(() => {
    return {
      userValid: selectedTeamRetainedIds.length === 4,
      userCount: selectedTeamRetainedIds.length,
    };
  }, [selectedTeamRetainedIds]);

  const user2024Players = useMemo(() => {
    return players
      .filter((p) => p.original2024TeamCode === selectedTeam.code)
      .sort((a, b) => {
        const aRet = selectedTeamRetainedIds.indexOf(a.id);
        const bRet = selectedTeamRetainedIds.indexOf(b.id);
        if (aRet >= 0 && bRet < 0) return -1;
        if (bRet >= 0 && aRet < 0) return 1;
        if (aRet >= 0 && bRet >= 0) return aRet - bRet;
        const aScore = Math.max(a.battingRating, a.bowlingRating);
        const bScore = Math.max(b.battingRating, b.bowlingRating);
        return bScore - aScore;
      });
  }, [players, selectedTeam.code, selectedTeamRetainedIds]);

  const getTeamPreview = (team: Team) => {
    if (format === 'ipl_2025_mega') {
      const ids = retentionSelections[team.code] ?? [];
      const osRet = ids.filter((id) => players.find((p) => p.id === id)?.isOverseas).length;
      const deducted = ids.reduce((s, _id, idx) => s + (slots[idx] ?? 0), 0);
      return {
        purse: Math.max(0, MEGA_2025_BUDGET_LAKH - deducted),
        retained: ids.length,
        overseas: osRet,
        subtitle: `${ids.length}/4 retained from 2024 (${osRet} OS)`,
      };
    }
    if (format === 'mega_equal_100cr') {
      return {
        purse: 10000,
        retained: 0,
        overseas: 0,
        subtitle: 'Equal ₹100 Cr starting purse · Empty squad',
      };
    }
    const ret = players.filter(
      (p) =>
        p.origin2026TeamCode === team.code &&
        (p.origin2026Acquisition === 'retained' || p.origin2026Acquisition === 'traded'),
    );
    return {
      purse: IPL_2026_PRE_AUCTION_PURSES[team.code] ?? 2000,
      retained: ret.length,
      overseas: ret.filter((p) => p.isOverseas).length,
      subtitle: `${ret.length} retained/traded (${ret.filter((p) => p.isOverseas).length} OS)`,
    };
  };

  const handleToggle = (playerId: string) => {
    setLocalError(null);
    try {
      onToggleRetention(selectedTeam.code, playerId, selectedTeam.code);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Cannot update retention.');
    }
  };

  const handleSlotChange = (index: 0 | 1 | 2 | 3, crValue: number) => {
    setLocalError(null);
    const cleanCr = Math.max(1, Math.min(30, Number.isFinite(crValue) ? crValue : 1));
    const next: [number, number, number, number] = [...slots];
    next[index] = Math.round(cleanCr * 100);
    try {
      onUpdateSlotCosts(next);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Cannot update slot cost.');
    }
  };

  const canLaunch = format !== 'ipl_2025_mega' || retentionValidity.userValid;

  return (
    <div className="space-y-5">
      <MediaBanner src={GAVEL_BANNER} alt="IPL auction stage gavel" heightClass="min-h-[168px]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-[#E5B94C]">
              IPL 2025 Mega Auction · ₹120 Cr Budget · Hard Cap {formatCurrency(HARD_MAX_BID_LAKH)}
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#F8F7FB]">
              Choose Your Franchise
            </h1>
            <p className="text-sm text-[#C2C1D4] leading-relaxed">
              Retain exactly four players per franchise from the original 2024 IPL squads, then enter
              the live broadcast auction room against nine intelligent AI teams.
            </p>
          </div>

          <button
            type="button"
            onClick={onLoadFinal2026}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#3A3954] bg-[#12121D]/90 hover:border-[#E5B94C] text-[#F4F3F8] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap self-start lg:self-end shrink-0"
          >
            <Shield className="w-3.5 h-3.5 text-[#E5B94C]" />
            <span>Load Final 2026 Squads</span>
          </button>
        </div>
      </MediaBanner>

      {/* Auction Format Selector */}
      <div className="rounded-2xl bg-[#101018] border border-[#232334] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-[#F4F3F8]">Select Auction Format</div>
          <div className="text-xs text-[#9E9DB3]">
            {format === 'ipl_2025_mega'
              ? `2024 original squads with 4 required retentions per team. Total retention deduction ${formatCurrency(totalRetentionCost)} → ${formatCurrency(remainingAfterRetentions)} remaining to spend.`
              : format === 'ipl_2026_mini'
                ? 'Loads retained & traded cores from the mini-auction cycle with official pre-auction purses.'
                : 'Releases every player into the auction pool with an equal ₹100 Cr starting purse.'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#161622] rounded-lg shrink-0">
          {(
            [
              ['ipl_2025_mega', '2025 Mega (4 Retentions)'],
              ['mega_equal_100cr', 'Equal ₹100 Cr'],
              ['ipl_2026_mini', '2026 Mini'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFormat(val)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                format === val
                  ? 'bg-[#28263D] text-[#E5B94C]'
                  : 'text-[#9E9DB3] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 10 Franchise Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {teams.map((team) => {
          const isSelected = team.id === selectedId;
          const preview = getTeamPreview(team);
          const strat = AI_TEAM_STRATEGIES[team.code];
          const needsMore = format === 'ipl_2025_mega' && preview.retained !== 4;

          return (
            <button
              key={team.id}
              type="button"
              onClick={() => {
                setSelectedId(team.id);
                setLocalError(null);
                onSelectPreviewTeam(team.code);
              }}
              className={`relative text-left rounded-xl p-3.5 transition-all cursor-pointer flex flex-col gap-2 border ${
                isSelected
                  ? 'bg-[#171526] border-[#E5B94C] shadow-[0_0_0_1px_rgba(229,185,76,0.35)]'
                  : 'bg-[#101018] border-[#232334] hover:border-[#3A3954]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <TeamLogo code={team.code} size={36} />
                {isSelected ? (
                  <span className="w-5 h-5 rounded-full bg-[#E5B94C] text-[#0B0A08] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                ) : needsMore ? (
                  <span className="text-[10px] font-mono text-amber-300">{preview.retained}/4</span>
                ) : null}
              </div>

              <div className="min-w-0">
                <div className="font-display text-base font-bold tracking-wide text-[#F4F3F8] truncate">
                  {team.code} · {team.shortName}
                </div>
                <div className="text-[10px] text-[#8E8DA3] truncate">{team.homeGround}</div>
              </div>

              <div className="pt-2 border-t border-[#1D1D2C] space-y-0.5 text-[11px] mt-auto">
                <div className="flex items-center justify-between">
                  <span className="text-[#8E8DA3]">Purse</span>
                  <span className="font-mono font-semibold text-[#E5B94C] tabular-nums">
                    {formatCurrency(preview.purse)}
                  </span>
                </div>
                <div
                  className={`truncate ${needsMore ? 'text-amber-300' : 'text-[#9E9DB3]'}`}
                >
                  {preview.subtitle}
                </div>
                <div className="text-[10px] text-[#7D7C91] truncate">
                  {isSelected ? 'Your team' : `AI: ${strat.label}`}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* IPL 2025 Mega Auction: ONLY the user's selected franchise retentions are editable */}
      {format === 'ipl_2025_mega' && (
        <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#232334] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeamLogo code={selectedTeam.code} size={28} />
              <div className="min-w-0">
                <div className="font-display text-lg font-bold text-[#F4F3F8] leading-tight">
                  Your {selectedTeam.code} 2024 Retentions ({retentionValidity.userCount}/4)
                </div>
                <div className="text-[11px] text-[#8E8DA3]">
                  {retentionValidity.userValid
                    ? `4 players locked for ${selectedTeam.name}. The other 9 franchises retain independently via AI.`
                    : `Select ${4 - retentionValidity.userCount} more player(s) from ${selectedTeam.code}'s original 2024 squad.`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  try {
                    onResetRetentions(selectedTeam.code);
                  } catch (err) {
                    setLocalError(err instanceof Error ? err.message : 'Cannot reset retentions.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2E2D44] text-xs text-[#C9C8D6] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset {selectedTeam.code}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAiReadOnly((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2E2D44] text-xs text-[#C4B5FD] hover:border-[#7C3AED] cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3 h-3" />
                <span>{showAiReadOnly ? 'Hide AI Retentions' : 'View 9 AI Retentions (Read-Only)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRetentionMgr((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#181726] border border-[#2E2D44] text-xs text-[#E5B94C] cursor-pointer whitespace-nowrap"
              >
                {showRetentionMgr ? `Hide ${selectedTeam.code} Squad` : `Edit ${selectedTeam.code} Squad`}
              </button>
            </div>
          </div>

          {showRetentionMgr && (
            <div className="p-4 space-y-4">
              {/* Transparent Retention Slot Deduction Bar */}
              <div className="rounded-xl bg-[#14141F] border border-[#232334] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="text-xs text-[#C9C8D6]">
                  <span className="font-semibold text-[#E5B94C]">Retention Slot Deduction:</span>{' '}
                  From <strong className="font-mono text-white">₹120 Cr</strong> total purse ·{' '}
                  <strong className="font-mono text-[#E5B94C]">
                    -{formatCurrency(totalRetentionCost)}
                  </strong>{' '}
                  →{' '}
                  <strong className="font-mono text-emerald-400">
                    {formatCurrency(remainingAfterRetentions)}
                  </strong>{' '}
                  left for bidding.
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {([0, 1, 2, 3] as const).map((idx) => (
                    <label
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E0E16] border border-[#28273D] text-[#A6A5B8]"
                    >
                      <span>#{idx + 1}</span>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        step={1}
                        value={Math.round(slots[idx] / 100)}
                        onChange={(e) => handleSlotChange(idx, Number(e.target.value))}
                        aria-label={`Retention slot ${idx + 1} cost in Crore`}
                        className="w-11 bg-transparent text-right font-mono font-semibold text-[#E5B94C] focus:outline-none tabular-nums"
                      />
                      <span>Cr</span>
                    </label>
                  ))}
                </div>
              </div>

              {localError && (
                <div className="px-3.5 py-2 rounded-lg border border-red-500/40 bg-[#1C1014] text-xs text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{localError}</span>
                </div>
              )}

              {/* ONLY the User's Selected Team's Original 2024 Squad */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                {user2024Players.map((p) => {
                  const slotIdx = selectedTeamRetainedIds.indexOf(p.id);
                  const isRetained = slotIdx >= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleToggle(p.id)}
                      className={`text-left rounded-xl p-2.5 border flex items-center gap-3 transition-all cursor-pointer ${
                        isRetained
                          ? 'bg-[#181629] border-[#E5B94C] shadow-[0_0_0_1px_rgba(229,185,76,0.22)]'
                          : 'bg-[#13131E] border-[#222234] hover:border-[#3A3954]'
                      }`}
                    >
                      <PlayerAvatar
                        player={{
                          name: p.name,
                          role: p.role,
                          jerseyNumber: p.jerseyNumber,
                          teamCode: selectedTeam.code,
                          isKohli: p.isKohli,
                        }}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#F4F3F8] truncate">
                          {p.name}
                          {p.isOverseas ? ' (OS)' : ''}
                        </div>
                        <div className="text-[10px] text-[#8E8DA3] truncate">
                          {p.role} · {p.country}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums mt-0.5">
                          {isRetained ? (
                            <span className="text-[#E5B94C] font-semibold">
                              Retained #{slotIdx + 1} · {formatCurrency(slots[slotIdx] ?? 0)}
                            </span>
                          ) : (
                            <span className="text-[#7D7C91]">Click to retain</span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          isRetained
                            ? 'bg-[#E5B94C] border-[#E5B94C] text-[#0B0A08]'
                            : 'border-[#3A3954] text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    </button>
                  );
                })}
                {user2024Players.length === 0 && (
                  <div className="col-span-full py-6 text-center text-xs text-[#8E8DA3]">
                    No 2024 squad players mapped for {selectedTeam.code}.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Read-Only Summary of the 9 AI Franchises' Independent Retentions */}
          {showAiReadOnly && (
            <div className="p-4 pt-0 space-y-3 border-t border-[#1E1E2E]">
              <div className="pt-3 text-xs text-[#9E9DB3]">
                AI-controlled franchises retain four players independently (read-only — cannot be edited).
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {otherAiTeams.map((aiTeam) => {
                  const aiIds = retentionSelections[aiTeam.code] ?? [];
                  const aiRetPlayers = aiIds
                    .map((id) => players.find((p) => p.id === id))
                    .filter((p): p is Player => Boolean(p));
                  const aiCost = aiIds.reduce((s, _id, idx) => s + (slots[idx] ?? 0), 0);
                  return (
                    <div
                      key={aiTeam.id}
                      className="rounded-xl bg-[#0D0D15] border border-[#202032] p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo code={aiTeam.code} size={22} />
                          <span className="font-display text-sm font-bold text-[#F4F3F8] truncate">
                            {aiTeam.name}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#E5B94C] tabular-nums shrink-0">
                          {formatCurrency(Math.max(0, MEGA_2025_BUDGET_LAKH - aiCost))} left
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {aiRetPlayers.map((p, idx) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <PlayerAvatar
                                player={{
                                  name: p.name,
                                  role: p.role,
                                  jerseyNumber: p.jerseyNumber,
                                  teamCode: aiTeam.code,
                                  isKohli: p.isKohli,
                                }}
                                size="sm"
                              />
                              <span className="text-[#D8D7E4] truncate">
                                {p.name}
                                {p.isOverseas ? ' (OS)' : ''}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[#8E8DA3] tabular-nums shrink-0">
                              {formatCurrency(slots[idx] ?? 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Bottom Launch Bar */}
      <div className="rounded-2xl bg-[#101018] border border-[#232334] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <TeamLogo code={selectedTeam.code} size={44} />
          <div className="min-w-0">
            <div className="text-xs text-[#E5B94C] font-medium">Selected Franchise</div>
            <div className="font-display text-2xl font-bold text-[#F8F7FB] truncate leading-tight">
              {selectedTeam.name}
            </div>
            <div className="text-xs text-[#8E8DA3]">
              Purse {formatCurrency(getTeamPreview(selectedTeam).purse)} · You bid exclusively for{' '}
              {selectedTeam.code} against 9 AI franchises
              {format === 'ipl_2025_mega' ? ` · Max bid ${formatCurrency(HARD_MAX_BID_LAKH)}` : ''}.
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!canLaunch}
          onClick={() => onStart(selectedTeam.id, format)}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#E5B94C] hover:bg-[#F0C860] disabled:opacity-40 disabled:cursor-not-allowed text-[#0B0A08] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Gavel className="w-4 h-4" />
          <span>Enter Auction Room as {selectedTeam.code}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FastForward,
  Gavel,
  Hand,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Shield,
  SkipForward,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AiLotState,
  AuctionFormat,
  AuctionResult,
  PlayerCategory,
  TeamCode,
} from '../../shared/types';
import {
  playBidSound,
  playCountdownStart,
  playCountdownTick,
  playSoldFanfare,
  playSoldHammer,
  playTransitionSound,
  playUnsoldTone,
  setAmbienceActive,
  stopAmbience,
  unlockAudio,
} from '../lib/auctionAudio';
import {
  announceBiddingSlowing,
  announceGoingOnce,
  announceGoingTwice,
  announceOpeningBid,
  announcePlayerIntro,
  announceRaiseBid,
  announceSold,
  announceUnsold,
  replayLastAnnouncement,
  stopVoice,
  TEAM_FULL_NAMES,
} from '../lib/auctionVoice';
import { formatCurrency, formatRelativeTime, getNextIncrementLakh } from '../lib/format';
import {
  clearSelectedUserTeam,
  finalizeCurrentPlayer,
  generateAiRetentionsForOtherTeams,
  getAuctionSnapshot,
  getExpensiveBidWarning,
  getMaxLegalBid,
  getTeamSquadCounts,
  loadVerified2026FinalSquads,
  placeBid,
  requeueUnsoldPlayers,
  resetAuctionOnly,
  resetRetentionsToDefault,
  runSingleAiRoundBid,
  selectNextPlayer,
  selectUserTeamAndStart,
  simulateFullAiAuction,
  simulateSinglePlayerAuction,
  toggleTeamRetentionPlayer,
  updateRetentionSlotCosts,
  userPassCurrentLot,
} from '../store/auctionEngine';
import { DEFAULT_RETENTION_SLOTS_LAKH, HARD_MAX_BID_LAKH } from '../store/ipl2024Squads';
import { getPreferences, savePreferences, subscribeStore } from '../store/localDb';
import { AI_TEAM_STRATEGIES, VALUATION_TIER_LABELS } from '../store/seedData';
import { AuctionOverlay } from '../components/AuctionOverlay';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';
import { TeamSelectorView } from '../components/TeamSelectorView';

const LOT_TIMER_SECONDS = 9;
const PACE_MS: Record<'slow' | 'normal' | 'fast', number> = {
  slow: 2200,
  normal: 1350,
  fast: 680,
};

function aiStatusLabel(status: AiLotState): { text: string; cls: string } {
  switch (status) {
    case 'leading':
      return { text: 'Leading', cls: 'text-[#E5B94C]' };
    case 'bidding':
      return { text: 'Bidding', cls: 'text-emerald-300' };
    case 'thinking':
      return { text: 'Active', cls: 'text-[#C4B5FD]' };
    case 'passed':
      return { text: 'Passed', cls: 'text-[#7D7C91]' };
    case 'cap_reached':
      return { text: 'Out / Cap', cls: 'text-amber-300/80' };
    case 'os_full':
      return { text: 'OS Full', cls: 'text-red-300/80' };
    case 'squad_full':
      return { text: 'Full', cls: 'text-red-300/80' };
    default:
      return { text: 'Ready', cls: 'text-[#8E8DA3]' };
  }
}

function acquisitionTag(acq: string): { label: string; cls: string } {
  if (acq === 'retained') return { label: 'Retained', cls: 'text-sky-300' };
  if (acq === 'traded') return { label: 'Traded', cls: 'text-purple-300' };
  if (acq === 'auction_buy') return { label: 'Bought', cls: 'text-[#E5B94C]' };
  return { label: 'Pool', cls: 'text-[#8E8DA3]' };
}

export function AuctionPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(() => getAuctionSnapshot());
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const prefs = getPreferences();
  const [muted, setMuted] = useState<boolean>(prefs.soundMuted);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(prefs.voiceEnabled);
  const [ambienceEnabled, setAmbienceEnabled] = useState<boolean>(prefs.ambienceEnabled);
  const [volume, setVolume] = useState<number>(prefs.soundVolume);
  const [pace, setPace] = useState<'slow' | 'normal' | 'fast'>(prefs.auctionPace);
  const [paused, setPaused] = useState<boolean>(false);

  const [timer, setTimer] = useState<number>(LOT_TIMER_SECONDS);
  const [introActive, setIntroActive] = useState<boolean>(false);
  const [introKey, setIntroKey] = useState<number>(0);
  const [liveCaption, setLiveCaption] = useState<string>('');
  const [bidFlashKey, setBidFlashKey] = useState<number>(0);
  const [lastAiBidderCode, setLastAiBidderCode] = useState<string | null>(null);
  const [overlayResult, setOverlayResult] = useState<AuctionResult | null>(null);

  const [tab, setTab] = useState<'queue' | 'history' | 'squads'>('queue');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('available');

  const overlayTimerRef = useRef<number | null>(null);
  const introTimerRef = useRef<number | null>(null);
  const fanfareTimerRef = useRef<number | null>(null);
  const audioUnlockedRef = useRef<boolean>(false);
  const announcedLotIdRef = useRef<string | null>(null);
  const announcedSlowRef = useRef<boolean>(false);
  const announcedOnceRef = useRef<boolean>(false);
  const announcedTwiceRef = useRef<boolean>(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const voiceRef = useRef(voiceEnabled);
  voiceRef.current = voiceEnabled;
  const ambienceRef = useRef(ambienceEnabled);
  ambienceRef.current = ambienceEnabled;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const getVoiceOpts = useCallback(
    () => ({ enabled: voiceRef.current, muted: mutedRef.current, volume: volumeRef.current }),
    [],
  );

  const ensureAudioUnlocked = useCallback(() => {
    audioUnlockedRef.current = true;
    unlockAudio();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const refresh = useCallback(() => {
    setData(getAuctionSnapshot());
  }, []);

  const resetCallFlags = useCallback(() => {
    announcedSlowRef.current = false;
    announcedOnceRef.current = false;
    announcedTwiceRef.current = false;
  }, []);

  const beginIntroSequence = useCallback(() => {
    if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    resetCallFlags();
    setIntroActive(true);
    setIntroKey((k) => k + 1);
    setTimer(LOT_TIMER_SECONDS);
    if (audioUnlockedRef.current) {
      playTransitionSound(mutedRef.current, volumeRef.current);
    }
    introTimerRef.current = window.setTimeout(() => {
      setIntroActive(false);
      if (audioUnlockedRef.current) {
        playCountdownStart(mutedRef.current, volumeRef.current);
      }
    }, 2000);
  }, [resetCallFlags]);

  const skipIntro = useCallback(() => {
    if (!introActive) return;
    if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    setIntroActive(false);
    if (audioUnlockedRef.current) {
      playCountdownStart(mutedRef.current, volumeRef.current);
    }
  }, [introActive]);

  useEffect(() => {
    const unsubA = subscribeStore('auction', refresh);
    const unsubT = subscribeStore('teams', refresh);
    return () => {
      unsubA();
      unsubT();
    };
  }, [refresh]);

  // Cleanup audio, voice, and timers on unmount
  useEffect(() => {
    return () => {
      if (overlayTimerRef.current) window.clearTimeout(overlayTimerRef.current);
      if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
      if (fanfareTimerRef.current) window.clearTimeout(fanfareTimerRef.current);
      stopAmbience();
      stopVoice();
    };
  }, []);

  const toggleMute = () => {
    ensureAudioUnlocked();
    const next = !muted;
    setMuted(next);
    savePreferences({ soundMuted: next });
    if (next) {
      stopVoice();
      setAmbienceActive(false, true, volumeRef.current);
    }
  };

  const toggleVoice = () => {
    ensureAudioUnlocked();
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    savePreferences({ voiceEnabled: next });
    if (!next) stopVoice();
  };

  const toggleAmbience = () => {
    ensureAudioUnlocked();
    const next = !ambienceEnabled;
    setAmbienceEnabled(next);
    savePreferences({ ambienceEnabled: next });
  };

  const handleVolumeChange = (val: number) => {
    ensureAudioUnlocked();
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    savePreferences({ soundVolume: clamped });
    if (clamped > 0 && muted) {
      setMuted(false);
      savePreferences({ soundMuted: false });
    }
  };

  const handleReplayAnnouncement = () => {
    ensureAudioUnlocked();
    const ok = replayLastAnnouncement({ enabled: true, muted: false, volume: Math.max(0.25, volumeRef.current) });
    if (!ok) showToast('No announcement yet to replay.');
  };

  const changePace = (next: 'slow' | 'normal' | 'fast') => {
    setPace(next);
    savePreferences({ auctionPace: next });
  };

  const triggerOverlayAndAdvance = useCallback(
    (res: AuctionResult) => {
      if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
      if (fanfareTimerRef.current) window.clearTimeout(fanfareTimerRef.current);
      setIntroActive(false);
      setOverlayResult(res);
      setLastAiBidderCode(null);

      if (res.status === 'sold' && res.winningTeamCode) {
        playSoldHammer(mutedRef.current, volumeRef.current);
        fanfareTimerRef.current = window.setTimeout(() => {
          playSoldFanfare(mutedRef.current, volumeRef.current);
        }, 260);
        const line = announceSold(
          res.playerName,
          res.winningTeamCode,
          res.finalPriceLakh ?? res.basePriceLakh,
          getVoiceOpts(),
        );
        setLiveCaption(line);
      } else {
        playUnsoldTone(mutedRef.current, volumeRef.current);
        const line = announceUnsold(res.playerName, getVoiceOpts());
        setLiveCaption(line);
      }

      if (overlayTimerRef.current) window.clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = window.setTimeout(() => {
        setOverlayResult(null);
        const snap = getAuctionSnapshot();
        if (snap.state.remainingCount > 0 && snap.state.userTeamId) {
          selectNextPlayer();
          setBidFlashKey((k) => k + 1);
          beginIntroSequence();
        }
        refresh();
      }, 3400);
    },
    [refresh, getVoiceOpts, beginIntroSequence],
  );

  const dismissOverlay = () => {
    if (overlayTimerRef.current) window.clearTimeout(overlayTimerRef.current);
    if (fanfareTimerRef.current) window.clearTimeout(fanfareTimerRef.current);
    setOverlayResult(null);
    const snap = getAuctionSnapshot();
    if (snap.state.remainingCount > 0 && snap.state.userTeamId && !snap.currentPlayer) {
      selectNextPlayer();
      beginIntroSequence();
    }
    refresh();
  };

  const { state, currentPlayer, teams, players, results } = data;
  const userTeam = useMemo(
    () => teams.find((t) => t.id === state.userTeamId) ?? null,
    [teams, state.userTeamId],
  );
  const aiTeams = useMemo(
    () => teams.filter((t) => t.id !== state.userTeamId),
    [teams, state.userTeamId],
  );

  const aiStatusMap = useMemo(
    () => new Map(state.aiLotStatuses.map((s) => [s.teamId, s])),
    [state.aiLotStatuses],
  );

  // Keep soft background auction-room ambience synchronized with user settings
  useEffect(() => {
    if (!state.userTeamId || !audioUnlockedRef.current) {
      setAmbienceActive(false, muted, volume);
      return;
    }
    setAmbienceActive(ambienceEnabled && !paused, muted, volume);
  }, [state.userTeamId, ambienceEnabled, paused, muted, volume]);

  // Announce player whenever a new lot enters the center stage
  useEffect(() => {
    if (!state.userTeamId || !currentPlayer || overlayResult) return;
    if (announcedLotIdRef.current === currentPlayer.id) return;
    announcedLotIdRef.current = currentPlayer.id;
    resetCallFlags();
    if (audioUnlockedRef.current) {
      const line = announcePlayerIntro(currentPlayer, getVoiceOpts());
      setLiveCaption(line);
    } else {
      setLiveCaption(
        `Up next: ${currentPlayer.name} (${currentPlayer.country} · ${currentPlayer.role}) · Base ${formatCurrency(currentPlayer.basePriceLakh)}`,
      );
    }
  }, [state.userTeamId, currentPlayer, overlayResult, resetCallFlags, getVoiceOpts]);

  // Automatic 9-AI bidding loop (waits until player intro finishes)
  useEffect(() => {
    if (!state.userTeamId || !currentPlayer || paused || overlayResult || introActive) return;
    const delay = state.userPassedLot
      ? Math.max(520, Math.round(PACE_MS[pace] * 0.6))
      : PACE_MS[pace];

    const id = window.setTimeout(() => {
      try {
        const hadPriorBid = state.highestBidderTeamId !== null;
        const res = runSingleAiRoundBid();
        if (res.action === 'bid' && res.bidderCode) {
          setLastAiBidderCode(res.bidderCode);
          setTimer(LOT_TIMER_SECONDS);
          resetCallFlags();
          setBidFlashKey((k) => k + 1);
          playBidSound(false, mutedRef.current, volumeRef.current);
          const snap = getAuctionSnapshot();
          const bidderCode = res.bidderCode as TeamCode;
          const line = hadPriorBid
            ? announceRaiseBid(bidderCode, snap.state.currentBidLakh, false, getVoiceOpts())
            : announceOpeningBid(
                bidderCode,
                snap.state.currentBidLakh,
                currentPlayer.name,
                getVoiceOpts(),
              );
          setLiveCaption(line);
          refresh();
        }
      } catch {
        // Ignore transient AI step conflicts
      }
    }, delay);

    return () => window.clearTimeout(id);
  }, [
    state.userTeamId,
    currentPlayer?.id,
    currentPlayer?.name,
    state.currentBidLakh,
    state.highestBidderTeamId,
    state.userPassedLot,
    paused,
    overlayResult,
    introActive,
    pace,
    refresh,
    resetCallFlags,
    getVoiceOpts,
  ]);

  // Countdown timer tick -> Slowing down -> Going once -> Going twice -> SOLD / UNSOLD
  useEffect(() => {
    if (!state.userTeamId || !currentPlayer || paused || overlayResult || introActive) return;

    const id = window.setTimeout(() => {
      if (timer <= 1) {
        const snap = getAuctionSnapshot();
        if (!snap.currentPlayer) return;
        const action = snap.state.highestBidderTeamId ? 'sold' : 'unsold';
        const outcome = finalizeCurrentPlayer(action);
        refresh();
        triggerOverlayAndAdvance(outcome);
        return;
      }
      const next = timer - 1;
      setTimer(next);

      const snap = getAuctionSnapshot();
      const leadCode = snap.state.highestBidderTeamCode;
      const bidAmt = snap.state.currentBidLakh || currentPlayer.basePriceLakh;

      if (next === 7 && leadCode && !announcedSlowRef.current) {
        announcedSlowRef.current = true;
        const line = announceBiddingSlowing(leadCode, bidAmt, getVoiceOpts());
        setLiveCaption(line);
      } else if (next === 5 && !announcedOnceRef.current) {
        announcedOnceRef.current = true;
        playCountdownTick(false, mutedRef.current, volumeRef.current);
        const line = announceGoingOnce(leadCode, bidAmt, getVoiceOpts());
        setLiveCaption(line);
      } else if (next === 3 && !announcedTwiceRef.current) {
        announcedTwiceRef.current = true;
        playCountdownTick(true, mutedRef.current, volumeRef.current);
        const line = announceGoingTwice(leadCode, bidAmt, getVoiceOpts());
        setLiveCaption(line);
      } else if (next <= 2) {
        playCountdownTick(true, mutedRef.current, volumeRef.current);
      }
    }, state.userPassedLot ? 750 : 1050);

    return () => window.clearTimeout(id);
  }, [
    state.userTeamId,
    currentPlayer?.id,
    currentPlayer?.basePriceLakh,
    timer,
    paused,
    overlayResult,
    introActive,
    state.userPassedLot,
    refresh,
    triggerOverlayAndAdvance,
    getVoiceOpts,
  ]);

  const act = (fn: () => unknown, successMsg?: string) => {
    setError(null);
    try {
      fn();
      refresh();
      if (successMsg) showToast(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleStartAsTeam = (teamId: string, format: AuctionFormat) => {
    ensureAudioUnlocked();
    act(() => {
      selectUserTeamAndStart(teamId, format);
      setPaused(false);
      setOverlayResult(null);
      announcedLotIdRef.current = null;
      beginIntroSequence();
      setAmbienceActive(ambienceRef.current, mutedRef.current, volumeRef.current);
    });
  };

  const handleLoadFinal2026 = () => {
    stopVoice();
    setAmbienceActive(false, true, volumeRef.current);
    act(() => {
      loadVerified2026FinalSquads();
      setOverlayResult(null);
      setPaused(true);
    }, 'Loaded complete verified IPL 2026 squads across all 10 franchises.');
    navigate('/teams');
  };

  const handleUserBid = () => {
    if (!userTeam || !currentPlayer) return;
    ensureAudioUnlocked();
    skipIntro();
    const hadPriorBid = state.highestBidderTeamId !== null;
    act(() => {
      const updated = placeBid(userTeam.id, undefined, 'manual');
      setLastAiBidderCode(null);
      setTimer(LOT_TIMER_SECONDS);
      resetCallFlags();
      setBidFlashKey((k) => k + 1);
      playBidSound(true, mutedRef.current, volumeRef.current);
      const line = hadPriorBid
        ? announceRaiseBid(userTeam.code, updated.currentBidLakh, true, getVoiceOpts())
        : announceOpeningBid(
            userTeam.code,
            updated.currentBidLakh,
            currentPlayer.name,
            getVoiceOpts(),
          );
      setLiveCaption(line);
    });
  };

  const handleUserPass = () => {
    if (!userTeam) return;
    ensureAudioUnlocked();
    skipIntro();
    act(() => {
      userPassCurrentLot();
      setTimer((t) => Math.min(t, 4));
      setLiveCaption(`${TEAM_FULL_NAMES[userTeam.code]} passes on ${currentPlayer?.name ?? 'this lot'}.`);
    });
  };

  const handleAutoFinishLot = () => {
    if (!currentPlayer) return;
    ensureAudioUnlocked();
    skipIntro();
    act(() => {
      const outcome = simulateSinglePlayerAuction(currentPlayer.id);
      triggerOverlayAndAdvance(outcome);
    });
  };

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (statusFilter !== 'all' && p.auctionStatus !== statusFilter) return false;
      if (catFilter !== 'All' && p.category !== catFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.country.toLowerCase().includes(q) &&
        !p.role.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [players, search, catFilter, statusFilter]);

  // If user has not selected ONE franchise yet, display the Franchise Selection & 2024 Retention Hub
  if (!state.userTeamId || !userTeam) {
    return (
      <TeamSelectorView
        teams={teams}
        players={players}
        initialFormat={state.format ?? prefs.auctionFormat}
        initialTeamId={prefs.selectedUserTeamId ?? prefs.lastAuctionTeamId}
        retentionSelections={state.retentionSelections}
        retentionSlotsLakh={state.settings.retentionSlotsLakh ?? DEFAULT_RETENTION_SLOTS_LAKH}
        onSelectPreviewTeam={(teamCode) => {
          generateAiRetentionsForOtherTeams(teamCode);
          refresh();
        }}
        onToggleRetention={(teamCode, playerId, userTeamCode) => {
          toggleTeamRetentionPlayer(teamCode, playerId, userTeamCode);
          refresh();
        }}
        onUpdateSlotCosts={(costs) => {
          updateRetentionSlotCosts(costs);
          refresh();
        }}
        onResetRetentions={(userTeamCode) => {
          resetRetentionsToDefault(userTeamCode);
          refresh();
        }}
        onStart={handleStartAsTeam}
        onLoadFinal2026={handleLoadFinal2026}
      />
    );
  }

  const userSquadPlayers = players.filter((p) => p.teamId === userTeam.id);
  const userCounts = getTeamSquadCounts(userSquadPlayers);
  const userMaxLegal = getMaxLegalBid(userTeam, userSquadPlayers, state.settings);
  const hardMaxBid = state.settings.maxPlayerPriceLakh || HARD_MAX_BID_LAKH;

  const nextMinBid = currentPlayer
    ? state.highestBidderTeamId === null
      ? currentPlayer.basePriceLakh
      : state.currentBidLakh + getNextIncrementLakh(state.currentBidLakh)
    : 0;

  let userBidBlockReason: string | null = null;
  if (!currentPlayer) userBidBlockReason = 'No active player';
  else if (state.highestBidderTeamId === userTeam.id) userBidBlockReason = 'You lead this bid';
  else if (userCounts.total >= state.settings.maxSquadSize) userBidBlockReason = 'Squad full';
  else if (currentPlayer.isOverseas && userCounts.overseas >= state.settings.maxOverseas) {
    userBidBlockReason = 'Overseas limit reached';
  } else if (nextMinBid > hardMaxBid) {
    userBidBlockReason = `Max cap reached (${formatCurrency(hardMaxBid)})`;
  } else if (nextMinBid > userTeam.purseRemainingLakh) userBidBlockReason = 'Insufficient purse';
  else if (nextMinBid > userMaxLegal) {
    userBidBlockReason = `Reserve limit (${formatCurrency(userMaxLegal)})`;
  }

  const canUserBid = userBidBlockReason === null && !overlayResult;
  const bidWarning =
    canUserBid && currentPlayer
      ? getExpensiveBidWarning(userTeam, userSquadPlayers, state.settings, nextMinBid)
      : null;

  const timerPct = Math.max(0, Math.min(100, (timer / LOT_TIMER_SECONDS) * 100));
  const hammerCallText =
    state.highestBidderTeamCode === null
      ? timer <= 3
        ? 'Passing unsold...'
        : 'Opening call'
      : timer <= 2
        ? 'Final call — SOLD!'
        : timer <= 4
          ? 'Going twice...'
          : timer <= 6
            ? 'Going once...'
            : 'Open bidding';

  const categories: ('All' | PlayerCategory)[] = [
    'All',
    'Marquee',
    'Batsman',
    'Bowler',
    'All-Rounder',
    'Wicketkeeper',
    'Uncapped',
  ];

  const userPursePct =
    userTeam.purseTotalLakh > 0
      ? Math.max(0, Math.min(100, Math.round((userTeam.purseRemainingLakh / userTeam.purseTotalLakh) * 100)))
      : 0;

  return (
    <div className="space-y-3.5">
      {/* Compact Broadcast Header + Audio Strip */}
      <div className="rounded-2xl bg-[#101018] border border-[#232334] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <TeamLogo code={userTeam.code} size={28} />
            <div className="min-w-0">
              <div className="font-display text-lg font-bold tracking-wide text-[#F8F7FB] leading-none">
                {state.format === 'ipl_2025_mega'
                  ? 'IPL 2025 Mega Auction'
                  : state.format === 'ipl_2026_mini'
                    ? 'IPL 2026 Mini-Auction'
                    : 'Equal ₹100 Cr Mega'}{' '}
                · {userTeam.code} vs 9 AI
              </div>
              <div className="text-[11px] text-[#9E9DB3] mt-0.5 tabular-nums">
                R{state.round} · {state.soldCount} Sold · {state.unsoldCount} Unsold ·{' '}
                {state.remainingCount} Left ·{' '}
                <span className="text-[#E5B94C] font-medium">
                  Hard Cap {formatCurrency(hardMaxBid)}
                </span>
              </div>
            </div>
          </div>
        </div>

          <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 p-0.5 bg-[#161622] rounded-lg">
            {(['slow', 'normal', 'fast'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => changePace(p)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  pace === p ? 'bg-[#28263D] text-[#E5B94C]' : 'text-[#8E8DA3] hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            disabled={!currentPlayer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C2B40] bg-[#14141F] text-xs text-[#F4F3F8] hover:border-[#E5B94C] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-[#E5B94C]" />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>

          {state.status !== 'active' || (results.length === 0 && state.bidHistory.length === 0) ? (
            <button
              type="button"
              onClick={() => {
                stopVoice();
                setAmbienceActive(false, true, volumeRef.current);
                act(() => clearSelectedUserTeam());
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C2B40] bg-[#14141F] text-xs text-[#C9C8D6] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Change Team</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232334] bg-[#12121B] text-xs text-[#8E8DA3] whitespace-nowrap shrink-0">
              <Shield className="w-3.5 h-3.5 text-[#E5B94C]" />
              <span>Locked: {userTeam.code}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              act(() => {
                resetAuctionOnly(state.format);
                announcedLotIdRef.current = null;
                setOverlayResult(null);
                beginIntroSequence();
              }, 'Auction reset.')
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C2B40] bg-[#14141F] text-xs text-[#A6A5B8] hover:border-red-500/60 hover:text-red-300 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {/* Compact Broadcast Audio Strip */}
        <div className="w-full pt-2.5 mt-1 border-t border-[#1D1D2C] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                muted
                  ? 'border-red-500/40 bg-[#1C1014] text-red-300'
                  : 'border-[#2C2B40] bg-[#14141F] text-[#E5B94C]'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Sound Off' : 'Sound On'}</span>
            </button>

            <button
              type="button"
              onClick={toggleVoice}
              aria-label={voiceEnabled ? 'Turn auctioneer voice off' : 'Turn auctioneer voice on'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                !voiceEnabled || muted
                  ? 'border-[#2C2B40] bg-[#14141F] text-[#7D7C91]'
                  : 'border-[#7C3AED]/50 bg-[#1A152C] text-[#DDD6FE]'
              }`}
            >
              {voiceEnabled && !muted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>

            <button
              type="button"
              onClick={toggleAmbience}
              aria-label={ambienceEnabled ? 'Turn hall ambience off' : 'Turn hall ambience on'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                !ambienceEnabled || muted
                  ? 'border-[#2C2B40] bg-[#14141F] text-[#7D7C91]'
                  : 'border-[#2C2B40] bg-[#14141F] text-[#C9C8D6]'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-[#E5B94C]" />
              <span>{ambienceEnabled ? 'Ambience On' : 'Ambience Off'}</span>
            </button>

            <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-[#2C2B40] bg-[#14141F] text-[11px] text-[#9E9DB3] shrink-0">
              <span>Vol</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="Master audio volume"
                className="w-20 accent-[#E5B94C] cursor-pointer"
              />
              <span className="font-mono text-[#F4F3F8] tabular-nums w-7 text-right">
                {muted ? '0%' : `${Math.round(volume * 100)}%`}
              </span>
            </label>

            <button
              type="button"
              onClick={handleReplayAnnouncement}
              aria-label="Replay last auctioneer announcement"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#2C2B40] bg-[#14141F] text-[11px] text-[#C9C8D6] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Repeat className="w-3.5 h-3.5 text-[#E5B94C]" />
              <span>Replay</span>
            </button>
          </div>

          {liveCaption && (
            <div className="text-[11px] text-[#D8D7E4] truncate max-w-md" aria-live="polite">
              <span className="text-[#E5B94C] font-semibold mr-1.5">Auctioneer:</span>
              <span>{liveCaption}</span>
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl border border-[#E5B94C]/40 bg-[#1B170F] text-xs text-[#F8E2A6] flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notice" className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded-xl border border-red-500/40 bg-[#1C1014] text-xs text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* COMPACT SINGLE-SCREEN 3-COLUMN BROADCAST ARENA */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        {/* LEFT PANEL: User-Selected Franchise */}
        <aside className="xl:col-span-3 order-2 xl:order-1 rounded-2xl bg-[#101018] border border-[#E5B94C]/35 flex flex-col xl:max-h-[500px] max-h-[360px]">
          <div className="p-3.5 border-b border-[#232334] space-y-2.5">
            <div className="flex items-center gap-2.5">
              <TeamLogo code={userTeam.code} size={36} />
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-[#E5B94C]">Your Franchise</div>
                <h2 className="font-display text-lg font-bold text-[#F8F7FB] truncate leading-tight">
                  {userTeam.name}
                </h2>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-[#8E8DA3]">Remaining Purse</span>
                <span className="font-mono text-lg font-bold text-[#E5B94C] tabular-nums">
                  {formatCurrency(userTeam.purseRemainingLakh)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#1C1C2B] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${userPursePct}%`, backgroundColor: '#E5B94C' }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#7D7C91] tabular-nums">
                <span>Max Bid (after reserve)</span>
                <span className="font-mono text-[#D8D7E4]">{formatCurrency(userMaxLegal)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[11px] font-mono tabular-nums">
              <div className="py-1.5 rounded-lg bg-[#151520]">
                <div className="text-[#7D7C91]">Squad</div>
                <div className="text-[#F4F3F8] font-semibold">
                  {userCounts.total}/{state.settings.maxSquadSize}
                </div>
              </div>
              <div className="py-1.5 rounded-lg bg-[#151520]">
                <div className="text-[#7D7C91]">Overseas</div>
                <div className="text-[#F4F3F8] font-semibold">
                  {userCounts.overseas}/{state.settings.maxOverseas}
                </div>
              </div>
              <div className="py-1.5 rounded-lg bg-[#151520]">
                <div className="text-[#7D7C91]">Need</div>
                <div className="text-[#E5B94C] font-semibold">
                  {Math.max(0, state.settings.minSquadSize - userCounts.total)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-mono tabular-nums pt-0.5">
              {[
                ['BAT', userCounts.batsmen, 4],
                ['BOWL', userCounts.bowlers, 5],
                ['AR', userCounts.allRounders, 3],
                ['WK', userCounts.wicketkeepers, 2],
              ].map(([lbl, cnt, target]) => (
                <div key={String(lbl)} className="py-1 rounded bg-[#14141F]">
                  <span className="text-[#7D7C91]">{lbl} </span>
                  <span className={Number(cnt) >= Number(target) ? 'text-emerald-400' : 'text-[#E5B94C]'}>
                    {cnt}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="px-4 py-2.5 border-b border-[#1D1D2C] flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#A6A5B8]">
              Roster ({userSquadPlayers.length})
            </span>
            <button
              type="button"
              onClick={() => navigate(`/teams/${userTeam.id}`)}
              className="text-[#E5B94C] hover:underline cursor-pointer"
            >
              Manage XI
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#181826] px-4">
            {userSquadPlayers.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7D7C91]">
                No players yet. Raise your paddle to build your squad.
              </div>
            ) : (
              [...userSquadPlayers]
                .sort((a, b) => (b.soldPriceLakh ?? 0) - (a.soldPriceLakh ?? 0))
                .map((p) => {
                  const tag = acquisitionTag(p.acquisitionType);
                  return (
                    <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[#F4F3F8] truncate">
                          {p.name}
                          {p.isOverseas ? ' (OS)' : ''}
                        </div>
                        <div className="text-[10px] text-[#7D7C91]">
                          {p.role} · <span className={tag.cls}>{tag.label}</span>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-[#E5B94C] tabular-nums shrink-0">
                        {formatCurrency(p.soldPriceLakh)}
                      </span>
                    </div>
                  );
                })
            )}
          </div>
        </aside>

        {/* CENTER PANEL: Compact Live Broadcast Stage + Integrated Bid Controls */}
        <section className="xl:col-span-6 order-1 xl:order-2 relative rounded-2xl bg-[#101018] border border-[#232334] p-4 flex flex-col justify-between xl:max-h-[470px] overflow-hidden">
          {overlayResult && (
            <AuctionOverlay
              result={overlayResult}
              player={players.find((p) => p.id === overlayResult.playerId) ?? null}
              isUserWin={overlayResult.winningTeamId === userTeam.id}
              onDismiss={dismissOverlay}
            />
          )}

          {!currentPlayer ? (
            <div className="my-auto py-10 text-center space-y-4">
              <div className="font-display text-3xl font-bold text-[#F8F7FB]">
                {state.remainingCount === 0
                  ? 'Auction Round Completed'
                  : 'Stage Ready for Next Player'}
              </div>
              <p className="text-sm text-[#9E9DB3] max-w-md mx-auto">
                {state.remainingCount === 0
                  ? 'All available players have gone under the hammer. Re-queue unsold players or review your finalized Playing XI.'
                  : 'Bring up the next queued player or pick anyone directly from the Player Pool below.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {state.remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      ensureAudioUnlocked();
                      act(() => {
                        selectNextPlayer();
                        beginIntroSequence();
                      });
                    }}
                    className="px-5 py-2.5 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-sm font-semibold cursor-pointer"
                  >
                    Bring Next Player
                  </button>
                )}
                {state.unsoldCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      act(() => {
                        requeueUnsoldPlayers();
                        setTimer(LOT_TIMER_SECONDS);
                      }, 'Unsold players returned for the next round.')
                    }
                    className="px-4 py-2.5 rounded-lg border border-[#3A3954] text-[#F4F3F8] text-sm font-medium hover:border-[#E5B94C] cursor-pointer"
                  >
                    Re-Queue Unsold ({state.unsoldCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/teams/${userTeam.id}`)}
                  className="px-5 py-2.5 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold cursor-pointer"
                >
                  Open {userTeam.code} Squad
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3">
              {/* Top stage header & Countdown Timer */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[#E5B94C] font-medium truncate">
                    {VALUATION_TIER_LABELS[currentPlayer.valuationTier]} · {currentPlayer.role} · R
                    {currentPlayer.auctionRound}
                  </div>
                  <div className="font-mono tabular-nums text-xs flex items-center gap-2 shrink-0">
                    {introActive ? (
                      <>
                        <span className="text-[#DDD6FE] font-semibold">Introducing...</span>
                        <button
                          type="button"
                          onClick={skipIntro}
                          className="text-[11px] text-[#E5B94C] hover:underline cursor-pointer"
                        >
                          Skip
                        </button>
                      </>
                    ) : (
                      <span className={timer <= 3 ? 'text-red-300 font-semibold' : 'text-[#A6A5B8]'}>
                        {paused ? 'Paused' : hammerCallText} · {timer}s
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#1C1C2B] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: introActive ? '100%' : `${timerPct}%`,
                      backgroundColor: introActive
                        ? '#7C3AED'
                        : timer <= 3
                          ? '#EF4444'
                          : timer <= 5
                            ? '#F59E0B'
                            : '#E5B94C',
                    }}
                  />
                </div>
              </div>

              {/* Center Player Spotlight (compact fit) */}
              <div
                key={`${currentPlayer.id}-${introKey}`}
                className="flex items-center gap-4"
              >
                <div className="animate-intro-spotlight shrink-0">
                  <PlayerAvatar
                    player={currentPlayer}
                    size="xl"
                    className="shadow-xl ring-2 ring-[#E5B94C]/35"
                  />
                </div>
                <div
                  className="flex-1 min-w-0 space-y-1 animate-player-intro"
                  style={{ animationDelay: '70ms' }}
                >
                  {introActive && (
                    <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
                      Next Player Up
                    </div>
                  )}
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-none truncate">
                    {currentPlayer.name}
                  </h1>
                  <div className="text-xs text-[#B4B3C7] truncate">
                    {currentPlayer.country}
                    {currentPlayer.isOverseas ? ' (OS)' : ' (IND)'} · Age {currentPlayer.age} ·{' '}
                    {currentPlayer.battingStyle}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#9E9DB3]">
                    <span>
                      Base{' '}
                      <strong className="text-[#F4F3F8]">
                        {formatCurrency(currentPlayer.basePriceLakh)}
                      </strong>
                    </span>
                    <span>
                      Bat <strong className="text-[#E5B94C]">{currentPlayer.battingRating}</strong>
                    </span>
                    <span>
                      Bowl <strong className="text-[#A78BFA]">{currentPlayer.bowlingRating}</strong>
                    </span>
                    <span>
                      MAT <strong className="text-[#D8D7E4]">{currentPlayer.career.matches}</strong>
                    </span>
                    <span>
                      SR <strong className="text-[#D8D7E4]">{currentPlayer.career.strikeRate.toFixed(0)}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Current Highest Bid Box */}
              <div
                key={bidFlashKey}
                className="rounded-xl bg-[#151422] border border-[#2C2A44] px-4 py-3 flex items-center justify-between gap-3 animate-bid-flash"
              >
                <div>
                  <div className="text-[11px] text-[#8E8DA3]">
                    {state.highestBidderTeamCode ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="font-mono text-3xl sm:text-4xl font-bold text-[#E5B94C] tabular-nums leading-tight">
                    {formatCurrency(state.currentBidLakh || currentPlayer.basePriceLakh)}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {state.highestBidderTeamCode ? (
                    <div className="inline-flex items-center gap-2.5">
                      <TeamLogo code={state.highestBidderTeamCode} size={36} />
                      <div className="text-left">
                        <div className="font-display text-xl font-bold text-white leading-none">
                          {state.highestBidderTeamCode}
                        </div>
                        <div className="text-[10px] mt-0.5 font-medium text-[#E5B94C]">
                          {state.highestBidderTeamId === userTeam.id
                            ? 'Your bid leads'
                            : 'AI leads'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#8E8DA3]">Awaiting opening bid...</div>
                  )}
                </div>
              </div>

              {/* Warning / Block Reason Line */}
              {(bidWarning || userBidBlockReason) && (
                <div
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-medium ${
                    bidWarning
                      ? 'bg-[#261D0D] border border-amber-500/35 text-amber-200'
                      : 'bg-[#171724] border border-[#26263A] text-[#A6A5B8]'
                  }`}
                >
                  {bidWarning ?? userBidBlockReason}
                </div>
              )}

              {/* Primary Action Controls ALWAYS visible right below Current Bid */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                <button
                  type="button"
                  disabled={!canUserBid}
                  onClick={handleUserBid}
                  className="col-span-2 sm:col-span-6 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E5B94C] hover:bg-[#F0C860] disabled:opacity-35 disabled:cursor-not-allowed text-[#0B0A08] text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Gavel className="w-4 h-4 shrink-0" />
                  <span>
                    PLACE BID · {formatCurrency(nextMinBid)} ({userTeam.code})
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!currentPlayer || state.userPassedLot || Boolean(overlayResult)}
                  onClick={handleUserPass}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#3A3954] bg-[#151520] hover:border-red-400/60 hover:text-red-300 disabled:opacity-35 text-[#E5E4F0] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>{state.userPassedLot ? 'PASSED' : 'PASS'}</span>
                </button>

                <button
                  type="button"
                  disabled={!currentPlayer || Boolean(overlayResult)}
                  onClick={handleAutoFinishLot}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-lg border border-[#2E2E44] text-[11px] text-[#C4B5FD] hover:border-[#7C3AED] disabled:opacity-35 cursor-pointer whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Finish</span>
                </button>

                <button
                  type="button"
                  disabled={state.remainingCount === 0}
                  onClick={() =>
                    act(() => {
                      simulateFullAiAuction();
                      setOverlayResult(null);
                      setPaused(true);
                    }, 'Remaining auction simulated across all 10 franchises.')
                  }
                  className="col-span-2 sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-35 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Sim All</span>
                </button>
              </div>

              {/* Compact Bid History Ticker */}
              <div className="pt-2 border-t border-[#1D1D2C] flex items-center gap-2.5 overflow-x-auto text-[11px]">
                <span className="text-[#7D7C91] shrink-0">Bids</span>
                {state.bidHistory.length === 0 ? (
                  <span className="text-[#66657A]">No bids placed yet.</span>
                ) : (
                  state.bidHistory.slice(0, 6).map((b, idx) => (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1 shrink-0 ${
                        idx === 0 ? 'text-[#F8E2A6] font-semibold' : 'text-[#9E9DB3]'
                      }`}
                    >
                      <TeamLogo code={b.teamCode} size={14} />
                      <span>{b.teamCode}</span>
                      <span className="font-mono tabular-nums">{formatCurrency(b.amountLakh)}</span>
                      <span className="text-[10px] text-[#6E6D82]">
                        {formatRelativeTime(b.timestamp)}
                      </span>
                    </span>
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: 9 AI-Controlled Franchises */}
        <aside className="xl:col-span-3 order-3 rounded-2xl bg-[#101018] border border-[#232334] flex flex-col xl:max-h-[500px] max-h-[360px]">
          <div className="px-3.5 py-2.5 border-b border-[#232334] flex items-center justify-between">
            <h2 className="font-display text-base font-bold tracking-wide text-[#F4F3F8]">
              9 AI Franchises
            </h2>
            <span className="text-[10px] text-[#8E8DA3]">Auto-Bidding</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#181826]">
            {aiTeams.map((team) => {
              const owned = players.filter((p) => p.teamId === team.id);
              const cnt = getTeamSquadCounts(owned);
              const lotStatus = aiStatusMap.get(team.id);
              const isLeading = state.highestBidderTeamId === team.id;
              const justBid = lastAiBidderCode === team.code;
              const st = aiStatusLabel(isLeading ? 'leading' : lotStatus?.status ?? 'thinking');
              const strat = AI_TEAM_STRATEGIES[team.code];

              return (
                <div
                  key={team.id}
                  className={`px-3 py-2 transition-colors ${
                    isLeading
                      ? 'bg-[#1D190E]'
                      : justBid
                        ? 'bg-[#191628]'
                        : 'hover:bg-[#141420]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamLogo code={team.code} size={24} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#F4F3F8]">{team.code}</span>
                          <span className="text-[10px] text-[#7D7C91] truncate">{strat.label}</span>
                        </div>
                        <div className="font-mono text-[10px] text-[#9E9DB3] tabular-nums">
                          {formatCurrency(team.purseRemainingLakh)} · {cnt.total}/
                          {state.settings.maxSquadSize} · {cnt.overseas} OS
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`text-[10px] font-semibold ${st.cls}`}>{st.text}</div>
                      <div className="text-[9px] text-[#6E6D82] truncate max-w-[74px]">
                        {lotStatus?.reason ?? 'Ready'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* LOWER TABBED CONSOLE: Pool / History / All 10 Squads */}
      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-5 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#161622] rounded-lg">
            {(
              [
                ['queue', `Player Pool (${state.remainingCount})`],
                ['history', `Auction History (${results.length})`],
                ['squads', 'All 10 Franchises'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  tab === key ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state.unsoldCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  act(() => {
                    requeueUnsoldPlayers();
                    setTimer(LOT_TIMER_SECONDS);
                  }, 'Unsold players returned to the auction block.')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#3A3954] text-xs text-[#F4F3F8] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-Queue Unsold ({state.unsoldCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLoadFinal2026}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C2B40] text-xs text-[#C9C8D6] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-[#E5B94C]" />
              <span>Verified 2026 Squads</span>
            </button>

            {tab === 'queue' && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#7D7C91] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search player..."
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-[#161622] border border-[#26263A] text-xs text-[#F4F3F8] focus:outline-none focus:border-[#E5B94C] w-44"
                  />
                </div>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="px-2.5 py-1.5 rounded-lg bg-[#161622] border border-[#26263A] text-xs text-[#F4F3F8]"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="px-2.5 py-1.5 rounded-lg bg-[#161622] border border-[#26263A] text-xs text-[#F4F3F8]"
                >
                  <option value="available">Available</option>
                  <option value="sold">Sold / Retained</option>
                  <option value="unsold">Unsold</option>
                  <option value="all">All Statuses</option>
                </select>
              </>
            )}
          </div>
        </div>

        {tab === 'queue' && (
          <div className="overflow-x-auto max-h-[400px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#101018] z-10">
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">Player</th>
                  <th className="py-3 px-4 text-left font-medium">Role & Tier</th>
                  <th className="py-3 px-4 text-left font-medium">Country</th>
                  <th className="py-3 px-3 text-right font-medium">Bat / Bowl</th>
                  <th className="py-3 px-4 text-right font-medium">Base</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {filteredPlayers.slice(0, 100).map((p) => {
                  const tag = acquisitionTag(p.acquisitionType);
                  return (
                    <tr key={p.id} className="hover:bg-[#141420] transition-colors">
                      <td className="py-2.5 px-5">
                        <div className="flex items-center gap-3">
                          <PlayerAvatar player={p} size="sm" />
                          <span className="font-medium text-[#F4F3F8]">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#A6A5B8]">
                        {p.role} · {VALUATION_TIER_LABELS[p.valuationTier]}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#A6A5B8]">
                        {p.country}
                        {p.isOverseas ? ' (OS)' : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                        {p.battingRating} / {p.bowlingRating}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                        {formatCurrency(p.basePriceLakh)}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {p.auctionStatus === 'sold' ? (
                          <span className="font-medium">
                            <span className={tag.cls}>{tag.label}</span> · {p.teamCode} ·{' '}
                            <span className="font-mono text-[#E5B94C] tabular-nums">
                              {formatCurrency(p.soldPriceLakh)}
                            </span>
                          </span>
                        ) : p.auctionStatus === 'unsold' ? (
                          <span className="text-red-300">Unsold</span>
                        ) : p.auctionStatus === 'live' ? (
                          <span className="text-[#E5B94C] font-medium">On Block</span>
                        ) : (
                          <span className="text-[#8E8DA3]">Available</span>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        {p.auctionStatus !== 'sold' && (
                          <button
                            type="button"
                            onClick={() => {
                              ensureAudioUnlocked();
                              act(() => {
                                selectNextPlayer(p.id);
                                setOverlayResult(null);
                                beginIntroSequence();
                              });
                            }}
                            className="text-xs font-medium text-[#E5B94C] hover:underline cursor-pointer"
                          >
                            Bring Up
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredPlayers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#8E8DA3]">
                      No players match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'history' && (
          <div className="overflow-x-auto max-h-[400px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#101018]">
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">Player</th>
                  <th className="py-3 px-4 text-left font-medium">Role</th>
                  <th className="py-3 px-3 text-right font-medium">Round</th>
                  <th className="py-3 px-4 text-right font-medium">Base</th>
                  <th className="py-3 px-4 text-right font-medium">Final Price</th>
                  <th className="py-3 px-5 text-left font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-[#141420]">
                    <td className="py-2.5 px-5 font-medium text-[#F4F3F8]">{r.playerName}</td>
                    <td className="py-2.5 px-4 text-xs text-[#A6A5B8]">{r.role}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#9E9DB3] tabular-nums">
                      R{r.round}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#9E9DB3] tabular-nums">
                      {formatCurrency(r.basePriceLakh)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                      {r.finalPriceLakh ? formatCurrency(r.finalPriceLakh) : '—'}
                    </td>
                    <td className="py-2.5 px-5 text-xs">
                      {r.status === 'sold' && r.winningTeamCode ? (
                        <span className="inline-flex items-center gap-2 text-emerald-400">
                          <TeamLogo code={r.winningTeamCode} size={18} />
                          <span>Sold to {r.winningTeamCode}</span>
                        </span>
                      ) : (
                        <span className="text-red-300">Unsold</span>
                      )}
                    </td>
                  </tr>
                ))}
                {results.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#8E8DA3]">
                      Auction hammer results will appear here as players are sold or passed unsold.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'squads' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                  <th className="py-3 px-5 text-left font-medium">Franchise</th>
                  <th className="py-3 px-4 text-left font-medium">Control</th>
                  <th className="py-3 px-3 text-right font-medium">Squad</th>
                  <th className="py-3 px-3 text-right font-medium">OS</th>
                  <th className="py-3 px-3 text-right font-medium">Retained</th>
                  <th className="py-3 px-3 text-right font-medium">Bought</th>
                  <th className="py-3 px-5 text-right font-medium">Remaining Purse</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A28]">
                {teams.map((t) => {
                  const owned = players.filter((p) => p.teamId === t.id);
                  const cnt = getTeamSquadCounts(owned);
                  const retCount = owned.filter(
                    (p) => p.acquisitionType === 'retained' || p.acquisitionType === 'traded',
                  ).length;
                  const buyCount = owned.filter((p) => p.acquisitionType === 'auction_buy').length;
                  const isUser = t.id === userTeam.id;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => navigate(`/teams/${t.id}`)}
                      className="hover:bg-[#141420] cursor-pointer"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <TeamLogo code={t.code} size={26} />
                          <div>
                            <div className="font-medium text-[#F4F3F8]">{t.name}</div>
                            <div className="text-xs text-[#7D7C91]">{t.homeGround}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {isUser ? (
                          <span className="text-[#E5B94C] font-semibold">You</span>
                        ) : (
                          <span className="text-[#9E9DB3]">AI · {AI_TEAM_STRATEGIES[t.code].label}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#C9C8D6]">
                        {cnt.total}/{state.settings.maxSquadSize}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#C9C8D6]">
                        {cnt.overseas}/{state.settings.maxOverseas}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-sky-300">
                        {retCount}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#E5B94C]">
                        {buyCount}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-sm font-semibold tabular-nums text-[#E5B94C]">
                        {formatCurrency(t.purseRemainingLakh)}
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

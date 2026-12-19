import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, FastForward, Play, SkipForward } from 'lucide-react';
import type {
  DismissalType,
  InningsState,
  ManualDeliveryInput,
  TossDecision,
} from '../../shared/types';
import { calcRequiredRunRate, calcRunRate, formatOvers } from '../lib/format';
import { getPreferences, savePreferences, subscribeStore } from '../store/localDb';
import { getMatchDetail } from '../store/queries';
import {
  bowlMatchDelivery,
  conductMatchToss,
  simulateEntireMatch,
  simulateMatchOver,
} from '../store/tournamentEngine';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { TeamLogo } from '../components/TeamLogo';

export function MatchLivePage() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();

  const [payload, setPayload] = useState(() => (matchId ? getMatchDetail(matchId) : null));
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<'auto' | 'manual'>(() => getPreferences().preferredMatchMode);
  const [activeTab, setActiveTab] = useState<'commentary' | 'scorecard' | 'fow'>('commentary');
  const [scorecardInn, setScorecardInn] = useState<1 | 2>(1);
  const [dismissalType, setDismissalType] = useState<DismissalType>('caught');
  const [tossWinner, setTossWinner] = useState<string>('');
  const [tossDecision, setTossDecision] = useState<TossDecision>('bowl');

  const refresh = () => {
    if (!matchId) return;
    const next = getMatchDetail(matchId);
    setPayload(next);
    if (next?.match.innings2) setScorecardInn(2);
  };

  useEffect(() => {
    refresh();
    return subscribeStore('match', refresh);
  }, [matchId]);

  const act = (fn: () => unknown) => {
    setError(null);
    try {
      fn();
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleModeChange = (nextMode: 'auto' | 'manual') => {
    setMode(nextMode);
    savePreferences({ preferredMatchMode: nextMode });
  };

  const sendBall = (input: ManualDeliveryInput) => {
    if (!matchId) return;
    act(() => bowlMatchDelivery(matchId, input));
  };

  if (!payload) {
    return (
      <div className="p-10 text-center space-y-3">
        <p className="text-sm text-[#9E9DB3]">Match not found.</p>
        <button
          type="button"
          onClick={() => navigate('/match')}
          className="px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
        >
          Back to Match Center
        </button>
      </div>
    );
  }

  const { match, teamA, teamB, commentary } = payload;
  const activeInn: InningsState | null =
    match.currentInnings === 2 && match.innings2 ? match.innings2 : match.innings1;

  const striker = activeInn?.battingCard.find((b) => b.playerId === activeInn.strikerId);
  const nonStriker = activeInn?.battingCard.find((b) => b.playerId === activeInn.nonStrikerId);
  const bowler = activeInn?.bowlingCard.find((b) => b.playerId === activeInn.currentBowlerId);
  const rrr = activeInn
    ? calcRequiredRunRate(activeInn.target, activeInn.runs, activeInn.legalBalls, activeInn.maxOvers)
    : null;

  const displayedScorecardInn = scorecardInn === 2 && match.innings2 ? match.innings2 : match.innings1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/match')}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A6A5B8] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Match Center</span>
        </button>

        <div className="text-xs text-[#8E8DA3] text-right truncate">
          {match.stage === 'League' ? `Match #${match.matchNumber}` : match.stage} · {match.venue}
          {match.city ? `, ${match.city}` : ''}
        </div>
      </div>

      {match.historicalResult && (
        <div className="text-[11px] text-[#7D7C91] -mt-3">
          Real 2025 ref: {match.historicalResult}
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/40 bg-[#1C1014] text-sm text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
        <div className="p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-[#232334] bg-[radial-gradient(ellipse_at_top_right,rgba(124,58,237,0.12),transparent_60%)]">
          <div className="flex flex-wrap items-center gap-8">
            <div className="flex items-center gap-3.5">
              <TeamLogo code={match.innings1?.battingTeamCode ?? match.teamACode} size={48} />
              <div>
                <div className="font-display text-2xl font-bold tracking-wide">
                  {match.innings1?.battingTeamCode ?? match.teamACode}
                </div>
                <div className="font-mono text-2xl font-semibold text-[#F4F3F8] tabular-nums">
                  {match.innings1 ? `${match.innings1.runs}/${match.innings1.wickets}` : '—'}
                </div>
                <div className="font-mono text-xs text-[#8E8DA3] tabular-nums">
                  {match.innings1 ? `${formatOvers(match.innings1.legalBalls)} / ${match.maxOvers} ov` : 'Yet to bat'}
                </div>
              </div>
            </div>

            <span className="font-display text-lg text-[#5C5B73]">VS</span>

            <div className="flex items-center gap-3.5">
              <TeamLogo code={match.innings1?.bowlingTeamCode ?? match.teamBCode} size={48} />
              <div>
                <div className="font-display text-2xl font-bold tracking-wide">
                  {match.innings1?.bowlingTeamCode ?? match.teamBCode}
                </div>
                <div className="font-mono text-2xl font-semibold text-[#E5B94C] tabular-nums">
                  {match.innings2 ? `${match.innings2.runs}/${match.innings2.wickets}` : '—'}
                </div>
                <div className="font-mono text-xs text-[#8E8DA3] tabular-nums">
                  {match.innings2 ? `${formatOvers(match.innings2.legalBalls)} / ${match.maxOvers} ov` : 'Yet to bat'}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:text-right space-y-1.5">
            {match.status === 'completed' && match.summary ? (
              <>
                <div className="font-display text-2xl font-bold text-emerald-400">
                  {match.summary.headline}
                </div>
                {match.summary.playerOfMatchName && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-[#E5B94C]">
                    <Award className="w-3.5 h-3.5" />
                    <span>
                      POTM: {match.summary.playerOfMatchName} ({match.summary.playerOfMatchReason})
                    </span>
                  </div>
                )}
              </>
            ) : activeInn ? (
              <>
                <div className="font-mono text-sm text-[#C9C8D6] tabular-nums">
                  CRR <strong className="text-white">{calcRunRate(activeInn.runs, activeInn.legalBalls)}</strong>
                  {activeInn.target !== null && (
                    <>
                      {' · '}Target <strong className="text-[#E5B94C]">{activeInn.target}</strong>
                      {' · '}RRR <strong className="text-[#A78BFA]">{rrr}</strong>
                    </>
                  )}
                </div>
                {activeInn.target !== null && (
                  <div className="text-xs text-[#A6A5B8] tabular-nums">
                    Need {Math.max(0, activeInn.target - activeInn.runs)} runs in{' '}
                    {Math.max(0, activeInn.maxOvers * 6 - activeInn.legalBalls)} balls
                  </div>
                )}
                {activeInn.freeHit && (
                  <div className="text-xs font-semibold text-[#E5B94C]">FREE HIT NEXT BALL</div>
                )}
                {match.status === 'innings_break' && (
                  <div className="text-xs font-semibold text-[#A78BFA]">
                    Innings Break — Target {match.innings1 ? match.innings1.runs + 1 : 0}
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-[#9E9DB3]">Toss pending</div>
            )}
          </div>
        </div>

        {match.status === 'scheduled' && (
          <div className="p-6 bg-[#13121E] flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#E5B94C]">Conduct the Toss</h2>
              <p className="text-xs text-[#9E9DB3]">
                Flip randomly or choose the toss winner and decision to start innings 1.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={tossWinner}
                onChange={(e) => setTossWinner(e.target.value)}
                aria-label="Toss winner"
                className="px-3 py-2 rounded-lg bg-[#1A1A28] border border-[#2E2E44] text-xs text-white"
              >
                <option value="">Random Toss Winner</option>
                {teamA && <option value={teamA.id}>{teamA.code} wins toss</option>}
                {teamB && <option value={teamB.id}>{teamB.code} wins toss</option>}
              </select>
              <select
                value={tossDecision}
                onChange={(e) => setTossDecision(e.target.value as TossDecision)}
                aria-label="Toss decision"
                className="px-3 py-2 rounded-lg bg-[#1A1A28] border border-[#2E2E44] text-xs text-white"
              >
                <option value="bowl">Elect to Bowl</option>
                <option value="bat">Elect to Bat</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  act(() =>
                    conductMatchToss(match.id, {
                      winnerTeamId: tossWinner || undefined,
                      decision: tossDecision,
                    }),
                  )
                }
                className="px-5 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold hover:bg-[#F0C860] cursor-pointer whitespace-nowrap"
              >
                Start Match
              </button>
              <button
                type="button"
                onClick={() => act(() => simulateEntireMatch(match.id))}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#8B5CF6] cursor-pointer whitespace-nowrap"
              >
                Instant Sim Match
              </button>
            </div>
          </div>
        )}

        {activeInn && match.status !== 'scheduled' && (
          <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[{ b: striker, onStrike: true }, { b: nonStriker, onStrike: false }].map(
                ({ b, onStrike }, i) => (
                  <div key={i} className="flex items-center gap-3 min-w-0">
                    {b && (
                      <PlayerAvatar
                        player={{
                          name: b.name,
                          role: b.role,
                          jerseyNumber: 0,
                          teamCode: activeInn.battingTeamCode,
                          isKohli: b.isKohli,
                        }}
                        size="sm"
                      />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] text-[#8E8DA3]">{onStrike ? 'Striker *' : 'Non-Striker'}</div>
                      <div className="text-sm font-semibold text-[#F4F3F8] truncate">{b ? b.name : '—'}</div>
                      <div className="font-mono text-xs text-[#E5B94C] tabular-nums">
                        {b ? `${b.runs} (${b.balls}) · ${b.fours}×4 · ${b.sixes}×6` : '—'}
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>

            <div className="lg:col-span-3 flex items-center gap-3 border-t lg:border-t-0 lg:border-l border-[#232334] pt-4 lg:pt-0 lg:pl-6 min-w-0">
              {bowler && (
                <PlayerAvatar
                  player={{
                    name: bowler.name,
                    role: bowler.role,
                    jerseyNumber: 0,
                    teamCode: activeInn.bowlingTeamCode,
                  }}
                  size="sm"
                />
              )}
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] text-[#8E8DA3]">Current Bowler</div>
                <div className="text-sm font-semibold text-[#F4F3F8] truncate">{bowler ? bowler.name : '—'}</div>
                <div className="font-mono text-xs text-[#A78BFA] tabular-nums">
                  {bowler ? `${formatOvers(bowler.legalBalls)}-${bowler.maidens}-${bowler.runsConceded}-${bowler.wickets}` : '—'}
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-2 border-t lg:border-t-0 lg:border-l border-[#232334] pt-4 lg:pt-0 lg:pl-6">
              <div className="flex items-center justify-between text-xs text-[#8E8DA3]">
                <span>Recent Balls</span>
                <span className="font-mono tabular-nums">
                  P&apos;ship {activeInn.currentPartnership.runs}({activeInn.currentPartnership.balls})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeInn.recentBalls.slice(-10).map((label, idx) => (
                  <span
                    key={idx}
                    className={`min-w-7 h-7 px-1.5 rounded-md font-mono text-xs font-semibold flex items-center justify-center tabular-nums ${
                      label === 'W'
                        ? 'bg-red-600/80 text-white'
                        : label === '6'
                          ? 'bg-[#7C3AED] text-white'
                          : label === '4'
                            ? 'bg-[#E5B94C] text-[#0B0A08]'
                            : label.startsWith('WD') || label.startsWith('NB')
                              ? 'bg-amber-900/60 text-amber-200 border border-amber-500/40'
                              : 'bg-[#1A1A28] text-[#C9C8D6]'
                    }`}
                  >
                    {label}
                  </span>
                ))}
                {activeInn.recentBalls.length === 0 && (
                  <span className="text-xs text-[#66657A]">Waiting for first delivery</span>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {match.status !== 'completed' && match.status !== 'scheduled' && (
        <section className="rounded-2xl bg-[#101018] border border-[#232334] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#161622] rounded-lg">
              <button
                type="button"
                onClick={() => handleModeChange('auto')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === 'auto' ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3]'
                }`}
              >
                Auto Simulation
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('manual')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === 'manual' ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3]'
                }`}
              >
                Manual Delivery
              </button>
            </div>

            {mode === 'auto' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => sendBall({})}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold hover:bg-[#F0C860] cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{match.status === 'innings_break' ? 'Start Innings 2' : 'Bowl Next Ball'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => act(() => simulateMatchOver(match.id))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#3A3954] bg-[#161622] text-xs font-medium text-[#F4F3F8] hover:border-[#E5B94C] cursor-pointer whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Sim Over</span>
                </button>
                <button
                  type="button"
                  onClick={() => act(() => simulateEntireMatch(match.id))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Simulate Full Match</span>
                </button>
              </div>
            )}
          </div>

          {mode === 'manual' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#232334]">
              {[0, 1, 2, 3, 4, 6].map((runs) => (
                <button
                  key={runs}
                  type="button"
                  onClick={() => sendBall({ runsOffBat: runs })}
                  className={`min-w-11 px-3.5 py-2 rounded-lg font-mono text-sm font-semibold cursor-pointer ${
                    runs === 6
                      ? 'bg-[#7C3AED] text-white hover:bg-[#8B5CF6]'
                      : runs === 4
                        ? 'bg-[#E5B94C] text-[#0B0A08] hover:bg-[#F0C860]'
                        : 'bg-[#1A1A28] border border-[#2C2C42] text-[#F4F3F8] hover:border-[#E5B94C]'
                  }`}
                >
                  {runs === 0 ? 'Dot' : runs}
                </button>
              ))}
              <button
                type="button"
                onClick={() => sendBall({ extraType: 'wide', extraRuns: 1 })}
                className="px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs font-medium cursor-pointer"
              >
                Wide
              </button>
              <button
                type="button"
                onClick={() => sendBall({ extraType: 'no_ball', extraRuns: 1, runsOffBat: 0 })}
                className="px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs font-medium cursor-pointer"
              >
                No-Ball
              </button>
              <button
                type="button"
                onClick={() => sendBall({ extraType: 'bye', extraRuns: 1 })}
                className="px-3 py-2 rounded-lg border border-[#3A3954] bg-[#161622] text-[#C9C8D6] text-xs font-medium cursor-pointer"
              >
                Bye
              </button>
              <button
                type="button"
                onClick={() => sendBall({ extraType: 'leg_bye', extraRuns: 1 })}
                className="px-3 py-2 rounded-lg border border-[#3A3954] bg-[#161622] text-[#C9C8D6] text-xs font-medium cursor-pointer"
              >
                Leg-Bye
              </button>
              <div className="flex items-center gap-1.5 ml-auto">
                <select
                  value={dismissalType}
                  onChange={(e) => setDismissalType(e.target.value as DismissalType)}
                  aria-label="Wicket dismissal type"
                  className="px-2.5 py-2 rounded-lg bg-[#161622] border border-[#2E2E44] text-xs text-white"
                >
                  <option value="caught">Caught</option>
                  <option value="bowled">Bowled</option>
                  <option value="lbw">LBW</option>
                  <option value="run_out">Run Out</option>
                  <option value="stumped">Stumped</option>
                </select>
                <button
                  type="button"
                  onClick={() => sendBall({ isWicket: true, dismissalType })}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                >
                  WICKET
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl bg-[#101018] border border-[#232334]">
        <div className="px-6 py-4 border-b border-[#232334] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#161622] rounded-lg">
            {([
              ['commentary', `Ball-by-Ball (${commentary.length})`],
              ['scorecard', 'Scorecards'],
              ['fow', 'Fall of Wickets'],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveTab(k)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  activeTab === k ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(activeTab === 'scorecard' || activeTab === 'fow') && (match.innings1 || match.innings2) && (
            <div className="flex items-center gap-1 p-1 bg-[#161622] rounded-lg">
              {match.innings1 && (
                <button
                  type="button"
                  onClick={() => setScorecardInn(1)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    scorecardInn === 1 ? 'bg-[#252438] text-white' : 'text-[#8E8DA3]'
                  }`}
                >
                  1st: {match.innings1.battingTeamCode}
                </button>
              )}
              {match.innings2 && (
                <button
                  type="button"
                  onClick={() => setScorecardInn(2)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    scorecardInn === 2 ? 'bg-[#252438] text-white' : 'text-[#8E8DA3]'
                  }`}
                >
                  2nd: {match.innings2.battingTeamCode}
                </button>
              )}
            </div>
          )}
        </div>

        {activeTab === 'commentary' && (
          <div className="divide-y divide-[#1A1A28] max-h-[500px] overflow-y-auto">
            {commentary.slice(0, 80).map((b) => (
              <div key={b.id} className="px-6 py-3.5 flex items-start gap-4 text-sm">
                <div className="w-12 shrink-0 font-mono text-xs text-[#8E8DA3] pt-0.5 tabular-nums">
                  {b.displayOver}
                </div>
                <span
                  className={`min-w-9 h-7 px-1.5 shrink-0 rounded font-mono text-xs font-semibold flex items-center justify-center tabular-nums ${
                    b.isWicket
                      ? 'bg-red-600/80 text-white'
                      : b.runsOffBat === 6
                        ? 'bg-[#7C3AED] text-white'
                        : b.runsOffBat === 4
                          ? 'bg-[#E5B94C] text-[#0B0A08]'
                          : 'bg-[#1A1A28] text-[#C9C8D6]'
                  }`}
                >
                  {b.shortLabel}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[#E6E5F0] leading-relaxed">{b.commentary}</div>
                  <div className="font-mono text-[11px] text-[#7D7C91] mt-0.5 tabular-nums">
                    Score: {b.scoreAfter} · Innings {b.inningsNumber}
                  </div>
                </div>
              </div>
            ))}
            {commentary.length === 0 && (
              <div className="p-10 text-center text-sm text-[#8E8DA3]">
                Start the match to view live ball-by-ball commentary.
              </div>
            )}
          </div>
        )}

        {activeTab === 'scorecard' && displayedScorecardInn && (
          <div className="p-6 space-y-8">
            <div className="overflow-x-auto">
              <h3 className="font-display text-lg font-semibold mb-3 text-[#E5B94C]">
                {displayedScorecardInn.battingTeamCode} Batting — {displayedScorecardInn.runs}/
                {displayedScorecardInn.wickets} ({formatOvers(displayedScorecardInn.legalBalls)} ov)
              </h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                    <th className="py-2.5 px-3 text-left font-medium">Batter</th>
                    <th className="py-2.5 px-3 text-left font-medium">Dismissal</th>
                    <th className="py-2.5 px-3 text-right font-medium">R</th>
                    <th className="py-2.5 px-3 text-right font-medium">B</th>
                    <th className="py-2.5 px-3 text-right font-medium">4s</th>
                    <th className="py-2.5 px-3 text-right font-medium">6s</th>
                    <th className="py-2.5 px-3 text-right font-medium">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A28]">
                  {displayedScorecardInn.battingCard
                    .filter(
                      (b) =>
                        b.balls > 0 ||
                        b.isOut ||
                        b.playerId === displayedScorecardInn.strikerId ||
                        b.playerId === displayedScorecardInn.nonStrikerId,
                    )
                    .map((b) => {
                      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={b.playerId}>
                          <td className="py-2.5 px-3 font-medium text-[#F4F3F8]">{b.name}</td>
                          <td className="py-2.5 px-3 text-xs text-[#9E9DB3]">
                            {b.isOut ? b.dismissalText : 'not out'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-white tabular-nums">
                            {b.runs}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#A6A5B8] tabular-nums">
                            {b.balls}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#C9C8D6] tabular-nums">
                            {b.fours}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#C9C8D6] tabular-nums">
                            {b.sixes}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                            {sr}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              <div className="mt-3 text-xs text-[#8E8DA3] font-mono tabular-nums">
                Extras: {displayedScorecardInn.extras.total} (wd {displayedScorecardInn.extras.wides}, nb{' '}
                {displayedScorecardInn.extras.noBalls}, b {displayedScorecardInn.extras.byes}, lb{' '}
                {displayedScorecardInn.extras.legByes})
              </div>
            </div>

            <div className="overflow-x-auto">
              <h3 className="font-display text-lg font-semibold mb-3 text-[#A78BFA]">
                {displayedScorecardInn.bowlingTeamCode} Bowling
              </h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                    <th className="py-2.5 px-3 text-left font-medium">Bowler</th>
                    <th className="py-2.5 px-3 text-right font-medium">O</th>
                    <th className="py-2.5 px-3 text-right font-medium">M</th>
                    <th className="py-2.5 px-3 text-right font-medium">R</th>
                    <th className="py-2.5 px-3 text-right font-medium">W</th>
                    <th className="py-2.5 px-3 text-right font-medium">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A28]">
                  {displayedScorecardInn.bowlingCard
                    .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0)
                    .map((bw) => {
                      const econ =
                        bw.legalBalls > 0 ? ((bw.runsConceded / bw.legalBalls) * 6).toFixed(2) : '0.00';
                      return (
                        <tr key={bw.playerId}>
                          <td className="py-2.5 px-3 font-medium text-[#F4F3F8]">{bw.name}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#C9C8D6] tabular-nums">
                            {formatOvers(bw.legalBalls)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#A6A5B8] tabular-nums">
                            {bw.maidens}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#C9C8D6] tabular-nums">
                            {bw.runsConceded}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#A78BFA] tabular-nums">
                            {bw.wickets}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                            {econ}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'fow' && displayedScorecardInn && (
          <div className="p-6">
            {displayedScorecardInn.fallOfWickets.length === 0 ? (
              <p className="text-sm text-[#8E8DA3]">No wickets have fallen in this innings yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {displayedScorecardInn.fallOfWickets.map((f) => (
                  <div
                    key={f.wicketNumber}
                    className="p-4 rounded-xl border border-[#232334] bg-[#14141E] flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-medium text-[#F4F3F8]">
                        {f.wicketNumber}. {f.playerName}
                      </div>
                      <div className="text-xs text-[#8E8DA3]">{f.dismissalText}</div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="text-[#E5B94C] font-semibold">
                        {f.score}-{f.wicketNumber}
                      </div>
                      <div className="text-[#7D7C91]">{f.overs} ov</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

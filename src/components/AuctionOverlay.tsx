import type { AuctionResult, Player } from '../../shared/types';
import { TEAM_FULL_NAMES } from '../lib/auctionVoice';
import { formatCurrency } from '../lib/format';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamLogo } from './TeamLogo';

interface AuctionOverlayProps {
  result: AuctionResult;
  player?: Pick<Player, 'name' | 'role' | 'jerseyNumber' | 'teamCode' | 'isKohli'> | null;
  isUserWin: boolean;
  onDismiss: () => void;
}

export function AuctionOverlay({ result, player, isUserWin, onDismiss }: AuctionOverlayProps) {
  const isSold = result.status === 'sold' && result.winningTeamCode;
  const fullTeamName = result.winningTeamCode
    ? TEAM_FULL_NAMES[result.winningTeamCode] ?? result.winningTeamCode
    : '';

  const avatarPlayer = player ?? {
    name: result.playerName,
    role: result.role,
    jerseyNumber: 0,
    teamCode: result.winningTeamCode,
    isKohli: result.playerName === 'Virat Kohli',
  };

  return (
    <div
      onClick={onDismiss}
      role="status"
      aria-live="assertive"
      className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-[#07070C]/92 backdrop-blur-sm animate-overlay-fade cursor-pointer p-5"
    >
      <div className="max-w-lg w-full text-center space-y-4">
        {/* Player Portrait + Gavel Slam */}
        <div className="flex items-center justify-center gap-5">
          <div className="relative">
            <PlayerAvatar
              player={{ ...avatarPlayer, teamCode: result.winningTeamCode ?? avatarPlayer.teamCode }}
              size="xl"
              className="shadow-2xl ring-2 ring-[#E5B94C]/40"
            />
          </div>
          <div className="animate-hammer-drop">
            <svg width="72" height="72" viewBox="0 0 72 72" fill="none" aria-hidden="true">
              <rect
                x="14"
                y="14"
                width="30"
                height="16"
                rx="4"
                transform="rotate(-32 14 14)"
                fill={isSold ? '#E5B94C' : '#64748B'}
                stroke={isSold ? '#FCE6A2' : '#94A3B8'}
                strokeWidth="1.5"
              />
              <rect
                x="28"
                y="24"
                width="7"
                height="36"
                rx="3"
                transform="rotate(-32 28 24)"
                fill={isSold ? '#926720' : '#475569'}
              />
              <rect
                x="14"
                y="58"
                width="44"
                height="6"
                rx="3"
                fill={isSold ? '#3A2C12' : '#1E293B'}
                stroke={isSold ? '#E5B94C' : '#475569'}
                strokeWidth="1.2"
              />
            </svg>
          </div>
        </div>

        {/* Large SOLD / UNSOLD Stamp */}
        <div>
          <div
            className={`inline-block font-display text-5xl sm:text-6xl font-extrabold tracking-widest px-7 py-1 border-2 rounded-lg animate-stamp-slam ${
              isSold
                ? 'border-[#E5B94C] text-[#E5B94C] bg-[#1D1609]/85'
                : 'border-red-400/80 text-red-300 bg-[#1D0F12]/85'
            }`}
          >
            {isSold ? 'SOLD!' : 'UNSOLD'}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="font-display text-3xl font-bold text-[#F8F7FB] leading-tight">
            {result.playerName}
          </div>
          <div className="text-xs text-[#A6A5B8]">
            {result.role} · {result.country} · Base {formatCurrency(result.basePriceLakh)}
          </div>
        </div>

        {isSold && result.winningTeamCode ? (
          <div className="flex flex-col items-center gap-2 pt-1">
            <div className="flex items-center gap-3">
              <TeamLogo code={result.winningTeamCode} size={42} />
              <div className="text-left">
                <div className="text-[11px] font-medium text-[#E5B94C]">
                  {isUserWin ? 'Acquired by your franchise' : 'Winning Franchise'}
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#F4F3F8] leading-tight">
                  {fullTeamName}
                </div>
              </div>
            </div>
            <div className="font-mono text-3xl font-bold text-[#E5B94C] tabular-nums">
              {formatCurrency(result.finalPriceLakh)}
            </div>
          </div>
        ) : (
          <div className="text-sm text-[#9E9DB3]">
            Returned to the unsold pool for subsequent rounds.
          </div>
        )}

        <div className="text-[11px] text-[#7D7C91]">Click anywhere to continue immediately</div>
      </div>
    </div>
  );
}

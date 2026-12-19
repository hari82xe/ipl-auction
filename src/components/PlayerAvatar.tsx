import { useEffect, useState } from 'react';
import type { Player, TeamCode } from '../../shared/types';
import { getInitials } from '../lib/format';
import { getPlayerPhotoUrl } from '../store/playerPhotos';
import { TEAM_PALETTE } from './TeamLogo';

interface PlayerAvatarProps {
  player: Pick<Player, 'name' | 'role' | 'jerseyNumber' | 'teamCode' | 'isKohli'>;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'broadcast';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-28 h-32 text-2xl',
  broadcast: 'w-36 h-44 sm:w-44 sm:h-52 text-4xl',
};

export function PlayerAvatar({ player, size = 'md', className = '' }: PlayerAvatarProps) {
  const photoUrl = getPlayerPhotoUrl(player.name);
  const [imgFailed, setImgFailed] = useState(false);

  // Reset fallback state when rendering a different player portrait
  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl, player.name]);

  const palette = player.teamCode
    ? TEAM_PALETTE[player.teamCode as TeamCode]
    : {
        bg: '#161624',
        border: player.isKohli ? '#E5B94C' : '#353552',
        text: player.isKohli ? '#F8E2A6' : '#E2E8F0',
        accent: '#E5B94C',
      };

  const roleShort =
    player.role === 'Wicketkeeper'
      ? 'WK'
      : player.role === 'All-Rounder'
        ? 'AR'
        : player.role === 'Bowler'
          ? 'BW'
          : 'BT';

  const showPhoto = Boolean(photoUrl) && !imgFailed;
  const isLarge = size === 'xl' || size === 'broadcast';

  return (
    <div
      className={`relative rounded-xl border flex flex-col items-center justify-center shrink-0 select-none overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${palette.bg} 0%, #0D0D14 100%)`,
        borderColor: palette.border,
      }}
      aria-label={player.name}
    >
      {showPhoto ? (
        <>
          <img
            src={photoUrl!}
            alt={player.name}
            loading={isLarge ? 'eager' : 'lazy'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-top"
          />
          {isLarge && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#09090F]/95 via-[#09090F]/55 to-transparent pt-7 pb-1.5 px-2 text-center pointer-events-none">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-[#F4F3F8] tabular-nums drop-shadow">
                #{player.jerseyNumber} · {roleShort}
              </span>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Jersey silhouette fallback */}
          <svg
            viewBox="0 0 64 64"
            className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
            fill="none"
          >
            <path d="M16 58V28L23 20H41L48 28V58H16Z" fill={palette.accent} />
          </svg>
          <span
            className="relative font-display font-bold leading-none tracking-wide"
            style={{ color: palette.text }}
          >
            {getInitials(player.name)}
          </span>
          {(size === 'lg' || isLarge) && (
            <span className="relative mt-1.5 font-mono text-[11px] tracking-wider text-zinc-300 tabular-nums">
              #{player.jerseyNumber} · {roleShort}
            </span>
          )}
        </>
      )}
    </div>
  );
}

import type { TeamCode } from '../../shared/types';

export const TEAM_PALETTE: Record<
  TeamCode,
  { bg: string; border: string; text: string; accent: string; label: string }
> = {
  RCB: { bg: '#2B0910', border: '#C8102E', text: '#F8D481', accent: '#E5B94C', label: 'RCB' },
  CSK: { bg: '#112242', border: '#F2C200', text: '#FDE047', accent: '#F2C200', label: 'CSK' },
  MI: { bg: '#0A224A', border: '#1E64C8', text: '#F0CE6B', accent: '#D4AF37', label: 'MI' },
  KKR: { bg: '#24123C', border: '#7E42B8', text: '#F2D06B', accent: '#E5B94C', label: 'KKR' },
  SRH: { bg: '#2A140B', border: '#F26522', text: '#FDBA74', accent: '#F26522', label: 'SRH' },
  RR: { bg: '#22154A', border: '#E91E76', text: '#F9A8D4', accent: '#E91E76', label: 'RR' },
  DC: { bg: '#0D214A', border: '#2E6BD6', text: '#FCA5A5', accent: '#EF4444', label: 'DC' },
  PBKS: { bg: '#2B0D12', border: '#D71920', text: '#E2E8F0', accent: '#CBD5E1', label: 'PBKS' },
  GT: { bg: '#0E192D', border: '#C9A23D', text: '#F0D58A', accent: '#D4AF37', label: 'GT' },
  LSG: { bg: '#092638', border: '#0EA5E9', text: '#FDBA74', accent: '#F97316', label: 'LSG' },
};

interface TeamLogoProps {
  code: TeamCode;
  size?: number;
  className?: string;
}

export function TeamLogo({ code, size = 40, className = '' }: TeamLogoProps) {
  const palette = TEAM_PALETTE[code] ?? TEAM_PALETTE.RCB;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={`${code} crest`}
      className={`shrink-0 ${className}`}
    >
      {/* Shield outer */}
      <path
        d="M32 4L56 14V31C56 46.2 44.8 55.6 32 60C19.2 55.6 8 46.2 8 31V14L32 4Z"
        fill={palette.bg}
        stroke={palette.border}
        strokeWidth="2.5"
      />
      {/* Inner faceted chevron */}
      <path
        d="M32 10L50 17.5V30.5C50 42.3 41.6 49.7 32 53.5C22.4 49.7 14 42.3 14 30.5V17.5L32 10Z"
        stroke={palette.accent}
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
      {/* Top crown/motif accent unique per franchise */}
      {code === 'RCB' && (
        <path d="M24 20L27.5 14L32 18L36.5 14L40 20H24Z" fill={palette.accent} />
      )}
      {code === 'CSK' && (
        <path d="M23 19L28 15L32 18.5L36 15L41 19L39 22H25L23 19Z" fill={palette.accent} />
      )}
      {code === 'MI' && (
        <circle cx="32" cy="18" r="3.8" stroke={palette.accent} strokeWidth="2" />
      )}
      {code === 'KKR' && (
        <path d="M32 12L39 18L32 22L25 18L32 12Z" fill={palette.accent} />
      )}
      {code === 'SRH' && (
        <path d="M24 20C26.5 14.5 37.5 14.5 40 20" stroke={palette.accent} strokeWidth="2.2" strokeLinecap="round" />
      )}
      {code === 'RR' && (
        <path d="M25 20L29 14L32 18L35 14L39 20H25Z" fill={palette.accent} />
      )}
      {code === 'DC' && (
        <path d="M24 19H40M27 15H37" stroke={palette.accent} strokeWidth="2.2" strokeLinecap="round" />
      )}
      {code === 'PBKS' && (
        <path d="M26 20L32 13L38 20" stroke={palette.accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {code === 'GT' && (
        <path d="M32 13L38 21H26L32 13Z" fill={palette.accent} />
      )}
      {code === 'LSG' && (
        <path d="M22 18L32 13L42 18L32 21L22 18Z" fill={palette.accent} />
      )}
      {/* Franchise monogram */}
      <text
        x="32"
        y={code.length === 4 ? '39' : '40'}
        textAnchor="middle"
        fill={palette.text}
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="700"
        fontSize={code.length === 4 ? '16' : '20'}
        letterSpacing="0.8"
      >
        {code}
      </text>
      {/* Base trim line */}
      <path
        d="M23 46H41"
        stroke={palette.accent}
        strokeOpacity="0.6"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

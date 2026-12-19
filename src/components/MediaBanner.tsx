import { useState, type ReactNode } from 'react';

interface MediaBannerProps {
  src: string;
  alt: string;
  heightClass?: string;
  children: ReactNode;
  className?: string;
}

export function MediaBanner({
  src,
  alt,
  heightClass = 'min-h-[220px]',
  children,
  className = '',
}: MediaBannerProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#232334] bg-[#101018] ${heightClass} ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, rgba(124,58,237,0.22), transparent 55%), radial-gradient(circle at 80% 30%, rgba(229,185,76,0.18), transparent 50%), #0E0E16',
          }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,8,12,0.94) 0%, rgba(8,8,12,0.78) 55%, rgba(8,8,12,0.45) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,8,12,0.15) 0%, rgba(8,8,12,0.88) 100%)',
        }}
      />
      <div className="relative z-10 h-full p-6 md:p-8 flex flex-col justify-end">
        {children}
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import type { Club } from '@/lib/types/game';

interface ClubBadgeProps {
  club: Pick<Club, 'name' | 'shortCode' | 'logoUrl' | 'primaryColor' | 'secondaryColor'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-5 h-5 text-[8px]',
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-sm',
  xl: 'w-20 h-20 text-lg',
};

/**
 * Renders club crest from public/logos/ with automatic SVG Shield Badge fallback
 * for clubs without logos or custom fictional clubs.
 */
export function ClubBadge({ club, size = 'md', className = '' }: ClubBadgeProps) {
  const [imgError, setImgError] = useState(false);
  const sizeCls = SIZE_MAP[size];

  if (club.logoUrl && !imgError) {
    return (
      <div
        className={`relative shrink-0 flex items-center justify-center overflow-hidden ${sizeCls} ${className}`}
        title={club.name}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={club.logoUrl}
          alt={club.name}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center select-none ${sizeCls} ${className}`}
      title={club.name}
    >
      <svg viewBox="0 0 64 72" className="w-full h-full drop-shadow-xs">
        <path
          d="M32 3 L59 12 V34 C59 51 47 62 32 69 C17 62 5 51 5 34 V12 Z"
          fill={club.primaryColor}
          stroke={club.secondaryColor}
          strokeWidth="4"
        />
        <path
          d="M32 6 L56 14 V34 C56 49 45 59 32 65 Z"
          fill="rgba(0,0,0,0.14)"
        />
        <text
          x="32"
          y="41"
          textAnchor="middle"
          fill={club.secondaryColor}
          fontWeight="800"
          fontSize="16"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
          letterSpacing="-0.5"
        >
          {club.shortCode.slice(0, 4)}
        </text>
      </svg>
    </div>
  );
}

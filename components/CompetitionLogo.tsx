'use client';

import { Trophy } from 'lucide-react';

interface CompetitionLogoProps {
  logoUrl?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}

const SIZE_CLS: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl', string> = {
  xs: 'w-4 h-4 p-0.5',
  sm: 'w-6 h-6 p-0.5',
  md: 'w-8 h-8 p-1',
  lg: 'w-11 h-11 p-1.5',
  xl: 'w-16 h-16 p-2',
  '2xl': 'w-24 h-24 sm:w-28 sm:h-28 p-2.5',
};

export function CompetitionLogo({ logoUrl, name, size = 'sm' }: CompetitionLogoProps) {
  if (!logoUrl) {
    return (
      <span
        className={`${SIZE_CLS[size]} inline-flex items-center justify-center rounded bg-zinc-100 dark:bg-zinc-800 text-amber-500 shrink-0`}
        title={name}
      >
        <Trophy className="w-full h-full" />
      </span>
    );
  }

  return (
    <span
      className={`${SIZE_CLS[size]} inline-flex items-center justify-center rounded bg-white border border-zinc-200/80 dark:border-zinc-700 shrink-0 overflow-hidden`}
      title={name}
    >
      <img
        src={logoUrl}
        alt={name}
        className="w-full h-full object-contain"
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}

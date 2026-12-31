'use client';

import { useState } from 'react';
import { getCountryIso2, getCountryName } from '@/lib/utils/flags';

interface CountryFlagProps {
  code: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLS = {
  xs: 'w-3.5 h-2.5',
  sm: 'w-4 h-3',
  md: 'w-5 h-3.5',
  lg: 'w-7 h-5',
  xl: 'w-10 h-7',
};

/**
 * Renders a crisp real rectangular country flag across all OSes (including Windows,
 * where Unicode flag emojis do not render), with an inline SVG fallback for offline/unknown codes.
 */
export function CountryFlag({ code, size = 'sm', className = '' }: CountryFlagProps) {
  const [failedIso2, setFailedIso2] = useState<string | null>(null);
  const iso2 = getCountryIso2(code);
  const name = getCountryName(code);
  const sizeCls = SIZE_CLS[size];
  const imgFailed = Boolean(iso2 && failedIso2 === iso2);

  // Built-in instant SVG for Indonesia so it renders 100% offline with zero latency
  if (code.toUpperCase() === 'IDN') {
    return (
      <svg
        viewBox="0 0 24 16"
        className={`inline-block shrink-0 border border-black/15 dark:border-white/15 rounded-[1px] ${sizeCls} ${className}`}
        role="img"
        aria-label={name}
      >
        <title>{name}</title>
        <rect width="24" height="8" fill="#CE1126" />
        <rect y="8" width="24" height="8" fill="#FFFFFF" />
      </svg>
    );
  }

  if (iso2 && !imgFailed) {
    const res = size === 'lg' || size === 'xl' ? 'w80' : 'w40';
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        key={iso2}
        src={`https://flagcdn.com/${res}/${iso2}.png`}
        alt={name}
        title={name}
        onError={() => setFailedIso2(iso2)}
        className={`inline-block shrink-0 object-cover border border-black/15 dark:border-white/15 rounded-[2px] ${sizeCls} ${className}`}
      />
    );
  }

  return (
    <span
      title={name}
      className={`inline-flex items-center justify-center shrink-0 bg-zinc-200 dark:bg-zinc-700 text-[8px] font-mono font-bold px-1 rounded-[1px] ${className}`}
    >
      {code.toUpperCase().slice(0, 3)}
    </span>
  );
}

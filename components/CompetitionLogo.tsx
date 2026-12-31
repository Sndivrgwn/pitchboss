'use client';

interface CompetitionLogoProps {
  logoUrl?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}

const SIZE_CLS: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl', string> = {
  xs: 'w-4 h-4 text-[8px]',
  sm: 'w-6 h-6 text-[9px]',
  md: 'w-9 h-9 text-[11px]',
  lg: 'w-11 h-11 text-xs',
  xl: 'w-16 h-16 text-base',
  '2xl': 'w-20 h-20 sm:w-24 sm:h-24 text-xl',
};

const PALETTES = [
  'bg-zinc-900 text-white border-zinc-700 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-300',
  'bg-emerald-700 text-white border-emerald-600',
  'bg-sky-700 text-white border-sky-600',
  'bg-indigo-700 text-white border-indigo-600',
  'bg-rose-700 text-white border-rose-600',
  'bg-amber-600 text-white border-amber-500',
];

function getLeagueMonogram(name: string): string {
  const cleaned = name
    .replace(/\b(EFL|AFC|UEFA|FC|SC|de|del|des|la|le|of|the)\b/gi, ' ')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  if (/^\d+$/.test(words[0])) return `${words[0]}${words[1][0]}`.toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function hashIdx(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % PALETTES.length;
}

export function CompetitionLogo({ logoUrl, name, size = 'sm' }: CompetitionLogoProps) {
  if (!logoUrl) {
    const mono = getLeagueMonogram(name);
    const palette = PALETTES[hashIdx(name)];
    return (
      <span
        className={`${SIZE_CLS[size]} ${palette} inline-flex items-center justify-center rounded border font-mono font-black tracking-tighter shrink-0 select-none`}
        title={name}
      >
        {mono}
      </span>
    );
  }

  return (
    <span
      className={`${SIZE_CLS[size]} p-1 inline-flex items-center justify-center rounded bg-white border border-zinc-200/80 dark:border-zinc-700 shrink-0 overflow-hidden`}
      title={name}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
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

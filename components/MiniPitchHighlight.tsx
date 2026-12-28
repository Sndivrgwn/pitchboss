'use client';

import type { Club, MatchEvent } from '@/lib/types/game';

interface MiniPitchHighlightProps {
  event: MatchEvent;
  homeClub: Club;
  awayClub: Club;
}

/**
 * Editorial 2D SVG Mini-Pitch visualizing Key Highlights (GOAL, SAVE, RED_CARD)
 * with ball trajectory, attacking/defending markers, and broadcast status badge.
 */
export function MiniPitchHighlight({ event, homeClub, awayClub }: MiniPitchHighlightProps) {
  const isHome = event.team === 'HOME';
  const attClub = isHome ? homeClub : awayClub;
  const defClub = isHome ? awayClub : homeClub;

  const ox = event.pitchOrigin?.x ?? (isHome ? 72 : 28);
  const oy = event.pitchOrigin?.y ?? 50;
  const tx = event.pitchTarget?.x ?? (isHome ? 98 : 2);
  const ty = event.pitchTarget?.y ?? 50;

  // Map 0..100 coordinates onto 320x160 SVG pitch
  const sx = 14 + (ox / 100) * 292;
  const sy = 12 + (oy / 100) * 136;
  const ex = 14 + (tx / 100) * 292;
  const ey = 12 + (ty / 100) * 136;

  // Keeper & defender positions
  const gkX = isHome ? 300 : 20;
  const gkY = event.type === 'SAVE' ? ey : 80 + (ey > 80 ? 8 : -8);
  const defX = (sx + ex) * 0.5;
  const defY = (sy + ey) * 0.5 + (sy > 80 ? -16 : 16);

  const badgeBg =
    event.type === 'GOAL'
      ? 'bg-emerald-600 text-white'
      : event.type === 'RED_CARD'
      ? 'bg-red-600 text-white'
      : 'bg-amber-500 text-zinc-950';

  const badgeLabel =
    event.type === 'GOAL'
      ? event.isPenalty
        ? 'GOL PENALTI!'
        : 'GOL!'
      : event.type === 'RED_CARD'
      ? 'KARTU MERAH!'
      : 'PENYELAMATAN!';

  return (
    <div className="bg-zinc-950 text-white border border-zinc-800 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 text-[10px] font-mono font-black uppercase ${badgeBg}`}>
            {event.minute}&apos; {badgeLabel}
          </span>
          <span className="font-bold">{attClub.shortCode}</span>
        </div>
        <span className="text-[11px] text-zinc-300 truncate max-w-full sm:max-w-[70%]">
          {event.commentary}
        </span>
      </div>

      {/* 2D Horizontal Pitch SVG */}
      <div className="w-full overflow-hidden border border-emerald-900/60">
        <svg viewBox="0 0 320 160" className="w-full h-auto max-h-[175px] block bg-[#14532d]">
          {/* Grass stripes */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect
              key={i}
              x={i * 40}
              y={0}
              width={40}
              height={160}
              fill={i % 2 === 0 ? '#166534' : '#14532d'}
            />
          ))}

          {/* Outer lines, halfway line, center circle, penalty boxes */}
          <rect x="14" y="12" width="292" height="136" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
          <line x1="160" y1="12" x2="160" y2="148" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
          <circle cx="160" cy="80" r="22" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
          <rect x="14" y="42" width="44" height="76" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
          <rect x="262" y="42" width="44" height="76" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
          {/* Goals */}
          <rect x="8" y="64" width="6" height="32" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />
          <rect x="306" y="64" width="6" height="32" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />

          {event.type !== 'RED_CARD' ? (
            <>
              {/* Shot Trajectory */}
              <line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={event.type === 'GOAL' ? '#34d399' : '#fbbf24'}
                strokeWidth="2.5"
                strokeDasharray="5 4"
              />

              {/* Defender Dot */}
              <circle cx={defX} cy={defY} r="6.5" fill={defClub.primaryColor} stroke="#ffffff" strokeWidth="1.5" />

              {/* Goalkeeper Dot */}
              <circle cx={gkX} cy={gkY} r="7" fill="#facc15" stroke="#111827" strokeWidth="1.5" />

              {/* Shooter Dot */}
              <circle cx={sx} cy={sy} r="7.5" fill={attClub.primaryColor} stroke="#ffffff" strokeWidth="2" />

              {/* Ball at Impact Point */}
              <circle
                cx={ex}
                cy={ey}
                r="4.5"
                fill="#ffffff"
                stroke="#111827"
                strokeWidth="1.2"
              >
                <animate
                  attributeName="r"
                  values="4;6.5;4"
                  dur="0.9s"
                  repeatCount="indefinite"
                />
              </circle>
            </>
          ) : (
            /* Red Card Spot */
            <g transform={`translate(${sx}, ${sy})`}>
              <circle r="11" fill="rgba(220,38,38,0.35)" />
              <rect x="-4" y="-6" width="8" height="12" fill="#ef4444" stroke="#ffffff" strokeWidth="1" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

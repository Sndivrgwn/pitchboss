'use client';

import { m } from 'motion/react';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE } from '@/lib/motion';
import type { Club, LanguageCode, MatchEvent } from '@/lib/types/game';

interface MiniPitchHighlightProps {
  event: MatchEvent;
  homeClub: Club;
  awayClub: Club;
  language?: LanguageCode;
}

/**
 * Editorial 2D SVG Mini-Pitch visualizing Key Highlights (GOAL, SAVE, RED_CARD)
 * with animated ball flight, trajectory draw, keeper dive, and broadcast status bar.
 */
export function MiniPitchHighlight({
  event,
  homeClub,
  awayClub,
  language = 'id',
}: MiniPitchHighlightProps) {
  const md = getT(language).matchday;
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
  const gkStartY = 80;
  const gkY = event.type === 'SAVE' ? ey : 80 + (ey > 80 ? 10 : -10);
  const defX = (sx + ex) * 0.5;
  const defY = (sy + ey) * 0.5 + (sy > 80 ? -16 : 16);

  const eventKey = `${event.minute}-${event.addedMinute ?? 0}-${event.type}-${event.team}-${event.playerName ?? ''}-${event.commentary.slice(0, 16)}`;

  const badgeBg =
    event.type === 'GOAL'
      ? 'bg-emerald-600 text-white'
      : event.type === 'RED_CARD'
      ? 'bg-red-600 text-white'
      : 'bg-amber-500 text-zinc-950';

  const isEn = language === 'en';
  const badgeLabel =
    event.type === 'GOAL'
      ? event.setPieceType === 'FREE_KICK'
        ? isEn
          ? 'FREE KICK GOAL'
          : 'GOL FREE KICK'
        : event.setPieceType === 'CORNER'
        ? isEn
          ? 'CORNER GOAL'
          : 'GOL CORNER'
        : event.isPenalty
        ? md.penaltyGoalAlert
        : event.tacticalTag === 'COUNTER_ATTACK'
        ? isEn
          ? 'COUNTER GOAL'
          : 'GOL COUNTER'
        : event.tacticalTag === 'WING_CROSS'
        ? isEn
          ? 'WING CROSS GOAL'
          : 'GOL SAYAP'
        : md.goalAlert
      : event.type === 'RED_CARD'
      ? md.redCardAlert
      : md.saveAlert;

  const accentStroke = event.type === 'GOAL' ? '#34d399' : '#fbbf24';

  return (
    <m.div
      key={eventKey}
      initial={{ opacity: 0.65, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: BROADCAST_EASE }}
      className="relative bg-zinc-950 text-white border border-zinc-800 p-3.5 space-y-2.5 overflow-hidden"
    >
      {/* Left Club Color Broadcast Accent */}
      <span
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: event.type === 'RED_CARD' ? '#EF4444' : attClub.primaryColor }}
      />

      <m.div
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.22, ease: BROADCAST_EASE }}
        className="flex flex-wrap items-center justify-between gap-2 text-xs pl-1"
      >
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 text-[10px] font-mono font-black uppercase ${badgeBg}`}>
            {event.minute}&apos; {badgeLabel}
          </span>
          <span className="font-bold">{attClub.shortCode}</span>
        </div>
        <span className="text-[11px] text-zinc-300 truncate max-w-full sm:max-w-[70%]">
          {event.commentary}
        </span>
      </m.div>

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
              {/* Animated Shot Trajectory */}
              <m.line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={accentStroke}
                strokeWidth="2.5"
                strokeDasharray="5 4"
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.42, ease: BROADCAST_EASE }}
              />

              {/* Defender Dot */}
              <m.circle
                cx={defX}
                cy={defY}
                r="6.5"
                fill={defClub.primaryColor}
                stroke="#ffffff"
                strokeWidth="1.5"
                initial={{ opacity: 0.5, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25, ease: BROADCAST_EASE }}
              />

              {/* Diving Goalkeeper Dot */}
              <m.circle
                cx={gkX}
                r="7"
                fill="#facc15"
                stroke="#111827"
                strokeWidth="1.5"
                initial={{ cy: gkStartY }}
                animate={{ cy: gkY }}
                transition={{ duration: 0.4, delay: 0.08, ease: BROADCAST_EASE }}
              />

              {/* Shooter Dot */}
              <m.circle
                cx={sx}
                cy={sy}
                r="7.5"
                fill={attClub.primaryColor}
                stroke="#ffffff"
                strokeWidth="2"
                initial={{ scale: 0.8 }}
                animate={{ scale: [0.8, 1.15, 1] }}
                transition={{ duration: 0.3, ease: BROADCAST_EASE }}
              />

              {/* Impact Ripple at Target */}
              <m.circle
                cx={ex}
                cy={ey}
                fill="none"
                stroke={accentStroke}
                strokeWidth="2"
                initial={{ r: 4, opacity: 0 }}
                animate={{ r: [4, 16], opacity: [0, 0.9, 0] }}
                transition={{ duration: 0.55, delay: 0.36, ease: 'easeOut' }}
              />

              {/* Ball Flying from Shooter to Target */}
              <m.circle
                r="4.5"
                fill="#ffffff"
                stroke="#111827"
                strokeWidth="1.2"
                initial={{ cx: sx, cy: sy }}
                animate={{ cx: ex, cy: ey }}
                transition={{ duration: 0.42, ease: BROADCAST_EASE }}
              />
            </>
          ) : (
            /* Animated Red Card Spot */
            <g transform={`translate(${sx}, ${sy})`}>
              <m.circle
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
                initial={{ r: 6, opacity: 0.9 }}
                animate={{ r: 20, opacity: 0 }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
              />
              <circle r="11" fill="rgba(220,38,38,0.35)" />
              <m.rect
                x="-4"
                y="-6"
                width="8"
                height="12"
                fill="#ef4444"
                stroke="#ffffff"
                strokeWidth="1"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.24, ease: BROADCAST_EASE }}
              />
            </g>
          )}
        </svg>
      </div>
    </m.div>
  );
}

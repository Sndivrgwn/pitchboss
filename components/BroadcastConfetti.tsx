'use client';

import { motion } from 'motion/react';

interface BroadcastConfettiProps {
  colors?: string[];
  count?: number;
}

/**
 * Lightweight, editorial geometric confetti burst for championship / trophy moments.
 * Plays once on mount (~2.2s) and automatically respects prefers-reduced-motion via MotionConfig.
 */
export function BroadcastConfetti({
  colors = ['#10B981', '#F59E0B', '#FFFFFF', '#38BDF8'],
  count = 26,
}: BroadcastConfettiProps) {
  const pieces = Array.from({ length: count }, (_, i) => {
    // Deterministic pseudo-random distribution so SSR/CSR stay consistent
    const seed = (i * 9301 + 49297) % 233280;
    const r1 = seed / 233280;
    const r2 = ((seed * 7 + 131) % 233280) / 233280;
    const r3 = ((seed * 13 + 71) % 233280) / 233280;

    return {
      id: i,
      leftPct: 4 + r1 * 92,
      driftX: (r2 - 0.5) * 90,
      fallY: 110 + r3 * 130,
      rotate: (r2 > 0.5 ? 1 : -1) * (160 + r1 * 240),
      delay: r3 * 0.35,
      duration: 1.5 + r2 * 0.7,
      width: i % 3 === 0 ? 8 : 5,
      height: i % 3 === 0 ? 4 : 10,
      color: colors[i % colors.length],
    };
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-10"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{
            opacity: 0,
            y: -14,
            x: 0,
            rotate: 0,
            scale: 0.7,
          }}
          animate={{
            opacity: [0, 1, 1, 0],
            y: p.fallY,
            x: p.driftX,
            rotate: p.rotate,
            scale: [0.7, 1, 0.9],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{
            position: 'absolute',
            left: `${p.leftPct}%`,
            top: 0,
            width: `${p.width}px`,
            height: `${p.height}px`,
            backgroundColor: p.color,
          }}
        />
      ))}
    </div>
  );
}

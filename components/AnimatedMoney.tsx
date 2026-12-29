'use client';

import { useEffect, useRef, useState } from 'react';
import type { CurrencyCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface AnimatedMoneyProps {
  amountEur: number;
  currency: CurrencyCode;
  className?: string;
  durationMs?: number;
}

/**
 * Broadcast-sharp rolling currency display.
 * Smoothly interpolates on value change with an exponential ease-out curve
 * and emits a brief emerald/rose delta flash.
 */
export function AnimatedMoney({
  amountEur,
  currency,
  className = '',
  durationMs = 380,
}: AnimatedMoneyProps) {
  const [displayValue, setDisplayValue] = useState(amountEur);
  const [deltaFlash, setDeltaFlash] = useState<'up' | 'down' | null>(null);
  const prevRef = useRef(amountEur);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const from = prevRef.current;
    const to = amountEur;
    if (from === to) return;

    prevRef.current = to;
    const direction: 'up' | 'down' = to > from ? 'up' : 'down';
    setDeltaFlash(direction);

    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setDeltaFlash(null);
    }, 680);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayValue(to);
      return;
    }

    const startTime = performance.now();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Exponential ease-out: fast start, sharp settle
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const current = Math.round(from + (to - from) * eased);
      setDisplayValue(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setDisplayValue(to);
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [amountEur, durationMs]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const flashClass =
    deltaFlash === 'up'
      ? '!text-emerald-500 dark:!text-emerald-400'
      : deltaFlash === 'down'
      ? '!text-rose-600 dark:!text-rose-400'
      : '';

  return (
    <span className={`transition-colors duration-300 ${className} ${flashClass}`}>
      {formatMoney(displayValue, currency)}
    </span>
  );
}

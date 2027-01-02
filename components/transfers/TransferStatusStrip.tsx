'use client';

import { Globe } from 'lucide-react';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface TransferStatusStripProps {
  language: LanguageCode;
  currency: CurrencyCode;
  currentMatchday: number;
  windowOpen: boolean;
  registeredForeignCount: number;
  foreignLimit: number;
  totalForeignInSquad: number;
  wageBudget: number;
  totalWeeklyWages: number;
  listedCount: number;
  pendingCount: number;
}

export function TransferStatusStrip({
  language,
  currency,
  currentMatchday,
  windowOpen,
  registeredForeignCount,
  foreignLimit,
  totalForeignInSquad,
  wageBudget,
  totalWeeklyWages,
  listedCount,
  pendingCount,
}: TransferStatusStripProps) {
  const tr = getT(language).transfers;
  const wageDiff = wageBudget - totalWeeklyWages;
  const isOverWage = wageDiff < 0;

  return (
    <section className="grid grid-cols-1 md:grid-cols-12 gap-3">
      {/* 1. Transfer Window Status */}
      <div className="md:col-span-5 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex items-start gap-3">
        <span
          className={`mt-1 w-3 h-3 rounded-full shrink-0 ${
            windowOpen ? 'bg-emerald-600' : 'bg-slate-400 dark:bg-zinc-600'
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-black text-[#0F172A] dark:text-white">
              {windowOpen ? tr.windowOpen : tr.windowClosed}
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5 leading-relaxed">
            {windowOpen
              ? tr.windowOpenDesc.replace('{md}', String(currentMatchday))
              : tr.windowClosedDesc}
          </p>
        </div>
      </div>

      {/* 2. Foreign Player Registration */}
      <div className="md:col-span-3 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{tr.foreignRegTitle}</span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span
            className={`text-2xl font-mono font-black tabular-nums ${
              registeredForeignCount >= foreignLimit
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {registeredForeignCount} / {foreignLimit}
          </span>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            ({tr.inSquadLabel.replace('{count}', String(totalForeignInSquad))})
          </span>
        </div>
        <div className="text-[11px] text-[#475569] dark:text-zinc-400 mt-1">
          {tr.foreignRegHint}
        </div>
      </div>

      {/* 3. Wage Room & Transfer Summary (Replaces redundant Cash Budget card!) */}
      <div className="md:col-span-4 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
            {isOverWage ? tr.wageOver : tr.wageRoom}
          </div>
          <div
            className={`text-xl font-mono font-black mt-1 tabular-nums truncate ${
              isOverWage
                ? 'text-red-700 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatMoney(Math.abs(wageDiff), currency)}/{tr.wkShort}
          </div>
          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5 truncate tabular-nums">
            {tr.wageCap}: {formatMoney(wageBudget, currency)}/{tr.wkShort}
          </div>
        </div>

        <div className="text-right border-l border-[#E2E8F0] dark:border-zinc-800 pl-3 shrink-0 space-y-1">
          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
            {tr.listedShort}:{' '}
            <strong className="text-[#0F172A] dark:text-white tabular-nums">{listedCount}</strong>
          </div>
          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
            {tr.pendingShort}:{' '}
            <strong className="text-[#0F172A] dark:text-white tabular-nums">{pendingCount}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}

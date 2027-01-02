'use client';

import { TrendingDown, TrendingUp, Users, Wallet } from 'lucide-react';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface ClubKpiStripProps {
  language: LanguageCode;
  currency: CurrencyCode;
  clubBudget: number;
  estWeeklyNet: number;
  estWeeklyIncome: number;
  estWeeklyExpense: number;
  consecutiveDeficitSeasons: number;
  wageUsagePct: number;
  expectedFans: number;
  occupancyPct: number;
  ticketRevenueEur: number;
}

export function ClubKpiStrip({
  language,
  currency,
  clubBudget,
  estWeeklyNet,
  estWeeklyIncome,
  estWeeklyExpense,
  consecutiveDeficitSeasons,
  wageUsagePct,
  expectedFans,
  occupancyPct,
  ticketRevenueEur,
}: ClubKpiStripProps) {
  const cl = getT(language).club;
  const isEn = language === 'en';
  const locale = isEn ? 'en-US' : 'id-ID';

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      {/* 1. Prominent Club Cash Balance + Weekly Net Cashflow */}
      <div className="bg-[#0F172A] dark:bg-[#13161B] border border-[#0F172A] dark:border-emerald-700/60 p-4 text-white">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-300 dark:text-emerald-400 flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{isEn ? 'Club Cash Balance' : 'Kas Klub Saat Ini'}</span>
          </span>
          {estWeeklyNet >= 0 ? (
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <TrendingDown className="w-3.5 h-3.5 text-red-400 shrink-0" />
          )}
        </div>
        <div
          className={`mt-1.5 text-2xl font-mono font-black tabular-nums ${
            clubBudget >= 0 ? 'text-white' : 'text-red-400'
          }`}
        >
          {formatMoney(clubBudget, currency)}
        </div>
        <div className="text-xs font-mono mt-1 flex items-center justify-between gap-2 tabular-nums">
          <span className={estWeeklyNet >= 0 ? 'text-emerald-400' : 'text-red-400'}>
            {estWeeklyNet >= 0 ? '+' : ''}
            {formatMoney(estWeeklyNet, currency)} / {isEn ? 'wk' : 'mgg'}
          </span>
          {consecutiveDeficitSeasons > 0 && (
            <span className="text-[10px] text-red-300 font-bold">
              {cl.kpiDeficitStreak.replace('{count}', String(consecutiveDeficitSeasons))}
            </span>
          )}
        </div>
      </div>

      {/* 2. Est. Weekly Income */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {cl.kpiWeeklyIncome}
        </div>
        <div className="mt-1.5 text-2xl font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
          +{formatMoney(estWeeklyIncome, currency)}
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate">
          {cl.kpiIncomeSources}
        </div>
      </div>

      {/* 3. Est. Weekly Expense */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {cl.kpiWeeklyExpense}
        </div>
        <div className="mt-1.5 text-2xl font-mono font-black tabular-nums text-red-700 dark:text-red-400">
          -{formatMoney(estWeeklyExpense, currency)}
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1">
          {cl.kpiWageUsage.replace('{pct}', String(wageUsagePct))}
        </div>
      </div>

      {/* 4. Est. Home Attendance */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>{cl.kpiHomeAttendance}</span>
        </div>
        <div className="mt-1.5 text-2xl font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
          {expectedFans.toLocaleString(locale)}
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate tabular-nums">
          {cl.kpiCapacityFilled
            .replace('{pct}', String(occupancyPct))
            .replace('{rev}', formatMoney(ticketRevenueEur, currency))}
        </div>
      </div>
    </section>
  );
}

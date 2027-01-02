'use client';

import { MIN_SQUAD_SIZE } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface SquadKpiStripProps {
  language: LanguageCode;
  currency: CurrencyCode;
  squadCount: number;
  expiringCount: number;
  xiOvr: number;
  xiEff: number;
  avgStamina: number;
  tiredCount: number;
  outOfPos: number;
  totalMarketValue: number;
  totalWeeklyWages: number;
  atkAvg: number;
  midAvg: number;
  defAvg: number;
}

export function SquadKpiStrip({
  language,
  currency,
  squadCount,
  expiringCount,
  xiOvr,
  xiEff,
  avgStamina,
  tiredCount,
  outOfPos,
  totalMarketValue,
  totalWeeklyWages,
  atkAvg,
  midAvg,
  defAvg,
}: SquadKpiStripProps) {
  const t = getT(language);
  const sq = t.squad;
  const d = t.dashboard;
  const squadBelowMin = squadCount < MIN_SQUAD_SIZE;

  const staminaColor =
    avgStamina < 65
      ? 'text-red-700 dark:text-red-400'
      : avgStamina < 78
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  const staminaBarColor =
    avgStamina < 65
      ? 'bg-red-600'
      : avgStamina < 78
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  return (
    <section
      aria-label={sq.squadLabel}
      className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3"
    >
      {/* 1. SQUAD */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {sq.squadLabel}
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span
            className={`text-2xl font-mono font-black tabular-nums ${
              squadBelowMin ? 'text-red-700 dark:text-red-400' : 'text-[#0F172A] dark:text-white'
            }`}
          >
            {squadCount}
          </span>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            {sq.minShort} {MIN_SQUAD_SIZE}
          </span>
        </div>
        <div className="text-xs font-mono mt-1 truncate">
          {expiringCount > 0 ? (
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              {sq.expiringContracts.replace('{count}', String(expiringCount))}
            </span>
          ) : (
            <span className="text-[#475569] dark:text-zinc-400">{sq.contractsSecure}</span>
          )}
        </div>
      </div>

      {/* 2. OVR XI */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {sq.ovrXi}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
            {xiOvr}
          </span>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            {sq.effShort}{' '}
            <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">{xiEff}</strong>
          </span>
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate tabular-nums">
          {d.atkShort} {atkAvg} · {d.midShort} {midAvg} · {d.defShort} {defAvg}
        </div>
      </div>

      {/* 3. XI STAMINA (Focused solely on fitness — no foreign quota here) */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {sq.xiStamina}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className={`text-2xl font-mono font-black tabular-nums ${staminaColor}`}>
            {avgStamina}%
          </span>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400 truncate">
            {avgStamina >= 78 ? sq.optimalStatus : sq.tiredStatus.replace('{count}', String(tiredCount))}
          </span>
        </div>
        <div
          className="mt-2 h-1.5 w-full bg-slate-200 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={avgStamina}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={sq.xiStamina}
        >
          <div
            className={`h-full transition-all duration-300 ${staminaBarColor}`}
            style={{ width: `${Math.max(0, Math.min(100, avgStamina))}%` }}
          />
        </div>
      </div>

      {/* 4. SQUAD VALUE (Formatted to Billion + Total Weekly Wages — no foreign count here) */}
      <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {sq.squadValue}
        </div>
        <div className="mt-1 text-2xl font-mono font-black tabular-nums text-[#0F172A] dark:text-white truncate">
          {formatMoney(totalMarketValue, currency)}
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate tabular-nums">
          {sq.totalWages}: {formatMoney(totalWeeklyWages, currency)}/{sq.wkShort}
        </div>
      </div>

      {/* 5. POSITION FIT */}
      <div className="col-span-2 sm:col-span-1 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-3.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {sq.positionFit}
        </div>
        <div className="mt-1.5 text-sm font-mono font-black leading-snug">
          {outOfPos === 0 ? (
            <span className="text-emerald-700 dark:text-emerald-400">{sq.allInPosition}</span>
          ) : (
            <span className="text-red-700 dark:text-red-400">
              {sq.outOfPositionDetail.replace('{count}', String(outOfPos))}
            </span>
          )}
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate">
          {outOfPos === 0
            ? sq.idealPositions
            : sq.outOfPositionCount.replace('{count}', String(outOfPos))}
        </div>
      </div>
    </section>
  );
}

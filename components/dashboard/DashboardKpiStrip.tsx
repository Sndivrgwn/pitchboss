'use client';

import type { StandingsZoneItem } from '@/lib/competition/leagueZones';
import { getT } from '@/lib/i18n/translations';
import type { NavTab } from '@/lib/store/useGameStore';
import type { CurrencyCode, LanguageCode, StandingRow } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface DashboardKpiStripProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userRank: number;
  userStandingRow?: StandingRow;
  userZone?: StandingsZoneItem;
  confederationRankLabel: string | null;
  avgXiStamina: number;
  lowStaminaCount: number;
  totalMarketValue: number;
  wageBudget: number;
  totalWeeklyWages: number;
  avgMorale: number;
  onNavigate: (tab: NavTab) => void;
}

function localizeZoneShortLabel(label: string, language: LanguageCode): string {
  if (language !== 'en') return label;
  return label
    .replace(/Playoff Degradasi/gi, 'Rel. Playoff')
    .replace(/Playoff Promosi/gi, 'Prom. Playoff')
    .replace(/Degradasi/gi, 'Relegation')
    .replace(/Promosi/gi, 'Promotion')
    .replace(/Juara/gi, 'Champion');
}

export function DashboardKpiStrip({
  language,
  currency,
  userRank,
  userStandingRow,
  userZone,
  confederationRankLabel,
  avgXiStamina,
  lowStaminaCount,
  totalMarketValue,
  wageBudget,
  totalWeeklyWages,
  avgMorale,
  onNavigate,
}: DashboardKpiStripProps) {
  const t = getT(language);
  const d = t.dashboard;

  const wageDiff = wageBudget - totalWeeklyWages;
  const isOverWage = wageDiff < 0;

  const staminaColor =
    avgXiStamina < 65
      ? 'text-red-700 dark:text-red-400'
      : avgXiStamina < 78
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  const staminaBarColor =
    avgXiStamina < 65
      ? 'bg-red-600'
      : avgXiStamina < 78
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  const moraleStatus =
    avgMorale >= 80
      ? d.moraleSuperb
      : avgMorale >= 65
      ? d.moraleGood
      : avgMorale >= 50
      ? d.moraleAverage
      : d.moraleLow;

  const moraleColor =
    avgMorale < 50
      ? 'text-red-700 dark:text-red-400'
      : avgMorale < 65
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  const moraleBarColor =
    avgMorale < 50
      ? 'bg-red-600'
      : avgMorale < 65
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  const recordText = userStandingRow
    ? `${userStandingRow.won}${d.winShort} · ${userStandingRow.drawn}${d.drawShort} · ${userStandingRow.lost}${d.lossShort}`
    : `0${d.winShort} · 0${d.drawShort} · 0${d.lossShort}`;

  return (
    <section
      aria-label={language === 'en' ? 'Club Summary' : 'Ringkasan Klub'}
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
    >
      {/* 1. League Position */}
      <button
        type="button"
        onClick={() => onNavigate('competitions')}
        className="text-left bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#CBD5E1] dark:hover:border-zinc-700 p-4 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
            {d.leaguePosition}
          </span>
          {userZone && (
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 border truncate max-w-[130px] ${userZone.badgeClass}`}
            >
              {localizeZoneShortLabel(userZone.shortLabel, language)}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
            #{userRank || '-'}
          </span>
          <span className="text-xs font-mono font-semibold text-[#475569] dark:text-zinc-400 tabular-nums">
            {userStandingRow?.points ?? 0} {d.ptsShort}
          </span>
        </div>
        <div className="text-xs font-mono text-[#475569] dark:text-zinc-400 mt-1 truncate">
          {recordText}
          {confederationRankLabel ? ` • ${confederationRankLabel}` : ''}
        </div>
      </button>

      {/* 2. Stamina XI */}
      <button
        type="button"
        onClick={() => onNavigate('squad')}
        className="text-left bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#CBD5E1] dark:hover:border-zinc-700 p-4 transition-colors cursor-pointer"
      >
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {d.staminaXI}
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className={`text-2xl font-mono font-black tabular-nums ${staminaColor}`}>
            {avgXiStamina}%
          </span>
          <span className="text-xs font-mono font-semibold text-[#475569] dark:text-zinc-400">
            {lowStaminaCount > 0 ? `${lowStaminaCount} ${d.tiredCountSuffix}` : d.fitStatus}
          </span>
        </div>
        <div
          className="mt-2.5 h-2 w-full bg-slate-200 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={avgXiStamina}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={d.staminaXI}
        >
          <div
            className={`h-full transition-all duration-300 ${staminaBarColor}`}
            style={{ width: `${Math.max(0, Math.min(100, avgXiStamina))}%` }}
          />
        </div>
      </button>

      {/* 3. Squad Value & Wage Room (No duplication with Navbar Budget!) */}
      <button
        type="button"
        onClick={() => onNavigate('club')}
        className="text-left bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#CBD5E1] dark:hover:border-zinc-700 p-4 transition-colors cursor-pointer"
      >
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {d.squadValue}
        </div>
        <div className="mt-1.5 text-2xl font-mono font-black tabular-nums text-[#0F172A] dark:text-white truncate">
          {formatMoney(totalMarketValue, currency)}
        </div>
        <div
          className={`text-xs font-mono mt-1 truncate ${
            isOverWage
              ? 'text-red-700 dark:text-red-400 font-semibold'
              : 'text-[#475569] dark:text-zinc-400'
          }`}
        >
          {isOverWage ? d.wageOver : d.wageRoom}:{' '}
          <strong className="tabular-nums">
            {formatMoney(Math.abs(wageDiff), currency)}/{d.weekShort}
          </strong>
        </div>
      </button>

      {/* 4. Team Morale (Dedicated card matching Stamina XI visual symmetry) */}
      <button
        type="button"
        onClick={() => onNavigate('squad')}
        className="text-left bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#CBD5E1] dark:hover:border-zinc-700 p-4 transition-colors cursor-pointer"
      >
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
          {d.teamMorale}
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className={`text-2xl font-mono font-black tabular-nums ${moraleColor}`}>
            {avgMorale}
            <span className="text-sm font-bold text-[#475569] dark:text-zinc-400">/100</span>
          </span>
          <span className="text-xs font-mono font-semibold text-[#475569] dark:text-zinc-400">
            {moraleStatus}
          </span>
        </div>
        <div
          className="mt-2.5 h-2 w-full bg-slate-200 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={avgMorale}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={d.teamMorale}
        >
          <div
            className={`h-full transition-all duration-300 ${moraleBarColor}`}
            style={{ width: `${Math.max(0, Math.min(100, avgMorale))}%` }}
          />
        </div>
      </button>
    </section>
  );
}

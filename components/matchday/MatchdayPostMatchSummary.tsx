'use client';

import { Award } from 'lucide-react';
import { m } from 'motion/react';
import type { ActiveUserMatch } from '@/lib/competition/activeMatchResolver';
import type { MatchRewardBreakdown } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE } from '@/lib/motion';
import type { CurrencyCode, LanguageCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface MatchdayPostMatchSummaryProps {
  language: LanguageCode;
  currency: CurrencyCode;
  activeMatch: ActiveUserMatch;
  rewardPreview: MatchRewardBreakdown;
  penalties?: { home: number; away: number };
  userSide: 'HOME' | 'AWAY';
  motm?: { name: string; rating: number };
}

export function MatchdayPostMatchSummary({
  language,
  currency,
  activeMatch,
  rewardPreview,
  penalties,
  userSide,
  motm,
}: MatchdayPostMatchSummaryProps) {
  const md = getT(language).matchday;
  const isLeague = activeMatch.kind === 'LEAGUE';

  const wonOnPens =
    penalties &&
    ((userSide === 'HOME' && penalties.home > penalties.away) ||
      (userSide === 'AWAY' && penalties.away > penalties.home));
  const lostOnPens =
    penalties &&
    ((userSide === 'HOME' && penalties.home < penalties.away) ||
      (userSide === 'AWAY' && penalties.away < penalties.home));

  const badgeTone =
    rewardPreview.outcome === 'W' || wonOnPens
      ? 'bg-[#059669] text-white'
      : rewardPreview.outcome === 'L' || lostOnPens
      ? 'bg-red-600 text-white'
      : 'bg-slate-600 text-white';

  const outcomeText = wonOnPens
    ? md.outcomeWinPens
    : lostOnPens
    ? md.outcomeLossPens
    : isLeague
    ? rewardPreview.outcome === 'W'
      ? md.outcomeWinPts
      : rewardPreview.outcome === 'D'
      ? md.outcomeDrawPts
      : md.outcomeLossPts
    : rewardPreview.outcome === 'W'
    ? md.outcomeWin
    : rewardPreview.outcome === 'D'
    ? md.outcomeDraw
    : md.outcomeLoss;

  return (
    <m.section
      key="reward-preview"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24, ease: BROADCAST_EASE }}
      className="bg-white dark:bg-[#13161B] border-2 border-[#0F172A] dark:border-emerald-500 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2.5">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 text-xs font-mono font-black ${badgeTone}`}>
            {outcomeText}
          </span>
          <span className="text-xs font-bold text-[#0F172A] dark:text-white">
            {md.rewardSummaryTitle}
          </span>
        </div>
        {motm && (
          <span className="text-xs font-mono flex items-center gap-1 text-amber-700 dark:text-amber-400 font-bold tabular-nums">
            <Award className="w-3.5 h-3.5" />
            MOTM: {motm.name} ({motm.rating.toFixed(1)})
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.resultBonus}
          </div>
          <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
            +{formatMoney(rewardPreview.winBonusEur, currency)}
          </div>
        </div>
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.cleanSheetBonus}
          </div>
          <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
            +{formatMoney(rewardPreview.cleanSheetBonusEur, currency)}
          </div>
        </div>
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.homeTickets}
          </div>
          <div className="font-mono font-bold text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
            +{formatMoney(rewardPreview.ticketIncomeEur, currency)}
          </div>
        </div>
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.cardFines}
          </div>
          <div className="font-mono font-bold text-red-600 dark:text-red-400 mt-0.5 tabular-nums">
            -{formatMoney(rewardPreview.redCardFineEur, currency)}
          </div>
        </div>
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.netCash}
          </div>
          <div className="font-mono font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
            {rewardPreview.netCashEur >= 0 ? '+' : ''}
            {formatMoney(rewardPreview.netCashEur, currency)}
          </div>
        </div>
        <div className="border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] p-2.5">
          <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 uppercase font-semibold">
            {md.teamMorale}
          </div>
          <div
            className={`font-mono font-black mt-0.5 tabular-nums ${
              rewardPreview.moraleDelta > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : rewardPreview.moraleDelta < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#475569] dark:text-zinc-400'
            }`}
          >
            {rewardPreview.moraleDelta > 0
              ? `+${rewardPreview.moraleDelta}`
              : rewardPreview.moraleDelta}
          </div>
        </div>
      </div>
    </m.section>
  );
}

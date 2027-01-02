'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Landmark, Lock, Search, Ticket, X } from 'lucide-react';
import { MatchBonusPanel } from '@/components/club/MatchBonusPanel';
import type { AfcTournament } from '@/lib/competition/afcContinentalEngine';
import type { ClubRankingRow } from '@/lib/competition/clubRankingEngine';
import { getCountryByLeagueId, getCountryConfederation } from '@/lib/constants/countries';
import {
  ALL_SPONSOR_SLOTS,
  computeDomesticMeritPaymentEur,
  generateSponsorOffersForSlot,
  getRequiredSponsorHqTierForSlot,
  getSponsorSlotLabel,
  isSponsorSlotUnlocked,
  SPONSOR_SLOTS_META,
  type BankLoan,
  type FinanceLedgerEntry,
  type SponsorCategory,
  type SponsorContract,
  type SponsorSlotType,
  type TicketPrices,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import {
  localizeFinanceLedgerLabel,
  localizeSponsorSlotDesc,
  localizeSponsorSlotLabel,
  localizeSponsorTargetLabel,
} from '@/lib/i18n/localizeClubFinance';
import type { Club, CurrencyCode, LanguageCode, League, MatchBonusConfig } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

const ClubAnalyticsCharts = dynamic(
  () => import('@/components/ClubAnalyticsCharts').then((m) => m.ClubAnalyticsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 w-full border border-[#E2E8F0] dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/40 animate-pulse" />
    ),
  }
);

interface AttendanceEstimate {
  expectedFans: number;
  capacity: number;
  occupancyPct: number;
  ticketRevenueEur: number;
  idealPriceEur: number;
}

interface ClubFinanceTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  seasonNumber: number;
  userClub: Club;
  userLeague?: League;
  leagues: League[];
  sameLeagueClubCount: number;
  squadCount: number;
  hiredScoutsCount: number;
  trophyCount: number;
  afcRank: number;
  afcTournaments: AfcTournament[];
  userClubRanking?: ClubRankingRow;
  clubRankMult: number;
  weeklySponsorTotal: number;
  weeklyBroadcast: number;
  weeklyMerchandise: number;
  avgWeeklyTicketEst: number;
  estWeeklyIncome: number;
  weeklyWages: number;
  weeklyLoanPay: number;
  weeklyFacilityUpkeep: number;
  weeklyClubOps: number;
  weeklyScoutWages: number;
  estWeeklyExpense: number;
  estWeeklyNet: number;
  wageAllocationPct: number;
  wageUsagePct: number;
  matchBonusConfig: MatchBonusConfig;
  ticketPrices: TicketPrices;
  attendance: AttendanceEstimate;
  cupAttendance: AttendanceEstimate;
  intlAttendance: AttendanceEstimate;
  bankLoans: BankLoan[];
  sponsorContracts: Partial<Record<SponsorSlotType, SponsorContract>>;
  financeLedger: FinanceLedgerEntry[];
  ledgerTotals: { income: number; expense: number; net: number };
  onSetWageAllocationPct: (pct: number) => void;
  onSetMatchBonusConfig: (config: MatchBonusConfig) => void;
  onSetTicketPrice: (comp: 'league' | 'cup' | 'international', price: number) => void;
  onTakeBankLoan: (amountEur: number, weeks: number) => void;
  onRepayLoanEarly: (loanId: string) => void;
  onSignSponsor: (offer: SponsorContract) => void;
  onAutoFillSponsors: (strategy: 'SAFE' | 'BALANCED' | 'AMBITIOUS') => void;
}

export function ClubFinanceTab({
  language,
  currency,
  season,
  seasonNumber,
  userClub,
  userLeague,
  leagues,
  sameLeagueClubCount,
  squadCount,
  hiredScoutsCount,
  trophyCount,
  afcRank,
  afcTournaments,
  userClubRanking,
  clubRankMult,
  weeklySponsorTotal,
  weeklyBroadcast,
  weeklyMerchandise,
  avgWeeklyTicketEst,
  estWeeklyIncome,
  weeklyWages,
  weeklyLoanPay,
  weeklyFacilityUpkeep,
  weeklyClubOps,
  weeklyScoutWages,
  estWeeklyExpense,
  estWeeklyNet,
  wageAllocationPct,
  wageUsagePct,
  matchBonusConfig,
  ticketPrices,
  attendance,
  cupAttendance,
  intlAttendance,
  bankLoans,
  sponsorContracts,
  financeLedger,
  ledgerTotals,
  onSetWageAllocationPct,
  onSetMatchBonusConfig,
  onSetTicketPrice,
  onTakeBankLoan,
  onRepayLoanEarly,
  onSignSponsor,
  onAutoFillSponsors,
}: ClubFinanceTabProps) {
  const t = getT(language);
  const cl = t.club;
  const locale = language === 'en' ? 'en-US' : 'id-ID';

  const [projectionMode, setProjectionMode] = useState<'weekly' | 'annual'>('weekly');
  const [sponsorCat, setSponsorCat] = useState<SponsorCategory>('JERSEY');
  const [browsingSlot, setBrowsingSlot] = useState<SponsorSlotType | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  // Escape closes Sponsor Offers modal
  useEffect(() => {
    if (!browsingSlot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBrowsingSlot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [browsingSlot]);

  const userCountry = getCountryByLeagueId(userClub.leagueId);
  const confed = getCountryConfederation(userCountry);
  const isUefa = confed === 'UEFA';

  const activeSponsorsList = Object.values(sponsorContracts).filter(
    (sc): sc is SponsorContract => Boolean(sc)
  );
  const emptySponsorCount = ALL_SPONSOR_SLOTS.filter((slot) => !sponsorContracts[slot]).length;

  // Annual projection values
  const seasonWeeks =
    sameLeagueClubCount > 1
      ? Math.min(46, Math.max(24, (sameLeagueClubCount - 1) * 2))
      : userLeague?.tier === 1
      ? 34
      : 26;
  const annualOpsIncome = estWeeklyIncome * seasonWeeks;
  const annualOpsExpense = estWeeklyExpense * seasonWeeks;
  const sponsorSeasonBonuses = activeSponsorsList.reduce((s, sc) => s + sc.seasonBonusEur, 0);
  const estMeritPrize = computeDomesticMeritPaymentEur(
    Math.max(1, Math.ceil((sameLeagueClubCount || 20) * 0.4)),
    sameLeagueClubCount || 20,
    userLeague?.tier === 1,
    afcRank,
    userClub.leagueId
  );
  const userAfcTourn = afcTournaments.find((tr) =>
    tr.groups.some((g) => g.clubIds.includes(userClub.id))
  );
  const estAfcBonus = userAfcTourn?.prizeParticipationEur ?? 0;
  const totalAnnualIncome = annualOpsIncome + sponsorSeasonBonuses + estMeritPrize + estAfcBonus;
  const annualNet = totalAnnualIncome - annualOpsExpense;
  const estEndOfSeasonCash = userClub.budget + annualNet;

  const filteredLedger = financeLedger.filter((entry) => {
    if (ledgerFilter === 'IN') return entry.amountEur >= 0;
    if (ledgerFilter === 'OUT') return entry.amountEur < 0;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Editorial Recharts Analytics */}
      <ClubAnalyticsCharts />

      {/* Custom Matchday Bonus Controls */}
      <MatchBonusPanel
        language={language}
        currency={currency}
        weeklyWages={weeklyWages}
        config={matchBonusConfig}
        onChange={onSetMatchBonusConfig}
      />

      {/* Unified Cashflow Projection (Weekly / Annual Toggle — eliminates vertical bloat!) */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {cl.projectionTitle}
            </h3>
            <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
              <button
                type="button"
                aria-pressed={projectionMode === 'weekly'}
                onClick={() => setProjectionMode('weekly')}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  projectionMode === 'weekly'
                    ? 'bg-[#0F172A] text-white dark:bg-emerald-600'
                    : 'bg-white dark:bg-zinc-900 text-[#475569] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {cl.projectionWeekly}
              </button>
              <button
                type="button"
                aria-pressed={projectionMode === 'annual'}
                onClick={() => setProjectionMode('annual')}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold border-l border-[#CBD5E1] dark:border-zinc-700 transition-colors cursor-pointer ${
                  projectionMode === 'annual'
                    ? 'bg-[#0F172A] text-white dark:bg-emerald-600'
                    : 'bg-white dark:bg-zinc-900 text-[#475569] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {cl.projectionAnnual.replace('{weeks}', String(seasonWeeks))}
              </button>
            </div>
          </div>

          <span
            className={`text-xs font-mono font-black px-2.5 py-0.5 tabular-nums ${
              (projectionMode === 'weekly' ? estWeeklyNet : annualNet) >= 0
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
            }`}
          >
            {cl.projectionNetBadge}:{' '}
            {(projectionMode === 'weekly' ? estWeeklyNet : annualNet) >= 0 ? '+' : ''}
            {formatMoney(projectionMode === 'weekly' ? estWeeklyNet : annualNet, currency)} /{' '}
            {projectionMode === 'weekly' ? cl.wkShort : cl.yrShort}
          </span>
        </div>

        {projectionMode === 'weekly' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase font-bold text-emerald-700 dark:text-emerald-400">
                {cl.estIncomeWeekly}
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.activeSponsorsRow
                    .replace('{active}', String(activeSponsorsList.length))
                    .replace('{total}', String(ALL_SPONSOR_SLOTS.length))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(weeklySponsorTotal, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {isUefa
                    ? cl.broadcastRowUefa.replace('{league}', userLeague?.name ?? 'UEFA')
                    : cl.broadcastRowAfc.replace('{rank}', String(afcRank))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(weeklyBroadcast, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.merchandiseRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(weeklyMerchandise, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.ticketAvgRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(avgWeeklyTicketEst, currency)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                <span>{cl.totalEstIncome}</span>
                <span className="font-mono tabular-nums">
                  +{formatMoney(estWeeklyIncome, currency)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase font-bold text-red-700 dark:text-red-400">
                {cl.estExpenseWeekly}
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.squadWagesRow.replace('{count}', String(squadCount))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  -{formatMoney(weeklyWages, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.loanInstallmentsRow.replace('{count}', String(bankLoans.length))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  -{formatMoney(weeklyLoanPay, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.facilityUpkeepRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  -{formatMoney(weeklyFacilityUpkeep, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.clubOpsRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  -{formatMoney(weeklyClubOps, currency)}
                </span>
              </div>
              {weeklyScoutWages > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                  <span className="text-[#475569] dark:text-zinc-300">
                    {cl.scoutWagesRow.replace('{count}', String(hiredScoutsCount))}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                    -{formatMoney(weeklyScoutWages, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 font-bold text-red-700 dark:text-red-400">
                <span>{cl.totalEstExpense}</span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(estWeeklyExpense, currency)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase font-bold text-emerald-700 dark:text-emerald-400">
                {cl.estAnnualIncome}
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.annualOpsRow.replace('{weeks}', String(seasonWeeks))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(annualOpsIncome, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.sponsorBonusesRow.replace('{count}', String(activeSponsorsList.length))}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(sponsorSeasonBonuses, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.meritPrizeRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  +{formatMoney(estMeritPrize, currency)}
                </span>
              </div>
              {estAfcBonus > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                  <span className="text-[#475569] dark:text-zinc-300">
                    {cl.continentalPrizeRow.replace('{comp}', userAfcTourn?.shortName ?? 'AFC')}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400">
                    +{formatMoney(estAfcBonus, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                <span>{cl.totalAnnualIncome}</span>
                <span className="font-mono tabular-nums">
                  +{formatMoney(totalAnnualIncome, currency)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase font-bold text-[#475569] dark:text-zinc-400">
                {cl.annualSummaryTitle}
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.annualExpenseRow.replace('{weeks}', String(seasonWeeks))}
                </span>
                <span className="font-mono font-bold tabular-nums text-red-700 dark:text-red-400">
                  -{formatMoney(annualOpsExpense, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">
                  {cl.annualOpsDiffRow.replace('{weeks}', String(seasonWeeks))}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    annualOpsIncome - annualOpsExpense >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {annualOpsIncome - annualOpsExpense >= 0 ? '+' : ''}
                  {formatMoney(annualOpsIncome - annualOpsExpense, currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800/70">
                <span className="text-[#475569] dark:text-zinc-300">{cl.currentCashRow}</span>
                <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                  {formatMoney(userClub.budget, currency)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 font-black text-[#0F172A] dark:text-white">
                <span>{cl.estEndSeasonCash}</span>
                <span
                  className={`font-mono tabular-nums ${
                    estEndOfSeasonCash >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {formatMoney(estEndOfSeasonCash, currency)}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dynamic Wage Budget Allocation */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.wageAllocationTitle}
          </h3>
          <span className="font-mono font-black text-xs px-2.5 py-1 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-white tabular-nums">
            {wageAllocationPct}% → {formatMoney(userClub.wageBudget, currency)} / {cl.wkShort}
          </span>
        </div>

        <input
          type="range"
          min={10}
          max={80}
          step={5}
          value={wageAllocationPct}
          aria-label={cl.wageAllocationTitle}
          onChange={(e) => onSetWageAllocationPct(Number(e.target.value))}
          className="w-full accent-emerald-600 cursor-pointer"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
          <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
            <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
              {cl.activeSquadWage}
            </div>
            <div className="font-black text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
              {formatMoney(weeklyWages, currency)}/{cl.wkShort}
            </div>
          </div>
          <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
            <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
              {cl.wageBudgetCap}
            </div>
            <div className="font-black text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
              {formatMoney(userClub.wageBudget, currency)}/{cl.wkShort}
            </div>
          </div>
          <div className="border border-[#E2E8F0] dark:border-zinc-800 p-3">
            <div className="text-[10px] text-[#475569] dark:text-zinc-400 uppercase font-semibold">
              {cl.wageUsageLabel}
            </div>
            <div
              className={`font-black mt-0.5 tabular-nums ${
                wageUsagePct > 100
                  ? 'text-red-700 dark:text-red-400'
                  : wageUsagePct > 85
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {wageUsagePct}% (
              {userClub.wageBudget - weeklyWages >= 0 ? cl.remainingPrefix : cl.overPrefix}{' '}
              {formatMoney(Math.abs(userClub.wageBudget - weeklyWages), currency)})
            </div>
          </div>
        </div>
      </section>

      {/* Ticket Pricing & Bank Loans */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              <Ticket className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{cl.ticketPricingTitle}</span>
            </div>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
              {cl.capacityLabel.replace('{cap}', attendance.capacity.toLocaleString(locale))}
            </span>
          </div>

          {(
            [
              {
                key: 'league' as const,
                label: cl.compDomesticLeague,
                price: ticketPrices.league,
                min: 3.0,
                max: Math.max(35, Math.ceil((attendance.idealPriceEur * 1.8) / 5) * 5),
                est: attendance,
              },
              {
                key: 'cup' as const,
                label: cl.compDomesticCup,
                price: ticketPrices.cup,
                min: 3.0,
                max: Math.max(40, Math.ceil((cupAttendance.idealPriceEur * 1.8) / 5) * 5),
                est: cupAttendance,
              },
              {
                key: 'international' as const,
                label: isUefa ? cl.compIntlUefa : cl.compIntlAfc,
                price: ticketPrices.international,
                min: 4.0,
                max: Math.max(60, Math.ceil((intlAttendance.idealPriceEur * 1.8) / 5) * 5),
                est: intlAttendance,
              },
            ] as const
          ).map((row) => (
            <div
              key={row.key}
              className="border border-[#E2E8F0] dark:border-zinc-800 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0F172A] dark:text-white">{row.label}</span>
                <span className="font-mono font-black text-[#0F172A] dark:text-white tabular-nums">
                  {formatMoney(row.price, currency, false)}{' '}
                  <span className="text-[11px] font-normal text-[#475569] dark:text-zinc-400">
                    ({cl.idealPriceLabel.replace('{price}', formatMoney(row.est.idealPriceEur, currency, false))})
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={row.min}
                max={row.max}
                step={0.5}
                value={row.price}
                aria-label={row.label}
                onChange={(e) => onSetTicketPrice(row.key, Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#475569] dark:text-zinc-400">
                  {cl.estFansLabel}:{' '}
                  <strong
                    className={
                      row.est.occupancyPct < 25
                        ? 'text-red-700 dark:text-red-400'
                        : row.est.occupancyPct >= 75
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[#0F172A] dark:text-zinc-100'
                    }
                  >
                    {row.est.expectedFans.toLocaleString(locale)} ({row.est.occupancyPct}%)
                  </strong>
                </span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  +{formatMoney(row.est.ticketRevenueEur, currency)} {cl.perMatchSuffix}
                </span>
              </div>
            </div>
          ))}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              <Landmark className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{cl.bankLoansTitle}</span>
            </div>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
              {cl.activeLoansCount.replace('{count}', String(bankLoans.length))}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { amt: 150_000, wks: 15, label: cl.loanSmall },
              { amt: 350_000, wks: 20, label: cl.loanMedium },
              { amt: 700_000, wks: 28, label: cl.loanLarge },
            ].map((opt) => (
              <button
                key={opt.amt}
                type="button"
                onClick={() => onTakeBankLoan(opt.amt, opt.wks)}
                disabled={bankLoans.length >= 2}
                className="p-2.5 border border-[#CBD5E1] dark:border-zinc-700 hover:border-[#0F172A] dark:hover:border-emerald-400 text-left disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 font-semibold">
                  {opt.label}
                </div>
                <div className="font-mono font-black text-xs text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                  +{formatMoney(opt.amt, currency)}
                </div>
                <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                  {opt.wks} {cl.weeksUnit}
                </div>
              </button>
            ))}
          </div>

          {bankLoans.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 border-t border-[#E2E8F0] dark:border-zinc-800 pt-2 text-xs">
              {bankLoans.map((l) => (
                <div key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-[#0F172A] dark:text-white tabular-nums">
                      {cl.remainingDebt}: {formatMoney(l.remainingEur, currency)}
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                      {cl.installmentLabel} {formatMoney(l.weeklyInstallmentEur, currency)}/{cl.wkShort} •{' '}
                      {cl.weeksLeft.replace('{count}', String(l.weeksLeft))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRepayLoanEarly(l.id)}
                    disabled={userClub.budget < l.remainingEur}
                    className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {cl.repayEarlyBtn}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#475569] dark:text-zinc-400">{cl.noActiveLoans}</p>
          )}
        </section>
      </div>

      {/* Tiered 12-Slot Sponsor Contracts */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.sponsorsTitle} (
            {cl.slotsActiveLabel
              .replace('{active}', String(activeSponsorsList.length))
              .replace('{total}', String(ALL_SPONSOR_SLOTS.length))}{' '}
            • +{formatMoney(weeklySponsorTotal, currency)}/{cl.wkShort})
          </h3>

          {emptySponsorCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                {cl.fillEmptySlots.replace('{count}', String(emptySponsorCount))}
              </span>
              {(
                [
                  ['SAFE', cl.autoSafe],
                  ['BALANCED', cl.autoBalanced],
                  ['AMBITIOUS', cl.autoAmbitious],
                ] as const
              ).map(([strat, lbl]) => (
                <button
                  key={strat}
                  type="button"
                  onClick={() => onAutoFillSponsors(strat)}
                  className="px-2.5 py-1 text-[11px] font-bold bg-[#059669] hover:bg-[#047857] text-white transition-colors cursor-pointer"
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'JERSEY' as const, label: cl.catJersey },
              { id: 'COMMERCIAL' as const, label: cl.catCommercial },
              { id: 'MEDIA' as const, label: cl.catMedia },
            ] as const
          ).map((c) => {
            const catSlots = SPONSOR_SLOTS_META.filter((m) => m.category === c.id);
            const filled = catSlots.filter((m) => Boolean(sponsorContracts[m.slot])).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSponsorCat(c.id)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  sponsorCat === c.id
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                    : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {c.label} • {filled}/{catSlots.length}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SPONSOR_SLOTS_META.filter((m) => m.category === sponsorCat).map((meta) => {
            const slot = meta.slot;
            const signed = sponsorContracts[slot];
            const unlocked = isSponsorSlotUnlocked(userClub, slot);
            const reqTier = getRequiredSponsorHqTierForSlot(slot);
            return (
              <div
                key={slot}
                className={`border p-4 flex flex-col justify-between gap-3 ${
                  !signed && !unlocked
                    ? 'bg-slate-50/70 dark:bg-zinc-900/40 border-[#CBD5E1] dark:border-zinc-800 opacity-85'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
                    <span className="text-[11px] font-mono font-bold uppercase text-[#0F172A] dark:text-zinc-200">
                      {localizeSponsorSlotLabel(slot, language)}
                    </span>
                    {signed ? (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-[#0F172A] text-white dark:bg-emerald-600 inline-flex items-center gap-1 shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        {signed.remainingSeasons} {cl.yrShort}
                      </span>
                    ) : !unlocked ? (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300 inline-flex items-center gap-1 shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        HQ T{reqTier}
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 shrink-0">
                        {cl.emptySlotBadge}
                      </span>
                    )}
                  </div>

                  {signed ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="font-bold text-sm text-[#0F172A] dark:text-white">
                        {signed.brandName}
                      </div>
                      <div className="flex justify-between font-mono text-[11px]">
                        <span className="text-[#475569] dark:text-zinc-400">
                          {cl.weeklyIncomeLabel}:
                        </span>
                        <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{formatMoney(signed.weeklyIncomeEur, currency)}
                        </strong>
                      </div>
                      <div className="flex justify-between font-mono text-[11px]">
                        <span className="text-[#475569] dark:text-zinc-400">
                          {cl.seasonBonusLabel}:
                        </span>
                        <strong className="text-[#0F172A] dark:text-white tabular-nums">
                          +{formatMoney(signed.seasonBonusEur, currency)}
                        </strong>
                      </div>
                      <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 pt-1 border-t border-slate-100 dark:border-zinc-800">
                        {cl.targetLabel}:{' '}
                        <strong className="text-[#0F172A] dark:text-zinc-200">
                          {localizeSponsorTargetLabel(signed, language)}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#475569] dark:text-zinc-400 py-1 leading-relaxed">
                      {localizeSponsorSlotDesc(slot, language)}
                    </p>
                  )}
                </div>

                {!signed &&
                  (unlocked ? (
                    <button
                      type="button"
                      onClick={() => setBrowsingSlot(slot)}
                      className="w-full min-h-[38px] py-2 border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 hover:bg-[#0F172A] hover:text-white dark:hover:bg-emerald-600 dark:hover:border-emerald-600 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{cl.browseOffersBtn}</span>
                    </button>
                  ) : (
                    <div className="w-full py-2 px-2.5 text-center text-[11px] font-mono font-bold text-[#64748B] dark:text-zinc-400 border border-dashed border-[#CBD5E1] dark:border-zinc-700">
                      {language === 'en'
                        ? `Unlock at Sponsorship HQ Tier ${reqTier}`
                        : `Buka di Sponsorship HQ Tier ${reqTier}`}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* Sponsor Offers Modal */}
      {browsingSlot && !sponsorContracts[browsingSlot] && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setBrowsingSlot(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={localizeSponsorSlotLabel(browsingSlot, language)}
            className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 w-full max-w-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                  {cl.sponsorModalSubtitle}
                </div>
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                  {localizeSponsorSlotLabel(browsingSlot, language)}
                </h3>
                {userClubRanking && (
                  <p className="text-xs font-mono text-[#475569] dark:text-zinc-400">
                    Rank #{userClubRanking.overallRank} • Tier {userClubRanking.tier} •{' '}
                    {userClubRanking.sponsorMultiplier.toFixed(2)}×
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBrowsingSlot(null)}
                aria-label={t.common.cancel}
                className="p-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(() => {
                const userInAfcElite = afcTournaments.some(
                  (tr) =>
                    (tr.id === 'ACLE' || tr.id === 'ACL2') &&
                    tr.groups.some((g) => g.clubIds.includes(userClub.id))
                );
                const isIntlEligible =
                  userClub.reputation >= 76 ||
                  (userClubRanking ? userClubRanking.overallRank <= 30 : false) ||
                  userInAfcElite ||
                  trophyCount >= 3;
                return generateSponsorOffersForSlot(
                  userClub,
                  browsingSlot,
                  trophyCount,
                  season,
                  seasonNumber,
                  clubRankMult,
                  leagues.find((l) => l.id === userClub.leagueId)?.name,
                  leagues.find((l) => l.id === userCountry.tier1LeagueId)?.name,
                  isIntlEligible
                );
              })().map((offer) => (
                <div
                  key={offer.id}
                  className={`border p-4 flex flex-col justify-between gap-4 ${
                    offer.scope === 'INTERNATIONAL'
                      ? 'border-sky-400 dark:border-sky-600 bg-sky-50/40 dark:bg-sky-950/20'
                      : 'border-[#E2E8F0] dark:border-zinc-800'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <span className="font-bold text-sm text-[#0F172A] dark:text-white block truncate">
                          {offer.brandName}
                        </span>
                        {offer.scope && (
                          <span
                            className={`inline-block text-[10px] font-mono font-black uppercase px-1.5 py-0.5 ${
                              offer.scope === 'INTERNATIONAL'
                                ? 'bg-sky-600 text-white'
                                : offer.scope === 'REGIONAL'
                                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {offer.scope === 'INTERNATIONAL'
                              ? cl.scopeIntl
                              : offer.scope === 'REGIONAL'
                              ? isUefa
                                ? cl.scopeRegionalUefa
                                : cl.scopeRegionalAfc
                              : cl.scopeNational.replace('{code}', userCountry.fifaCode)}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-200 font-bold shrink-0">
                        {offer.durationSeasons} {cl.seasonsUnit}
                      </span>
                    </div>
                    <div className="text-xs font-mono space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#475569] dark:text-zinc-400">
                          {cl.weeklyIncomeLabel}:
                        </span>
                        <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{formatMoney(offer.weeklyIncomeEur, currency)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#475569] dark:text-zinc-400">
                          {cl.seasonBonusLabel}:
                        </span>
                        <strong className="text-[#0F172A] dark:text-white tabular-nums">
                          +{formatMoney(offer.seasonBonusEur, currency)}
                        </strong>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 pt-2 border-t border-slate-100 dark:border-zinc-800">
                      {cl.targetLabel}:{' '}
                      <strong className="text-[#0F172A] dark:text-zinc-100">
                        {localizeSponsorTargetLabel(offer, language)}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSignSponsor(offer);
                      setBrowsingSlot(null);
                    }}
                    className="w-full min-h-[38px] py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                  >
                    {cl.signSponsorBtn.replace('{years}', String(offer.durationSeasons))}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Finance Ledger History with Income / Expense Filter */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {cl.ledgerTitle} ({cl.ledgerTransactions.replace('{count}', String(filteredLedger.length))})
            </span>
            <div className="inline-flex border border-[#CBD5E1] dark:border-zinc-700">
              {(
                [
                  ['ALL', cl.ledgerAll],
                  ['IN', cl.ledgerIncome],
                  ['OUT', cl.ledgerExpense],
                ] as const
              ).map(([fk, lbl], idx) => (
                <button
                  key={fk}
                  type="button"
                  onClick={() => setLedgerFilter(fk)}
                  className={`px-2 py-0.5 text-[11px] font-mono font-bold cursor-pointer ${
                    idx > 0 ? 'border-l border-[#CBD5E1] dark:border-zinc-700' : ''
                  } ${
                    ledgerFilter === fk
                      ? 'bg-[#0F172A] text-white dark:bg-emerald-600'
                      : 'text-[#475569] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-4 text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
              {cl.ledgerInLabel}: +{formatMoney(ledgerTotals.income, currency)}
            </span>
            <span className="text-red-700 dark:text-red-400 font-bold">
              {cl.ledgerOutLabel}: -{formatMoney(ledgerTotals.expense, currency)}
            </span>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#475569] dark:text-zinc-400">
            {cl.ledgerEmpty}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/70 max-h-[340px] overflow-y-auto">
            {filteredLedger.map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/30"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400 w-16 shrink-0 tabular-nums">
                    {t.nav.matchdayShortPrefix}
                    {entry.matchday}
                  </span>
                  <span className="truncate text-[#0F172A] dark:text-zinc-100">
                    {localizeFinanceLedgerLabel(entry.label, language)}
                  </span>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    entry.amountEur >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {entry.amountEur >= 0 ? '+' : ''}
                  {formatMoney(entry.amountEur, currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

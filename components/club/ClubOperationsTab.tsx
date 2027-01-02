'use client';

import {
  ArrowUpCircle,
  Building2,
  Dumbbell,
  GraduationCap,
  ShoppingBag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import {
  getClubCommercialLevel,
  getCommercialRevenueMultiplier,
} from '@/lib/engine/europeanEconomyEngine';
import {
  computeNextStadiumCapacity,
  getFacilityUpgradeCost,
  MAX_ACADEMY_SIZE,
  MAX_FACILITY_LEVEL,
  MAX_STADIUM_CAPACITY,
  type FacilityKey,
  type TrainingFocus,
  type YouthProspect,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { Club, CurrencyCode, LanguageCode } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface ClubOperationsTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  userClub: Club;
  trainingFocus: TrainingFocus;
  youthProspects: YouthProspect[];
  expectedFans: number;
  weeklyMerchandise: number;
  onSetTrainingFocus: (focus: TrainingFocus) => void;
  onUpgradeFacility: (key: FacilityKey) => void;
  onPromoteYouth: (prospectId: string) => void;
  onReleaseYouth: (prospectId: string) => void;
}

export function ClubOperationsTab({
  language,
  currency,
  season,
  userClub,
  trainingFocus,
  youthProspects,
  expectedFans,
  weeklyMerchandise,
  onSetTrainingFocus,
  onUpgradeFacility,
  onPromoteYouth,
  onReleaseYouth,
}: ClubOperationsTabProps) {
  const t = getT(language);
  const cl = t.club;
  const sq = t.squad;
  const locale = language === 'en' ? 'en-US' : 'id-ID';

  const trainingOptions: { id: TrainingFocus; title: string; desc: string }[] = [
    { id: 'BALANCED', title: cl.trainingBalanced, desc: cl.trainingBalancedDesc },
    { id: 'PHYSICAL', title: cl.trainingPhysical, desc: cl.trainingPhysicalDesc },
    { id: 'ATTACK', title: cl.trainingAttack, desc: cl.trainingAttackDesc },
    { id: 'DEFENSE', title: cl.trainingDefense, desc: cl.trainingDefenseDesc },
    { id: 'TACTICS', title: cl.trainingTactics, desc: cl.trainingTacticsDesc },
  ];

  const commercialLv = getClubCommercialLevel(userClub);
  const stadiumCap = userClub.stadiumCapacity ?? 15000;

  const facilityCards: {
    key: FacilityKey;
    title: string;
    icon: typeof Building2;
    level: number;
    benefit: string;
    nextPreview?: string;
  }[] = [
    {
      key: 'stadium',
      title: cl.facStadium,
      icon: Building2,
      level: userClub.facilities.stadium,
      benefit: cl.facStadiumBenefit
        .replace('{cap}', stadiumCap.toLocaleString(locale))
        .replace('{max}', MAX_STADIUM_CAPACITY.toLocaleString(locale))
        .replace('{fans}', expectedFans.toLocaleString(locale)),
      nextPreview:
        userClub.facilities.stadium < MAX_FACILITY_LEVEL
          ? cl.facStadiumNext
              .replace('{next}', String(userClub.facilities.stadium + 1))
              .replace(
                '{cap}',
                computeNextStadiumCapacity(stadiumCap, userClub.facilities.stadium).toLocaleString(
                  locale
                )
              )
          : undefined,
    },
    {
      key: 'training',
      title: cl.facTraining,
      icon: Dumbbell,
      level: userClub.facilities.training,
      benefit: cl.facTrainingBenefit
        .replace('{rec}', String(15 + Math.round(userClub.facilities.training * 1.15)))
        .replace('{dev}', String(4 + userClub.facilities.training)),
      nextPreview:
        userClub.facilities.training < MAX_FACILITY_LEVEL
          ? cl.facTrainingNext
              .replace('{next}', String(userClub.facilities.training + 1))
              .replace('{rec}', String(15 + Math.round((userClub.facilities.training + 1) * 1.15)))
          : undefined,
    },
    {
      key: 'academy',
      title: cl.facAcademy,
      icon: GraduationCap,
      level: userClub.facilities.academy,
      benefit: cl.facAcademyBenefit
        .replace('{min}', String(Math.round(58 + (userClub.facilities.academy - 1) * 1.05)))
        .replace('{max}', String(Math.round(66 + (userClub.facilities.academy - 1) * 1.1)))
        .replace('{wk}', (0.5 + (userClub.facilities.academy - 1) * 0.45).toFixed(1)),
      nextPreview:
        userClub.facilities.academy < MAX_FACILITY_LEVEL
          ? cl.facAcademyNext.replace('{next}', String(userClub.facilities.academy + 1))
          : undefined,
    },
    {
      key: 'commercial',
      title: cl.facCommercial,
      icon: ShoppingBag,
      level: commercialLv,
      benefit: cl.facCommercialBenefit
        .replace('{mult}', getCommercialRevenueMultiplier(commercialLv).toFixed(2))
        .replace('{rev}', formatMoney(weeklyMerchandise, currency, true)),
      nextPreview:
        commercialLv < MAX_FACILITY_LEVEL
          ? cl.facCommercialNext
              .replace('{next}', String(commercialLv + 1))
              .replace('{mult}', getCommercialRevenueMultiplier(commercialLv + 1).toFixed(2))
          : undefined,
    },
  ];

  const usedUpgrades = (['stadium', 'training', 'academy', 'commercial'] as FacilityKey[]).filter(
    (k) => userClub.facilityUpgradedSeason?.[k] === season
  ).length;

  const sortedProspects = [...youthProspects].sort(
    (a, b) => b.potential - a.potential || b.overall - a.overall
  );

  return (
    <div className="space-y-5">
      {/* Weekly Training Focus */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
          {cl.trainingTitle} ({cl.facTraining} Lv.{userClub.facilities.training})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {trainingOptions.map((opt) => {
            const active = trainingFocus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSetTrainingFocus(opt.id)}
                className={`text-left p-3.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                    : 'border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                }`}
              >
                <div className="text-xs font-bold">{opt.title}</div>
                <p
                  className={`text-[11px] mt-1.5 leading-snug ${
                    active ? 'text-slate-200 dark:text-emerald-50' : 'text-[#475569] dark:text-zinc-400'
                  }`}
                >
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Club Facilities */}
      <section className="space-y-3">
        <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {cl.facilitiesTitle}
            </span>
            <span className="text-[#475569] dark:text-zinc-400 ml-2">{cl.facilitiesLimitHint}</span>
          </div>
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {cl.facilitiesUsedSeason.replace('{used}', String(usedUpgrades))}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {facilityCards.map((fc) => {
            const Icon = fc.icon;
            const cost = getFacilityUpgradeCost(fc.key, fc.level);
            const upgradedThisSeason = userClub.facilityUpgradedSeason?.[fc.key] === season;
            const canAfford = cost !== null && userClub.budget >= cost && !upgradedThisSeason;
            const pct = Math.min(100, Math.round((fc.level / MAX_FACILITY_LEVEL) * 100));

            return (
              <div
                key={fc.key}
                className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A] dark:text-white">
                      <Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{fc.title}</span>
                    </div>
                    <span className="font-mono font-black text-xs px-2 py-0.5 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-100 tabular-nums shrink-0">
                      Lv.{fc.level}/{MAX_FACILITY_LEVEL}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div
                      className="h-2 w-full bg-slate-200 dark:bg-zinc-800 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={fc.level}
                      aria-valuemin={1}
                      aria-valuemax={MAX_FACILITY_LEVEL}
                      aria-label={fc.title}
                    >
                      <div
                        className="h-full bg-[#059669] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                      <span>Lv.1</span>
                      <span>{pct}%</span>
                      <span>Lv.{MAX_FACILITY_LEVEL}</span>
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
                    {fc.benefit}
                  </p>
                  {fc.nextPreview && (
                    <p className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {fc.nextPreview}
                    </p>
                  )}
                </div>

                {cost !== null ? (
                  upgradedThisSeason ? (
                    <div className="text-center py-2 px-2 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
                      {cl.upgradedThisSeason}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpgradeFacility(fc.key)}
                      disabled={!canAfford}
                      className="w-full min-h-[38px] py-2 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>
                        {cl.upgradeToBtn
                          .replace('{next}', String(fc.level + 1))
                          .replace('{cost}', formatMoney(cost, currency))}
                      </span>
                    </button>
                  )
                ) : (
                  <div className="text-center py-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20">
                    {cl.maxLevelBadge}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Youth Academy (with Country Flags on every prospect!) */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {cl.academyTitle} ({youthProspects.length} / {MAX_ACADEMY_SIZE})
          </h2>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            {cl.academyIntakeHint}
          </span>
        </div>

        {sortedProspects.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <GraduationCap className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700" />
            <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
              {cl.academyEmptyTitle}
            </div>
            <p className="text-xs text-[#475569] dark:text-zinc-400">{cl.academyEmptySub}</p>
          </div>
        ) : (
          <>
            {/* Mobile Academy List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800/80">
              {sortedProspects.map((y) => (
                <div key={y.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-10 h-10 bg-[#0F172A] dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-mono font-black leading-none tabular-nums">
                        {y.overall}
                      </span>
                      <span className="text-[9px] font-mono uppercase text-zinc-300 mt-0.5">
                        {y.position}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag code={y.nationality} size="xs" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          {y.name}
                        </span>
                        {y.age >= 21 && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shrink-0">
                            {cl.autoPromoteShort}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                        <span>
                          {y.age}
                          {cl.yrShort}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          POT {y.potential}
                        </span>
                        <span>
                          {sq.adpShort} {y.adaptability}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPromoteYouth(y.id)}
                      className="min-h-[36px] px-2.5 py-1.5 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{cl.promoteBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReleaseYouth(y.id)}
                      title={cl.releaseTooltip}
                      aria-label={cl.releaseTooltip}
                      className="min-h-[36px] p-2 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Academy Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                    <th className="py-2.5 pl-4 pr-1.5 text-left">{sq.player}</th>
                    <th className="py-2.5 px-1.5 text-left">{sq.pos}</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.age}</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.ovr}</th>
                    <th className="py-2.5 px-1.5 text-right">POT</th>
                    <th className="py-2.5 px-1.5 text-right">{sq.adpShort}</th>
                    <th className="py-2.5 pl-1.5 pr-4 text-right">{t.transfers.colAction}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedProspects.map((y) => (
                    <tr
                      key={y.id}
                      className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-1.5">
                        <div className="flex items-center gap-2">
                          <CountryFlag code={y.nationality} size="sm" />
                          <span className="font-bold text-[#0F172A] dark:text-white">{y.name}</span>
                          {y.age >= 21 && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                              {cl.autoPromoteBadge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 font-mono font-bold text-[#0F172A] dark:text-zinc-100">
                        {y.position}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                        {y.age} {cl.yrShort}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                        {y.overall}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {y.potential}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                        {y.adaptability}
                      </td>
                      <td className="py-2.5 pl-1.5 pr-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPromoteYouth(y.id)}
                            className="px-2.5 py-1 bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>{cl.promoteBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onReleaseYouth(y.id)}
                            title={cl.releaseTooltip}
                            className="px-2.5 py-1 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{cl.releaseBtn}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

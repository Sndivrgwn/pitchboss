'use client';

import { useState } from 'react';
import {
  Building2,
  CalendarClock,
  Dumbbell,
  GraduationCap,
  Hammer,
  HeartHandshake,
  ShoppingBag,
} from 'lucide-react';
import { CampusIsometricView } from '@/components/club/CampusIsometricView';
import { StadiumIsometricView } from '@/components/club/StadiumIsometricView';
import {
  getClubFanSummary,
  getUnlockedSponsorSlotCount,
  MAX_PARALLEL_CONSTRUCTION_PROJECTS,
} from '@/lib/engine/managementEngine';
import type {
  CampusBuildingId,
  CampusId,
  Club,
  ConstructionProject,
  CurrencyCode,
  LanguageCode,
  StadiumSectorId,
} from '@/lib/types/game';

interface ClubStadiumUpgradesTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  currentMatchday: number;
  totalMatchdays: number;
  userClub: Club;
  constructionProjects: ConstructionProject[];
  onUpgradeStadiumSector: (sectorId: StadiumSectorId) => void;
  onUpgradeCampusBuilding: (buildingId: CampusBuildingId) => void;
  onUpgradePitch: () => void;
}

export function ClubStadiumUpgradesTab({
  language,
  currency,
  season,
  currentMatchday,
  totalMatchdays,
  userClub,
  constructionProjects,
  onUpgradeStadiumSector,
  onUpgradeCampusBuilding,
  onUpgradePitch,
}: ClubStadiumUpgradesTabProps) {
  const isEn = language === 'en';
  const locale = isEn ? 'en-US' : 'id-ID';
  const fanSummary = getClubFanSummary(userClub);
  const unlockedSponsors = getUnlockedSponsorSlotCount(userClub);
  const [activeCampus, setActiveCampus] = useState<'STADIUM' | CampusId>('STADIUM');

  const campusTabs: { id: 'STADIUM' | CampusId; label: string; sub: string; icon: typeof Building2 }[] = [
    {
      id: 'STADIUM',
      label: isEn ? 'Stadium Complex' : 'Kompleks Stadion',
      sub: isEn ? '8 Stands + Pitch' : '8 Tribun + Rumput',
      icon: Building2,
    },
    {
      id: 'TRAINING',
      label: isEn ? 'Training Complex' : 'Kompleks Latihan',
      sub: isEn ? 'OVR • Gym • Rehab • Tactics' : 'OVR • Gym • Medis • Taktik',
      icon: Dumbbell,
    },
    {
      id: 'ACADEMY',
      label: isEn ? 'Youth Academy' : 'Kampus Akademi',
      sub: isEn ? 'Intake • Scouting • U-21' : 'Intake • Bakat • U-21',
      icon: GraduationCap,
    },
    {
      id: 'COMMERCIAL',
      label: isEn ? 'Commercial District' : 'Distrik Komersial',
      sub: isEn
        ? `${unlockedSponsors}/12 Sponsors • Store`
        : `${unlockedSponsors}/12 Sponsor • Toko`,
      icon: ShoppingBag,
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Supporters & Fan Atmosphere ("12th Man") */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {isEn ? 'Supporters & Fan Atmosphere' : 'Suporter & Atmosfer Fans'}
            </h2>
          </div>
          <span
            className={`px-2 py-0.5 text-[11px] font-mono font-bold uppercase border ${
              fanSummary.moodTier === 'ECSTATIC' || fanSummary.moodTier === 'HAPPY'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : fanSummary.moodTier === 'CONTENT'
                ? 'bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-300 border-[#CBD5E1] dark:border-zinc-700'
                : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
            }`}
          >
            {isEn ? fanSummary.moodLabelEn : fanSummary.moodLabelId} ({fanSummary.fanHappiness}%)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
          <div className="bg-slate-50 dark:bg-zinc-900/50 border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
            <div className="text-[10px] uppercase text-[#64748B] dark:text-zinc-400">
              {isEn ? 'Loyal Fanbase' : 'Basis Suporter'}
            </div>
            <div className="font-black text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
              {fanSummary.fanbase.toLocaleString(locale)}
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-zinc-900/50 border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
            <div className="text-[10px] uppercase text-[#64748B] dark:text-zinc-400">
              {isEn ? 'Attendance Boost' : 'Efek Okupansi'}
            </div>
            <div className="font-black text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
              {fanSummary.attendanceMult.toFixed(2)}×
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-zinc-900/50 border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
            <div className="text-[10px] uppercase text-[#64748B] dark:text-zinc-400">
              {isEn ? 'Merch Multiplier' : 'Efek Merchandise'}
            </div>
            <div className="font-black text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
              {fanSummary.merchMult.toFixed(2)}×
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-zinc-900/50 border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
            <div className="text-[10px] uppercase text-[#64748B] dark:text-zinc-400">
              {isEn ? '12th-Man Home Edge' : 'Efek Pemain Ke-12'}
            </div>
            <div
              className={`font-black text-sm mt-0.5 tabular-nums ${
                fanSummary.homeAdvBonus >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {fanSummary.homeAdvBonus >= 0
                ? `+${fanSummary.homeAdvBonus.toFixed(2)}`
                : fanSummary.homeAdvBonus.toFixed(2)}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Active Calendar Construction Queue */}
      {constructionProjects.length > 0 && (
        <section className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs font-mono">
            <span className="font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Hammer className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {isEn ? 'Active Construction Projects' : 'Proyek Konstruksi Berjalan'} (
              {constructionProjects.length}/{MAX_PARALLEL_CONSTRUCTION_PROJECTS})
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {constructionProjects.map((pr) => {
              const progressPct = Math.max(
                6,
                Math.round(((pr.totalWeeks - pr.remainingWeeks) / Math.max(1, pr.totalWeeks)) * 100)
              );
              return (
                <div
                  key={pr.id}
                  className="bg-white dark:bg-[#13161B] border border-amber-200 dark:border-amber-800/80 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-white">
                    <span>{pr.label}</span>
                    <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                      {pr.remainingWeeks}/{pr.totalWeeks} {isEn ? 'wks' : 'pekan'}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-amber-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                    <span>
                      {isEn ? 'Started:' : 'Mulai:'} {pr.startedDateLabel}
                    </span>
                    <span className="flex items-center gap-1 text-amber-800 dark:text-amber-300 font-semibold">
                      <CalendarClock className="w-3 h-3" />
                      {pr.estimatedCompletionLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. 4-Campus 2.5D Switcher */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {campusTabs.map((ct) => {
          const Icon = ct.icon;
          const active = activeCampus === ct.id;
          return (
            <button
              key={ct.id}
              type="button"
              onClick={() => setActiveCampus(ct.id)}
              className={`p-3 text-left border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                  : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/70'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400 dark:text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                <span className="truncate">{ct.label}</span>
              </div>
              <div
                className={`text-[10px] font-mono mt-1 truncate ${
                  active ? 'text-slate-300 dark:text-emerald-50' : 'text-[#64748B] dark:text-zinc-400'
                }`}
              >
                {ct.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* 4. Full-Size Interactive 2.5D Map for the Selected Campus */}
      {activeCampus === 'STADIUM' ? (
        <StadiumIsometricView
          club={userClub}
          language={language}
          currency={currency}
          season={season}
          currentMatchday={currentMatchday}
          totalMatchdays={totalMatchdays}
          constructionProjects={constructionProjects}
          onUpgradeSector={onUpgradeStadiumSector}
          onUpgradePitch={onUpgradePitch}
        />
      ) : (
        <CampusIsometricView
          campus={activeCampus}
          club={userClub}
          language={language}
          currency={currency}
          season={season}
          currentMatchday={currentMatchday}
          totalMatchdays={totalMatchdays}
          constructionProjects={constructionProjects}
          onUpgradeBuilding={onUpgradeCampusBuilding}
        />
      )}
    </div>
  );
}

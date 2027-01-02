'use client';

import { useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Dumbbell,
  GraduationCap,
  Hammer,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  CAMPUS_BUILDING_META,
  CAMPUS_BUILDINGS_BY_CAMPUS,
  computeEquivalentCampusLevel,
  ensureClubCampusBuildings,
  estimateConstructionDates,
  getCampusBuildingUpgradeCost,
  getCampusBuildingUpgradeWeeks,
  MAX_CAMPUS_BUILDING_TIER,
  MAX_PARALLEL_CONSTRUCTION_PROJECTS,
} from '@/lib/engine/managementEngine';
import type {
  CampusBuildingId,
  CampusId,
  Club,
  ConstructionProject,
  CurrencyCode,
  LanguageCode,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface CampusIsometricViewProps {
  campus: CampusId;
  club: Club;
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  currentMatchday: number;
  totalMatchdays: number;
  constructionProjects: ConstructionProject[];
  onUpgradeBuilding: (buildingId: CampusBuildingId) => void;
}

const CAMPUS_IMAGE_STAGES: Record<CampusId, readonly [string, string, string]> = {
  TRAINING: [
    '/images/campuses/training-complex-s1.webp',
    '/images/campuses/training-complex-s2.webp',
    '/images/campuses/training-complex.webp',
  ],
  ACADEMY: [
    '/images/campuses/youth-academy-s1.webp',
    '/images/campuses/youth-academy-s2.webp',
    '/images/campuses/youth-academy.webp',
  ],
  COMMERCIAL: [
    '/images/campuses/commercial-district-s1.webp',
    '/images/campuses/commercial-district-s2.webp',
    '/images/campuses/commercial-district.webp',
  ],
};

function getCampusVisualStage(eqLv: number): 1 | 2 | 3 {
  if (eqLv >= 15) return 3;
  if (eqLv >= 9) return 2;
  return 1;
}

/**
 * Exact percentage coordinates (left%, top%) aligned to each iconic landmark
 * in the 3:2 isometric architectural dioramas.
 */
const BUILDING_HOTSPOTS: Record<CampusBuildingId, { leftPct: number; topPct: number }> = {
  // Training Complex
  TR_GYM: { leftPct: 30, topPct: 36 },
  TR_MEDICAL: { leftPct: 64, topPct: 28 },
  TR_ANALYTICS: { leftPct: 40, topPct: 66 },
  TR_PITCHES: { leftPct: 68, topPct: 58 },
  // Youth Academy Campus
  AC_DORMITORY: { leftPct: 34, topPct: 34 },
  AC_SCOUTING: { leftPct: 65, topPct: 30 },
  AC_COACHING: { leftPct: 35, topPct: 62 },
  AC_PITCHES: { leftPct: 66, topPct: 62 },
  // Commercial & Media District
  CM_SPONSOR_HQ: { leftPct: 34, topPct: 30 },
  CM_MEDIA: { leftPct: 67, topPct: 32 },
  CM_MEGASTORE: { leftPct: 34, topPct: 62 },
  CM_MUSEUM: { leftPct: 66, topPct: 62 },
};

export function CampusIsometricView({
  campus,
  club,
  language,
  currency,
  season,
  currentMatchday,
  totalMatchdays,
  constructionProjects,
  onUpgradeBuilding,
}: CampusIsometricViewProps) {
  const isEn = language === 'en';
  const buildingIds = CAMPUS_BUILDINGS_BY_CAMPUS[campus];
  const [selectedId, setSelectedId] = useState<CampusBuildingId>(buildingIds[0]);

  useEffect(() => {
    setSelectedId(CAMPUS_BUILDINGS_BY_CAMPUS[campus][0]);
  }, [campus]);

  const buildings = ensureClubCampusBuildings(club);
  const eqLv = computeEquivalentCampusLevel(buildings, campus);
  const visualStage = getCampusVisualStage(eqLv);
  const activeImageSrc = CAMPUS_IMAGE_STAGES[campus][visualStage - 1];
  const stageLabel =
    visualStage === 3
      ? isEn
        ? 'Stage 3/3 • World-Class'
        : 'Tahap 3/3 • Kelas Dunia'
      : visualStage === 2
      ? isEn
        ? 'Stage 2/3 • Modern (Lv.15 → World-Class)'
        : 'Tahap 2/3 • Modern (Lv.15 → Kelas Dunia)'
      : isEn
      ? 'Stage 1/3 • Starter (Lv.9 → Modern)'
      : 'Tahap 1/3 • Awal (Lv.9 → Modern)';
  const projectByBuilding = new Map<CampusBuildingId, ConstructionProject>();
  for (const pr of constructionProjects) {
    if (pr.targetType === 'CAMPUS_BUILDING' && pr.buildingId && pr.remainingWeeks > 0) {
      projectByBuilding.set(pr.buildingId, pr);
    }
  }

  const selMeta = CAMPUS_BUILDING_META[selectedId];
  const selTier = buildings[selectedId] ?? 1;
  const selProject = projectByBuilding.get(selectedId);
  const selCost = getCampusBuildingUpgradeCost(selectedId, selTier);
  const selWeeks = getCampusBuildingUpgradeWeeks(selectedId, selTier);
  const selDates = estimateConstructionDates(
    season,
    currentMatchday,
    selWeeks,
    totalMatchdays,
    language
  );
  const atProjectLimit = constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS;
  const canUpgrade =
    selCost !== null && !selProject && !atProjectLimit && club.budget >= selCost;

  const primary = club.primaryColor || '#059669';

  const campusHeader =
    campus === 'TRAINING'
      ? {
          icon: Dumbbell,
          title: isEn ? 'Training Complex — 2.5D Campus' : 'Kompleks Latihan — Peta 2.5D',
          sub: isEn
            ? 'Click any iconic building to accelerate OVR growth, stamina recovery, injury rehab, or unlock Position Retraining.'
            : 'Klik bangunan ikonik mana pun untuk percepat pertumbuhan OVR, pemulihan stamina, rehab cedera, atau buka Latihan Posisi.',
        }
      : campus === 'ACADEMY'
      ? {
          icon: GraduationCap,
          title: isEn ? 'Youth Academy Campus — 2.5D Map' : 'Kampus Akademi Muda — Peta 2.5D',
          sub: isEn
            ? 'Click any academy wing to boost graduate OVR, Wonderkid scouting odds, annual intake count, or U-21 growth.'
            : 'Klik gedung akademi untuk naikkan OVR awal prospek, peluang Wonderkid, kuota intake tahunan, atau pelatih U-21.',
        }
      : {
          icon: ShoppingBag,
          title: isEn ? 'Commercial & Media District — 2.5D Map' : 'Distrik Komersial & Media — Peta 2.5D',
          sub: isEn
            ? 'Upgrade Sponsorship HQ to unlock up to 12/12 sponsor slots, plus boost merchandise, fanbase growth, and fan mood.'
            : 'Upgrade Kantor Pusat Sponsor untuk membuka hingga 12/12 slot sponsor, serta dongkrak merchandise & fanbase.',
        };

  const HeaderIcon = campusHeader.icon;

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <HeaderIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {campusHeader.title}
            </h2>
          </div>
          <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">{campusHeader.sub}</p>
        </div>

        <span className="px-2.5 py-1 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-100 text-[11px] font-mono font-bold tabular-nums flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          {isEn ? 'Campus Rating' : 'Level Kampus'}: Lv.{eqLv}/20
        </span>
      </div>

      {/* Main 2.5D Illustrated Diorama + Building Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-2">
          <div className="relative w-full aspect-[3/2] border border-[#E2E8F0] dark:border-zinc-800 bg-[#CBD5E1] dark:bg-[#0B0E12] overflow-hidden select-none">
            <img
              src={activeImageSrc}
              alt={`${campusHeader.title} (${stageLabel})`}
              className="w-full h-full object-cover dark:brightness-90 dark:contrast-105 transition-opacity"
              draggable={false}
            />

            {/* Visual Evolution Stage Indicator */}
            <div className="absolute left-2.5 top-2.5 z-10 px-2 py-0.5 bg-[#0F172A]/85 text-white text-[10px] font-mono font-bold uppercase tracking-wider border border-white/20 pointer-events-none">
              {stageLabel}
            </div>

            {/* Subtle club-color top accent line */}
            <div
              className="absolute inset-x-0 top-0 h-1 opacity-85 pointer-events-none"
              style={{ backgroundColor: primary }}
            />

            {/* 4 Interactive Landmark Hotspots */}
            {buildingIds.map((bid) => {
              const meta = CAMPUS_BUILDING_META[bid];
              const tier = buildings[bid] ?? 1;
              const proj = projectByBuilding.get(bid);
              const isSel = selectedId === bid;
              const pos = BUILDING_HOTSPOTS[bid];

              return (
                <button
                  key={bid}
                  type="button"
                  onClick={() => setSelectedId(bid)}
                  style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer focus:outline-none z-10"
                  aria-label={`${isEn ? meta.labelEn : meta.labelId} Tier ${tier}`}
                >
                  {/* Selection / Active Pulse Ring */}
                  <span
                    className={`absolute inset-0 -m-3 rounded-full transition-all pointer-events-none ${
                      isSel
                        ? 'border-2 border-emerald-400 bg-emerald-500/20 scale-110 shadow-[0_0_18px_rgba(16,185,129,0.55)]'
                        : proj
                        ? 'border-2 border-amber-400 bg-amber-500/20 animate-pulse'
                        : 'border border-white/60 bg-slate-900/15 group-hover:scale-110 group-hover:border-emerald-300'
                    }`}
                  />

                  {/* Crisp Broadcast Marker Pill */}
                  <span
                    className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-wider shadow-lg border transition-transform group-hover:scale-105 ${
                      proj
                        ? 'bg-amber-500 text-slate-950 border-amber-200'
                        : isSel
                        ? 'bg-[#059669] text-white border-emerald-200'
                        : 'bg-[#0F172A]/90 text-white border-white/30 group-hover:bg-[#0F172A]'
                    }`}
                  >
                    {proj ? (
                      <>
                        <Hammer className="w-3 h-3 shrink-0" />
                        <span>
                          {meta.shortCode} • {proj.remainingWeeks}w
                        </span>
                      </>
                    ) : (
                      <>
                        <span
                          className="w-2 h-2 rounded-full shrink-0 border border-white/70"
                          style={{ backgroundColor: isSel ? '#A7F3D0' : primary }}
                        />
                        <span>
                          {meta.shortCode} T{tier}
                        </span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick 4-Building Selector Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {buildingIds.map((bid) => {
              const meta = CAMPUS_BUILDING_META[bid];
              const tier = buildings[bid] ?? 1;
              const isBusy = projectByBuilding.has(bid);
              const isSel = selectedId === bid;
              return (
                <button
                  key={bid}
                  type="button"
                  onClick={() => setSelectedId(bid)}
                  className={`px-2 py-1.5 text-[10px] font-mono font-bold uppercase border transition-colors cursor-pointer truncate ${
                    isSel
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                      : isBusy
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-200 border-[#CBD5E1] dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {meta.shortCode} {isBusy ? '🚧' : `T${tier}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Building Inspector & Upgrade Action */}
        <div className="lg:col-span-5 border border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold">
                {campus === 'TRAINING'
                  ? isEn
                    ? 'Training Complex'
                    : 'Kompleks Latihan'
                  : campus === 'ACADEMY'
                  ? isEn
                    ? 'Youth Academy'
                    : 'Akademi Muda'
                  : isEn
                  ? 'Commercial District'
                  : 'Distrik Komersial'}
              </div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mt-0.5">
                {isEn ? selMeta.labelEn : selMeta.labelId}
              </h3>
            </div>
            <span className="font-mono font-black text-xs px-2 py-0.5 bg-[#0F172A] text-white dark:bg-zinc-800 tabular-nums shrink-0">
              Tier {selTier}/{MAX_CAMPUS_BUILDING_TIER}
            </span>
          </div>

          <p className="text-xs text-[#475569] dark:text-zinc-400 leading-relaxed">
            {isEn ? selMeta.descEn : selMeta.descId}
          </p>

          {/* Current vs Next Tier Effects */}
          <div className="space-y-2 text-xs">
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                {isEn ? `Current Effect (Tier ${selTier})` : `Efek Saat Ini (Tier ${selTier})`}
              </div>
              <div className="font-mono font-bold text-xs mt-0.5 text-[#0F172A] dark:text-white">
                {isEn ? selMeta.effectSummaryEn(selTier) : selMeta.effectSummaryId(selTier)}
              </div>
            </div>

            {selTier < MAX_CAMPUS_BUILDING_TIER && (
              <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-2.5">
                <div className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {isEn ? `Next Unlock (Tier ${selTier + 1})` : `Efek Tier ${selTier + 1}`}
                </div>
                <div className="font-mono font-bold text-xs mt-0.5 text-emerald-900 dark:text-emerald-200">
                  {isEn ? selMeta.effectSummaryEn(selTier + 1) : selMeta.effectSummaryId(selTier + 1)}
                </div>
              </div>
            )}
          </div>

          {/* Construction Status OR Upgrade CTA */}
          {selProject ? (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Hammer className="w-3.5 h-3.5" />
                  {isEn ? 'Under Construction' : 'Sedang Dibangun'}
                </span>
                <span className="tabular-nums">
                  {selProject.remainingWeeks}/{selProject.totalWeeks}{' '}
                  {isEn ? 'wks' : 'pekan'}
                </span>
              </div>
              <div className="h-2 w-full bg-amber-200 dark:bg-amber-900/60 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{
                    width: `${Math.max(
                      6,
                      Math.round(
                        ((selProject.totalWeeks - selProject.remainingWeeks) /
                          Math.max(1, selProject.totalWeeks)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  {isEn ? 'Est. completion:' : 'Estimasi selesai:'}{' '}
                  <strong>{selProject.estimatedCompletionLabel}</strong>
                </span>
              </div>
            </div>
          ) : selCost !== null ? (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#475569] dark:text-zinc-400">
                  {isEn ? 'Construction Time' : 'Durasi Konstruksi'}
                </span>
                <span className="font-bold text-[#0F172A] dark:text-white tabular-nums">
                  {selWeeks} {isEn ? 'weeks' : 'pekan'} (~{selDates.estimatedCompletionLabel})
                </span>
              </div>
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#475569] dark:text-zinc-400">
                  {isEn ? 'Project Cost' : 'Biaya Proyek'}
                </span>
                <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
                  {formatMoney(selCost, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Cash After Project' : 'Sisa Kas Setelah Proyek'}
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    club.budget - selCost >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {formatMoney(club.budget - selCost, currency)}
                </span>
              </div>
              <button
                type="button"
                disabled={!canUpgrade}
                onClick={() => onUpgradeBuilding(selectedId)}
                className="w-full py-2.5 px-3 text-xs font-mono font-bold uppercase tracking-wider bg-[#059669] hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-zinc-800 disabled:text-slate-400 dark:disabled:text-zinc-500 text-white transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <Hammer className="w-3.5 h-3.5" />
                {atProjectLimit
                  ? isEn
                    ? `Max ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} Active Projects`
                    : `Maks ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} Proyek Aktif`
                  : club.budget < selCost
                  ? isEn
                    ? 'Insufficient Budget'
                    : 'Kas Tidak Cukup'
                  : isEn
                  ? `Start Construction → Tier ${selTier + 1}`
                  : `Mulai Pembangunan → Tier ${selTier + 1}`}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'Maximum Tier reached for this facility.'
                  : 'Gedung ini sudah mencapai Tier maksimal.'}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

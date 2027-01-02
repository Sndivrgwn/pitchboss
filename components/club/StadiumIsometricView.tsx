'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Flame,
  Hammer,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ALL_STADIUM_SECTOR_IDS,
  computeStadiumMetrics,
  ensureClubPitchQuality,
  estimateConstructionDates,
  getNextPitchUpgradeSpec,
  getPitchQualityMeta,
  getSectorCapacity,
  getStadiumSectorUpgradeCost,
  getStadiumSectorUpgradeWeeks,
  MAX_PARALLEL_CONSTRUCTION_PROJECTS,
  MAX_PITCH_QUALITY_TIER,
  MAX_STADIUM_SECTOR_TIER,
  STADIUM_SECTOR_META,
} from '@/lib/engine/managementEngine';
import type {
  Club,
  ConstructionProject,
  CurrencyCode,
  LanguageCode,
  StadiumSectorId,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface StadiumIsometricViewProps {
  club: Club;
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  currentMatchday: number;
  totalMatchdays: number;
  constructionProjects: ConstructionProject[];
  onUpgradeSector: (sectorId: StadiumSectorId) => void;
  onUpgradePitch: () => void;
}

type Vec3 = [number, number, number];
type Vec2 = [number, number];

/**
 * Projects logical 3D stadium coordinates (u, v, z) into crisp 2.5D semi-isometric SVG coordinates.
 */
function iso(u: number, v: number, z = 0): Vec2 {
  const cx = 320;
  const cy = 236;
  const scaleX = 148;
  const scaleY = 74;
  const x = cx + (u - v) * scaleX;
  const y = cy + (u + v) * scaleY - z;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function pts(coords: Vec2[]): string {
  return coords.map(([x, y]) => `${x},${y}`).join(' ');
}

function isoPts(coords3: Vec3[]): string {
  return pts(coords3.map(([u, v, z]) => iso(u, v, z)));
}

/**
 * Sloped terraced stand specification:
 * - inA, inB: inner pitch-facing edge (low wall facing the grass)
 * - outA, outB: outer back edge (tall rear wall)
 */
interface TerracedStandSpec {
  inA: [number, number];
  inB: [number, number];
  outA: [number, number];
  outB: [number, number];
}

const STAND_SPECS: Record<StadiumSectorId, TerracedStandSpec> = {
  // 4 Main Stands — inner edge hugs pitch [-0.62..0.62] x [-0.48..0.48], outer edge rises outward
  NORTH: { inA: [-0.6, -0.52], inB: [0.6, -0.52], outA: [-0.62, -0.94], outB: [0.62, -0.94] },
  SOUTH: { inA: [-0.6, 0.52], inB: [0.6, 0.52], outA: [-0.62, 0.94], outB: [0.62, 0.94] },
  WEST: { inA: [-0.64, -0.48], inB: [-0.64, 0.48], outA: [-1.0, -0.5], outB: [-1.0, 0.5] },
  EAST: { inA: [0.64, -0.48], inB: [0.64, 0.48], outA: [1.0, -0.5], outB: [1.0, 0.5] },
  // 4 Beveled Corners — angled to seamlessly join adjacent main stands into a bowl
  NW: { inA: [-0.64, -0.48], inB: [-0.6, -0.52], outA: [-0.98, -0.52], outB: [-0.64, -0.92] },
  NE: { inA: [0.6, -0.52], inB: [0.64, -0.48], outA: [0.64, -0.92], outB: [0.98, -0.52] },
  SW: { inA: [-0.64, 0.48], inB: [-0.6, 0.52], outA: [-0.98, 0.52], outB: [-0.64, 0.92] },
  SE: { inA: [0.6, 0.52], inB: [0.64, 0.48], outA: [0.64, 0.92], outB: [0.98, 0.52] },
};

// Back-to-front painter's draw order
const BACK_SECTORS: StadiumSectorId[] = ['NW', 'NORTH', 'NE'];
const FRONT_SECTORS: StadiumSectorId[] = ['WEST', 'EAST', 'SW', 'SOUTH', 'SE'];

export function StadiumIsometricView({
  club,
  language,
  currency,
  season,
  currentMatchday,
  totalMatchdays,
  constructionProjects,
  onUpgradeSector,
  onUpgradePitch,
}: StadiumIsometricViewProps) {
  const isEn = language === 'en';
  const locale = isEn ? 'en-US' : 'id-ID';
  const [selectedTarget, setSelectedTarget] = useState<StadiumSectorId | 'PITCH'>('WEST');
  const selectedSector: StadiumSectorId = selectedTarget === 'PITCH' ? 'WEST' : selectedTarget;

  const metrics = computeStadiumMetrics(club, constructionProjects);
  const pitchTier = ensureClubPitchQuality(club);
  const pitchMeta = getPitchQualityMeta(pitchTier);
  const nextPitchSpec = getNextPitchUpgradeSpec(pitchTier);
  const pitchProject = constructionProjects.find(
    (p) => p.targetType === 'PITCH' && p.remainingWeeks > 0
  );
  const projectBySector = new Map<StadiumSectorId, ConstructionProject>();
  for (const pr of constructionProjects) {
    if (pr.targetType === 'STADIUM_SECTOR' && pr.sectorId && pr.remainingWeeks > 0) {
      projectBySector.set(pr.sectorId, pr);
    }
  }

  const selMeta = STADIUM_SECTOR_META[selectedSector];
  const selTier = metrics.sectors[selectedSector];
  const selProject = projectBySector.get(selectedSector);
  const selCurrentCap = getSectorCapacity(selectedSector, selTier);
  const selNextCap =
    selTier < MAX_STADIUM_SECTOR_TIER ? getSectorCapacity(selectedSector, selTier + 1) : selCurrentCap;
  const selCost = getStadiumSectorUpgradeCost(selectedSector, selTier);
  const selWeeks = getStadiumSectorUpgradeWeeks(selectedSector, selTier);
  const selDates = estimateConstructionDates(
    season,
    currentMatchday,
    selWeeks,
    totalMatchdays,
    language
  );
  const pitchDates = nextPitchSpec
    ? estimateConstructionDates(
        season,
        currentMatchday,
        nextPitchSpec.upgradeWeeks,
        totalMatchdays,
        language
      )
    : null;
  const atProjectLimit = constructionProjects.length >= MAX_PARALLEL_CONSTRUCTION_PROJECTS;
  const canUpgradeSelected =
    selCost !== null && !selProject && !atProjectLimit && club.budget >= selCost;
  const canUpgradePitch =
    nextPitchSpec !== null &&
    !pitchProject &&
    !atProjectLimit &&
    club.budget >= nextPitchSpec.upgradeCostEur;

  const primary = club.primaryColor || '#059669';
  const secondary = club.secondaryColor || '#F8FAFC';

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
      {/* Header & Live Stadium Metrics */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
              {club.stadiumName || (isEn ? 'Home Stadium' : 'Stadion Kandang')} —{' '}
              {isEn ? '8-Sector Architectural View' : 'Arsitektur 8 Sektor'}
            </h2>
          </div>
          <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
            {isEn
              ? 'Click any stand or corner to inspect capacity, VIP/atmosphere bonuses, and start renovation. Renovated sectors close temporarily.'
              : 'Klik tribun atau korner mana pun untuk melihat kapasitas, bonus VIP/atmosfer, dan memulai renovasi. Sektor yang direnovasi ditutup sementara.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-100 font-bold tabular-nums flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {metrics.activeCapacity.toLocaleString(locale)}
            {metrics.closedCapacity > 0 && (
              <span className="text-amber-600 dark:text-amber-400">
                / {metrics.totalCapacity.toLocaleString(locale)}
              </span>
            )}
          </span>
          {metrics.hasEnclosedBowl && (
            <span className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {isEn ? 'Enclosed Bowl' : 'Stadion Tertutup'}
            </span>
          )}
          <span className="px-2 py-1 bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-300 font-semibold tabular-nums flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-500" />
            +{metrics.atmosphereBonus.toFixed(2)} {isEn ? 'Atm' : 'Atm'}
          </span>
          {metrics.vipTicketBoost > 0 && (
            <span className="px-2 py-1 bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-300 font-semibold tabular-nums">
              VIP +{Math.round(metrics.vipTicketBoost * 100)}%
            </span>
          )}
        </div>
      </div>

      {/* Closed Capacity Warning Banner */}
      {metrics.closedCapacity > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            {isEn
              ? `${metrics.closedCapacity.toLocaleString(locale)} seats are temporarily closed due to ongoing stadium renovation.`
              : `${metrics.closedCapacity.toLocaleString(locale)} kursi ditutup sementara karena renovasi tribun sedang berlangsung.`}
          </span>
        </div>
      )}

      {/* Main Layout: 2.5D Interactive Terraced Stadium SVG + Sector Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Semi-Isometric 2.5D Terraced Stadium SVG */}
        <div className="lg:col-span-7 bg-slate-100/80 dark:bg-[#0B0E12] border border-[#E2E8F0] dark:border-zinc-800 p-2 relative overflow-hidden">
          <svg
            viewBox="0 0 640 430"
            className="w-full h-auto select-none"
            role="img"
            aria-label={isEn ? 'Interactive 2.5D Stadium Map' : 'Peta Stadion 2.5D Interaktif'}
          >
            <defs>
              <pattern
                id="construction-stripes"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="10" height="10" fill="#F59E0B" />
                <rect width="5" height="10" fill="#1E293B" />
              </pattern>
              <linearGradient id="pitch-grass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#15803D" />
                <stop offset="50%" stopColor="#16A34A" />
                <stop offset="100%" stopColor="#14532D" />
              </linearGradient>
              <linearGradient id="roof-canopy" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.72" />
              </linearGradient>
            </defs>

            {/* Outer Stadium Concrete Apron */}
            <polygon
              points={isoPts([
                [-1.06, -1.0, -5],
                [1.06, -1.0, -5],
                [1.06, 1.0, -5],
                [-1.06, 1.0, -5],
              ])}
              className="fill-slate-300/80 dark:fill-zinc-900"
              stroke="#64748B"
              strokeOpacity="0.3"
              strokeWidth="1"
            />

            {/* Back Stands & Corners (drawn behind pitch) */}
            {BACK_SECTORS.map((id) => (
              <TerracedIsoSector
                key={id}
                id={id}
                tier={metrics.sectors[id]}
                selected={selectedTarget === id}
                underConstruction={projectBySector.has(id)}
                primaryColor={primary}
                secondaryColor={secondary}
                onSelect={() => setSelectedTarget(id)}
              />
            ))}

            {/* 2.5D Clickable Football Pitch in the Center (5 Visual Tiers!) */}
            <g
              onClick={() => setSelectedTarget('PITCH')}
              className="cursor-pointer transition-opacity hover:opacity-95"
              role="button"
              tabIndex={0}
              aria-label={`Pitch Tier ${pitchTier}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedTarget('PITCH');
                }
              }}
            >
              {/* Pitch surround track / LED perimeter on Tier 5 */}
              <polygon
                points={isoPts([
                  [-0.63, -0.51, 0],
                  [0.63, -0.51, 0],
                  [0.63, 0.51, 0],
                  [-0.63, 0.51, 0],
                ])}
                fill={pitchTier >= 5 ? '#064E3B' : '#14532D'}
                stroke={
                  selectedTarget === 'PITCH'
                    ? '#10B981'
                    : pitchProject
                    ? '#F59E0B'
                    : pitchTier >= 5
                    ? '#38BDF8'
                    : 'none'
                }
                strokeWidth={selectedTarget === 'PITCH' ? 2.6 : pitchTier >= 5 ? 1.8 : 0}
              />
              {/* Main turf (richer green as Pitch Tier rises) */}
              <polygon
                points={isoPts([
                  [-0.57, -0.44, 1],
                  [0.57, -0.44, 1],
                  [0.57, 0.44, 1],
                  [-0.57, 0.44, 1],
                ])}
                fill={
                  pitchProject
                    ? 'url(#construction-stripes)'
                    : pitchTier === 1
                    ? '#4D7C0F'
                    : pitchTier === 2
                    ? '#15803D'
                    : 'url(#pitch-grass)'
                }
                stroke="#DCFCE7"
                strokeWidth={pitchTier >= 3 ? '1.5' : '1.1'}
              />
              {/* Tier 1 worn patches near goals */}
              {!pitchProject && pitchTier === 1 && (
                <>
                  <ellipse cx={iso(-0.46, 0, 1)[0]} cy={iso(-0.46, 0, 1)[1]} rx="10" ry="5" fill="#78716C" fillOpacity="0.35" />
                  <ellipse cx={iso(0.46, 0, 1)[0]} cy={iso(0.46, 0, 1)[1]} rx="10" ry="5" fill="#78716C" fillOpacity="0.35" />
                </>
              )}
              {/* Tier 2+: Mowed vertical grass stripes */}
              {!pitchProject &&
                pitchTier >= 2 &&
                [-0.47, -0.27, -0.07, 0.13, 0.33].map((u) => (
                  <polygon
                    key={u}
                    points={isoPts([
                      [u, -0.435, 1],
                      [u + 0.1, -0.435, 1],
                      [u + 0.1, 0.435, 1],
                      [u, 0.435, 1],
                    ])}
                    fill="#4ADE80"
                    fillOpacity={pitchTier >= 3 ? '0.2' : '0.12'}
                  />
                ))}
              {/* Tier 4+: Checkerboard horizontal cross-mowing (Pro Hybrid Grass) */}
              {!pitchProject &&
                pitchTier >= 4 &&
                [-0.33, -0.11, 0.11, 0.33].map((v) => (
                  <polygon
                    key={v}
                    points={isoPts([
                      [-0.56, v - 0.055, 1],
                      [0.56, v - 0.055, 1],
                      [0.56, v + 0.055, 1],
                      [-0.56, v + 0.055, 1],
                    ])}
                    fill="#86EFAC"
                    fillOpacity="0.12"
                  />
                ))}
              {/* Halfway line */}
              <line
                x1={iso(0, -0.44, 1)[0]}
                y1={iso(0, -0.44, 1)[1]}
                x2={iso(0, 0.44, 1)[0]}
                y2={iso(0, 0.44, 1)[1]}
                stroke="#DCFCE7"
                strokeWidth="1.2"
              />
              {/* Center circle */}
              <ellipse
                cx={iso(0, 0, 1)[0]}
                cy={iso(0, 0, 1)[1]}
                rx="22"
                ry="11"
                fill="none"
                stroke="#DCFCE7"
                strokeWidth="1.2"
              />
              <circle cx={iso(0, 0, 1)[0]} cy={iso(0, 0, 1)[1]} r="1.8" fill="#DCFCE7" />
              {/* Left & Right Penalty Boxes */}
              <polygon
                points={isoPts([
                  [-0.57, -0.22, 1],
                  [-0.39, -0.22, 1],
                  [-0.39, 0.22, 1],
                  [-0.57, 0.22, 1],
                ])}
                fill="none"
                stroke="#DCFCE7"
                strokeWidth="1.1"
              />
              <polygon
                points={isoPts([
                  [0.39, -0.22, 1],
                  [0.57, -0.22, 1],
                  [0.57, 0.22, 1],
                  [0.39, 0.22, 1],
                ])}
                fill="none"
                stroke="#DCFCE7"
                strokeWidth="1.1"
              />
              {/* Miniature 3D Goals */}
              <polyline
                points={isoPts([
                  [-0.57, -0.09, 1],
                  [-0.57, -0.09, 8],
                  [-0.57, 0.09, 8],
                  [-0.57, 0.09, 1],
                ])}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.6"
              />
              <polyline
                points={isoPts([
                  [0.57, -0.09, 1],
                  [0.57, -0.09, 8],
                  [0.57, 0.09, 8],
                  [0.57, 0.09, 1],
                ])}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.6"
              />
              {/* Pitch Badge */}
              <g transform={`translate(${iso(0, 0, 1)[0]}, ${iso(0, 0, 1)[1] + 2})`}>
                <rect
                  x="-26"
                  y="-7"
                  width="52"
                  height="13"
                  rx="2"
                  fill={selectedTarget === 'PITCH' ? '#059669' : pitchProject ? '#D97706' : '#0F172A'}
                  fillOpacity="0.86"
                />
                <text
                  x="0"
                  y="2.5"
                  textAnchor="middle"
                  fontSize="8"
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill="#FFFFFF"
                >
                  {pitchProject ? 'PITCH 🚧' : `PITCH T${pitchTier}`}
                </text>
              </g>
            </g>

            {/* Side & Front Stands & Corners (drawn in front of pitch) */}
            {FRONT_SECTORS.map((id) => (
              <TerracedIsoSector
                key={id}
                id={id}
                tier={metrics.sectors[id]}
                selected={selectedTarget === id}
                underConstruction={projectBySector.has(id)}
                primaryColor={primary}
                secondaryColor={secondary}
                onSelect={() => setSelectedTarget(id)}
              />
            ))}
          </svg>

          {/* Quick Sector + Pitch Selector Pills */}
          <div className="grid grid-cols-3 sm:grid-cols-9 gap-1 mt-2">
            <button
              type="button"
              onClick={() => setSelectedTarget('PITCH')}
              className={`px-1.5 py-1 text-[10px] font-mono font-bold uppercase border transition-colors cursor-pointer ${
                selectedTarget === 'PITCH'
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : pitchProject
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'
              }`}
            >
              PITCH {pitchProject ? '🚧' : `T${pitchTier}`}
            </button>
            {ALL_STADIUM_SECTOR_IDS.map((id) => {
              const tier = metrics.sectors[id];
              const isBusy = projectBySector.has(id);
              const isSel = selectedTarget === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedTarget(id)}
                  className={`px-1.5 py-1 text-[10px] font-mono font-bold uppercase border transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                      : isBusy
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-200 border-[#CBD5E1] dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {id} {isBusy ? '🚧' : `T${tier}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Pitch OR Sector Inspector & Upgrade Action */}
        {selectedTarget === 'PITCH' ? (
          <div className="lg:col-span-5 border border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold">
                  {isEn ? 'Pitch Surface Quality' : 'Kualitas Lapangan & Rumput'}
                </div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mt-0.5">
                  {isEn ? pitchMeta.labelEn : pitchMeta.labelId}
                </h3>
              </div>
              <span className="font-mono font-black text-xs px-2 py-0.5 bg-[#059669] text-white tabular-nums">
                Tier {pitchTier}/{MAX_PITCH_QUALITY_TIER}
              </span>
            </div>

            <p className="text-xs text-[#475569] dark:text-zinc-400 leading-relaxed">
              {isEn ? pitchMeta.descEn : pitchMeta.descId}
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Home Injury Reduction' : 'Pengurangan Cedera'}
                </div>
                <div className="font-mono font-black text-sm mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-400">
                  -{Math.round((1 - pitchMeta.injuryRiskMult) * 100)}%
                </div>
              </div>
              <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
                <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                  {isEn ? 'Home Pitch Edge' : 'Bonus Kualitas Laga'}
                </div>
                <div className="font-mono font-black text-sm mt-0.5 tabular-nums text-[#0F172A] dark:text-white">
                  +{pitchMeta.homePitchBonus.toFixed(2)}
                </div>
              </div>
            </div>

            {pitchProject ? (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
                  <span className="flex items-center gap-1.5">
                    <Hammer className="w-3.5 h-3.5" />
                    {isEn ? 'Relaying Pitch...' : 'Renovasi Rumput...'}
                  </span>
                  <span className="tabular-nums">
                    {pitchProject.remainingWeeks}/{pitchProject.totalWeeks}{' '}
                    {isEn ? 'wks' : 'pekan'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Est. completion:' : 'Estimasi selesai:'}{' '}
                    <strong>{pitchProject.estimatedCompletionLabel}</strong>
                  </span>
                </div>
              </div>
            ) : nextPitchSpec && pitchDates ? (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {isEn ? 'Next:' : 'Berikutnya:'}{' '}
                  {isEn ? nextPitchSpec.labelEn : nextPitchSpec.labelId}
                </div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#475569] dark:text-zinc-400">
                    {isEn ? 'Installation Time' : 'Durasi Pengerjaan'}
                  </span>
                  <span className="font-bold text-[#0F172A] dark:text-white tabular-nums">
                    {nextPitchSpec.upgradeWeeks} {isEn ? 'weeks' : 'pekan'} (~
                    {pitchDates.estimatedCompletionLabel})
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#475569] dark:text-zinc-400">
                    {isEn ? 'Upgrade Cost' : 'Biaya Upgrade'}
                  </span>
                  <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
                    {formatMoney(nextPitchSpec.upgradeCostEur, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#64748B] dark:text-zinc-400">
                    {isEn ? 'Cash After Project' : 'Sisa Kas Setelah Proyek'}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      club.budget - nextPitchSpec.upgradeCostEur >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatMoney(club.budget - nextPitchSpec.upgradeCostEur, currency)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!canUpgradePitch}
                  onClick={onUpgradePitch}
                  className="w-full py-2.5 px-3 text-xs font-mono font-bold uppercase tracking-wider bg-[#059669] hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-zinc-800 disabled:text-slate-400 dark:disabled:text-zinc-500 text-white transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  <Hammer className="w-3.5 h-3.5" />
                  {atProjectLimit
                    ? isEn
                      ? `Max ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} Active Projects`
                      : `Maks ${MAX_PARALLEL_CONSTRUCTION_PROJECTS} Proyek Aktif`
                    : club.budget < nextPitchSpec.upgradeCostEur
                    ? isEn
                      ? 'Insufficient Budget'
                      : 'Kas Tidak Cukup'
                    : isEn
                    ? `Upgrade Pitch → Tier ${nextPitchSpec.tier}`
                    : `Upgrade Lapangan → Tier ${nextPitchSpec.tier}`}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isEn
                    ? 'World-class Elite Hybrid Pitch installed.'
                    : 'Lapangan sudah mencapai standar Elite Hybrid terbaik.'}
                </span>
              </div>
            )}
          </div>
        ) : (
        <div className="lg:col-span-5 border border-[#E2E8F0] dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold">
                {selMeta.kind === 'CORNER'
                  ? isEn
                    ? 'Corner Sector'
                    : 'Sektor Korner'
                  : isEn
                  ? 'Main Stand'
                  : 'Tribun Utama'}
              </div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mt-0.5">
                {isEn ? selMeta.labelEn : selMeta.labelId}
              </h3>
            </div>
            <span className="font-mono font-black text-xs px-2 py-0.5 bg-[#0F172A] text-white dark:bg-zinc-800 tabular-nums">
              Tier {selTier}/{MAX_STADIUM_SECTOR_TIER}
            </span>
          </div>

          <p className="text-xs text-[#475569] dark:text-zinc-400 leading-relaxed">
            {isEn ? selMeta.descEn : selMeta.descId}
          </p>

          {/* Capacity & Tier Progress */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                {isEn ? 'Active Seats' : 'Kursi Aktif'}
              </div>
              <div className="font-mono font-black text-sm mt-0.5 tabular-nums text-[#0F172A] dark:text-white">
                {selProject ? (
                  <span className="text-amber-600 dark:text-amber-400">
                    0 ({isEn ? 'Closed' : 'Ditutup'})
                  </span>
                ) : (
                  selCurrentCap.toLocaleString(locale)
                )}
              </div>
            </div>
            <div className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-2.5">
              <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400">
                {isEn ? 'Next Tier Seats' : 'Kursi Tier Berikut'}
              </div>
              <div className="font-mono font-black text-sm mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-400">
                {selTier < MAX_STADIUM_SECTOR_TIER
                  ? `${selNextCap.toLocaleString(locale)} (+${(selNextCap - selCurrentCap).toLocaleString(locale)})`
                  : isEn
                  ? 'MAX'
                  : 'MAKSIMAL'}
              </div>
            </div>
          </div>

          {/* Construction Status OR Upgrade CTA */}
          {selProject ? (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
                <span className="flex items-center gap-1.5">
                  <Hammer className="w-3.5 h-3.5" />
                  {isEn ? 'Under Renovation' : 'Sedang Direnovasi'}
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
                  {isEn ? 'Renovation Cost' : 'Biaya Renovasi'}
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
              {selCurrentCap > 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-snug">
                  {isEn
                    ? `Note: ${selCurrentCap.toLocaleString(locale)} seats will be closed during construction.`
                    : `Catatan: ${selCurrentCap.toLocaleString(locale)} kursi akan ditutup sementara selama konstruksi.`}
                </p>
              )}
              <button
                type="button"
                disabled={!canUpgradeSelected}
                onClick={() => onUpgradeSector(selectedSector)}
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
                  ? `Start Upgrade → Tier ${selTier + 1}`
                  : `Mulai Renovasi → Tier ${selTier + 1}`}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'Maximum Tier reached for this sector.'
                  : 'Sektor ini sudah mencapai Tier maksimal.'}
              </span>
            </div>
          )}
        </div>
        )}
      </div>
    </section>
  );
}

interface TerracedIsoSectorProps {
  id: StadiumSectorId;
  tier: number;
  selected: boolean;
  underConstruction: boolean;
  primaryColor: string;
  secondaryColor: string;
  onSelect: () => void;
}

/**
 * Renders a realistic sloped terraced 2.5D stadium stand or corner:
 * - Low pitchside hoarding wall facing the grass
 * - Sloped seating bowl rising outward with club-colored seat rows & secondary accent stripes
 * - Radial concrete stair aisles (vomitories)
 * - Tier 3+: Architectural cantilevered roof canopy with steel trusses
 * - Tier 4+: Mid-tier glowing LED fascia band (Double-Tier look)
 * - Tier 5: VIP Skybox glass windows along upper concourse
 */
function TerracedIsoSector({
  id,
  tier,
  selected,
  underConstruction,
  primaryColor,
  secondaryColor,
  onSelect,
}: TerracedIsoSectorProps) {
  const spec = STAND_SPECS[id];
  const isCorner = STADIUM_SECTOR_META[id].kind === 'CORNER';
  const strokeColor = selected ? '#10B981' : underConstruction ? '#F59E0B' : '#1E293B';
  const strokeW = selected ? 2.4 : 0.9;

  // Inner (pitchside) & Outer (rear) elevations
  const zLow = tier === 0 ? 2 : 5;
  const zHigh = tier === 0 ? 3 : 14 + tier * 8.5;

  const inA0: Vec3 = [spec.inA[0], spec.inA[1], 0];
  const inB0: Vec3 = [spec.inB[0], spec.inB[1], 0];
  const outA0: Vec3 = [spec.outA[0], spec.outA[1], 0];
  const outB0: Vec3 = [spec.outB[0], spec.outB[1], 0];

  const inATop: Vec3 = [spec.inA[0], spec.inA[1], zLow];
  const inBTop: Vec3 = [spec.inB[0], spec.inB[1], zLow];
  const outATop: Vec3 = [spec.outA[0], spec.outA[1], zHigh];
  const outBTop: Vec3 = [spec.outB[0], spec.outB[1], zHigh];

  // Center point for sector label pill
  const midIn = lerp3(inATop, inBTop, 0.5);
  const midOut = lerp3(outATop, outBTop, 0.5);
  const labelPt = iso(...lerp3(midIn, midOut, 0.56));
  const floodPt = iso(
    (spec.outA[0] + spec.outB[0]) / 2,
    (spec.outA[1] + spec.outB[1]) / 2,
    zHigh
  );

  // Number of terraced seat rows increases with tier
  const seatRows = tier === 0 ? 0 : isCorner ? 3 + tier : 4 + tier * 2;
  const aisleCount = isCorner ? 1 : 4;

  // Roof canopy (Tier 3+) overhangs the rear 52% of the stand so club seats remain clearly visible!
  const roofFrontA = lerp3(inATop, outATop, 0.46);
  const roofFrontB = lerp3(inBTop, outBTop, 0.46);
  const roofH = 9;
  const rFA: Vec3 = [roofFrontA[0], roofFrontA[1], zHigh + roofH];
  const rFB: Vec3 = [roofFrontB[0], roofFrontB[1], zHigh + roofH];
  const rOA: Vec3 = [outATop[0], outATop[1], zHigh + roofH - 2];
  const rOB: Vec3 = [outBTop[0], outBTop[1], zHigh + roofH - 2];

  return (
    <g
      onClick={onSelect}
      className="cursor-pointer transition-opacity hover:opacity-95"
      role="button"
      tabIndex={0}
      aria-label={`${id} Tier ${tier}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      {/* Concrete exterior structural shell (rear & side walls) */}
      <polygon
        points={isoPts([outA0, outB0, outBTop, outATop])}
        fill={underConstruction ? '#92400E' : '#334155'}
        stroke={strokeColor}
        strokeWidth={strokeW}
      />
      <polygon
        points={isoPts([inA0, outA0, outATop, inATop])}
        fill={underConstruction ? '#B45309' : '#475569'}
        stroke={strokeColor}
        strokeWidth={strokeW}
      />
      <polygon
        points={isoPts([inB0, outB0, outBTop, inBTop])}
        fill={underConstruction ? '#78350F' : '#1E293B'}
        stroke={strokeColor}
        strokeWidth={strokeW}
      />
      {/* Low pitchside hoarding wall */}
      <polygon
        points={isoPts([inA0, inB0, inBTop, inATop])}
        fill={underConstruction ? '#D97706' : '#0F172A'}
        stroke={strokeColor}
        strokeWidth={0.7}
      />

      {/* Sloped Seating Bowl Surface */}
      <polygon
        points={isoPts([inATop, inBTop, outBTop, outATop])}
        fill={
          underConstruction
            ? 'url(#construction-stripes)'
            : tier === 0
            ? '#CBD5E1'
            : '#1E293B'
        }
        stroke={strokeColor}
        strokeWidth={strokeW}
      />

      {/* Club-Colored Terraced Seating Rows (when built & not under construction) */}
      {!underConstruction && tier >= 1 && (
        <g>
          {Array.from({ length: seatRows }).map((_, idx) => {
            const t0 = 0.06 + (idx / seatRows) * 0.88;
            const t1 = Math.min(0.95, t0 + (0.68 / seatRows));
            const pA0 = lerp3(inATop, outATop, t0);
            const pB0 = lerp3(inBTop, outBTop, t0);
            const pA1 = lerp3(inATop, outATop, t1);
            const pB1 = lerp3(inBTop, outBTop, t1);
            // Middle accent stripe & upper trim use club secondaryColor!
            const isAccentRow =
              (tier >= 2 && idx === Math.floor(seatRows * 0.5)) ||
              (tier >= 4 && idx === seatRows - 1);
            return (
              <polygon
                key={idx}
                points={isoPts([pA0, pB0, pB1, pA1])}
                fill={isAccentRow ? secondaryColor : primaryColor}
                fillOpacity={isAccentRow ? 0.92 : 0.86}
              />
            );
          })}

          {/* Concrete Stair Aisles (Vomitories) running up the terrace */}
          {Array.from({ length: aisleCount }).map((_, idx) => {
            const frac = (idx + 1) / (aisleCount + 1);
            const start = iso(...lerp3(inATop, inBTop, frac));
            const end = iso(...lerp3(outATop, outBTop, frac));
            return (
              <line
                key={idx}
                x1={start[0]}
                y1={start[1]}
                x2={end[0]}
                y2={end[1]}
                stroke="#CBD5E1"
                strokeOpacity="0.65"
                strokeWidth="1.3"
              />
            );
          })}

          {/* Tier 4+: Double-Tier Mid-Level LED Fascia Strip */}
          {tier >= 4 && (
            <line
              x1={iso(...lerp3(inATop, outATop, 0.52))[0]}
              y1={iso(...lerp3(inATop, outATop, 0.52))[1]}
              x2={iso(...lerp3(inBTop, outBTop, 0.52))[0]}
              y2={iso(...lerp3(inBTop, outBTop, 0.52))[1]}
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeOpacity="0.9"
            />
          )}

          {/* Tier 5: VIP Skybox Glass Windows along upper deck */}
          {tier >= 5 && (
            <polygon
              points={isoPts([
                lerp3(inATop, outATop, 0.78),
                lerp3(inBTop, outBTop, 0.78),
                lerp3(inBTop, outBTop, 0.9),
                lerp3(inATop, outATop, 0.9),
              ])}
              fill="#7DD3FC"
              fillOpacity="0.6"
              stroke="#0284C7"
              strokeWidth="0.6"
            />
          )}

          {/* Tier 3+: Cantilevered Roof Canopy + Steel Truss Ribs */}
          {tier >= 3 && (
            <g>
              {/* Rear support pillars */}
              <line
                x1={iso(...outATop)[0]}
                y1={iso(...outATop)[1]}
                x2={iso(...rOA)[0]}
                y2={iso(...rOA)[1]}
                stroke="#64748B"
                strokeWidth="1.5"
              />
              <line
                x1={iso(...outBTop)[0]}
                y1={iso(...outBTop)[1]}
                x2={iso(...rOB)[0]}
                y2={iso(...rOB)[1]}
                stroke="#64748B"
                strokeWidth="1.5"
              />
              <polygon
                points={isoPts([rFA, rFB, rOB, rOA])}
                fill="url(#roof-canopy)"
                stroke={selected ? '#10B981' : '#475569'}
                strokeWidth={selected ? 1.8 : 0.9}
              />
              {/* Steel truss ribs across roof */}
              {[0.25, 0.5, 0.75].map((f) => {
                const a = iso(...lerp3(rFA, rFB, f));
                const b = iso(...lerp3(rOA, rOB, f));
                return (
                  <line
                    key={f}
                    x1={a[0]}
                    y1={a[1]}
                    x2={b[0]}
                    y2={b[1]}
                    stroke="#475569"
                    strokeOpacity="0.45"
                    strokeWidth="0.9"
                  />
                );
              })}
            </g>
          )}
        </g>
      )}

      {/* Corner Floodlight Tower */}
      {isCorner && (
        <g>
          <line
            x1={floodPt[0]}
            y1={floodPt[1]}
            x2={floodPt[0]}
            y2={floodPt[1] - 26}
            stroke="#475569"
            strokeWidth="2.1"
          />
          <rect
            x={floodPt[0] - 6}
            y={floodPt[1] - 31}
            width="12"
            height="5"
            rx="1"
            fill="#FEF08A"
            stroke="#475569"
            strokeWidth="0.8"
          />
        </g>
      )}

      {/* Sector Badge Pill */}
      <g transform={`translate(${labelPt[0]}, ${labelPt[1] - (tier >= 3 ? 6 : 0)})`}>
        <rect
          x="-19"
          y="-8"
          width="38"
          height="14"
          rx="2"
          fill={selected ? '#059669' : underConstruction ? '#D97706' : '#0F172A'}
          fillOpacity="0.9"
        />
        <text
          x="0"
          y="2"
          textAnchor="middle"
          fontSize="8.5"
          fontFamily="monospace"
          fontWeight="bold"
          fill="#FFFFFF"
        >
          {underConstruction ? `${id} 🚧` : `${id} T${tier}`}
        </text>
      </g>
    </g>
  );
}

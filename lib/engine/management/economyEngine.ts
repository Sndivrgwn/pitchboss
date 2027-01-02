import { ECONOMY_BALANCE } from '@/lib/constants/economyBalance';
import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryEconomyIndex,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import {
  computeEuropeanTvAndMeritEur,
  getClubCommercialLevel,
  getCommercialRevenueMultiplier,
  getEuropeanWeeklyBroadcastEur,
  getGlobalFacilityUpgradeCost,
  getGlobalIdealTicketPrice,
  getGlobalSponsorBaseWeeklyEur,
} from '@/lib/engine/europeanEconomyEngine';
import {
  getSponsorPoolForCountry,
  INTERNATIONAL_MEGA_SPONSORS,
  REGIONAL_SPONSOR_POOLS,
  type SponsorBrandGroup,
} from '@/lib/constants/sponsors';
import { normalizeNationalityCode } from '@/lib/utils/flags';
import type {
  Club,
  ConstructionProject,
  DomesticCupFormat,
  MatchBonusConfig,
  Player,
  Position,
} from '@/lib/types/game';
import { getClubCampusEffects } from './campusEngine';
import { getClubFanSummary } from './fanEngine';
import { computeStadiumMetrics } from './stadiumEngine';
import type {
  FacilityKey,
  SponsorTierId,
} from './scoutingEngine';

export interface FinanceLedgerEntry {
  id: string;
  season: string;
  matchday: number;
  category:
    | 'TICKET'
    | 'SPONSOR'
    | 'MERCHANDISE'
    | 'MATCH_BONUS'
    | 'TRANSFER_IN'
    | 'TRANSFER_OUT'
    | 'WAGES'
    | 'LOAN_IN'
    | 'LOAN_REPAY'
    | 'FACILITY'
    | 'OPERATIONS'
    | 'TAX'
    | 'FINE'
    | 'PRIZE';
  label: string;
  amountEur: number; // positive = income, negative = expense
}

export interface BankLoan {
  id: string;
  principalEur: number;
  remainingEur: number;
  weeklyInstallmentEur: number;
  weeksLeft: number;
}

export interface SeasonHistoryEntry {
  season: string;
  leagueId: string;
  leagueName: string;
  tier: number;
  position: number;
  points: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  trophies: string[];
  outcome: 'JUARA' | 'PROMOSI' | 'BERTAHAN' | 'DEGRADASI';
  endingBudgetEur: number;
}

export const MIN_SQUAD_SIZE = 23;
export const AI_MIN_SQUAD_SIZE = 29;
export const AI_MAX_SQUAD_SIZE = 32;
export const AI_MIN_TRANSFERS_IN_PER_SEASON = 5;
export const MAX_ACADEMY_SIZE = 20;
export const ACADEMY_INTAKE_PER_SEASON = 4;
export const ACADEMY_AUTO_PROMOTE_AGE = 22;
export const ANNUAL_REGEN_TARGET_MAX = 1500;
export const GLOBAL_PLAYER_POPULATION_CAP = 60_000;
export const OVER_CAP_REGEN_SURPLUS_MAX = 150;
export const BASE_WAGE_MULTIPLIER = 1;
export const MAX_FACILITY_LEVEL = 20;
export const MAX_STADIUM_CAPACITY = 115_000;

/**
 * Smoothly scales any club's stadium capacity toward exact 115,000 at Level 20,
 * regardless of initial capacity.
 */
export function computeNextStadiumCapacity(currentCap: number, currentLevel: number): number {
  const nextLevel = currentLevel + 1;
  if (nextLevel >= MAX_FACILITY_LEVEL) return MAX_STADIUM_CAPACITY;
  const remainingSteps = Math.max(1, MAX_FACILITY_LEVEL - currentLevel);
  const gap = Math.max(0, MAX_STADIUM_CAPACITY - currentCap);
  const stepGain = gap / remainingSteps;
  return Math.min(
    MAX_STADIUM_CAPACITY,
    Math.round((currentCap + stepGain) / 500) * 500
  );
}

export interface ForeignQuotaRules {
  maxRegistered: number;
  maxMatchdaySquad: number;
  maxOnPitch: number;
}

export function getForeignQuotaRules(leagueId: string): ForeignQuotaRules {
  const country = getCountryByLeagueId(leagueId);
  const isTier1 = leagueId === country.tier1LeagueId;
  return isTier1 ? country.foreignRulesTier1 : country.foreignRulesTier2;
}

export function getForeignPlayerLimit(leagueId: string): number {
  return getForeignQuotaRules(leagueId).maxRegistered;
}

export function getAgeValueMultiplier(age: number): number {
  if (age <= 20) return 1.35;
  if (age <= 23) return 1.25;
  if (age <= 27) return 1.1;
  if (age <= 29) return 0.95;
  if (age <= 31) return 0.72;
  if (age <= 33) return 0.5;
  if (age <= 35) return 0.34;
  if (age <= 37) return 0.22;
  return 0.15;
}

export function getPositionValueMultiplier(pos: Position): number {
  if (pos === 'GK') return 0.78;
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 0.88;
  if (pos === 'CDM' || pos === 'CM') return 0.95;
  return 1.05;
}

/**
 * Universal global Market Value formula (exact inverse of Global OVR curve).
 * Scales smoothly from Liga 2 Indonesia (€25K) through J1/Saudi to Top 5 European Superstars (€150M+).
 */
export function computeGlobalMarketValue(
  overall: number,
  age: number,
  position: Position,
  potential = overall,
  avgRating = 0,
  goalsAndAssists = 0
): number {
  // Smooth three-segment curve:
  // - OVR <= 76: Liga 2 (€25K) up to Asian/regional stars (~€5.7M)
  // - OVR 77..90: +20% per OVR up to World-Class OVR 90 (~€73.2M base)
  // - OVR 91..99: +15% per OVR above OVR 90, hard-capped at €280M
  const base90 = 5_700_000 * Math.pow(1.2, 90 - 76);
  const basePeak =
    overall <= 76
      ? 25_000 * Math.pow(10, (overall - 51) / 10.6)
      : overall <= 90
      ? 5_700_000 * Math.pow(1.2, overall - 76)
      : base90 * Math.pow(1.15, overall - 90);

  const ageMult = getAgeValueMultiplier(age);
  const posMult = getPositionValueMultiplier(position);
  const potGap = Math.max(0, potential - overall);
  const potMult = age <= 23 ? 1 + Math.min(0.14, potGap * 0.015) : 1;

  // Performance momentum from recent season (ordinary rating keeps MV grounded)
  let formMult = 1.0;
  if (avgRating >= 7.7) formMult += 0.16;
  else if (avgRating >= 7.2) formMult += 0.08;
  else if (avgRating > 0 && avgRating < 6.4) formMult -= 0.12;
  if (goalsAndAssists >= 20) formMult += 0.12;
  else if (goalsAndAssists >= 10) formMult += 0.06;

  const raw = basePeak * ageMult * posMult * potMult * formMult;
  // Realistic hard cap (€280M max at OVR 99 peak)
  const capped = Math.min(280_000_000, raw);
  return Math.max(25_000, Math.round(capped / 5_000) * 5_000);
}

/**
 * Realistic OVR-scaled weekly wage curve (in EUR; 1 EUR = Rp 17,500):
 * - OVR 55 -> ~€400/wk (~Rp 7 Jt)
 * - OVR 60 -> ~€950/wk (~Rp 17 Jt)
 * - OVR 65 -> ~€2,600/wk (~Rp 45 Jt)
 * - OVR 70 -> ~€8,500/wk (~Rp 149 Jt)
 * - OVR 74 (Top Liga 1) -> ~€22,800/wk (~Rp 400 Jt)
 * - OVR 75 (Bintang Asia min) -> ~€29,000/wk (~Rp 507 Jt)
 * - OVR 80 (Top Eropa / Saudi) -> ~€85,000/wk (~Rp 1.49 M)
 * - OVR 85 (World Class) -> ~€210,000/wk (~Rp 3.68 M)
 * - OVR 90 (Superstar Elite) -> ~€480,000/wk (~Rp 8.4 M)
 * - OVR 92+ -> >= €600,000/wk (~Rp 10.5 M+)
 */
export function computeRealisticWeeklyWage(
  marketValueEur: number,
  overall?: number,
  variationSeed?: string
): number {
  let variance = 1.0;
  if (variationSeed) {
    let h = 2166136261;
    for (let i = 0; i < variationSeed.length; i++) {
      h ^= variationSeed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const u = (Math.abs(h) % 1000) / 1000;
    variance = 0.8 + u * 0.4; // 0.80x .. 1.20x per-player wage variety
  }

  if (typeof overall === 'number') {
    const anchors: [number, number][] = [
      [45, 150],
      [50, 220],
      [55, 450],
      [60, 1_000],
      [65, 2_600],
      [68, 4_800],
      [70, 8_500],
      [74, 22_000],
      [75, 28_000],
      [79, 62_000],
      [80, 82_000],
      [85, 200_000],
      [90, 420_000],
      [93, 580_000],
      [96, 760_000],
      [99, 1_000_000],
    ];
    let base = anchors[0][1];
    if (overall >= anchors[anchors.length - 1][0]) {
      base = anchors[anchors.length - 1][1];
    } else {
      for (let i = 0; i < anchors.length - 1; i++) {
        const [o1, w1] = anchors[i];
        const [o2, w2] = anchors[i + 1];
        if (overall >= o1 && overall <= o2) {
          const t = (overall - o1) / (o2 - o1);
          base = w1 + (w2 - w1) * t;
          break;
        }
      }
    }
    const scaledBase = Math.min(1_000_000, base * BASE_WAGE_MULTIPLIER * variance);
    const step = scaledBase >= 50_000 ? 1_000 : scaledBase >= 5_000 ? 250 : 50;
    return Math.max(150, Math.round(scaledBase / step) * step);
  }

  // Fallback when only marketValueEur is passed
  let w: number;
  if (marketValueEur <= 1_500_000) {
    w = marketValueEur / 160;
  } else if (marketValueEur <= 15_000_000) {
    w = 9_500 + ((marketValueEur - 1_500_000) / 13_500_000) * 75_500;
  } else {
    w = 85_000 + ((marketValueEur - 15_000_000) / 80_000_000) * 395_000;
  }
  return Math.max(150, Math.round((w * BASE_WAGE_MULTIPLIER) / 250) * 250);
}

export function isForeignPlayer(nationality: string, leagueId: string): boolean {
  const localFifa = normalizeNationalityCode(getCountryByLeagueId(leagueId).fifaCode);
  return normalizeNationalityCode(nationality) !== localFifa;
}

export function countForeignPlayers(
  players: Player[],
  clubId: string,
  leagueId = 'idn-liga-1'
): number {
  return players.filter((p) => p.clubId === clubId && isForeignPlayer(p.nationality, leagueId))
    .length;
}

export type TicketCompetitionType = 'LEAGUE' | 'CUP' | 'INTERNATIONAL' | 'FRIENDLY';

export interface TicketPrices {
  league: number;
  cup: number;
  international: number;
}

export function getDefaultTicketPrices(leagueId: string): TicketPrices {
  const country = getCountryByLeagueId(leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(leagueId);
  if (conf === 'UEFA') {
    const econ = getCountryEconomyIndex(country.code);
    const base =
      country.code === 'eng'
        ? ([52, 32, 24, 20, 16, 14][tier - 1] ?? 14)
        : Math.max(10, Math.round((12 + econ * 42) * (tier === 1 ? 1 : tier === 2 ? 0.62 : 0.42)));
    return {
      league: base,
      cup: Math.round(base * 1.08),
      international: Math.min(120, Math.round(base * 1.55)),
    };
  }
  const isTier1 = tier === 1;
  return {
    league: isTier1 ? 7.0 : 5.75,
    cup: isTier1 ? 8.0 : 6.5,
    international: isTier1 ? 14.0 : 10.0,
  };
}

export function getIdealTicketPrice(
  club: Club,
  competition: TicketCompetitionType = 'LEAGUE'
): number {
  return getGlobalIdealTicketPrice(club, competition);
}

export interface AttendanceEstimate {
  expectedFans: number;
  capacity: number;
  occupancyPct: number;
  ticketRevenueEur: number;
  formFactor: number;
  historyFactor: number;
  priceFactor: number;
  idealPriceEur: number;
}

/**
 * Computes realistic matchday attendance & ticket revenue driven by:
 * - Stadium capacity & facility level
 * - Competition type (League / Domestic Cup / International AFC / Friendly)
 * - Non-linear price elasticity (overpricing collapses attendance -> realistic sweet spot!)
 * - Recent 5-match form (W/D/L)
 * - Club reputation & trophy history
 */
export const DEFAULT_MATCH_BONUS_CONFIG: MatchBonusConfig = {
  ...ECONOMY_BALANCE.matchBonusPresets.NORMAL,
};

/**
 * Computes on-pitch match motivation weight (-0.45 .. +1.05) from custom Match Bonus settings.
 * Gives real Risk vs Reward: cheaping out saves cash but dampens edge; All-In boosts performance at high cash cost.
 */
export function computeMatchBonusMotivationWeight(config?: MatchBonusConfig): number {
  const cfg = config ?? DEFAULT_MATCH_BONUS_CONFIG;
  const effectiveScore =
    cfg.winBonusPct * 0.65 + cfg.drawBonusPct * 0.2 + cfg.cleanSheetBonusPct * 0.15;
  // Normal (14*0.65 + 5*0.2 + 3*0.15 = 10.55) -> 0.0
  // Low (5*0.65 = 3.25) -> -0.36
  // High (28*0.65 + 10*0.2 + 6*0.15 = 21.1) -> +0.85
  const delta = effectiveScore - 10.55;
  if (delta >= 0) {
    return Number(Math.min(1.05, delta * 0.08).toFixed(2));
  }
  return Number(Math.max(-0.45, delta * 0.05).toFixed(2));
}

export function estimateMatchAttendance(
  club: Club,
  ticketPriceEur: number,
  recentForm: ('W' | 'D' | 'L')[],
  trophyCount: number,
  competition: TicketCompetitionType = 'LEAGUE',
  activeProjects: ConstructionProject[] = []
): AttendanceEstimate {
  const stadiumMetrics = computeStadiumMetrics(club, activeProjects);
  const fanSummary = getClubFanSummary(club);
  // Active capacity strictly excludes any stadium sectors closed for ongoing construction!
  const capacity =
    activeProjects.length > 0 || club.stadiumSectors
      ? stadiumMetrics.activeCapacity
      : club.stadiumCapacity ?? 15000;
  const stadiumLv = club.stadiumSectors
    ? stadiumMetrics.effectiveStadiumLevel
    : club.facilities.stadium;

  // Base occupancy from reputation & stadium comfort (scales cleanly across Lv 1..20)
  let baseOcc = 0.36 + (club.reputation / 100) * 0.28 + stadiumLv * 0.008;
  if (competition === 'INTERNATIONAL') baseOcc *= 1.16;
  else if (competition === 'CUP') baseOcc *= 1.04;
  else if (competition === 'FRIENDLY') baseOcc *= 0.52;

  // Form factor (-12% to +16%)
  const formScore = recentForm.reduce((acc, r) => acc + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0);
  const formFactor = 1 + formScore * 0.032;

  // History/Trophy factor (+3.5% per trophy won, capped at +25%)
  const historyFactor = 1 + Math.min(0.25, trophyCount * 0.035);

  // True non-linear price elasticity (VIP West Stand boosts ideal ticket price!)
  const idealPrice = Number(
    (getIdealTicketPrice(club, competition) * (1 + stadiumMetrics.vipTicketBoost)).toFixed(2)
  );
  const priceRatio = Math.max(0.2, ticketPriceEur / Math.max(1, idealPrice));
  const priceFactor =
    priceRatio <= 1
      ? Math.min(1.25, 1 + (1 - priceRatio) * 0.45)
      : Math.exp(-1.55 * Math.pow(priceRatio - 1, 1.35));

  const occupancy = Math.max(
    0.02,
    Math.min(0.99, baseOcc * formFactor * historyFactor * priceFactor * fanSummary.attendanceMult)
  );
  const expectedFans = Math.round(capacity * occupancy);
  const ticketRevenueEur = Math.round(
    expectedFans * ticketPriceEur * ECONOMY_BALANCE.tickets.netGateRetention
  );

  return {
    expectedFans,
    capacity,
    occupancyPct: Math.round(occupancy * 100),
    ticketRevenueEur,
    formFactor: Number(formFactor.toFixed(2)),
    historyFactor: Number(historyFactor.toFixed(2)),
    priceFactor: Number(priceFactor.toFixed(2)),
    idealPriceEur: idealPrice,
  };
}

/**
 * Dynamic Weekly Wage Budget computed from Club Cash * Allocation % (spread across 52 weeks)
 * plus operating weekly revenue buffer so wageBudget scales smoothly with club wealth.
 */
export function computeDynamicWageBudget(
  cashEur: number,
  wageAllocationPct: number,
  estWeeklyIncomeEur = 0
): number {
  const pct = Math.max(10, Math.min(80, wageAllocationPct)) / 100;
  const fromCashWeekly = Math.max(0, cashEur) * pct / 52;
  const fromIncomeWeekly = Math.max(0, estWeeklyIncomeEur) * pct;
  const raw = Math.max(5_000, fromCashWeekly + fromIncomeWeekly);
  return Math.round(raw / 500) * 500;
}

export interface AutoRenewConfig {
  enabled: boolean;
  contractYears: number; // 1..5
  maxAge: number; // e.g. 33
  minOverall: number; // e.g. 55
  maxWageIncreasePct: number; // e.g. 30
  skipTransferListed: boolean;
  respectWageBudget: boolean;
}

export const DEFAULT_AUTO_RENEW_CONFIG: AutoRenewConfig = {
  enabled: true,
  contractYears: 3,
  maxAge: 33,
  minOverall: 55,
  maxWageIncreasePct: 30,
  skipTransferListed: true,
  respectWageBudget: true,
};

export interface ClubSeasonSpend {
  transferSpentEur: number;
  transferReceivedEur: number;
  facilitySpentEur: number;
  wageSpentEur: number;
  transfersInCount?: number;
}

export interface SponsorPackage {
  id: SponsorTierId;
  name: string;
  description: string;
  weeklyIncomeEur: number;
  seasonBonusEur: number;
  targetDescription: string;
}

export function getSponsorPackages(club: Club, trophyCount: number): SponsorPackage[] {
  const country = getCountryByLeagueId(club.leagueId);
  const isL1 = club.leagueId.endsWith('-liga-1');
  const repScale = 0.75 + (club.reputation / 100) * 0.65 + Math.min(0.3, trophyCount * 0.05);
  const baseWeekly = (isL1 ? 14_000 : 6_500) * repScale;

  const brandsByZone: Record<string, [string, string, string]> = {
    AFF: ['ASEAN Bank', 'Nusantara Telecom', 'IndoEnergy Group'],
    EAFF: ['Pacific Financial', 'Sakura Mobile', 'Hanwha Energy'],
    WAFF: ['Gulf Capital', 'Crescent Telecom', 'Desert Energy'],
    CAFA: ['SilkRoad Bank', 'Steppe Telecom', 'Caspian Energy'],
    SAFF: ['Indus Bank', 'Subcontinent Tel', 'Solaris Energy'],
  };
  const [safeBrand, balBrand, ambBrand] = brandsByZone[country.zone] ?? brandsByZone.AFF;

  return [
    {
      id: 'SAFE',
      name: `${safeBrand} (Tetap & Aman)`,
      description: 'Pemasukan mingguan paling stabil tanpa syarat peringkat akhir musim.',
      weeklyIncomeEur: Math.round((baseWeekly * 1.05) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 3) / 5000) * 5000,
      targetDescription: 'Selesaikan musim tanpa degradasi',
    },
    {
      id: 'BALANCED',
      name: `${balBrand} (Seimbang)`,
      description: 'Keseimbangan antara dana mingguan dan bonus akhir musim papan atas.',
      weeklyIncomeEur: Math.round((baseWeekly * 0.9) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 10) / 5000) * 5000,
      targetDescription: isL1 ? 'Finis 5 Besar Liga' : 'Lolos Playoff / Promosi',
    },
    {
      id: 'AMBITIOUS',
      name: `${ambBrand} (Target Juara)`,
      description: 'Dana mingguan lebih kecil, namun bonus juara / promosi sangat besar.',
      weeklyIncomeEur: Math.round((baseWeekly * 0.72) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 22) / 5000) * 5000,
      targetDescription: isL1 ? 'Juara Liga' : 'Juara Divisi / Promosi Langsung',
    },
  ];
}

export type SponsorCategory = 'JERSEY' | 'COMMERCIAL' | 'MEDIA';

export type SponsorSlotType =
  | 'MAIN_JERSEY'
  | 'APPAREL'
  | 'SLEEVE'
  | 'BACK_SHORTS'
  | 'TRAINING_KIT'
  | 'STADIUM_NAMING'
  | 'OFFICIAL_PARTNER'
  | 'REGIONAL_ASIA'
  | 'REGIONAL_GLOBAL'
  | 'MEDIA_BACKDROP'
  | 'DIGITAL_CONTENT'
  | 'OFFICIAL_SUPPLIER';

export interface SponsorSlotMeta {
  slot: SponsorSlotType;
  category: SponsorCategory;
  label: string;
  shortDesc: string;
  weight: number;
  brands: [string, string, string];
}

export const SPONSOR_SLOTS_META: SponsorSlotMeta[] = [
  // 1. Jersey & Kit (5 slots)
  {
    slot: 'MAIN_JERSEY',
    category: 'JERSEY',
    label: 'Sponsor Utama Dada',
    shortDesc: 'Slot utama di bagian depan jersey pertandingan',
    weight: 1.0,
    brands: ['Bank Nusantara', 'Garuda Telecom', 'IndoEnergy Corp'],
  },
  {
    slot: 'APPAREL',
    category: 'JERSEY',
    label: 'Apparel & Kit Supplier',
    shortDesc: 'Pemasok resmi jersey tanding & perlengkapan tim',
    weight: 0.65,
    brands: ['Mills Sport', 'Specs Pro', 'Apex Athletics'],
  },
  {
    slot: 'SLEEVE',
    category: 'JERSEY',
    label: 'Sponsor Lengan (Sleeve)',
    shortDesc: 'Logo eksklusif di lengan kiri jersey pertandingan',
    weight: 0.42,
    brands: ['NusaPay Digital', 'AeroAsia Express', 'Kopi Prima'],
  },
  {
    slot: 'BACK_SHORTS',
    category: 'JERSEY',
    label: 'Punggung & Celana',
    shortDesc: 'Penempatan logo di punggung bawah & celana tanding',
    weight: 0.35,
    brands: ['OtoFast Motor', 'Semen Sakti', 'Bintang Logistik'],
  },
  {
    slot: 'TRAINING_KIT',
    category: 'JERSEY',
    label: 'Jersey Latihan (Training Kit)',
    shortDesc: 'Sponsor khusus jersey latihan & jaket pemanasan',
    weight: 0.38,
    brands: ['VitaBoost Sport', 'FitCore Gym', 'HydraMax'],
  },
  // 2. Komersial & Stadion (4 slots)
  {
    slot: 'STADIUM_NAMING',
    category: 'COMMERCIAL',
    label: 'Hak Penamaan Stadion',
    shortDesc: 'Naming rights stadion kandang & branding arena',
    weight: 0.72,
    brands: ['Mandala Arena Group', 'Pacific Capital', 'Horizon Airways'],
  },
  {
    slot: 'OFFICIAL_PARTNER',
    category: 'COMMERCIAL',
    label: 'Mitra Resmi (Maskapai/Bank)',
    shortDesc: 'Kemitraan komersial Tier 2 & papan LED stadion',
    weight: 0.48,
    brands: ['SkyLink Airlines', 'MegaBank Asia', 'Astra Drive'],
  },
  {
    slot: 'REGIONAL_ASIA',
    category: 'COMMERCIAL',
    label: 'Mitra Regional Asia',
    shortDesc: 'Hak pemasaran eksklusif klub di kawasan Asia',
    weight: 0.44,
    brands: ['Sakura Tech', 'Dragon Telecom', 'ASEAN Pay'],
  },
  {
    slot: 'REGIONAL_GLOBAL',
    category: 'COMMERCIAL',
    label: 'Mitra Regional Global',
    shortDesc: 'Kemitraan pemasaran internasional lintas benua',
    weight: 0.56,
    brands: ['GlobalFin Corp', 'Veloce Watch', 'EuroCloud Systems'],
  },
  // 3. Media, Digital & Supplier (3 slots)
  {
    slot: 'MEDIA_BACKDROP',
    category: 'MEDIA',
    label: 'Backdrop & Konferensi Pers',
    shortDesc: 'Logo papan wawancara, mixed zone & siaran TV',
    weight: 0.28,
    brands: ['Cahaya Media', 'MetroStream', 'Vision Broadcast'],
  },
  {
    slot: 'DIGITAL_CONTENT',
    category: 'MEDIA',
    label: 'Sponsor Konten Digital & YouTube',
    shortDesc: 'Title sponsor Highlights, Starting XI & aplikasi klub',
    weight: 0.30,
    brands: ['HyperNet 5G', 'PlayZone Gaming', 'StreamID'],
  },
  {
    slot: 'OFFICIAL_SUPPLIER',
    category: 'MEDIA',
    label: 'Official Supplier',
    shortDesc: 'Pemasok resmi air mineral, nutrisi, medis & bus tim',
    weight: 0.24,
    brands: ['Aqua Vitalis', 'NutriPro Lab', 'Royal Tailor'],
  },
];

export const ALL_SPONSOR_SLOTS: SponsorSlotType[] = SPONSOR_SLOTS_META.map((m) => m.slot);
export type SponsorTargetType =
  | 'AVOID_RELEGATION'
  | 'TOP_12'
  | 'TOP_10'
  | 'TOP_8'
  | 'TOP_6'
  | 'TOP_4'
  | 'TOP_3'
  | 'PROMOTE'
  | 'CHAMPION';

import type {
  ManagerArchetype,
  ManagerCareerStint,
  ManagerPerkId,
  TrophyRecord,
} from './managerCareerEngine';

export interface ManagerProfile {
  name: string;
  level: number;
  xp: number;
  reputation: number; // 1-100
  matchesManaged: number;
  wins: number;
  draws: number;
  losses: number;
  trophies: string[];
  clubsManaged: string[];
  /** Point 4: Coaching Archetype & Skill Perks (save-safe optional) */
  archetype?: ManagerArchetype;
  skillPoints?: number;
  perks?: Partial<Record<ManagerPerkId, number>>;
  trophyCabinet?: TrophyRecord[];
  careerHistory?: ManagerCareerStint[];
}

export interface JobOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueId: string;
  leagueName: string;
  budgetEur: number;
  reputation: number;
  reason: string;
  /** Point 4: Club DNA & Rescue offer metadata */
  preferredArchetype?: ManagerArchetype;
  styleMatchScore?: number;
  isRescueOffer?: boolean;
}

export interface CupMatch {
  id: string;
  /** Cup configuration ID (supports up to 2 domestic cups per country) */
  cupId?: string;
  /** Display name of the domestic cup (e.g. "Piala Indonesia", "Piala Presiden", "Emperor's Cup") */
  cupName?: string;
  cupFormat?: DomesticCupFormat;
  cupPrizeEur?: number;
  roundName: string;
  roundIndex: number; // 0=Group Stage, 1=R32, 2=R16, 3=QF, 4=SF, 5=Final
  groupName?: string;
  groupId?: string;
  neutralVenue?: boolean;
  leg?: 1 | 2;
  tieId?: string;
  matchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penalties?: { home: number; away: number };
  winnerId?: string;
}

export type SponsorScope = 'NATIONAL' | 'REGIONAL' | 'INTERNATIONAL';

export interface SponsorContract {
  id: string;
  slot: SponsorSlotType;
  brandName: string;
  scope?: SponsorScope;
  weeklyIncomeEur: number;
  seasonBonusEur: number;
  targetType: SponsorTargetType;
  targetLabel: string;
  durationSeasons: number;
  remainingSeasons: number;
  signedSeason: string;
}

export interface LeagueChampionRecord {
  season: string;
  leagueId: string;
  clubId: string;
  clubName: string;
  points?: number;
}

export interface PlayerClubHistoryEntry {
  season: string;
  clubName: string;
  overall?: number;
  appearances: number;
  goals: number;
  assists: number;
  avgRating: number;
  marketValueEur?: number;
  wageEur?: number;
  /** True if this entry was recorded upon a mid-season departure from this club */
  isMidSeasonStint?: boolean;
}

/**
 * Records a player's completed stint at their departing club when transferring or going on loan
 * mid-season (when they have already made appearances or after the opening window MD > 4),
 * then resets their current-club seasonStats so the second club's stats track separately.
 */
export function recordMidSeasonClubStint(
  player: Player,
  fromClubName: string | undefined,
  season: string,
  matchday: number,
  playerHistory: Record<string, PlayerClubHistoryEntry[]>
): boolean {
  if (!fromClubName) return false;
  if (player.seasonStats.appearances === 0 && matchday <= 4) return false;

  const entry: PlayerClubHistoryEntry = {
    season,
    clubName: fromClubName,
    overall: player.overall,
    appearances: player.seasonStats.appearances,
    goals: player.seasonStats.goals,
    assists: player.seasonStats.assists,
    avgRating: player.seasonStats.avgRating,
    marketValueEur: player.marketValue,
    wageEur: player.wage,
    isMidSeasonStint: true,
  };
  playerHistory[player.id] = [entry, ...(playerHistory[player.id] ?? [])].slice(0, 16);
  player.seasonStats = {
    appearances: 0,
    starts: 0,
    subAppearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    avgRating: 0,
  };
  return true;
}

/**
 * Enforces FIFA RSTP Art. 5.3 (max 2 clubs played/represented in official competition per season).
 * Returns true if moving `playerId` to a new club in `season` would result in a 3rd club in the same season.
 */
export function hasReachedSeasonClubLimit(
  playerId: string,
  currentClubId: string | null,
  season: string,
  playerHistory?: Record<string, PlayerClubHistoryEntry[]>
): boolean {
  if (!playerHistory) return false;
  const entries = playerHistory[playerId];
  if (!entries || entries.length === 0) return false;
  const priorClubsThisSeason = new Set<string>();
  for (const e of entries) {
    if (e.season === season && e.clubName && e.clubName !== 'Free Agent') {
      priorClubsThisSeason.add(e.clubName);
    }
  }
  // If currently attached to a club, that counts as +1 active club in this season.
  // 1 prior club + 1 current club = already 2 clubs this season -> cannot join a 3rd club!
  const totalDistinctSoFar = priorClubsThisSeason.size + (currentClubId ? 1 : 0);
  return totalDistinctSoFar >= 2;
}

export function getSponsorSlotLabel(slot: SponsorSlotType): string {
  return SPONSOR_SLOTS_META.find((m) => m.slot === slot)?.label ?? slot;
}

const SLOT_TO_BRAND_GROUP: Record<SponsorSlotType, SponsorBrandGroup> = {
  MAIN_JERSEY: 'MAIN',
  APPAREL: 'APPAREL',
  SLEEVE: 'FINTECH',
  BACK_SHORTS: 'INDUSTRIAL',
  TRAINING_KIT: 'FITNESS',
  STADIUM_NAMING: 'STADIUM',
  OFFICIAL_PARTNER: 'MAIN',
  REGIONAL_ASIA: 'FINTECH',
  REGIONAL_GLOBAL: 'FINTECH',
  MEDIA_BACKDROP: 'MEDIA',
  DIGITAL_CONTENT: 'MEDIA',
  OFFICIAL_SUPPLIER: 'SUPPLIER',
};

function hashSponsorSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateSponsorOffersForSlot(
  club: Club,
  slot: SponsorSlotType,
  trophyCount: number,
  season: string,
  seasonNumber = 1,
  clubRankMultiplier = 1.0,
  leagueName?: string,
  tier1LeagueName?: string,
  isInternationalEligibleOverride?: boolean,
  commercialDirectorMult = 1.0
): SponsorContract[] {
  const isL1 = club.leagueId.endsWith('-liga-1');
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const displayLeague = leagueName || (isL1 ? 'Divisi Utama' : 'Divisi 2');
  const displayTier1 = tier1LeagueName || (isL1 ? displayLeague : 'Divisi Utama');
  // Progressive economy: +6% commercial growth per season + Club Power Ranking tier multiplier + trophy cabinet
  // For UEFA clubs (whose base already reflects global commercial stature), soften clubRankMultiplier so it doesn't stack explosively
  const effectiveRankMult =
    conf === 'UEFA' ? 1 + Math.max(0, clubRankMultiplier - 1) * 0.22 : clubRankMultiplier;
  const progScale = 1 + Math.min(0.85, (seasonNumber - 1) * 0.06);
  const eliteBrandMult =
    club.reputation > 78 ? 1 + (club.reputation - 78) * 0.025 : 1.0;
  const repScale =
    (0.75 + (club.reputation / 100) * 0.55 + Math.min(0.45, trophyCount * 0.055)) *
    effectiveRankMult *
    progScale *
    eliteBrandMult;
  const meta = SPONSOR_SLOTS_META.find((m) => m.slot === slot) ?? SPONSOR_SLOTS_META[0];
  const slotWeight = meta.weight;
  const commercialMult = getCommercialRevenueMultiplier(getClubCommercialLevel(club));
  const baseWeekly =
    getGlobalSponsorBaseWeeklyEur(club) *
    repScale *
    slotWeight *
    commercialMult *
    Math.max(1.0, commercialDirectorMult);

  // Pick unique country-specific brands + optional International Mega-Sponsor for elite clubs
  const brandGroup = SLOT_TO_BRAND_GROUP[slot] ?? 'MAIN';
  const countryPool = getSponsorPoolForCountry(country.code, country.zone)[brandGroup];
  const regionalPool = REGIONAL_SPONSOR_POOLS[country.zone][brandGroup];
  const intlPool = INTERNATIONAL_MEGA_SPONSORS[brandGroup];
  const seed = hashSponsorSeed(`${club.id}|${slot}|${season}`);

  const b1 = countryPool[seed % countryPool.length] ?? meta.brands[0];
  const b2Pool = slot === 'REGIONAL_ASIA' ? regionalPool : countryPool;
  let b2 = b2Pool[(seed + 1) % b2Pool.length] ?? meta.brands[1];
  if (b2 === b1) {
    b2 = b2Pool[(seed + 2) % b2Pool.length] ?? regionalPool[0] ?? meta.brands[1];
  }

  const isInternationalEligible =
    isInternationalEligibleOverride !== undefined
      ? isInternationalEligibleOverride
      : club.reputation >= 76 || trophyCount >= 3 || clubRankMultiplier >= 1.25;

  const offer3IsIntl = isInternationalEligible || slot === 'REGIONAL_GLOBAL';
  let b3 = offer3IsIntl
    ? intlPool[(seed + 2) % intlPool.length] ?? meta.brands[2]
    : regionalPool[(seed + 2) % regionalPool.length] ?? countryPool[(seed + 2) % countryPool.length] ?? meta.brands[2];
  if (b3 === b1 || b3 === b2) {
    b3 = offer3IsIntl
      ? intlPool[(seed + 3) % intlPool.length] ?? meta.brands[2]
      : regionalPool[(seed + 3) % regionalPool.length] ?? meta.brands[2];
  }

  const s1Scope: SponsorScope = 'NATIONAL';
  const s2Scope: SponsorScope = slot === 'REGIONAL_ASIA' ? 'REGIONAL' : 'NATIONAL';
  const s3Scope: SponsorScope = offer3IsIntl ? 'INTERNATIONAL' : 'REGIONAL';
  const intlWeeklyBoost = offer3IsIntl ? 1.22 : 1.0;
  const intlBonusBoost = offer3IsIntl ? 1.3 : 1.0;

  // Realistic targets tailored to club stature & league tier!
  type TargetSpec = { type: SponsorTargetType; label: string };
  let t1: TargetSpec;
  let t2: TargetSpec;
  let t3: TargetSpec;

  if (isL1) {
    if (club.reputation >= 78) {
      // Top contender
      t1 = { type: 'TOP_6', label: `Finis 6 Besar ${displayLeague}` };
      t2 = {
        type: 'TOP_3',
        label: conf === 'UEFA' ? 'Finis 3 Besar (Zona Eropa)' : 'Finis 3 Besar (Zona Asia)',
      };
      t3 = { type: 'CHAMPION', label: `Juara ${displayLeague}` };
    } else if (club.reputation >= 70) {
      // Mid-table club
      t1 = { type: 'TOP_10', label: `Finis 10 Besar ${displayLeague}` };
      t2 = { type: 'TOP_6', label: `Finis 6 Besar ${displayLeague}` };
      t3 = { type: 'TOP_3', label: `Finis 3 Besar ${displayLeague}` };
    } else {
      // Newly promoted / relegation battler
      t1 = { type: 'AVOID_RELEGATION', label: 'Hindari Degradasi' };
      t2 = { type: 'TOP_12', label: `Finis 12 Besar ${displayLeague}` };
      t3 = { type: 'TOP_8', label: 'Finis Papan Atas (Top 8)' };
    }
  } else {
    if (club.reputation >= 63) {
      // Tier 2 promotion favorite
      t1 = { type: 'TOP_3', label: `Finis 3 Besar ${displayLeague}` };
      t2 = { type: 'PROMOTE', label: `Promosi ke ${displayTier1}` };
      t3 = { type: 'CHAMPION', label: `Juara ${displayLeague}` };
    } else {
      t1 = { type: 'AVOID_RELEGATION', label: 'Hindari Degradasi' };
      t2 = { type: 'TOP_4', label: `Finis 4 Besar ${displayLeague}` };
      t3 = { type: 'PROMOTE', label: `Promosi ke ${displayTier1}` };
    }
  }

  return [
    {
      id: `offer-${slot}-t1-${season}`,
      slot,
      brandName: b1,
      scope: s1Scope,
      weeklyIncomeEur: Math.max(500, Math.round((baseWeekly * 1.05) / 250) * 250),
      seasonBonusEur: Math.max(
        5_000,
        Math.round((baseWeekly * ECONOMY_BALANCE.sponsors.seasonBonusMultSafe) / 2_500) * 2_500
      ),
      targetType: t1.type,
      targetLabel: t1.label,
      durationSeasons: 2,
      remainingSeasons: 2,
      signedSeason: season,
    },
    {
      id: `offer-${slot}-t2-${season}`,
      slot,
      brandName: b2,
      scope: s2Scope,
      weeklyIncomeEur: Math.max(500, Math.round((baseWeekly * 0.92) / 250) * 250),
      seasonBonusEur: Math.max(
        10_000,
        Math.round((baseWeekly * ECONOMY_BALANCE.sponsors.seasonBonusMultBalanced) / 2_500) * 2_500
      ),
      targetType: t2.type,
      targetLabel: t2.label,
      durationSeasons: 3,
      remainingSeasons: 3,
      signedSeason: season,
    },
    {
      id: `offer-${slot}-t3-${season}`,
      slot,
      brandName: b3,
      scope: s3Scope,
      weeklyIncomeEur: Math.max(500, Math.round((baseWeekly * 0.78 * intlWeeklyBoost) / 250) * 250),
      seasonBonusEur: Math.max(
        15_000,
        Math.round(
          (baseWeekly * ECONOMY_BALANCE.sponsors.seasonBonusMultAmbitious * intlBonusBoost) / 2_500
        ) * 2_500
      ),
      targetType: t3.type,
      targetLabel: t3.label,
      durationSeasons: 1,
      remainingSeasons: 1,
      signedSeason: season,
    },
  ];
}

export function evaluateSponsorTarget(
  contract: SponsorContract,
  rank: number,
  outcome: SeasonHistoryEntry['outcome']
): boolean {
  switch (contract.targetType) {
    case 'AVOID_RELEGATION':
      return outcome !== 'DEGRADASI';
    case 'TOP_12':
      return rank <= 12;
    case 'TOP_10':
      return rank <= 10;
    case 'TOP_8':
      return rank <= 8;
    case 'TOP_6':
      return rank <= 6;
    case 'TOP_4':
      return rank <= 4;
    case 'TOP_3':
      return rank <= 3 || outcome === 'PROMOSI' || outcome === 'JUARA';
    case 'PROMOTE':
      return outcome === 'PROMOSI' || outcome === 'JUARA';
    case 'CHAMPION':
      return outcome === 'JUARA';
  }
}

export function getWeeklyFacilityUpkeep(club: Club): number {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);
  const econ = getCountryEconomyIndex(country.code);
  const commercialLv = getClubCommercialLevel(club);

  // Progressive upkeep that stays realistic from Lv 1 all the way to Lv 20 mega-complexes
  const stadiumCost = Math.pow(club.facilities.stadium, 1.38) * 520;
  const trainingCost = Math.pow(club.facilities.training, 1.35) * 450;
  const academyCost = Math.pow(club.facilities.academy, 1.35) * 420;
  const commercialCost = Math.pow(commercialLv, 1.35) * 400;
  const capacityCost = (club.stadiumCapacity ?? 15_000) * 0.14;
  const base = stadiumCost + trainingCost + academyCost + commercialCost + capacityCost;

  // European labor/energy/stadium maintenance scales with country economy & sharp tier pyramid (semi-pro T5-T6 stays low!)
  const tierScale = [1.0, 0.34, 0.14, 0.08, 0.04, 0.025][tier - 1] ?? 0.025;
  const regionalMult =
    conf === 'UEFA'
      ? Math.max(0.2, (1.2 + Math.pow(econ, 1.15) * 8.2) * tierScale)
      : 1.0;
  return Math.round((base * regionalMult) / 500) * 500;
}

/**
 * Weekly club operations overhead (coaching staff, medical team, travel/logistics, academy operations).
 * Applies equally to both user and AI clubs so money doesn't accumulate unchecked.
 */
export function getWeeklyClubOperationsCost(
  club: Club,
  squadSize: number,
  academyCount = 0
): number {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);
  const econ = getCountryEconomyIndex(country.code);
  const isTier1 = tier === 1;

  const perPlayerOps = isTier1 ? 750 : 320;
  const staffAndTravel = (isTier1 ? 8_500 : 3_500) * (0.65 + (club.reputation / 100) * 1.15);
  const academyOps = academyCount * (isTier1 ? 450 : 220);
  const base = staffAndTravel + squadSize * perPlayerOps + academyOps;

  // Top European clubs employ huge world-class coaching, medical, analytics & travel departments; T5-T6 semi-pro stays lean
  const tierScale = [1.0, 0.32, 0.13, 0.075, 0.035, 0.02][tier - 1] ?? 0.02;
  const regionalMult =
    conf === 'UEFA'
      ? Math.max(0.2, (1.2 + Math.pow(econ, 1.2) * 12.5) * tierScale)
      : 1.0;
  return Math.round((base * regionalMult) / 500) * 500;
}

/**
 * Player match bonus paid out by the club after winning, drawing, or keeping a clean sheet.
 * Supports manager-customized MatchBonusConfig (preset or custom sliders).
 */
export function computeMatchPlayerBonusEur(
  weeklySquadWages: number,
  outcome: 'W' | 'D' | 'L',
  isCleanSheet = false,
  bonusConfig?: MatchBonusConfig
): number {
  const cfg = bonusConfig ?? DEFAULT_MATCH_BONUS_CONFIG;
  let pct = 0;
  if (outcome === 'W') pct += Math.max(0, Math.min(35, cfg.winBonusPct)) / 100;
  else if (outcome === 'D') pct += Math.max(0, Math.min(15, cfg.drawBonusPct)) / 100;
  if (isCleanSheet && outcome !== 'L') {
    pct += Math.max(0, Math.min(10, cfg.cleanSheetBonusPct)) / 100;
  }
  if (pct <= 0) return 0;
  return Math.round((weeklySquadWages * pct) / 500) * 500;
}

/**
 * End-of-season Corporate Tax & Owner Dividend on large excess cash reserves.
 * Prevents multi-season cash hoarding for both User and AI clubs while preserving
 * a healthy operating reserve (€5M for Tier 1, €1.5M for Tier 2).
 */
export function computeEndOfSeasonTaxAndDividend(club: Club): number {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);
  const econ = getCountryEconomyIndex(country.code);

  // Scale tax-free operating reserve & war-chest allowance by league economy & club stature
  // so elite European giants can sustain €150M–€400M+ war chests for marquee & wonderkid signings!
  let reserveFloor: number;
  let rate1 = 0.14;
  let rate2 = 0.22;
  let rate3 = 0.3;
  if (conf === 'UEFA' && tier === 1 && econ >= 0.55) {
    if (club.reputation >= 85) {
      reserveFloor = 180_000_000;
      rate1 = 0.08;
      rate2 = 0.12;
      rate3 = 0.16;
    } else if (club.reputation >= 78) {
      reserveFloor = 85_000_000;
      rate1 = 0.1;
      rate2 = 0.15;
      rate3 = 0.2;
    } else {
      reserveFloor = 40_000_000;
      rate1 = 0.12;
      rate2 = 0.18;
      rate3 = 0.24;
    }
  } else if (conf === 'UEFA' && tier === 1) {
    reserveFloor = Math.max(8_000_000, Math.round(45_000_000 * econ));
  } else if (conf === 'UEFA' && tier === 2) {
    reserveFloor = 8_000_000;
  } else {
    reserveFloor = tier === 1 ? 5_000_000 : 1_500_000;
  }

  if (club.budget <= reserveFloor) return 0;

  const excess = club.budget - reserveFloor;
  const bracket1 = Math.min(excess, 25_000_000) * rate1;
  const bracket2 = Math.min(Math.max(0, excess - 25_000_000), 60_000_000) * rate2;
  const bracket3 = Math.max(0, excess - 85_000_000) * rate3;
  return Math.round((bracket1 + bracket2 + bracket3) / 5_000) * 5_000;
}

/**
 * Dynamic Weekly Broadcast (TV Rights) Income scaled by:
 * - League's AFC Coefficient Rank (Rank 1..9 — rises dynamically if your clubs dominate ACLE/ACL2!)
 * - Average reputation of clubs in the league
 * - League Tier (Tier 2 earns ~40% of Tier 1)
 */
export function getWeeklyBroadcastIncome(
  club: Club,
  seasonNumber = 1,
  afcRank = 8,
  avgLeagueRep?: number
): number {
  const country = getCountryByLeagueId(club.leagueId);
  if (getCountryConfederation(country) === 'UEFA') {
    return getEuropeanWeeklyBroadcastEur(club, seasonNumber);
  }
  const progScale = 1 + Math.min(0.8, (seasonNumber - 1) * 0.06);
  const isTier1 = club.leagueId.endsWith('-liga-1');

  // Dynamic AFC Coefficient Rank multiplier (Rank 1 = 4.2x .. Rank 9 = 0.95x)
  const rankMultipliers: Record<number, number> = {
    1: 4.2,
    2: 3.4,
    3: 2.7,
    4: 2.15,
    5: 1.75,
    6: 1.45,
    7: 1.2,
    8: 1.05,
    9: 0.95,
  };
  const rankMult = rankMultipliers[Math.max(1, Math.min(9, afcRank))] ?? 1.0;

  // League commercial stature from average league reputation (default ~68)
  const leagueRep = avgLeagueRep ?? club.reputation;
  const repMult = Math.max(0.75, Math.min(1.85, 0.7 + ((leagueRep - 55) / 35) * 0.9));

  const tierBase = isTier1
    ? ECONOMY_BALANCE.broadcast.afcTier1BaseWeeklyEur
    : ECONOMY_BALANCE.broadcast.afcTier2BaseWeeklyEur;
  return Math.round((tierBase * rankMult * repMult * progScale) / 250) * 250;
}

/**
 * Weekly Merchandise & Jersey Sales revenue driven by club reputation,
 * star players in the squad (top 3 OVR), stadium/fanbase, and trophy cabinet.
 */
export function getWeeklyMerchandiseIncome(
  club: Club,
  squad: Player[],
  trophyCount = 0
): number {
  const isTier1 = club.leagueId.endsWith('-liga-1');
  const commercialLv = getClubCommercialLevel(club);
  const commercialMult = getCommercialRevenueMultiplier(commercialLv);
  // Direct level-based retail & merchandise revenue (grows with Penjualan & Merchandise Lv.1..20)
  const levelBaseRetail = (isTier1 ? 6_000 : 2_200) * Math.pow(1.16, commercialLv - 1);
  const baseFan = (isTier1 ? 10_000 : 4_200) * (0.65 + (club.reputation / 100) * 0.9) + levelBaseRetail;
  // Top 8 stars drive global jersey sales so world-class squads scale commercial income with their wage bill
  const top8 = [...squad].sort((a, b) => b.overall - a.overall).slice(0, 8);
  let starBoost = 0;
  top8.forEach((p, idx) => {
    const slotWeight = idx < 3 ? 1.0 : 0.65;
    let perStar = 0;
    if (p.overall >= 90) perStar = 55_000;
    else if (p.overall >= 85) perStar = 30_000;
    else if (p.overall >= 80) perStar = 16_500;
    else if (p.overall >= 76) perStar = 8_500;
    else if (p.overall >= 72) perStar = 3_600;
    else if (p.overall >= 68) perStar = 1_400;
    else if (p.overall >= 65) perStar = 500;
    starBoost += perStar * slotWeight;
  });
  const trophyMult = 1 + Math.min(0.6, trophyCount * 0.065);
  const stadiumMult =
    1 + club.facilities.stadium * 0.025 + Math.min(0.45, ((club.stadiumCapacity ?? 15_000) - 15_000) / 200_000);
  const globalPrestigeMult =
    club.reputation > 78 ? 1 + (club.reputation - 78) * 0.028 : 1.0;
  const fanMerchMult = getClubFanSummary(club).merchMult;
  const megastoreMult = getClubCampusEffects(club).merchBuildingMult;
  return (
    Math.round(
      ((baseFan + starBoost) *
        trophyMult *
        stadiumMult *
        globalPrestigeMult *
        commercialMult *
        fanMerchMult *
        megastoreMult *
        ECONOMY_BALANCE.merchandise.globalMultiplier) /
        250
    ) * 250
  );
}

/**
 * End-of-season Domestic League Merit Payment (Uang Peringkat Akhir) for EVERY club.
 * Scales smoothly from Rank #1 down to last place, weighted by league's AFC Coefficient Rank & Tier.
 */
export function computeDomesticMeritPaymentEur(
  rank: number,
  totalTeams: number,
  isTier1: boolean,
  afcRank = 8,
  leagueId?: string
): number {
  if (leagueId) {
    const country = getCountryByLeagueId(leagueId);
    if (getCountryConfederation(country) === 'UEFA') {
      // Remaining 65% of UEFA TV & Merit pool (35% is paid weekly via getEuropeanWeeklyBroadcastEur)
      const fullPool = computeEuropeanTvAndMeritEur(leagueId, rank, totalTeams);
      const meritSlice = fullPool * ECONOMY_BALANCE.broadcast.uefaMeritEndOfSeasonShare;
      const step = meritSlice >= 1_000_000 ? 50_000 : 5_000;
      return Math.round(meritSlice / step) * step;
    }
  }
  const safeTotal = Math.max(2, totalTeams);
  const safeRank = Math.max(1, Math.min(safeTotal, rank));
  const rankMultipliers: Record<number, number> = {
    1: 3.8,
    2: 3.1,
    3: 2.5,
    4: 2.0,
    5: 1.65,
    6: 1.35,
    7: 1.15,
    8: 1.0,
    9: 0.9,
  };
  const leagueMult = rankMultipliers[Math.max(1, Math.min(9, afcRank))] ?? 1.0;

  // Base pool: Tier 1 Indonesia #1 ≈ €650K (~Rp 11.4M), #18 ≈ €110K (~Rp 1.9M); Top AFC #1 ≈ €2.5M+
  const topPrize = isTier1 ? 650_000 : 240_000;
  const bottomPrize = isTier1 ? 110_000 : 45_000;
  const progress = 1 - (safeRank - 1) / (safeTotal - 1); // 1.0 for #1, 0.0 for last
  const podiumBonus = safeRank === 1 ? topPrize * 0.25 : safeRank === 2 ? topPrize * 0.1 : safeRank === 3 ? topPrize * 0.05 : 0;

  const raw = (bottomPrize + (topPrize - bottomPrize) * Math.pow(progress, 1.35) + podiumBonus) * leagueMult;
  return Math.round(raw / 5_000) * 5_000;
}

/**
 * Generates initial bracket / group stage for 1 or 2 Domestic Cups based on custom or default DomesticCupConfig[].
 * Supports KNOCKOUT_SINGLE, KNOCKOUT_TWO_LEGS (2-leg home/away + 1-leg final), and GROUP_KNOCKOUT (4 groups of 4 -> QF/SF/Final).
 */

const TOTAL_SPONSOR_SLOT_WEIGHT = SPONSOR_SLOTS_META.reduce((s, m) => s + m.weight, 0);

/**
 * Computes AI club weekly sponsorship income using the EXACT same 12-slot commercial formula
 * as the player (BALANCED tier = 0.92x baseWeekly across all 12 slots), ensuring fair economic parity
 * so AI transfer budgets grow competitively season over season.
 */
export function getAiWeeklySponsorIncome(
  club: Club,
  seasonNumber = 1,
  clubRankMultiplier = 1.0,
  trophyCount = 0
): number {
  const conf = getCountryConfederation(getCountryByLeagueId(club.leagueId));
  const effectiveRankMult =
    conf === 'UEFA' ? 1 + Math.max(0, clubRankMultiplier - 1) * 0.22 : clubRankMultiplier;
  const progScale = 1 + Math.min(0.85, (seasonNumber - 1) * 0.06);
  const eliteBrandMult =
    club.reputation > 78 ? 1 + (club.reputation - 78) * 0.025 : 1.0;
  const repScale =
    (0.75 + (club.reputation / 100) * 0.55 + Math.min(0.45, trophyCount * 0.055)) *
    effectiveRankMult *
    progScale *
    eliteBrandMult;
  const commercialMult = getCommercialRevenueMultiplier(getClubCommercialLevel(club));
  const totalBaseWeekly =
    getGlobalSponsorBaseWeeklyEur(club) * repScale * TOTAL_SPONSOR_SLOT_WEIGHT * commercialMult;
  return Math.max(8_000, Math.round((totalBaseWeekly * 0.92) / 500) * 500);
}

/**
 * Computes end-of-season sponsor target bonus for an AI club when it meets its league target
 * (matching the player's BALANCED sponsor season bonus: 10x weekly base across all 12 slots).
 */
export function getAiSeasonSponsorBonus(
  club: Club,
  finalRank: number,
  promoted: boolean,
  seasonNumber = 1,
  clubRankMultiplier = 1.0,
  trophyCount = 0
): number {
  const isL1 = club.leagueId.endsWith('-liga-1');
  const metTarget = isL1
    ? club.reputation >= 78
      ? finalRank <= 3
      : club.reputation >= 70
      ? finalRank <= 6
      : finalRank <= 12
    : club.reputation >= 63
    ? promoted || finalRank <= 2
    : finalRank <= 4;
  if (!metTarget) return 0;

  const conf = getCountryConfederation(getCountryByLeagueId(club.leagueId));
  const effectiveRankMult =
    conf === 'UEFA' ? 1 + Math.max(0, clubRankMultiplier - 1) * 0.22 : clubRankMultiplier;
  const progScale = 1 + Math.min(0.85, (seasonNumber - 1) * 0.06);
  const eliteBrandMult =
    club.reputation > 78 ? 1 + (club.reputation - 78) * 0.025 : 1.0;
  const repScale =
    (0.75 + (club.reputation / 100) * 0.55 + Math.min(0.45, trophyCount * 0.055)) *
    effectiveRankMult *
    progScale *
    eliteBrandMult;
  const commercialMult = getCommercialRevenueMultiplier(getClubCommercialLevel(club));
  const totalBaseWeekly =
    getGlobalSponsorBaseWeeklyEur(club) * repScale * TOTAL_SPONSOR_SLOT_WEIGHT * commercialMult;
  return Math.max(
    25_000,
    Math.round((totalBaseWeekly * ECONOMY_BALANCE.sponsors.seasonBonusMultBalanced) / 5_000) * 5_000
  );
}

export function getFacilityUpgradeCost(key: FacilityKey, currentLevel: number): number | null {
  return getGlobalFacilityUpgradeCost(key, currentLevel, MAX_FACILITY_LEVEL);
}

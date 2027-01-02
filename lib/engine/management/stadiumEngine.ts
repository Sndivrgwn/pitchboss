import {
  getMatchdayDate,
  MONTH_NAMES_ID,
} from '@/lib/utils/calendar';
import type {
  Club,
  ConstructionProject,
  StadiumSectorId,
  StadiumSectors,
} from '@/lib/types/game';
import type { FacilityKey } from './scoutingEngine';

export const MAX_PARALLEL_CONSTRUCTION_PROJECTS = 2;
export const MAX_STADIUM_SECTOR_TIER = 5;
export const MAX_PITCH_QUALITY_TIER = 5;

export interface PitchQualityTierMeta {
  tier: number;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  /** Multiplier on home match injury risk (1.0 = normal, 0.65 = -35% injuries) */
  injuryRiskMult: number;
  /** Home midfield/passing sharpness bonus on matchday */
  homePitchBonus: number;
  /** Cost EUR to upgrade TO this tier (Tier 1 = 0) */
  upgradeCostEur: number;
  /** Weeks required to install this tier */
  upgradeWeeks: number;
}

export const PITCH_QUALITY_TIERS: readonly PitchQualityTierMeta[] = [
  {
    tier: 1,
    labelId: 'Rumput Lokal Standar',
    labelEn: 'Standard Local Turf',
    descId: 'Permukaan dasar tanpa drainase modern. Cukup untuk laga reguler.',
    descEn: 'Basic turf without modern drainage. Functional for regular fixtures.',
    injuryRiskMult: 1.0,
    homePitchBonus: 0,
    upgradeCostEur: 0,
    upgradeWeeks: 0,
  },
  {
    tier: 2,
    labelId: 'Rumput Alami Terawat',
    labelEn: 'Manicured Natural Grass',
    descId: 'Rumput rapi dengan pola potong standar (-10% risiko cedera kandang).',
    descEn: 'Well-kept natural grass with clean stripes (-10% home injury risk).',
    injuryRiskMult: 0.9,
    homePitchBonus: 0.15,
    upgradeCostEur: 180_000,
    upgradeWeeks: 4,
  },
  {
    tier: 3,
    labelId: 'Drainase & Irigasi Modern',
    labelEn: 'Modern Drainage & Irrigation',
    descId: 'Lapangan anti-genangan sepanjang musim (-20% cedera, +0.30 kualitas umpan).',
    descEn: 'All-weather drainage system (-20% injuries, +0.30 passing sharpness).',
    injuryRiskMult: 0.8,
    homePitchBonus: 0.3,
    upgradeCostEur: 850_000,
    upgradeWeeks: 7,
  },
  {
    tier: 4,
    labelId: 'Hybrid Grass Pro',
    labelEn: 'Pro Hybrid Grass',
    descId: 'Rumput hibrida standar Eropa (-28% cedera, +0.45 kontrol bola kandang).',
    descEn: 'European-grade hybrid turf (-28% injuries, +0.45 home ball control).',
    injuryRiskMult: 0.72,
    homePitchBonus: 0.45,
    upgradeCostEur: 3_200_000,
    upgradeWeeks: 10,
  },
  {
    tier: 5,
    labelId: 'Elite Heated Hybrid + LED',
    labelEn: 'Elite Heated Hybrid + LED',
    descId: 'Rumput hibrida berpemanas bawah tanah & LED penuh (-35% cedera, +0.65 kendali laga).',
    descEn: 'Undersoil-heated elite hybrid pitch & full LED perimeter (-35% injuries, +0.65 control).',
    injuryRiskMult: 0.65,
    homePitchBonus: 0.65,
    upgradeCostEur: 9_500_000,
    upgradeWeeks: 14,
  },
];

export function ensureClubPitchQuality(club: Pick<Club, 'pitchQuality' | 'facilities'>): number {
  if (typeof club.pitchQuality === 'number' && Number.isFinite(club.pitchQuality)) {
    return Math.max(1, Math.min(MAX_PITCH_QUALITY_TIER, Math.round(club.pitchQuality)));
  }
  const stLv = club.facilities?.stadium ?? 1;
  if (stLv >= 16) return 4;
  if (stLv >= 11) return 3;
  if (stLv >= 6) return 2;
  return 1;
}

export function getPitchQualityMeta(tier: number): PitchQualityTierMeta {
  const clamped = Math.max(1, Math.min(MAX_PITCH_QUALITY_TIER, Math.round(tier)));
  return PITCH_QUALITY_TIERS[clamped - 1];
}

export function getNextPitchUpgradeSpec(currentTier: number): PitchQualityTierMeta | null {
  if (currentTier >= MAX_PITCH_QUALITY_TIER) return null;
  return PITCH_QUALITY_TIERS[Math.max(1, Math.floor(currentTier))];
}

export type StadiumSectorRole = 'VIP' | 'MAIN' | 'ULTRAS' | 'CORNER';

export interface StadiumSectorMeta {
  id: StadiumSectorId;
  kind: 'STAND' | 'CORNER';
  role: StadiumSectorRole;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  minTier: 0 | 1;
  /** Capacity at each tier index (0..5) */
  capacityByTier: readonly [number, number, number, number, number, number];
  /** Cost multiplier relative to base sector upgrade curve */
  costMult: number;
}

/**
 * 8-Sector Modular Stadium:
 * - 4 Main Stands (WEST, EAST, NORTH, SOUTH): Tier 1..5, up to 22,000 each (88,000)
 * - 4 Corners (NW, NE, SW, SE): Tier 0..5, up to 6,750 each (27,000)
 * - Grand total at max all Tier 5 = 115,000 (exact match with MAX_STADIUM_CAPACITY!)
 */
export const STADIUM_SECTOR_META: Record<StadiumSectorId, StadiumSectorMeta> = {
  WEST: {
    id: 'WEST',
    kind: 'STAND',
    role: 'VIP',
    labelId: 'Tribun Barat (VIP Utama)',
    labelEn: 'West Stand (Main VIP)',
    descId: 'Tribun utama dengan VIP Box & media — menaikkan harga tiket ideal.',
    descEn: 'Main stand with VIP Boxes & media — boosts ideal ticket value.',
    minTier: 1,
    capacityByTier: [0, 2_500, 5_500, 10_000, 15_500, 22_000],
    costMult: 1.25,
  },
  EAST: {
    id: 'EAST',
    kind: 'STAND',
    role: 'MAIN',
    labelId: 'Tribun Timur (Utama)',
    labelEn: 'East Stand (Family)',
    descId: 'Tribun sisi lapangan berkapasitas besar untuk suporter umum & keluarga.',
    descEn: 'High-capacity touchline stand for general & family supporters.',
    minTier: 1,
    capacityByTier: [0, 2_500, 5_500, 10_000, 15_500, 22_000],
    costMult: 1.05,
  },
  NORTH: {
    id: 'NORTH',
    kind: 'STAND',
    role: 'ULTRAS',
    labelId: 'Tribun Utara (Curva Nord)',
    labelEn: 'North Stand (Ultras)',
    descId: 'Basis ultras paling berisik — mendongkrak Atmosfer & Home Advantage.',
    descEn: 'Loudest ultras end — boosts Matchday Atmosphere & Home Advantage.',
    minTier: 1,
    capacityByTier: [0, 2_500, 5_500, 10_000, 15_500, 22_000],
    costMult: 0.9,
  },
  SOUTH: {
    id: 'SOUTH',
    kind: 'STAND',
    role: 'ULTRAS',
    labelId: 'Tribun Selatan (Curva Sud)',
    labelEn: 'South Stand (Supporters)',
    descId: 'Tribun belakang gawang berkapasitas padat — memperkuat tekanan kandang.',
    descEn: 'Packed behind-the-goal stand — strengthens home crowd pressure.',
    minTier: 1,
    capacityByTier: [0, 2_500, 5_500, 10_000, 15_500, 22_000],
    costMult: 0.9,
  },
  NW: {
    id: 'NW',
    kind: 'CORNER',
    role: 'CORNER',
    labelId: 'Korner Barat Laut (NW)',
    labelEn: 'North-West Corner (NW)',
    descId: 'Menutup sudut stadion. Lengkapi 4 korner untuk Bonus Akustik Bowl!',
    descEn: 'Closes the stadium corner. Complete all 4 corners for Enclosed Bowl Bonus!',
    minTier: 0,
    capacityByTier: [0, 800, 1_800, 3_200, 4_800, 6_750],
    costMult: 0.52,
  },
  NE: {
    id: 'NE',
    kind: 'CORNER',
    role: 'CORNER',
    labelId: 'Korner Timur Laut (NE)',
    labelEn: 'North-East Corner (NE)',
    descId: 'Menutup sudut stadion. Lengkapi 4 korner untuk Bonus Akustik Bowl!',
    descEn: 'Closes the stadium corner. Complete all 4 corners for Enclosed Bowl Bonus!',
    minTier: 0,
    capacityByTier: [0, 800, 1_800, 3_200, 4_800, 6_750],
    costMult: 0.52,
  },
  SW: {
    id: 'SW',
    kind: 'CORNER',
    role: 'CORNER',
    labelId: 'Korner Barat Daya (SW)',
    labelEn: 'South-West Corner (SW)',
    descId: 'Menutup sudut stadion. Lengkapi 4 korner untuk Bonus Akustik Bowl!',
    descEn: 'Closes the stadium corner. Complete all 4 corners for Enclosed Bowl Bonus!',
    minTier: 0,
    capacityByTier: [0, 800, 1_800, 3_200, 4_800, 6_750],
    costMult: 0.52,
  },
  SE: {
    id: 'SE',
    kind: 'CORNER',
    role: 'CORNER',
    labelId: 'Korner Tenggara (SE)',
    labelEn: 'South-East Corner (SE)',
    descId: 'Menutup sudut stadion. Lengkapi 4 korner untuk Bonus Akustik Bowl!',
    descEn: 'Closes the stadium corner. Complete all 4 corners for Enclosed Bowl Bonus!',
    minTier: 0,
    capacityByTier: [0, 800, 1_800, 3_200, 4_800, 6_750],
    costMult: 0.52,
  },
};

export const ALL_STADIUM_SECTOR_IDS: StadiumSectorId[] = [
  'NORTH',
  'SOUTH',
  'EAST',
  'WEST',
  'NW',
  'NE',
  'SW',
  'SE',
];

export const MAIN_STAND_IDS: StadiumSectorId[] = ['NORTH', 'SOUTH', 'EAST', 'WEST'];
export const CORNER_SECTOR_IDS: StadiumSectorId[] = ['NW', 'NE', 'SW', 'SE'];

export function getSectorCapacity(sectorId: StadiumSectorId, tier: number): number {
  const clamped = Math.max(0, Math.min(MAX_STADIUM_SECTOR_TIER, Math.round(tier)));
  return STADIUM_SECTOR_META[sectorId].capacityByTier[clamped] ?? 0;
}

/**
 * Save-safe initializer: derives realistic initial 8-sector tiers from a club's
 * existing stadiumCapacity & facilities.stadium when stadiumSectors is not yet stored.
 */
export function buildInitialStadiumSectors(club: Pick<Club, 'stadiumCapacity' | 'facilities'>): StadiumSectors {
  const cap = club.stadiumCapacity ?? 15_000;
  const lv = club.facilities?.stadium ?? 1;

  // Map capacity smoothly across the 8 sectors
  let standTier = 1;
  let cornerTier = 0;
  if (cap >= 75_000 || lv >= 17) {
    standTier = 5;
    cornerTier = 4;
  } else if (cap >= 55_000 || lv >= 14) {
    standTier = 4;
    cornerTier = 3;
  } else if (cap >= 36_000 || lv >= 10) {
    standTier = 3;
    cornerTier = 2;
  } else if (cap >= 20_000 || lv >= 6) {
    standTier = 2;
    cornerTier = 1;
  } else if (cap >= 12_000 || lv >= 3) {
    standTier = 2;
    cornerTier = 0;
  } else {
    standTier = 1;
    cornerTier = 0;
  }

  // Slight organic variety: Main VIP (WEST) can be 1 tier ahead for mid/big clubs
  const westTier = Math.min(MAX_STADIUM_SECTOR_TIER, cap >= 45_000 && standTier < 5 ? standTier + 1 : standTier);
  return {
    WEST: westTier,
    EAST: standTier,
    NORTH: standTier,
    SOUTH: standTier,
    NW: cornerTier,
    NE: cornerTier,
    SW: cornerTier,
    SE: cornerTier,
  };
}

export function ensureStadiumSectors(club: Club): StadiumSectors {
  if (club.stadiumSectors) {
    return club.stadiumSectors;
  }
  return buildInitialStadiumSectors(club);
}

export function computeTotalSectorCapacity(sectors: StadiumSectors): number {
  let sum = 0;
  for (const id of ALL_STADIUM_SECTOR_IDS) {
    sum += getSectorCapacity(id, sectors[id]);
  }
  return sum;
}

/**
 * Computes equivalent legacy stadium facility level (1..20) from the 8-sector tiers
 * so existing systems (upkeep, sponsor prestige, matchEngine) stay seamlessly in sync.
 */
export function computeEquivalentStadiumLevel(sectors: StadiumSectors): number {
  const standSum = MAIN_STAND_IDS.reduce((s, id) => s + sectors[id], 0); // 4..20
  const cornerSum = CORNER_SECTOR_IDS.reduce((s, id) => s + sectors[id], 0); // 0..20
  // Progress 0..1 from min (4) to max (40)
  const progress = Math.max(0, Math.min(1, (standSum + cornerSum - 4) / 36));
  return Math.max(1, Math.min(20, Math.round(1 + progress * 19)));
}

export interface StadiumMetrics {
  sectors: StadiumSectors;
  totalCapacity: number;
  activeCapacity: number;
  closedCapacity: number;
  closedSectorIds: StadiumSectorId[];
  /** VIP ticket value boost (0..0.24) driven by WEST stand tier */
  vipTicketBoost: number;
  /** Atmosphere bonus (0..1.4) driven by NORTH/SOUTH ultras stands + Enclosed Bowl */
  atmosphereBonus: number;
  /** True when all 4 corners are built (Tier >= 1) and none are closed */
  hasEnclosedBowl: boolean;
  effectiveStadiumLevel: number;
}

/**
 * Computes live stadium capacity & bonuses, strictly subtracting any sectors
 * currently closed for calendar construction!
 */
export function computeStadiumMetrics(
  club: Club,
  activeProjects: ConstructionProject[] = []
): StadiumMetrics {
  const sectors = ensureStadiumSectors(club);
  const closedSet = new Set<StadiumSectorId>();
  for (const pr of activeProjects) {
    if (pr.targetType === 'STADIUM_SECTOR' && pr.sectorId && pr.remainingWeeks > 0) {
      closedSet.add(pr.sectorId);
    }
  }

  let totalCapacity = 0;
  let closedCapacity = 0;
  for (const id of ALL_STADIUM_SECTOR_IDS) {
    const c = getSectorCapacity(id, sectors[id]);
    totalCapacity += c;
    if (closedSet.has(id)) {
      closedCapacity += c;
    }
  }

  const activeCapacity = Math.max(1_000, totalCapacity - closedCapacity);
  const westActiveTier = closedSet.has('WEST') ? 0 : sectors.WEST;
  const northActiveTier = closedSet.has('NORTH') ? 0 : sectors.NORTH;
  const southActiveTier = closedSet.has('SOUTH') ? 0 : sectors.SOUTH;

  // VIP boost from West Main Stand (up to +20% ideal ticket value at Tier 5)
  const vipTicketBoost = Math.max(0, (westActiveTier - 1) * 0.05);

  // Enclosed Bowl acoustic bonus when all 4 corners are >= Tier 1
  const hasEnclosedBowl = CORNER_SECTOR_IDS.every(
    (id) => sectors[id] >= 1 && !closedSet.has(id)
  );
  const ultrasPower = ((northActiveTier + southActiveTier) / 10) * 0.85; // 0..0.85
  const bowlBonus = hasEnclosedBowl ? 0.55 : 0;
  const atmosphereBonus = Number((ultrasPower + bowlBonus).toFixed(2));

  return {
    sectors,
    totalCapacity,
    activeCapacity,
    closedCapacity,
    closedSectorIds: Array.from(closedSet),
    vipTicketBoost,
    atmosphereBonus,
    hasEnclosedBowl,
    effectiveStadiumLevel: computeEquivalentStadiumLevel(sectors),
  };
}

/**
 * Upgrade cost (EUR) for a stadium sector from `currentTier` -> `currentTier + 1`.
 * Returns null if already at Tier 5.
 */
export function getStadiumSectorUpgradeCost(
  sectorId: StadiumSectorId,
  currentTier: number
): number | null {
  if (currentTier >= MAX_STADIUM_SECTOR_TIER) return null;
  const meta = STADIUM_SECTOR_META[sectorId];
  // Base cost curve for Tier 0->1, 1->2, 2->3, 3->4, 4->5
  const baseByNextTier: Record<number, number> = {
    1: 220_000,
    2: 650_000,
    3: 2_800_000,
    4: 11_500_000,
    5: 38_000_000,
  };
  const nextTier = Math.max(1, Math.min(MAX_STADIUM_SECTOR_TIER, Math.floor(currentTier) + 1));
  const raw = (baseByNextTier[nextTier] ?? 38_000_000) * meta.costMult;
  const step = raw >= 1_000_000 ? 50_000 : 10_000;
  return Math.round(raw / step) * step;
}

/**
 * Calendar duration in matchday weeks (~1 week per matchday) to upgrade a stadium sector.
 * Ranges from 4 weeks (~1 month) for corners/early tiers up to 24 weeks (~6 months) for Tier 5 Mega-Stand.
 */
export function getStadiumSectorUpgradeWeeks(
  sectorId: StadiumSectorId,
  currentTier: number
): number {
  const isCorner = STADIUM_SECTOR_META[sectorId].kind === 'CORNER';
  const nextTier = Math.max(1, Math.min(MAX_STADIUM_SECTOR_TIER, Math.floor(currentTier) + 1));
  const standWeeks: Record<number, number> = {
    1: 5,
    2: 8,
    3: 13,
    4: 18,
    5: 24,
  };
  const cornerWeeks: Record<number, number> = {
    1: 4,
    2: 6,
    3: 10,
    4: 14,
    5: 18,
  };
  return isCorner ? (cornerWeeks[nextTier] ?? 14) : (standWeeks[nextTier] ?? 18);
}

/**
 * Calendar duration in matchday weeks for Training, Academy, or Commercial facility upgrades (Lv.1..20).
 * Early levels: 4-7 weeks (~1-2 months), Mid: 9-15 weeks (~2.5-4 months), Mega Lv.15+: 18-28 weeks (~4.5-7 months).
 */
export function getFacilityConstructionWeeks(
  facilityKey: FacilityKey,
  currentLevel: number
): number {
  const lv = Math.max(1, Math.min(19, Math.floor(currentLevel)));
  const base =
    lv <= 4
      ? 4 + Math.floor(lv * 0.75) // 4..7 weeks
      : lv <= 9
      ? 8 + Math.floor((lv - 4) * 1.2) // 9..14 weeks
      : lv <= 14
      ? 15 + Math.floor((lv - 9) * 1.4) // 16..22 weeks
      : 22 + Math.floor((lv - 14) * 1.6); // 23..30 weeks
  const mult = facilityKey === 'stadium' ? 1.1 : facilityKey === 'commercial' ? 0.9 : 1.0;
  return Math.max(3, Math.round(base * mult));
}

const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatCalendarDateShort(date: Date, lang: 'id' | 'en' = 'id'): string {
  const d = date.getDate();
  const m = lang === 'en' ? MONTH_SHORT_EN[date.getMonth()] : MONTH_NAMES_ID[date.getMonth()].slice(0, 3);
  const y = date.getFullYear();
  return `${d} ${m} ${y}`;
}

/**
 * Estimates calendar start & completion labels for a project starting at (season, currentMatchday)
 * and lasting `weeksToAdd` weeks (~7 days per week).
 */
export function estimateConstructionDates(
  season: string,
  currentMatchday: number,
  weeksToAdd: number,
  totalMatchdays = 38,
  lang: 'id' | 'en' = 'id'
): { startedDateLabel: string; estimatedCompletionLabel: string } {
  const startDate = getMatchdayDate(season, Math.max(1, currentMatchday), totalMatchdays);
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + weeksToAdd * 7);
  return {
    startedDateLabel: formatCalendarDateShort(startDate, lang),
    estimatedCompletionLabel: formatCalendarDateShort(endDate, lang),
  };
}

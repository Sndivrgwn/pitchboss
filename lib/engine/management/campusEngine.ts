import type {
  CampusBuildingId,
  CampusId,
  Club,
  ClubCampusBuildings,
  Player,
  Position,
} from '@/lib/types/game';
import type { SponsorSlotType } from './economyEngine';

export const MAX_CAMPUS_BUILDING_TIER = 5;
export const MAX_SECONDARY_POSITIONS = 3;

export interface CampusBuildingMeta {
  id: CampusBuildingId;
  campus: CampusId;
  labelId: string;
  labelEn: string;
  shortCode: string;
  descId: string;
  descEn: string;
  costMult: number;
  effectSummaryId: (tier: number) => string;
  effectSummaryEn: (tier: number) => string;
}

export const CAMPUS_BUILDINGS_BY_CAMPUS: Record<CampusId, readonly CampusBuildingId[]> = {
  TRAINING: ['TR_PITCHES', 'TR_GYM', 'TR_MEDICAL', 'TR_ANALYTICS'],
  ACADEMY: ['AC_PITCHES', 'AC_SCOUTING', 'AC_DORMITORY', 'AC_COACHING'],
  COMMERCIAL: ['CM_SPONSOR_HQ', 'CM_MEGASTORE', 'CM_MEDIA', 'CM_MUSEUM'],
};

export const ALL_CAMPUS_BUILDING_IDS: readonly CampusBuildingId[] = [
  ...CAMPUS_BUILDINGS_BY_CAMPUS.TRAINING,
  ...CAMPUS_BUILDINGS_BY_CAMPUS.ACADEMY,
  ...CAMPUS_BUILDINGS_BY_CAMPUS.COMMERCIAL,
];

/**
 * Tiered Sponsor Slot Unlocking driven by Sponsorship HQ (`CM_SPONSOR_HQ`):
 * - Tier 1: 4 core kit slots
 * - Tier 2: 6 slots
 * - Tier 3: 8 slots
 * - Tier 4: 10 slots
 * - Tier 5: 12/12 full global portfolio
 */
export const SPONSOR_SLOT_REQUIRED_TIER: Record<SponsorSlotType, number> = {
  MAIN_JERSEY: 1,
  APPAREL: 1,
  SLEEVE: 1,
  BACK_SHORTS: 1,
  TRAINING_KIT: 2,
  OFFICIAL_SUPPLIER: 2,
  STADIUM_NAMING: 3,
  OFFICIAL_PARTNER: 3,
  MEDIA_BACKDROP: 4,
  DIGITAL_CONTENT: 4,
  REGIONAL_ASIA: 5,
  REGIONAL_GLOBAL: 5,
};

export const SPONSOR_SLOTS_BY_HQ_TIER: Record<number, number> = {
  1: 4,
  2: 6,
  3: 8,
  4: 10,
  5: 12,
};

export const CAMPUS_BUILDING_META: Record<CampusBuildingId, CampusBuildingMeta> = {
  // 1. TRAINING COMPLEX
  TR_PITCHES: {
    id: 'TR_PITCHES',
    campus: 'TRAINING',
    labelId: 'Lapangan Latihan Utama',
    labelEn: 'Training Pitches',
    shortCode: 'PITCH',
    descId: 'Lapangan latihan harian & arena indoor untuk mempercepat pertumbuhan OVR skuad.',
    descEn: 'Daily training pitches & indoor arena that accelerate weekly squad OVR growth.',
    costMult: 1.05,
    effectSummaryId: (t) => `Kecepatan tumbuh OVR +${(t - 1) * 18}%`,
    effectSummaryEn: (t) => `Weekly OVR growth +${(t - 1) * 18}%`,
  },
  TR_GYM: {
    id: 'TR_GYM',
    campus: 'TRAINING',
    labelId: 'Pusat Kebugaran & Gym',
    labelEn: 'Fitness & Gym Center',
    shortCode: 'GYM',
    descId: 'Fasilitas kebugaran & hidroterapi untuk mempercepat pemulihan stamina antar-laga.',
    descEn: 'Strength gym & hydrotherapy center speeding up match-to-match stamina recovery.',
    costMult: 0.95,
    effectSummaryId: (t) => `Pemulihan Stamina +${t * 3} poin/pekan`,
    effectSummaryEn: (t) => `Stamina recovery +${t * 3} pts/wk`,
  },
  TR_MEDICAL: {
    id: 'TR_MEDICAL',
    campus: 'TRAINING',
    labelId: 'Klinik Medis & Rehab',
    labelEn: 'Medical & Rehab Lab',
    shortCode: 'MED',
    descId: 'Pusat fisioterapi untuk mempercepat pemulihan cedera pemain secara signifikan.',
    descEn: 'Sports medicine & physio lab accelerating injury recovery timelines.',
    costMult: 1.0,
    effectSummaryId: (t) => `Peluang sembuh cepat ${(t - 1) * 15}% / pekan`,
    effectSummaryEn: (t) => `Fast injury recovery ${(t - 1) * 15}% / wk`,
  },
  TR_ANALYTICS: {
    id: 'TR_ANALYTICS',
    campus: 'TRAINING',
    labelId: 'Pusat Analitik & Taktik',
    labelEn: 'Tactical & Video Analysis Hub',
    shortCode: 'TACT',
    descId: 'Membuka program Latihan Posisi Alternatif, naikkan Adaptability, & bonus counter-taktik.',
    descEn: 'Unlocks Position Retraining slots, boosts Adaptability & sharpens tactical counter-play.',
    costMult: 1.1,
    effectSummaryId: (t) =>
      `${t >= 5 ? 3 : t >= 3 ? 2 : 1} slot Latihan Posisi • Counter +${(t * 0.12).toFixed(2)}`,
    effectSummaryEn: (t) =>
      `${t >= 5 ? 3 : t >= 3 ? 2 : 1} Position Retrain slots • Counter +${(t * 0.12).toFixed(2)}`,
  },

  // 2. YOUTH ACADEMY CAMPUS
  AC_PITCHES: {
    id: 'AC_PITCHES',
    campus: 'ACADEMY',
    labelId: 'Lapangan Akademi Muda',
    labelEn: 'Youth Training Pitches',
    shortCode: 'YPITCH',
    descId: 'Kompleks latihan U-18/U-21 untuk meningkatkan OVR awal lulusan akademi.',
    descEn: 'U-18/U-21 pitch complex raising starting OVR of new academy graduates.',
    costMult: 0.95,
    effectSummaryId: (t) => `Bonus OVR awal prospek +${t - 1}`,
    effectSummaryEn: (t) => `Prospect starting OVR +${t - 1}`,
  },
  AC_SCOUTING: {
    id: 'AC_SCOUTING',
    campus: 'ACADEMY',
    labelId: 'Kantor Pencari Bakat Muda',
    labelEn: 'Youth Scouting Office',
    shortCode: 'SCOUT',
    descId: 'Jaringan pemandu bakat nasional & diaspora untuk menaikkan peluang Wonderkid.',
    descEn: 'National & diaspora scouting network boosting Wonderkid & high-potential intake.',
    costMult: 1.15,
    effectSummaryId: (t) => `Bonus Potensi & peluang Wonderkid +${(t - 1) * 20}%`,
    effectSummaryEn: (t) => `Wonderkid & potential boost +${(t - 1) * 20}%`,
  },
  AC_DORMITORY: {
    id: 'AC_DORMITORY',
    campus: 'ACADEMY',
    labelId: 'Asrama & Sekolah Akademi',
    labelEn: 'Academy Dormitory & School',
    shortCode: 'DORM',
    descId: 'Menambah jumlah prospek baru setiap musim dan kapasitas asrama akademi.',
    descEn: 'Expands annual youth intake count and academy boarding capacity.',
    costMult: 0.9,
    effectSummaryId: (t) => `Intake ${t + 1} prospek/musim (maks ${12 + t * 2})`,
    effectSummaryEn: (t) => `Intake ${t + 1} prospects/season (max ${12 + t * 2})`,
  },
  AC_COACHING: {
    id: 'AC_COACHING',
    campus: 'ACADEMY',
    labelId: 'Pusat Pelatihan U-21',
    labelEn: 'Youth Coaching Lab',
    shortCode: 'COACH',
    descId: 'Mempercepat perkembangan OVR tahunan prospek selama berada di akademi.',
    descEn: 'Accelerates annual OVR growth for prospects developing inside the academy.',
    costMult: 1.0,
    effectSummaryId: (t) => `Tumbuh akademi +${1 + Math.floor(t / 2)}–${2 + t} OVR/musim`,
    effectSummaryEn: (t) => `Academy growth +${1 + Math.floor(t / 2)}–${2 + t} OVR/season`,
  },

  // 3. COMMERCIAL & MEDIA DISTRICT
  CM_SPONSOR_HQ: {
    id: 'CM_SPONSOR_HQ',
    campus: 'COMMERCIAL',
    labelId: 'Kantor Pusat Sponsor (HQ)',
    labelEn: 'Sponsorship & Commercial HQ',
    shortCode: 'SPON',
    descId: 'Membuka slot kontrak sponsor baru dari 4 slot hingga 12/12 portofolio global.',
    descEn: 'Unlocks additional sponsor contract slots from 4 up to 12/12 global portfolio.',
    costMult: 1.25,
    effectSummaryId: (t) => `${SPONSOR_SLOTS_BY_HQ_TIER[t] ?? 4}/12 Slot Sponsor Terbuka`,
    effectSummaryEn: (t) => `${SPONSOR_SLOTS_BY_HQ_TIER[t] ?? 4}/12 Sponsor Slots Unlocked`,
  },
  CM_MEGASTORE: {
    id: 'CM_MEGASTORE',
    campus: 'COMMERCIAL',
    labelId: 'Club Megastore & Retail',
    labelEn: 'Club Megastore & Retail',
    shortCode: 'SHOP',
    descId: 'Jaringan toko jersey resmi yang mendongkrak pendapatan merchandise mingguan.',
    descEn: 'Official club retail & jersey megastore boosting weekly merchandise revenue.',
    costMult: 1.05,
    effectSummaryId: (t) => `Pendapatan Merchandise +${(t - 1) * 18}%`,
    effectSummaryEn: (t) => `Merchandise revenue +${(t - 1) * 18}%`,
  },
  CM_MEDIA: {
    id: 'CM_MEDIA',
    campus: 'COMMERCIAL',
    labelId: 'Studio Media & Siaran',
    labelEn: 'Broadcast & Digital Studio',
    shortCode: 'MEDIA',
    descId: 'Produksi konten digital & sorotan klub yang mempercepat pertumbuhan Fanbase.',
    descEn: 'Digital content & broadcast studio accelerating global Fanbase growth.',
    costMult: 0.95,
    effectSummaryId: (t) => `Pertumbuhan Fanbase +${(t - 1) * 25}%`,
    effectSummaryEn: (t) => `Fanbase growth +${(t - 1) * 25}%`,
  },
  CM_MUSEUM: {
    id: 'CM_MUSEUM',
    campus: 'COMMERCIAL',
    labelId: 'Museum Klub & Fan Plaza',
    labelEn: 'Club Museum & Fan Plaza',
    shortCode: 'PLAZA',
    descId: 'Ruang warisan trofi & plaza suporter yang menjaga Fan Happiness & okupansi kandang.',
    descEn: 'Trophy museum & supporter plaza boosting baseline Fan Happiness & matchday buzz.',
    costMult: 0.9,
    effectSummaryId: (t) => `Stabilitas Mood Fans +${(t - 1) * 4}%`,
    effectSummaryEn: (t) => `Baseline Fan Mood +${(t - 1) * 4}%`,
  },
};

function distributeLegacyLevelTo4Buildings(legacyLv: number): [number, number, number, number] {
  const clamped = Math.max(4, Math.min(20, Math.round(Math.max(1, legacyLv))));
  const base = Math.max(1, Math.min(5, Math.floor(clamped / 4)));
  const rem = Math.max(0, clamped - base * 4);
  const arr: [number, number, number, number] = [base, base, base, base];
  for (let i = 0; i < rem && i < 4; i++) {
    arr[i] = Math.min(5, arr[i] + 1);
  }
  return arr;
}

/**
 * Save-safe initializer: derives initial 12 building tiers (Tier 1..5) from legacy
 * `club.facilities.training`, `academy`, and `commercial` (Lv.1..20).
 */
export function ensureClubCampusBuildings(club: Pick<Club, 'facilities' | 'campusBuildings'>): ClubCampusBuildings {
  if (club.campusBuildings) {
    return club.campusBuildings;
  }
  const trLv = club.facilities?.training ?? 1;
  const acLv = club.facilities?.academy ?? 1;
  const cmLv =
    typeof club.facilities?.commercial === 'number'
      ? club.facilities.commercial
      : Math.round(((club.facilities?.stadium ?? 1) + trLv) / 2);

  const [tr1, tr2, tr3, tr4] = distributeLegacyLevelTo4Buildings(trLv);
  const [ac1, ac2, ac3, ac4] = distributeLegacyLevelTo4Buildings(acLv);
  const [cm1, cm2, cm3, cm4] = distributeLegacyLevelTo4Buildings(cmLv);

  return {
    TR_PITCHES: tr1,
    TR_GYM: tr2,
    TR_MEDICAL: tr3,
    TR_ANALYTICS: tr4,
    AC_PITCHES: ac1,
    AC_SCOUTING: ac2,
    AC_DORMITORY: ac3,
    AC_COACHING: ac4,
    CM_SPONSOR_HQ: cm1,
    CM_MEGASTORE: cm2,
    CM_MEDIA: cm3,
    CM_MUSEUM: cm4,
  };
}

/**
 * Maps the 4 buildings in a campus (4..20) back to the legacy Lv.1..20 facility number.
 */
export function computeEquivalentCampusLevel(
  buildings: ClubCampusBuildings,
  campus: CampusId
): number {
  const ids = CAMPUS_BUILDINGS_BY_CAMPUS[campus];
  const sum = ids.reduce((s, id) => s + Math.max(1, Math.min(5, buildings[id] ?? 1)), 0);
  return Math.max(1, Math.min(20, sum));
}

export function getCampusBuildingUpgradeCost(
  buildingId: CampusBuildingId,
  currentTier: number
): number | null {
  if (currentTier >= MAX_CAMPUS_BUILDING_TIER) return null;
  const meta = CAMPUS_BUILDING_META[buildingId];
  const baseByNextTier: Record<number, number> = {
    2: 320_000,
    3: 1_450_000,
    4: 6_200_000,
    5: 22_000_000,
  };
  const nextTier = Math.max(2, Math.min(MAX_CAMPUS_BUILDING_TIER, Math.floor(currentTier) + 1));
  const raw = (baseByNextTier[nextTier] ?? 22_000_000) * meta.costMult;
  const step = raw >= 1_000_000 ? 50_000 : 10_000;
  return Math.round(raw / step) * step;
}

export function getCampusBuildingUpgradeWeeks(
  buildingId: CampusBuildingId,
  currentTier: number
): number {
  const nextTier = Math.max(2, Math.min(MAX_CAMPUS_BUILDING_TIER, Math.floor(currentTier) + 1));
  const weeksByNextTier: Record<number, number> = {
    2: 6,
    3: 10,
    4: 15,
    5: 22,
  };
  const mult = CAMPUS_BUILDING_META[buildingId].costMult >= 1.15 ? 1.1 : 1.0;
  return Math.round((weeksByNextTier[nextTier] ?? 15) * mult);
}

export function getRequiredSponsorHqTierForSlot(slot: SponsorSlotType): number {
  return SPONSOR_SLOT_REQUIRED_TIER[slot] ?? 1;
}

export function isSponsorSlotUnlocked(club: Pick<Club, 'facilities' | 'campusBuildings'>, slot: SponsorSlotType): boolean {
  const b = ensureClubCampusBuildings(club);
  return b.CM_SPONSOR_HQ >= getRequiredSponsorHqTierForSlot(slot);
}

export function getUnlockedSponsorSlotCount(club: Pick<Club, 'facilities' | 'campusBuildings'>): number {
  const b = ensureClubCampusBuildings(club);
  return SPONSOR_SLOTS_BY_HQ_TIER[b.CM_SPONSOR_HQ] ?? 4;
}

export interface ClubCampusEffects {
  trainingGrowthMult: number;
  staminaRecoveryBonus: number;
  injuryHealExtraChance: number;
  tacticalCounterBonus: number;
  retrainMaxSlots: number;
  retrainBaseWeeks: number;
  youthOvrBonus: number;
  youthWonderkidMult: number;
  academyAnnualIntake: number;
  academyMaxSize: number;
  academyAnnualGrowthBonus: number;
  merchBuildingMult: number;
  fanGrowthMult: number;
  fanHappinessFloorBonus: number;
}

export function getClubCampusEffects(club: Pick<Club, 'facilities' | 'campusBuildings'>): ClubCampusEffects {
  const b = ensureClubCampusBuildings(club);
  return {
    trainingGrowthMult: Number((1 + (b.TR_PITCHES - 1) * 0.18).toFixed(2)),
    staminaRecoveryBonus: b.TR_GYM * 3,
    injuryHealExtraChance: (b.TR_MEDICAL - 1) * 0.15,
    tacticalCounterBonus: Number((b.TR_ANALYTICS * 0.12).toFixed(2)),
    retrainMaxSlots: b.TR_ANALYTICS >= 5 ? 3 : b.TR_ANALYTICS >= 3 ? 2 : 1,
    retrainBaseWeeks: b.TR_ANALYTICS >= 5 ? 5 : b.TR_ANALYTICS === 4 ? 6 : b.TR_ANALYTICS === 3 ? 8 : b.TR_ANALYTICS === 2 ? 9 : 11,
    youthOvrBonus: b.AC_PITCHES - 1,
    youthWonderkidMult: Number((1 + (b.AC_SCOUTING - 1) * 0.2).toFixed(2)),
    academyAnnualIntake: b.AC_DORMITORY + 1, // 2..6 per season
    academyMaxSize: 12 + b.AC_DORMITORY * 2, // 14..22
    academyAnnualGrowthBonus: Math.floor((b.AC_COACHING - 1) / 2), // 0..2 extra OVR/season
    merchBuildingMult: Number((1 + (b.CM_MEGASTORE - 1) * 0.18).toFixed(2)),
    fanGrowthMult: Number((1 + (b.CM_MEDIA - 1) * 0.25).toFixed(2)),
    fanHappinessFloorBonus: (b.CM_MUSEUM - 1) * 4,
  };
}

// ---------------------------------------------------------------------------
// Stat-Based Position Retraining Program (Powered by Tactical & Video Hub)
// ---------------------------------------------------------------------------

const ADJACENT_RETRAIN_POOL: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['RB', 'CB', 'LM', 'LW', 'CDM'],
  RB: ['LB', 'CB', 'RM', 'RW', 'CDM'],
  CDM: ['CM', 'CB', 'LB', 'RB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'CF', 'ST', 'LW', 'RW', 'LM', 'RM'],
  LM: ['LW', 'LB', 'CM', 'RM', 'CAM'],
  RM: ['RW', 'RB', 'CM', 'LM', 'CAM'],
  LW: ['RW', 'LM', 'ST', 'CF', 'CAM'],
  RW: ['LW', 'RM', 'ST', 'CF', 'CAM'],
  CF: ['ST', 'CAM', 'LW', 'RW'],
  ST: ['CF', 'LW', 'RW', 'CAM'],
};

/**
 * Returns realistic alternative positions a player can be retrained into,
 * strictly respecting their position family and actual `atk`/`mid`/`def` stats!
 */
export function getEligibleRetrainPositions(player: Player): Position[] {
  if (player.position === 'GK') return [];
  if (player.secondaryPositions.length >= MAX_SECONDARY_POSITIONS) return [];

  const existing = new Set<Position>([player.position, ...player.secondaryPositions]);
  const candidates = ADJACENT_RETRAIN_POOL[player.position] ?? [];
  const ovr = player.overall;

  return candidates.filter((pos) => {
    if (existing.has(pos) || pos === 'GK') return false;
    // Stat gates relative to player OVR so training stays realistic (e.g. a pure CB with 35 ATK can't retrain to ST)
    if (pos === 'ST' || pos === 'CF') {
      return player.stats.atk >= Math.max(48, ovr - 12);
    }
    if (pos === 'LW' || pos === 'RW') {
      return player.stats.atk >= Math.max(46, ovr - 14) && player.stats.mid >= Math.max(45, ovr - 16);
    }
    if (pos === 'CAM') {
      return player.stats.mid >= Math.max(48, ovr - 12) && player.stats.atk >= Math.max(45, ovr - 16);
    }
    if (pos === 'CM' || pos === 'LM' || pos === 'RM') {
      return player.stats.mid >= Math.max(46, ovr - 14);
    }
    if (pos === 'CDM') {
      return player.stats.def >= Math.max(46, ovr - 14) && player.stats.mid >= Math.max(45, ovr - 16);
    }
    if (pos === 'CB' || pos === 'LB' || pos === 'RB') {
      return player.stats.def >= Math.max(46, ovr - 14);
    }
    return false;
  });
}

/**
 * Computes calendar weeks needed to retrain `player` into `targetPos`,
 * scaled by Tactical & Video Analysis Hub tier, player adaptability, and age.
 */
export function getRetrainDurationWeeks(
  player: Player,
  targetPos: Position,
  club: Pick<Club, 'facilities' | 'campusBuildings'>
): number {
  const { retrainBaseWeeks } = getClubCampusEffects(club);
  let weeks = retrainBaseWeeks;
  if (player.adaptability >= 82) weeks -= 1;
  else if (player.adaptability <= 55) weeks += 2;
  if (player.age <= 22) weeks -= 1;
  else if (player.age >= 30) weeks += 2;

  // Stat affinity adjustment: stronger relevant stat learns faster
  const relStat =
    ['ST', 'CF', 'LW', 'RW'].includes(targetPos)
      ? player.stats.atk
      : ['CB', 'LB', 'RB'].includes(targetPos)
      ? player.stats.def
      : player.stats.mid;
  if (relStat >= player.overall - 2) weeks -= 1;
  else if (relStat <= player.overall - 10) weeks += 1;

  return Math.max(3, Math.min(16, weeks));
}

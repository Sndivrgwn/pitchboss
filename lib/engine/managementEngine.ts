import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryEconomyIndex,
  getLeagueTierNumber,
  isEuNationality,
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
  evaluateCrossContinentWillingness,
  getLeagueDevelopmentSoftCap,
  getSoftCapGrowthMultiplier,
  isPlayerOnStrike,
  rollYouthPotentialByNation,
  tickPlayerStrikeWeekly,
} from '@/lib/engine/globalProgressionEngine';
import {
  getSponsorPoolForCountry,
  INTERNATIONAL_MEGA_SPONSORS,
  REGIONAL_SPONSOR_POOLS,
  type SponsorBrandGroup,
} from '@/lib/constants/sponsors';
import {
  DIASPORA_BY_COUNTRY,
  NON_LEAGUE_GLOBAL_REGEN_NATIONS,
  REGIONAL_ZONE_NAME_POOLS,
  STATIC_COUNTRY_NAME_POOLS,
  SURNAME_PARTICLES,
  pickWeightedItem,
} from '@/lib/constants/namePools';
import { getTransferWindowStatusForLeague } from '@/lib/utils/calendar';
import { normalizeNationalityCode } from '@/lib/utils/flags';
import {
  POSITIONS,
  type Club,
  type DomesticCupConfig,
  type DomesticCupFormat,
  type GrowthRate,
  type Player,
  type Position,
} from '@/lib/types/game';

export const GROWTH_RATE_LABELS: Record<GrowthRate, string> = {
  FAST: 'Cepat',
  STANDARD: 'Standar',
  SLOW: 'Lambat',
};

export function getPlayerGrowthRate(player: Pick<Player, 'id' | 'growthRate'>): GrowthRate {
  if (player.growthRate) return player.growthRate;
  let hash = 0;
  for (let i = 0; i < player.id.length; i++) {
    hash = (hash * 31 + player.id.charCodeAt(i)) >>> 0;
  }
  const mod = hash % 100;
  if (mod < 22) return 'FAST';
  if (mod < 78) return 'STANDARD';
  return 'SLOW';
}

export function ensurePlayerPotentialMetadata(player: Player): void {
  if (!player.growthRate) {
    player.growthRate = getPlayerGrowthRate(player);
  }
  if (player.basePotential === undefined) {
    player.basePotential = Math.max(player.overall, player.potential);
  }
  if (player.potential < player.overall) {
    player.potential = player.overall;
  }
}

export type TrainingFocus = 'BALANCED' | 'PHYSICAL' | 'ATTACK' | 'DEFENSE' | 'TACTICS';
export type FacilityKey = 'stadium' | 'training' | 'academy' | 'commercial';
export type SponsorTierId = 'SAFE' | 'BALANCED' | 'AMBITIOUS';
export type AutoPickMode = 'OVR' | 'FRESHNESS' | 'YOUTH' | 'FORM' | 'BALANCED' | 'LEAST_PLAYED';
export type SquadRole = 'KEY' | 'FIRST_TEAM' | 'ROTATION' | 'PROSPECT';

export const SQUAD_ROLE_LABELS: Record<SquadRole, string> = {
  KEY: 'Pemain Kunci',
  FIRST_TEAM: 'Tim Utama',
  ROTATION: 'Rotasi',
  PROSPECT: 'Prospek',
};

export type NewsCategory = 'CLUB' | 'TRANSFER' | 'MATCH' | 'OFFER';

export interface ClubNewsItem {
  id: string;
  season: string;
  matchday: number;
  category: NewsCategory;
  title: string;
  body: string;
  isBreaking?: boolean;
  read: boolean;
  relatedOfferId?: string;
  relatedPlayerId?: string;
  relatedClubId?: string;
}

export interface IncomingTransferOffer {
  id: string;
  season: string;
  matchday: number;
  expiresMatchday: number;
  offerType?: 'TRANSFER' | 'LOAN';
  wageSharePct?: number;
  playerId: string;
  playerName: string;
  playerPosition: Position;
  playerOvr: number;
  playerAge: number;
  fromClubId: string;
  fromClubName: string;
  fromLeagueName: string;
  offerFeeEur: number;
  marketValueEur: number;
  maxWillingFeeEur: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';
  message: string;
}

export interface PendingTransfer {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  feeEur: number;
  wageEur: number;
  contractYears: number;
  effectiveSeason: string;
  effectiveMatchday: number;
}

export interface Scout {
  id: string;
  name: string;
  nationality: string;
  stars: 1 | 2 | 3 | 4 | 5;
  judgingPotential: number; // 40..98
  weeklyWageEur: number;
  hiringFeeEur: number;
  status: 'IDLE' | 'ASSIGNED';
}

export interface ScoutAssignment {
  id: string;
  scoutId: string;
  scoutName: string;
  scoutStars: number;
  type: 'PLAYER' | 'SEARCH';
  startedMatchday: number;
  completesMatchday: number;
  targetPlayerId?: string;
  targetPlayerName?: string;
  searchZone?: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK';
  minAge?: number;
  maxAge?: number;
  minOvr?: number;
  maxOvr?: number;
  nationality?: string;
  maxMarketValueEur?: number;
}

export interface AutoTransferListConfig {
  enabled: boolean;
  maxOvr?: number;
  minAge?: number;
  maxPotential?: number;
  maxContractYears?: number;
  excludeStartingXi: boolean;
}

export const DEFAULT_AUTO_TRANSFER_LIST_CONFIG: AutoTransferListConfig = {
  enabled: false,
  maxOvr: 64,
  minAge: 31,
  maxPotential: 68,
  maxContractYears: 1,
  excludeStartingXi: true,
};

export function evaluateAutoTransferListIds(
  squad: Player[],
  club: Club,
  config: AutoTransferListConfig
): string[] {
  const xiIds = new Set(Object.values(club.tactics.lineup));
  const matched: string[] = [];
  for (const p of squad) {
    if (p.loanInfo) continue;
    if (config.excludeStartingXi && xiIds.has(p.id)) continue;
    const hitOvr = typeof config.maxOvr === 'number' && config.maxOvr > 0 && p.overall <= config.maxOvr;
    const hitAge = typeof config.minAge === 'number' && config.minAge > 0 && p.age >= config.minAge;
    const hitPot =
      typeof config.maxPotential === 'number' &&
      config.maxPotential > 0 &&
      p.potential <= config.maxPotential;
    const hitContract =
      typeof config.maxContractYears === 'number' &&
      config.maxContractYears > 0 &&
      p.contractYears <= config.maxContractYears;
    if (hitOvr || hitAge || hitPot || hitContract) {
      matched.push(p.id);
    }
  }
  return matched;
}

export interface ScoutReport {
  playerId: string;
  scoutName: string;
  scoutStars: number;
  matchday: number;
  season: string;
  expiresAfterSeason?: string; // Valid for 2 seasons (current + next)
  estimatedPotMin: number;
  estimatedPotMax: number;
  estimatedPotMid: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  summary: string;
}

export interface ScoutMissionRecord {
  id: string;
  type: 'PLAYER' | 'SEARCH';
  scoutName: string;
  scoutStars: number;
  season: string;
  matchday: number;
  expiresAfterSeason: string;
  criteriaLabel: string;
  reports: ScoutReport[];
}

export function getSeasonStartYear(season: string): number {
  const y = parseInt(season.split('/')[0], 10);
  return Number.isNaN(y) ? 2025 : y;
}

export function getScoutExpirySeason(scoutedSeason: string): string {
  const y = getSeasonStartYear(scoutedSeason);
  // Valid for 2 seasons: scoutedSeason (year y) and next season (year y+1)
  return `${y + 1}/${y + 2}`;
}

export function isScoutSeasonStillValid(scoutedSeason: string, currentSeason: string): boolean {
  const diff = getSeasonStartYear(currentSeason) - getSeasonStartYear(scoutedSeason);
  return diff < 2;
}

export function getScoutRemainingSeasons(scoutedSeason: string, currentSeason: string): number {
  const diff = getSeasonStartYear(currentSeason) - getSeasonStartYear(scoutedSeason);
  return Math.max(0, 2 - Math.max(0, diff));
}

function hashStringSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCOUT_POOL_BY_REGION: {
  nationality: string;
  firstNames: string[];
  lastNames: string[];
}[] = [
  {
    nationality: 'IDN',
    firstNames: ['Bambang', 'Hendra', 'Agus', 'Rudi', 'Dedi', 'Fajar', 'Yusuf', 'Bagus'],
    lastNames: ['Suryanto', 'Wijaya', 'Pratama', 'Santoso', 'Kurniawan', 'Nugroho', 'Saputra', 'Hidayat'],
  },
  {
    nationality: 'JPN',
    firstNames: ['Kenji', 'Hiroshi', 'Takashi', 'Satoshi', 'Daiki', 'Koji', 'Masato'],
    lastNames: ['Takahashi', 'Nakamura', 'Kobayashi', 'Yamamoto', 'Watanabe', 'Tanaka', 'Sato'],
  },
  {
    nationality: 'KOR',
    firstNames: ['Ji-hoon', 'Min-su', 'Sung-ho', 'Tae-yang', 'Hyun-woo', 'Dong-hyun'],
    lastNames: ['Park', 'Kim', 'Lee', 'Choi', 'Jung', 'Kang'],
  },
  {
    nationality: 'AUS',
    firstNames: ['Liam', 'Callum', 'Lachlan', 'Mitchell', 'Grant', 'Brett'],
    lastNames: ['O’Connor', 'Henderson', 'Gallagher', 'Reid', 'Campbell', 'Fraser'],
  },
  {
    nationality: 'ITA',
    firstNames: ['Marco', 'Lorenzo', 'Matteo', 'Alessandro', 'Fabio', 'Davide'],
    lastNames: ['Rossi', 'Conti', 'Moretti', 'Bianchi', 'Esposito', 'Romano'],
  },
  {
    nationality: 'POR',
    firstNames: ['Carlos', 'Tiago', 'Diogo', 'Rui', 'Nuno', 'Henrique'],
    lastNames: ['Mendes', 'Ferreira', 'Silva', 'Costa', 'Sousa', 'Almeida'],
  },
  {
    nationality: 'ESP',
    firstNames: ['Javier', 'Álvaro', 'Sergio', 'Raúl', 'Diego', 'Ignacio'],
    lastNames: ['Navarro', 'Domínguez', 'Vázquez', 'Serrano', 'Ortega', 'Morales'],
  },
  {
    nationality: 'GER',
    firstNames: ['Lukas', 'Stefan', 'Tobias', 'Florian', 'Markus', 'Matthias'],
    lastNames: ['Weber', 'Schneider', 'Fischer', 'Hoffmann', 'Richter', 'Bauer'],
  },
  {
    nationality: 'BRA',
    firstNames: ['Rafael', 'Lucas', 'Eduardo', 'Marcelo', 'Gustavo', 'Thiago'],
    lastNames: ['Oliveira', 'Pereira', 'Carvalho', 'Ribeiro', 'Martins', 'Barbosa'],
  },
  {
    nationality: 'NED',
    firstNames: ['Bram', 'Jeroen', 'Sander', 'Willem', 'Pieter', 'Daan'],
    lastNames: ['De Vries', 'Van Dijk', 'Bakker', 'Jansen', 'Visser', 'Smit'],
  },
  {
    nationality: 'FRA',
    firstNames: ['Julien', 'Thomas', 'Antoine', 'Romain', 'Nicolas', 'Cédric'],
    lastNames: ['Laurent', 'Moreau', 'Lefèvre', 'Mercier', 'Blanc', 'Garnier'],
  },
  {
    nationality: 'ENG',
    firstNames: ['Graham', 'Stuart', 'Paul', 'Gareth', 'Daniel', 'Callum'],
    lastNames: ['Taylor', 'Clarke', 'Bennett', 'Walker', 'Edwards', 'Harrison'],
  },
  {
    nationality: 'ARG',
    firstNames: ['Martín', 'Esteban', 'Pablo', 'Rodrigo', 'Federico', 'Matías'],
    lastNames: ['González', 'Fernández', 'Romero', 'Álvarez', 'Pereyra', 'Medina'],
  },
  {
    nationality: 'BEL',
    firstNames: ['Wouter', 'Kevin', 'Vincent', 'Joris', 'Pieter', 'Bram'],
    lastNames: ['Peeters', 'Janssens', 'Maes', 'De Smet', 'Willems', 'Vermeulen'],
  },
  {
    nationality: 'SCO',
    firstNames: ['Gordon', 'Alistair', 'Craig', 'Stuart', 'Fraser', 'Duncan'],
    lastNames: ['Ferguson', 'Campbell', 'Robertson', 'Stewart', 'Murray', 'MacLeod'],
  },
];

/**
 * Generates a season-rotating pool of 6 available scouts.
 * Both quality distribution (1★–5★) and pricing vary each season, with elite
 * 5★ world-class chief scouts scaling up to €80,000,000.
 */
export function generateAvailableScouts(season = '2025/2026'): Scout[] {
  const rand = createSeededRand(hashStringSeed(`pitchboss-scouts-${season}`));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

  // Varying yearly star quality profiles (always includes entry-level + rotating elite availability)
  const starProfiles: (1 | 2 | 3 | 4 | 5)[][] = [
    [1, 2, 3, 4, 4, 5],
    [1, 2, 3, 3, 4, 5],
    [1, 2, 2, 3, 5, 5],
    [2, 2, 3, 4, 5, 5],
    [1, 3, 3, 4, 4, 5],
    [1, 2, 3, 4, 5, 5],
  ];
  const starsList = pick(starProfiles);

  const tierConfig: Record<
    1 | 2 | 3 | 4 | 5,
    {
      judgingMin: number;
      judgingMax: number;
      feeMin: number;
      feeMax: number;
      wageMin: number;
      wageMax: number;
      regionIndices: number[];
    }
  > = {
    1: {
      judgingMin: 45,
      judgingMax: 55,
      feeMin: 250_000,
      feeMax: 650_000,
      wageMin: 2_500,
      wageMax: 5_500,
      regionIndices: [0, 1, 2],
    },
    2: {
      judgingMin: 58,
      judgingMax: 68,
      feeMin: 1_200_000,
      feeMax: 2_800_000,
      wageMin: 8_000,
      wageMax: 15_000,
      regionIndices: [0, 1, 2, 3],
    },
    3: {
      judgingMin: 71,
      judgingMax: 80,
      feeMin: 5_000_000,
      feeMax: 12_000_000,
      wageMin: 22_000,
      wageMax: 38_000,
      regionIndices: [1, 2, 3, 8, 9, 11, 13, 14],
    },
    4: {
      judgingMin: 83,
      judgingMax: 90,
      feeMin: 18_000_000,
      feeMax: 38_000_000,
      wageMin: 55_000,
      wageMax: 95_000,
      regionIndices: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    },
    5: {
      judgingMin: 92,
      judgingMax: 99,
      feeMin: 52_000_000,
      feeMax: 80_000_000,
      wageMin: 125_000,
      wageMax: 220_000,
      regionIndices: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    },
  };

  const usedNames = new Set<string>();
  const seasonSlug = season.replace(/[^0-9]/g, '');

  return starsList.map((stars, idx) => {
    const cfg = tierConfig[stars];
    const isTopEliteSlot = idx === starsList.length - 1 && stars === 5;
    const region = SCOUT_POOL_BY_REGION[pick(cfg.regionIndices)];

    let fullName = '';
    for (let attempt = 0; attempt < 10; attempt++) {
      const fn = pick(region.firstNames);
      const ln = pick(region.lastNames);
      const candidate = region.nationality === 'KOR' ? `${ln} ${fn}` : `${fn} ${ln}`;
      if (!usedNames.has(candidate)) {
        fullName = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!fullName) {
      fullName = `${pick(region.firstNames)} ${pick(region.lastNames)}`;
    }

    const tQuality = isTopEliteSlot ? 0.78 + rand() * 0.22 : rand();
    const judgingPotential = Math.min(
      99,
      Math.round(cfg.judgingMin + tQuality * (cfg.judgingMax - cfg.judgingMin))
    );
    const rawFee = cfg.feeMin + tQuality * (cfg.feeMax - cfg.feeMin);
    const step = rawFee >= 10_000_000 ? 1_000_000 : rawFee >= 1_000_000 ? 250_000 : 50_000;
    const hiringFeeEur = isTopEliteSlot && judgingPotential >= 98
      ? 80_000_000
      : Math.min(80_000_000, Math.round(rawFee / step) * step);
    const rawWage = cfg.wageMin + tQuality * (cfg.wageMax - cfg.wageMin);
    const weeklyWageEur = Math.round(rawWage / 1_000) * 1_000;

    return {
      id: `scout-${seasonSlug}-${idx + 1}`,
      name: fullName,
      nationality: region.nationality,
      stars,
      judgingPotential,
      weeklyWageEur,
      hiringFeeEur,
      status: 'IDLE',
    };
  });
}

export function evaluateScoutReportForPlayer(
  scout: Scout,
  player: Player,
  season: string,
  matchday: number
): ScoutReport {
  const marginByStars: Record<number, number> = {
    1: 11,
    2: 8,
    3: 5,
    4: 3,
    5: 1,
  };
  const margin = marginByStars[scout.stars] ?? 6;
  // Lower-quality scouts can misjudge true potential by up to ±margin
  const noise = Math.round((Math.random() - 0.5) * 2 * (margin * 0.85));
  const perceivedCenter = Math.max(
    player.overall,
    Math.min(99, player.potential + noise)
  );
  const estimatedPotMin = Math.max(player.overall, perceivedCenter - margin);
  const estimatedPotMax = Math.min(99, perceivedCenter + margin);
  const estimatedPotMid = Math.round((estimatedPotMin + estimatedPotMax) / 2);

  const grade: ScoutReport['grade'] =
    estimatedPotMid >= 86
      ? 'S'
      : estimatedPotMid >= 80
      ? 'A'
      : estimatedPotMid >= 74
      ? 'B'
      : estimatedPotMid >= 68
      ? 'C'
      : 'D';

  const summary =
    grade === 'S'
      ? `Bakat kelas dunia! ${player.name} dinilai memiliki potensi luar biasa (${estimatedPotMin}–${estimatedPotMax}).`
      : grade === 'A'
      ? `Prospek unggulan. ${player.name} berpotensi berkembang menjadi bintang utama (${estimatedPotMin}–${estimatedPotMax}).`
      : grade === 'B'
      ? `Pemain solid yang layak memperkuat skuad inti (estimasi potensi ${estimatedPotMin}–${estimatedPotMax}).`
      : grade === 'C'
      ? `Cocok sebagai pelapis atau rotasi skuad (estimasi potensi ${estimatedPotMin}–${estimatedPotMax}).`
      : `Potensi perkembangan terbatas menurut laporan ${scout.name} (${estimatedPotMin}–${estimatedPotMax}).`;

  return {
    playerId: player.id,
    scoutName: scout.name,
    scoutStars: scout.stars,
    matchday,
    season,
    expiresAfterSeason: getScoutExpirySeason(season),
    estimatedPotMin,
    estimatedPotMax,
    estimatedPotMid,
    grade,
    summary,
  };
}

export function resolveScoutSearchMission(
  scout: Scout,
  assignment: ScoutAssignment,
  allPlayers: Player[],
  userClubId: string,
  season: string,
  matchday: number
): ScoutReport[] {
  const zoneMatches = (pos: Position, zone: ScoutAssignment['searchZone']) => {
    if (!zone || zone === 'ALL') return true;
    if (zone === 'GK') return pos === 'GK';
    if (zone === 'DEF') return ['CB', 'LB', 'RB'].includes(pos);
    if (zone === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos);
    return ['LW', 'RW', 'CF', 'ST'].includes(pos);
  };

  const pool = allPlayers.filter((p) => {
    if (p.clubId === userClubId || p.clubId === EXTERNAL_CLUB_ID) return false;
    if (!zoneMatches(p.position, assignment.searchZone)) return false;
    if (assignment.minAge && p.age < assignment.minAge) return false;
    if (assignment.maxAge && p.age > assignment.maxAge) return false;
    if (assignment.minOvr && p.overall < assignment.minOvr) return false;
    if (assignment.maxOvr && p.overall > assignment.maxOvr) return false;
    if (
      assignment.nationality &&
      assignment.nationality !== 'ALL' &&
      p.nationality.toUpperCase() !== assignment.nationality.toUpperCase()
    ) {
      return false;
    }
    if (assignment.maxMarketValueEur && p.marketValue > assignment.maxMarketValueEur) return false;
    return true;
  });

  if (pool.length === 0) return [];

  // Higher-star scouts specialize in unearthing high-upside hidden gems & wonderkids (POT - OVR gap + youth)
  // rather than just returning already-famous high-OVR stars!
  const scored = pool
    .map((p) => {
      const upside = Math.max(0, p.potential - p.overall);
      const youthBonus = p.age <= 19 ? 10 : p.age <= 22 ? 6 : p.age <= 25 ? 2 : -4;
      const starAccuracy = scout.stars / 5;
      const trueScore =
        p.potential * (0.6 + starAccuracy * 0.55) +
        upside * (0.7 + starAccuracy * 1.1) +
        youthBonus * starAccuracy +
        Math.random() * (28 - scout.stars * 4.5);
      return { player: p, score: trueScore };
    })
    .sort((a, b) => b.score - a.score);

  const count = Math.min(scout.stars >= 4 ? 6 : 3, scored.length);
  return scored
    .slice(0, count)
    .map((x) => evaluateScoutReportForPlayer(scout, x.player, season, matchday));
}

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
export function estimateMatchAttendance(
  club: Club,
  ticketPriceEur: number,
  recentForm: ('W' | 'D' | 'L')[],
  trophyCount: number,
  competition: TicketCompetitionType = 'LEAGUE'
): AttendanceEstimate {
  const capacity = club.stadiumCapacity ?? 15000;
  // Base occupancy from reputation & stadium comfort (scales cleanly across Lv 1..20)
  let baseOcc = 0.36 + (club.reputation / 100) * 0.28 + club.facilities.stadium * 0.008;
  if (competition === 'INTERNATIONAL') baseOcc *= 1.16;
  else if (competition === 'CUP') baseOcc *= 1.04;
  else if (competition === 'FRIENDLY') baseOcc *= 0.52;

  // Form factor (-12% to +16%)
  const formScore = recentForm.reduce((acc, r) => acc + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0);
  const formFactor = 1 + formScore * 0.032;

  // History/Trophy factor (+3.5% per trophy won, capped at +25%)
  const historyFactor = 1 + Math.min(0.25, trophyCount * 0.035);

  // True non-linear price elasticity:
  // - Below ideal price: attracts more fans (capped at +25%)
  // - Above ideal price: exponential drop-off so maxing price empties the stadium and loses revenue!
  const idealPrice = getIdealTicketPrice(club, competition);
  const priceRatio = Math.max(0.2, ticketPriceEur / Math.max(1, idealPrice));
  const priceFactor =
    priceRatio <= 1
      ? Math.min(1.25, 1 + (1 - priceRatio) * 0.45)
      : Math.exp(-1.55 * Math.pow(priceRatio - 1, 1.35));

  const occupancy = Math.max(0.02, Math.min(0.99, baseOcc * formFactor * historyFactor * priceFactor));
  const expectedFans = Math.round(capacity * occupancy);
  const ticketRevenueEur = Math.round(expectedFans * ticketPriceEur);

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

export interface FriendlyMatch {
  id: string;
  matchIndex: number; // 1, 2, 3
  roundName: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  attendance?: number;
  ticketIncomeEur?: number;
}

export function generatePreSeasonFriendlies(
  userClub: Club,
  allClubs: Club[],
  season: string
): FriendlyMatch[] {
  const userCountry = getCountryByLeagueId(userClub.leagueId).code;
  const others = allClubs.filter((c) => c.id !== userClub.id);

  // Pick 1 local club & 2 overseas AFC clubs with comparable reputation
  const localPool = others
    .filter((c) => getCountryByLeagueId(c.leagueId).code === userCountry)
    .sort((a, b) => Math.abs(a.reputation - userClub.reputation) - Math.abs(b.reputation - userClub.reputation))
    .slice(0, 12)
    .sort(() => Math.random() - 0.5);

  const abroadPool = others
    .filter((c) => getCountryByLeagueId(c.leagueId).code !== userCountry)
    .sort((a, b) => Math.abs(a.reputation - userClub.reputation) - Math.abs(b.reputation - userClub.reputation))
    .slice(0, 24)
    .sort(() => Math.random() - 0.5);

  const opponents: Club[] = [];
  if (localPool[0]) opponents.push(localPool[0]);
  if (abroadPool[0]) opponents.push(abroadPool[0]);
  if (abroadPool[1]) opponents.push(abroadPool[1]);
  while (opponents.length < 3 && others.length > opponents.length) {
    const pick = others[Math.floor(Math.random() * others.length)];
    if (!opponents.some((o) => o.id === pick.id)) opponents.push(pick);
  }

  return opponents.slice(0, 3).map((opp, idx) => {
    const isHome = idx !== 1; // Match 1 Home, Match 2 Away, Match 3 Home
    return {
      id: `friendly-${season.replace('/', '-')}-${idx + 1}`,
      matchIndex: idx + 1,
      roundName: `Pra-Musim #${idx + 1}`,
      homeClubId: isHome ? userClub.id : opp.id,
      awayClubId: isHome ? opp.id : userClub.id,
      played: false,
    };
  });
}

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
  isInternationalEligibleOverride?: boolean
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
  const baseWeekly = getGlobalSponsorBaseWeeklyEur(club) * repScale * slotWeight * commercialMult;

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
      weeklyIncomeEur: Math.max(1500, Math.round((baseWeekly * 1.05) / 500) * 500),
      seasonBonusEur: Math.max(15_000, Math.round((baseWeekly * 4) / 5000) * 5000),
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
      weeklyIncomeEur: Math.max(1500, Math.round((baseWeekly * 0.92) / 500) * 500),
      seasonBonusEur: Math.max(25_000, Math.round((baseWeekly * 10) / 5000) * 5000),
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
      weeklyIncomeEur: Math.max(1500, Math.round((baseWeekly * 0.78 * intlWeeklyBoost) / 500) * 500),
      seasonBonusEur: Math.max(40_000, Math.round((baseWeekly * 18 * intlBonusBoost) / 5000) * 5000),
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
 * Player match bonus paid out by the club after winning or drawing a match.
 */
export function computeMatchPlayerBonusEur(
  weeklySquadWages: number,
  outcome: 'W' | 'D' | 'L'
): number {
  if (outcome === 'W') return Math.round((weeklySquadWages * 0.14) / 500) * 500;
  if (outcome === 'D') return Math.round((weeklySquadWages * 0.05) / 500) * 500;
  return 0;
}

/**
 * End-of-season Corporate Tax & Owner Dividend on large excess cash reserves.
 * Prevents multi-season cash hoarding for both User and AI clubs while preserving
 * a healthy operating reserve (€5M for Tier 1, €1.5M for Tier 2).
 */
export function computeEndOfSeasonTaxAndDividend(club: Club): number {
  const isTier1 = club.leagueId.endsWith('-liga-1');
  const reserveFloor = isTier1 ? 5_000_000 : 1_500_000;
  if (club.budget <= reserveFloor) return 0;

  const excess = club.budget - reserveFloor;
  const bracket1 = Math.min(excess, 15_000_000) * 0.14;
  const bracket2 = Math.min(Math.max(0, excess - 15_000_000), 40_000_000) * 0.22;
  const bracket3 = Math.max(0, excess - 55_000_000) * 0.3;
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

  const tierBase = isTier1 ? 30_000 : 12_500;
  return Math.round((tierBase * rankMult * repMult * progScale) / 500) * 500;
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
  return (
    Math.round(
      ((baseFan + starBoost) * trophyMult * stadiumMult * globalPrestigeMult * commercialMult) / 500
    ) * 500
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
      return computeEuropeanTvAndMeritEur(leagueId, rank, totalTeams);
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
export function generateDomesticCupsMatches(
  countryClubs: Club[],
  cupConfigs: DomesticCupConfig[],
  userClubId?: string | null
): CupMatch[] {
  const allMatches: CupMatch[] = [];

  cupConfigs.slice(0, 6).forEach((cfg, cupIdx) => {
    const mdOffset = cupIdx % 4;
    // Filter eligible clubs (exclude non-league clubs)
    const eligible = countryClubs.filter((c) => {
      if (c.leagueId.endsWith('-non-league')) return false;
      if (cfg.eligibleTiers && cfg.eligibleTiers.length > 0) {
        return cfg.eligibleTiers.includes(getLeagueTierNumber(c.leagueId));
      }
      if (cfg.eligibility === 'TIER_1_ONLY') return c.leagueId.endsWith('-liga-1');
      if (cfg.eligibility === 'TIER_2_ONLY') return c.leagueId.endsWith('-liga-2');
      return true;
    });

    // Dedicated Super Cup handling (2-team Final or 4-team Super Cup for ESP/ITA)
    if (cfg.isSuperCup) {
      if (eligible.length < 2) return;
      const topByRep = [...eligible].sort((a, b) => b.reputation - a.reputation);
      const isFourTeam = (cfg.countryCode === 'esp' || cfg.countryCode === 'ita') && topByRep.length >= 4;
      if (isFourTeam) {
        const picked = topByRep.slice(0, 4);
        allMatches.push(
          {
            id: `${cfg.id}-sf-1`,
            cupId: cfg.id,
            cupName: cfg.name,
            cupFormat: 'KNOCKOUT_SINGLE',
            cupPrizeEur: cfg.prizeEur,
            roundName: 'Semifinal',
            roundIndex: 4,
            matchdayTrigger: 2,
            homeClubId: picked[0].id,
            awayClubId: picked[3].id,
            played: false,
          },
          {
            id: `${cfg.id}-sf-2`,
            cupId: cfg.id,
            cupName: cfg.name,
            cupFormat: 'KNOCKOUT_SINGLE',
            cupPrizeEur: cfg.prizeEur,
            roundName: 'Semifinal',
            roundIndex: 4,
            matchdayTrigger: 2,
            homeClubId: picked[1].id,
            awayClubId: picked[2].id,
            played: false,
          }
        );
      } else {
        allMatches.push({
          id: `${cfg.id}-final-1`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: 'KNOCKOUT_SINGLE',
          cupPrizeEur: cfg.prizeEur,
          roundName: 'Final',
          roundIndex: 5,
          matchdayTrigger: 1,
          homeClubId: topByRep[0].id,
          awayClubId: topByRep[1].id,
          played: false,
        });
      }
      return;
    }

    if (eligible.length < 4) return;

    const userClub = userClubId ? eligible.find((c) => c.id === userClubId) : undefined;
    const others = eligible.filter((c) => c.id !== userClubId).sort(() => Math.random() - 0.5);

    if (cfg.format === 'GROUP_KNOCKOUT') {
      const targetCount = eligible.length >= 16 ? 16 : eligible.length >= 8 ? 8 : 4;
      const picked = userClub
        ? [userClub, ...others.slice(0, targetCount - 1)]
        : others.slice(0, targetCount);
      const shuffled = [...picked].sort(() => Math.random() - 0.5);
      const groupLetters = ['Grup A', 'Grup B', 'Grup C', 'Grup D'];
      const numGroups = Math.floor(shuffled.length / 4);
      const groupMds = [4 + mdOffset, 8 + mdOffset, 12 + mdOffset];

      for (let g = 0; g < numGroups; g++) {
        const gClubs = shuffled.slice(g * 4, g * 4 + 4);
        const gName = groupLetters[g] ?? `Grup ${g + 1}`;
        const rounds: [number, number][][] = [
          [
            [0, 1],
            [2, 3],
          ],
          [
            [0, 2],
            [1, 3],
          ],
          [
            [0, 3],
            [1, 2],
          ],
        ];
        rounds.forEach((pairs, rIdx) => {
          pairs.forEach(([hi, ai], pIdx) => {
            allMatches.push({
              id: `${cfg.id}-g${g}-m${rIdx + 1}-${pIdx + 1}`,
              cupId: cfg.id,
              cupName: cfg.name,
              cupFormat: cfg.format,
              cupPrizeEur: cfg.prizeEur,
              roundName: `Fase Grup (${gName})`,
              roundIndex: 0,
              groupName: gName,
              matchdayTrigger: groupMds[rIdx],
              homeClubId: gClubs[hi].id,
              awayClubId: gClubs[ai].id,
              played: false,
            });
          });
        });
      }
      return;
    }

    const maxSlots = eligible.length >= 32 ? 32 : eligible.length >= 16 ? 16 : eligible.length >= 8 ? 8 : 4;
    const selected = userClub
      ? [userClub, ...others.slice(0, maxSlots - 1)]
      : others.slice(0, maxSlots);
    const shuffled = [...selected].sort(() => Math.random() - 0.5);
    const pairCount = Math.floor(shuffled.length / 2);
    const roundIndex = pairCount >= 16 ? 1 : pairCount >= 8 ? 2 : pairCount >= 4 ? 3 : 4;
    const roundLabel =
      roundIndex === 1
        ? 'Babak 32 Besar'
        : roundIndex === 2
        ? 'Babak 16 Besar'
        : roundIndex === 3
        ? 'Perempat Final'
        : 'Semifinal';

    if (cfg.format === 'KNOCKOUT_TWO_LEGS') {
      const leg1Md = (roundIndex === 1 ? 5 : roundIndex === 2 ? 11 : roundIndex === 3 ? 17 : 23) + mdOffset;
      const leg2Md = leg1Md + 3;
      for (let i = 0; i < pairCount; i++) {
        const h = shuffled[i * 2];
        const a = shuffled[i * 2 + 1];
        if (!h || !a) continue;
        const tieId = `${cfg.id}-r${roundIndex}-t${i + 1}`;
        allMatches.push({
          id: `${tieId}-l1`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: `${roundLabel} (Leg 1)`,
          roundIndex,
          leg: 1,
          tieId,
          matchdayTrigger: leg1Md,
          homeClubId: h.id,
          awayClubId: a.id,
          played: false,
        });
        allMatches.push({
          id: `${tieId}-l2`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: `${roundLabel} (Leg 2)`,
          roundIndex,
          leg: 2,
          tieId,
          matchdayTrigger: leg2Md,
          homeClubId: a.id,
          awayClubId: h.id,
          played: false,
        });
      }
    } else {
      const md = (roundIndex === 1 ? 6 : roundIndex === 2 ? 12 : roundIndex === 3 ? 18 : 24) + mdOffset;
      for (let i = 0; i < pairCount; i++) {
        const h = shuffled[i * 2];
        const a = shuffled[i * 2 + 1];
        if (!h || !a) continue;
        allMatches.push({
          id: `${cfg.id}-r${roundIndex}-${i + 1}`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: roundLabel,
          roundIndex,
          matchdayTrigger: md,
          homeClubId: h.id,
          awayClubId: a.id,
          played: false,
        });
      }
    }
  });

  return allMatches;
}

/**
 * Generates the next round for a domestic cup once all matches of its current round are played.
 * Handles GROUP_KNOCKOUT (advances top 2 per group), KNOCKOUT_TWO_LEGS (2-leg ties + 1-leg final), and KNOCKOUT_SINGLE.
 */
export function generateNextCupRoundForCup(
  allMatchesForCup: CupMatch[],
  completedRoundIndex: number,
  cupName = 'Piala Domestik',
  cupId?: string,
  cupFormat: DomesticCupFormat = 'KNOCKOUT_SINGLE',
  cupPrizeEur?: number,
  cupIdx = 0
): CupMatch[] {
  const roundMatches = allMatchesForCup.filter((m) => m.roundIndex === completedRoundIndex);
  if (roundMatches.length === 0 || !roundMatches.every((m) => m.played)) return [];

  const mdOffset = cupIdx === 0 ? 0 : 1;
  const idPrefix = cupId ?? 'cup';

  if (completedRoundIndex === 0) {
    const groups = new Map<string, CupMatch[]>();
    for (const m of roundMatches) {
      const g = m.groupName ?? 'Grup A';
      const list = groups.get(g) ?? [];
      list.push(m);
      groups.set(g, list);
    }
    const groupNames = Array.from(groups.keys()).sort();
    const qualifiers: { first: string; second: string }[] = [];
    for (const gName of groupNames) {
      const gms = groups.get(gName) ?? [];
      const table = new Map<string, { id: string; pts: number; gd: number; gf: number }>();
      for (const m of gms) {
        const h = table.get(m.homeClubId) ?? { id: m.homeClubId, pts: 0, gd: 0, gf: 0 };
        const a = table.get(m.awayClubId) ?? { id: m.awayClubId, pts: 0, gd: 0, gf: 0 };
        const hg = m.homeGoals ?? 0;
        const ag = m.awayGoals ?? 0;
        h.gf += hg;
        h.gd += hg - ag;
        a.gf += ag;
        a.gd += ag - hg;
        if (hg > ag) h.pts += 3;
        else if (ag > hg) a.pts += 3;
        else {
          h.pts += 1;
          a.pts += 1;
        }
        table.set(h.id, h);
        table.set(a.id, a);
      }
      const ranked = Array.from(table.values()).sort(
        (x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf
      );
      if (ranked.length >= 2) {
        qualifiers.push({ first: ranked[0].id, second: ranked[1].id });
      }
    }
    if (qualifiers.length === 0) return [];
    const pairs: [string, string][] = [];
    for (let i = 0; i < qualifiers.length; i += 2) {
      if (qualifiers[i + 1]) {
        pairs.push([qualifiers[i].first, qualifiers[i + 1].second]);
        pairs.push([qualifiers[i + 1].first, qualifiers[i].second]);
      } else {
        pairs.push([qualifiers[i].first, qualifiers[i].second]);
      }
    }
    const nextIdx = pairs.length >= 4 ? 3 : pairs.length >= 2 ? 4 : 5;
    if (allMatchesForCup.some((m) => m.roundIndex === nextIdx)) return [];
    const nextName =
      nextIdx === 3 ? 'Perempat Final' : nextIdx === 4 ? 'Semifinal' : `Final ${cupName}`;
    const nextMd = (nextIdx === 3 ? 18 : nextIdx === 4 ? 24 : 30) + mdOffset;
    return pairs.map(([hId, aId], idx) => ({
      id: `${idPrefix}-r${nextIdx}-${idx + 1}`,
      cupId,
      cupName,
      cupFormat,
      cupPrizeEur,
      roundName: nextName,
      roundIndex: nextIdx,
      matchdayTrigger: nextMd,
      homeClubId: hId,
      awayClubId: aId,
      played: false,
    }));
  }

  const nextRoundIdx = completedRoundIndex + 1;
  if (nextRoundIdx > 5) return [];
  if (allMatchesForCup.some((m) => m.roundIndex === nextRoundIdx)) return [];

  const winners: string[] = [];
  if (cupFormat === 'KNOCKOUT_TWO_LEGS' && completedRoundIndex < 5) {
    const leg2Matches = roundMatches.filter((m) => m.leg === 2);
    for (const l2 of leg2Matches) {
      if (l2.winnerId) winners.push(l2.winnerId);
    }
  } else {
    for (const m of roundMatches) {
      if (m.winnerId) winners.push(m.winnerId);
    }
  }
  if (winners.length < 2) return [];

  const roundLabel =
    nextRoundIdx === 2
      ? 'Babak 16 Besar'
      : nextRoundIdx === 3
      ? 'Perempat Final'
      : nextRoundIdx === 4
      ? 'Semifinal'
      : `Final ${cupName}`;

  const next: CupMatch[] = [];
  const pairCount = Math.floor(winners.length / 2);

  if (cupFormat === 'KNOCKOUT_TWO_LEGS' && nextRoundIdx < 5) {
    const leg1Md = (nextRoundIdx === 2 ? 11 : nextRoundIdx === 3 ? 17 : 23) + mdOffset;
    const leg2Md = leg1Md + 3;
    for (let i = 0; i < pairCount; i++) {
      const tieId = `${idPrefix}-r${nextRoundIdx}-t${i + 1}`;
      next.push({
        id: `${tieId}-l1`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: `${roundLabel} (Leg 1)`,
        roundIndex: nextRoundIdx,
        leg: 1,
        tieId,
        matchdayTrigger: leg1Md,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      });
      next.push({
        id: `${tieId}-l2`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: `${roundLabel} (Leg 2)`,
        roundIndex: nextRoundIdx,
        leg: 2,
        tieId,
        matchdayTrigger: leg2Md,
        homeClubId: winners[i * 2 + 1],
        awayClubId: winners[i * 2],
        played: false,
      });
    }
  } else {
    const md =
      (nextRoundIdx === 2 ? 12 : nextRoundIdx === 3 ? 18 : nextRoundIdx === 4 ? 24 : 30) +
      mdOffset;
    for (let i = 0; i < pairCount; i++) {
      next.push({
        id: `${idPrefix}-r${nextRoundIdx}-${i + 1}`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: roundLabel,
        roundIndex: nextRoundIdx,
        matchdayTrigger: md,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      });
    }
  }

  return next;
}

/**
 * Generates initial Round of 32 bracket for Domestic Cup (ONLY clubs from the passed domestic country list).
 * Always guarantees userClubId is included in the bracket!
 */
export function generatePialaIndonesiaBracket(clubs: Club[], userClubId?: string | null): CupMatch[] {
  const userClub = userClubId ? clubs.find((c) => c.id === userClubId) : undefined;
  const others = clubs.filter((c) => c.id !== userClubId).sort(() => Math.random() - 0.5);
  const selected = userClub ? [userClub, ...others.slice(0, 31)] : others.slice(0, 32);
  const shuffled = [...selected].sort(() => Math.random() - 0.5);

  const matches: CupMatch[] = [];
  const pairCount = Math.floor(shuffled.length / 2);
  for (let i = 0; i < pairCount; i++) {
    const h = shuffled[i * 2];
    const a = shuffled[i * 2 + 1];
    if (!h || !a) continue;
    matches.push({
      id: `cup-r1-${i + 1}`,
      roundName: pairCount >= 16 ? 'Babak 32 Besar' : 'Babak 16 Besar',
      roundIndex: pairCount >= 16 ? 1 : 2,
      matchdayTrigger: 6,
      homeClubId: h.id,
      awayClubId: a.id,
      played: false,
    });
  }
  return matches;
}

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

  const progScale = 1 + Math.min(0.85, (seasonNumber - 1) * 0.06);
  const eliteBrandMult =
    club.reputation > 78 ? 1 + (club.reputation - 78) * 0.032 : 1.0;
  const repScale =
    (0.75 + (club.reputation / 100) * 0.55 + Math.min(0.45, trophyCount * 0.055)) *
    clubRankMultiplier *
    progScale *
    eliteBrandMult;
  const totalBaseWeekly = (isL1 ? 24_000 : 11_000) * repScale * TOTAL_SPONSOR_SLOT_WEIGHT;
  return Math.max(50_000, Math.round((totalBaseWeekly * 10) / 5_000) * 5_000);
}

export function generateNextCupRound(
  prevMatches: CupMatch[],
  cupName = 'Piala Domestik'
): CupMatch[] {
  const winners = prevMatches.map((m) => m.winnerId).filter((id): id is string => Boolean(id));
  if (winners.length < 2) return [];
  const nextRoundIdx = (prevMatches[0]?.roundIndex ?? 1) + 1;
  const roundNames: Record<number, { name: string; md: number }> = {
    2: { name: 'Babak 16 Besar', md: 12 },
    3: { name: 'Perempat Final', md: 18 },
    4: { name: 'Semifinal', md: 24 },
    5: { name: `Final ${cupName}`, md: 30 },
  };
  const meta = roundNames[nextRoundIdx];
  if (!meta) return [];

  const next: CupMatch[] = [];
  for (let i = 0; i < Math.floor(winners.length / 2); i++) {
    next.push({
      id: `cup-r${nextRoundIdx}-${i + 1}`,
      roundName: meta.name,
      roundIndex: nextRoundIdx,
      matchdayTrigger: meta.md,
      homeClubId: winners[i * 2],
      awayClubId: winners[i * 2 + 1],
      played: false,
    });
  }
  return next;
}

export function generateManagerJobOffers(
  clubs: Club[],
  leagues: { id: string; name: string }[],
  currentClubId: string,
  managerRep: number,
  currentLeagueId?: string
): JobOffer[] {
  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const currentCountry = currentLeagueId ? getCountryByLeagueId(currentLeagueId).code : '';

  const eligible = clubs.filter(
    (c) =>
      c.id !== currentClubId &&
      c.reputation <= managerRep + 15 &&
      c.reputation >= Math.max(52, managerRep - 14)
  );

  // Mix of domestic & overseas AFC clubs so managers can receive international offers across Asia!
  const domestic = eligible
    .filter((c) => getCountryByLeagueId(c.leagueId).code === currentCountry)
    .sort(() => Math.random() - 0.5);
  const abroad = eligible
    .filter((c) => getCountryByLeagueId(c.leagueId).code !== currentCountry)
    .sort(() => Math.random() - 0.5);

  const picked: Club[] = [];
  if (domestic[0]) picked.push(domestic[0]);
  if (abroad[0]) picked.push(abroad[0]);
  if (abroad[1]) picked.push(abroad[1]);
  if (domestic[1] && picked.length < 4) picked.push(domestic[1]);
  for (const c of [...abroad, ...domestic]) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => p.id === c.id)) picked.push(c);
  }

  return picked.map((c) => {
    const isAbroad = currentCountry && getCountryByLeagueId(c.leagueId).code !== currentCountry;
    const isTier1 = c.leagueId.endsWith('-liga-1');
    return {
      id: `job-${c.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      clubId: c.id,
      clubName: c.name,
      leagueId: c.leagueId,
      leagueName: leagueNameMap.get(c.leagueId) ?? 'Liga AFC',
      budgetEur: c.budget,
      reputation: c.reputation,
      reason: isAbroad
        ? `Klub luar negeri (${leagueNameMap.get(c.leagueId) ?? 'AFC'}) tertarik dengan reputasi internasional Anda dan siap merekrut segera.`
        : isTier1
        ? 'Manajemen terkesan dengan reputasi Anda dan menawarkan kursi pelatih di kasta tertinggi.'
        : 'Klub mencari manajer ambisius untuk membawa mereka promosi ke kasta utama.',
    };
  });
}

export interface TransferNewsItem {
  id: string;
  season: string;
  matchday: number;
  playerName: string;
  position: Position;
  fromClubName: string;
  toClubName: string;
  feeEur: number;
  type: 'TRANSFER' | 'LOAN' | 'FREE_AGENT' | 'PROMOTED_YOUTH' | 'FACILITY';
}

export interface YouthProspect {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: Position;
  secondaryPositions: Position[];
  adaptability: number;
  overall: number;
  potential: number;
  stats: Player['stats'];
}

export interface TransferNegotiationResult {
  accepted: boolean;
  reason: string;
  counterFeeEur?: number;
  counterWageEur?: number;
}

export function isTransferWindowOpen(
  matchday: number,
  season = '2025/2026',
  totalMatchdays = 38,
  leagueId?: string
): boolean {
  // Calendar-driven windows: 1 July – 1 September & 1 January – 1 February
  return getTransferWindowStatusForLeague(season, matchday, totalMatchdays, leagueId).open;
}

export function getFacilityUpgradeCost(key: FacilityKey, currentLevel: number): number | null {
  return getGlobalFacilityUpgradeCost(key, currentLevel, MAX_FACILITY_LEVEL);
}

export function evaluateTransferOffer(
  player: Player,
  sellerClub: Club | undefined,
  buyerClub: Club,
  offerFeeEur: number,
  offerWageEur: number
): TransferNegotiationResult {
  if (offerFeeEur > buyerClub.budget) {
    return {
      accepted: false,
      reason: 'Anggaran klub tidak mencukupi untuk biaya transfer ini.',
    };
  }

  // Free Agent signing
  if (player.loanInfo) {
    return {
      accepted: false,
      reason: `${player.name} sedang menjalani masa pinjaman di ${player.loanInfo.toClubName} dan tidak dapat dibeli langsung saat ini.`,
    };
  }
  if (!sellerClub || player.clubId === null) {
    const ovrMarketFloor = Math.round(
      computeRealisticWeeklyWage(player.marketValue, player.overall, player.id) * 0.85
    );
    const baseRef = Math.max(player.wage, ovrMarketFloor);
    const minWage = Math.max(300, Math.round(baseRef * 0.92));
    const repGap = player.overall - buyerClub.reputation;
    if (repGap > 14 && offerWageEur < Math.round(baseRef * 1.25)) {
      return {
        accepted: false,
        reason: `${player.name} merasa reputasi klub masih di bawah levelnya. Tawarkan gaji lebih tinggi.`,
        counterWageEur: Math.round((baseRef * 1.3) / 50) * 50,
      };
    }
    if (offerWageEur < minWage) {
      return {
        accepted: false,
        reason: `Gaji yang ditawarkan terlalu rendah bagi ${player.name}.`,
        counterWageEur: Math.round((minWage * 1.05) / 50) * 50,
      };
    }
    return {
      accepted: true,
      reason: `${player.name} sepakat bergabung sebagai Free Agent!`,
    };
  }

  // Club-to-club transfer valuation: Starting XI / Key Stars cost 2x-3x Market Value!
  const askingPrice = computeSellerAskingPriceEur(player, sellerClub);

  if (offerFeeEur < askingPrice) {
    return {
      accepted: false,
      reason: `${sellerClub.name} menolak tawaran. Mereka mematok harga tinggi untuk pemain ini.`,
      counterFeeEur: askingPrice,
    };
  }

  const willingness = evaluateCrossContinentWillingness(player, sellerClub, buyerClub, offerWageEur);
  if (!willingness.willing) {
    return {
      accepted: false,
      reason: willingness.reason ?? `${player.name} menolak pindah ke ${buyerClub.name}.`,
      counterWageEur: willingness.requiredWageEur,
    };
  }

  const ovrMarketFloor = Math.round(
    computeRealisticWeeklyWage(player.marketValue, player.overall, player.id) * 0.85
  );
  const minWage = Math.max(350, Math.round(Math.max(player.wage, ovrMarketFloor) * 1.05));
  if (offerWageEur < minWage) {
    return {
      accepted: false,
      reason: `Klub penjual setuju, namun ${player.name} meminta kenaikan gaji agar mau pindah.`,
      counterWageEur: Math.round((minWage * 1.05) / 50) * 50,
    };
  }

  return {
    accepted: true,
    reason: `Kesepakatan tercapai! ${player.name} resmi pindah dari ${sellerClub.name} ke ${buyerClub.name}.`,
  };
}

export const EXTERNAL_CLUB_ID = 'external-abroad';

export function getFreeAgentSigningBonusEur(player: Player): number {
  return Math.max(5_000, Math.round((player.marketValue * 0.15) / 5_000) * 5_000);
}

/**
 * Computes realistic Club-to-Club Asking Price:
 * - Starting XI core players are priced at 1.95x - 2.45x Market Value.
 * - Untouchable franchise stars (Starting XI + OVR >= 80 or young star <= 24 w/ OVR >= 74 + >= 2 yrs contract)
 *   are priced at 2.45x - 3.00x Market Value so hoarding superstars requires genuine mega-bids!
 * - Expiring contracts (<= 1 yr) or unhappy/striking players reduce the asking price realistically.
 */
export function computeSellerAskingPriceEur(player: Player, sellerClub: Club): number {
  const isStarter = Object.values(sellerClub.tactics.lineup).includes(player.id);
  const isYoungStar = player.age <= 24 && (player.overall >= 74 || player.potential >= 84);
  const isEliteStar = player.overall >= 80;

  let roleMult = 1.15;
  if (isStarter) {
    if ((isEliteStar || isYoungStar) && player.contractYears >= 2) {
      roleMult = player.overall >= 86 ? 2.85 : 2.55;
    } else {
      roleMult = 2.05;
    }
  }

  const contractFactor =
    player.contractYears <= 1 ? 0.68 : player.contractYears >= 4 ? 1.12 : player.contractYears === 3 ? 1.05 : 1.0;
  const sellerFinancialFactor =
    sellerClub.budget < 120_000 ? 0.85 : sellerClub.budget > 20_000_000 ? 1.08 : 1.0;
  const unhappyDiscount =
    player.ambition?.status === 'ON_STRIKE'
      ? 0.78
      : player.ambition?.status === 'TRANSFER_REQUESTED'
      ? 0.86
      : 1.0;

  if (typeof player.ambition?.agreedAskingPriceEur === 'number') {
    return Math.max(25_000, Math.round(player.ambition.agreedAskingPriceEur / 5_000) * 5_000);
  }

  const combinedMult = Math.min(3.0, Math.max(0.7, roleMult * contractFactor * sellerFinancialFactor * unhappyDiscount));
  const raw = player.marketValue * combinedMult;
  const step = raw >= 10_000_000 ? 100_000 : 5_000;
  return Math.max(25_000, Math.round(raw / step) * step);
}

/**
 * Stage 1 of 2-stage Transfer Negotiation: Club-to-Club Transfer Fee
 */
export function evaluateClubTransferBid(
  player: Player,
  sellerClub: Club | undefined,
  buyerClub: Club,
  offerFeeEur: number
): TransferNegotiationResult {
  if (offerFeeEur > buyerClub.budget) {
    return {
      accepted: false,
      reason: 'Anggaran kas klub tidak mencukupi untuk biaya transfer ini.',
    };
  }
  if (player.loanInfo) {
    return {
      accepted: false,
      reason: `${player.name} sedang menjalani masa pinjaman di ${player.loanInfo.toClubName} dan tidak dapat dibeli langsung saat ini.`,
    };
  }
  if (!sellerClub || player.clubId === null) {
    return {
      accepted: true,
      reason: `${player.name} berstatus Free Agent. Lanjut ke negosiasi kontrak pemain.`,
    };
  }

  // Reputation gate: superstar won't even enter talks with a club far below their level
  if (player.overall - buyerClub.reputation > 15) {
    return {
      accepted: false,
      reason: `${player.name} (OVR ${player.overall}) menolak pindah karena reputasi ${buyerClub.name} (${buyerClub.reputation}) masih jauh di bawah ambisi kariernya.`,
    };
  }

  const askingPrice = computeSellerAskingPriceEur(player, sellerClub);

  if (offerFeeEur < askingPrice) {
    const isStarter = Object.values(sellerClub.tactics.lineup).includes(player.id);
    return {
      accepted: false,
      reason: isStarter
        ? `${sellerClub.name} menganggap ${player.name} sebagai pemain inti dan hanya mau melepas di harga premium.`
        : `${sellerClub.name} menolak tawaran ini dan meminta biaya transfer yang lebih tinggi.`,
      counterFeeEur: askingPrice,
    };
  }

  return {
    accepted: true,
    reason: `${sellerClub.name} menyetujui biaya transfer! Sekarang negosiasikan kontrak langsung dengan ${player.name}.`,
  };
}

/**
 * Stage 2 of 2-stage Transfer Negotiation (and Contract Renewal):
 * Wage + Contract Duration + Squad Role with the Player.
 */
export function evaluatePlayerContractOffer(
  player: Player,
  buyerClub: Club,
  offerWageEur: number,
  years: number,
  squadRole: SquadRole,
  isRenewal = false
): TransferNegotiationResult {
  // Reputation gate for incoming transfers & free agents
  if (!isRenewal && player.overall - buyerClub.reputation > 15) {
    return {
      accepted: false,
      reason: `${player.name} (OVR ${player.overall}) menolak bergabung karena reputasi ${buyerClub.name} (${buyerClub.reputation}) belum sesuai dengan level kariernya.`,
    };
  }

  // Free Agent signing-on bonus budget check (15% of market value)
  if (!isRenewal && player.clubId === null) {
    const signingBonus = getFreeAgentSigningBonusEur(player);
    if (buyerClub.budget < signingBonus) {
      return {
        accepted: false,
        reason: `Anggaran kas klub tidak cukup untuk membayar Biaya Tanda Tangan / Agen ${player.name}.`,
      };
    }
  }
  // Determine preferred squad role based on player OVR vs club reputation
  const expectedTier = player.overall - (buyerClub.reputation - 4);
  const roleRank: Record<SquadRole, number> = {
    PROSPECT: 1,
    ROTATION: 2,
    FIRST_TEAM: 3,
    KEY: 4,
  };
  const desiredRole: SquadRole =
    expectedTier >= 5
      ? 'KEY'
      : expectedTier >= -1
      ? 'FIRST_TEAM'
      : player.age <= 21
      ? 'PROSPECT'
      : 'ROTATION';

  const roleGap = roleRank[desiredRole] - roleRank[squadRole];
  if (roleGap >= 2 && player.age >= 22) {
    return {
      accepted: false,
      reason: `${player.name} menolak peran "${SQUAD_ROLE_LABELS[squadRole]}". Ia menginginkan minimal peran "${SQUAD_ROLE_LABELS[desiredRole]}".`,
      counterWageEur: Math.round((Math.max(player.wage, offerWageEur) * 1.15) / 50) * 50,
    };
  }

  // Anti-exploit OVR Market Wage Floor: high-OVR players on old cheap contracts still demand market-rate wages!
  const ovrMarketFloor = Math.round(
    computeRealisticWeeklyWage(player.marketValue, player.overall, player.id) * 0.85
  );
  const wageBase = Math.max(player.wage, ovrMarketFloor);

  let baseExpected = isRenewal
    ? getExpectedRenewalWage(player).expectedWageEur
    : Math.max(350, Math.round((wageBase * (player.clubId === null ? 0.95 : 1.08)) / 50) * 50);

  // Role modifier: offering a higher role makes the player accept slightly less wage; lower role demands more
  if (roleGap < 0) baseExpected = Math.round((baseExpected * 0.94) / 50) * 50;
  else if (roleGap === 1) baseExpected = Math.round((baseExpected * 1.12) / 50) * 50;

  // Club reputation gap for incoming players
  if (!isRenewal) {
    const repGap = player.overall - buyerClub.reputation;
    if (repGap > 12) {
      baseExpected = Math.round((baseExpected * 1.25) / 50) * 50;
    }
  }

  // Long-term lock-in premium for young/prime players (4-5 yrs demands +8%/+14% more); veterans accept slight discount
  if (years >= 4 && player.age >= 29) {
    baseExpected = Math.round((baseExpected * 0.95) / 50) * 50;
  } else if (years === 4 && player.age <= 27) {
    baseExpected = Math.round((baseExpected * 1.08) / 50) * 50;
  } else if (years >= 5 && player.age <= 27) {
    baseExpected = Math.round((baseExpected * 1.14) / 50) * 50;
  }

  if (offerWageEur < Math.round(baseExpected * 0.94)) {
    return {
      accepted: false,
      reason: `${player.name} merasa tawaran gaji masih terlalu rendah untuk peran ${SQUAD_ROLE_LABELS[squadRole]}.`,
      counterWageEur: baseExpected,
    };
  }

  return {
    accepted: true,
    reason: isRenewal
      ? `${player.name} resmi memperpanjang kontrak ${years} tahun sebagai ${SQUAD_ROLE_LABELS[squadRole]}!`
      : `${player.name} menyetujui kontrak ${years} tahun sebagai ${SQUAD_ROLE_LABELS[squadRole]}!`,
  };
}

const GLOBAL_FOREIGN_BUYERS: {
  minOvr: number;
  clubs: { name: string; league: string }[];
}[] = [
  {
    minOvr: 85,
    clubs: [
      { name: 'Real Madrid', league: 'La Liga (Spanyol)' },
      { name: 'Manchester City', league: 'Premier League (Inggris)' },
      { name: 'Bayern Munich', league: 'Bundesliga (Jerman)' },
      { name: 'Paris Saint-Germain', league: 'Ligue 1 (Prancis)' },
      { name: 'Liverpool FC', league: 'Premier League (Inggris)' },
      { name: 'Arsenal FC', league: 'Premier League (Inggris)' },
      { name: 'Inter Milan', league: 'Serie A (Italia)' },
      { name: 'FC Barcelona', league: 'La Liga (Spanyol)' },
    ],
  },
  {
    minOvr: 78,
    clubs: [
      { name: 'Bayer Leverkusen', league: 'Bundesliga (Jerman)' },
      { name: 'Atalanta BC', league: 'Serie A (Italia)' },
      { name: 'SL Benfica', league: 'Liga Portugal' },
      { name: 'Sporting CP', league: 'Liga Portugal' },
      { name: 'AFC Ajax', league: 'Eredivisie (Belanda)' },
      { name: 'Brighton & Hove Albion', league: 'Premier League (Inggris)' },
      { name: 'Sevilla FC', league: 'La Liga (Spanyol)' },
      { name: 'Olympique Lyonnais', league: 'Ligue 1 (Prancis)' },
    ],
  },
  {
    minOvr: 70,
    clubs: [
      { name: 'Feyenoord Rotterdam', league: 'Eredivisie (Belanda)' },
      { name: 'Celtic FC', league: 'Scottish Premiership' },
      { name: 'Club Brugge', league: 'Belgian Pro League' },
      { name: 'KRC Genk', league: 'Belgian Pro League' },
      { name: 'RSC Anderlecht', league: 'Belgian Pro League' },
      { name: 'FC Basel', league: 'Swiss Super League' },
      { name: 'LA Galaxy', league: 'MLS (Amerika Serikat)' },
      { name: 'Al-Qadsiah FC', league: 'Liga Luar Negeri' },
    ],
  },
  {
    minOvr: 0,
    clubs: [
      { name: 'FK Crvena Zvezda', league: 'Liga Eropa' },
      { name: 'Ferencvaros TC', league: 'Liga Eropa' },
      { name: 'SK Slavia Praha', league: 'Liga Eropa' },
      { name: 'FC Copenhagen', league: 'Liga Eropa' },
      { name: 'Klub Liga Luar Negeri', league: 'Liga Internasional' },
    ],
  },
];

function pickExternalBuyerForPlayer(player: Player): { name: string; league: string } {
  const tier =
    GLOBAL_FOREIGN_BUYERS.find((t) => player.overall >= t.minOvr) ??
    GLOBAL_FOREIGN_BUYERS[GLOBAL_FOREIGN_BUYERS.length - 1];
  return tier.clubs[Math.floor(Math.random() * tier.clubs.length)];
}

/**
 * Generates realistic incoming transfer offers from AI clubs (and European/Global clubs for star/expensive players)
 * for user's players during open transfer windows.
 */
export function generateIncomingOffersForUserClub(
  userClub: Club,
  userSquad: Player[],
  allClubs: Club[],
  leagues: { id: string; name: string }[],
  existingOffers: IncomingTransferOffer[],
  season: string,
  matchday: number,
  transferListedIds: string[] = []
): { offers: IncomingTransferOffer[]; news: ClubNewsItem[] } {
  if (!isTransferWindowOpen(matchday, season)) return { offers: [], news: [] };

  const pendingOffers = existingOffers.filter((o) => o.status === 'PENDING');
  if (pendingOffers.length >= 6) return { offers: [], news: [] };

  const pendingPlayerIds = new Set(pendingOffers.map((o) => o.playerId));
  const listedSet = new Set(transferListedIds);
  const listedCandidates = userSquad.filter(
    (p) => listedSet.has(p.id) && !pendingPlayerIds.has(p.id) && p.injuryWeeks === 0 && !p.loanInfo
  );

  // Guard squad floor for unsolicited bids, but always allow bids for explicitly transfer-listed players down to 20
  if (listedCandidates.length === 0 && userSquad.length <= MIN_SQUAD_SIZE) {
    return { offers: [], news: [] };
  }
  if (userSquad.length <= 20) return { offers: [], news: [] };

  // Much higher trigger chance when user actively listed players on Transfer List!
  const triggerChance =
    listedCandidates.length > 0 ? 0.96 : matchday === 1 || matchday === 17 ? 0.8 : 0.45;
  if (Math.random() > triggerChance) return { offers: [], news: [] };

  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const offers: IncomingTransferOffer[] = [];
  const news: ClubNewsItem[] = [];

  // Build candidate queue: prioritize transfer-listed players (up to 2 offers/matchday), otherwise 1 unsolicited bid (permanent or loan)
  const pool =
    listedCandidates.length > 0
      ? [...listedCandidates].sort(() => Math.random() - 0.5)
      : userSquad
          .filter((p) => !pendingPlayerIds.has(p.id) && p.injuryWeeks === 0 && !p.loanInfo)
          .sort((a, b) => {
            const scoreA = a.overall * 1.4 + (a.age <= 23 ? 10 : 0) + a.seasonStats.goals * 1.2;
            const scoreB = b.overall * 1.4 + (b.age <= 23 ? 10 : 0) + b.seasonStats.goals * 1.2;
            return scoreB - scoreA;
          })
          .slice(0, 12)
          .sort(() => Math.random() - 0.5);

  const maxOffersThisMd = listedCandidates.length > 0 ? Math.min(2, 6 - pendingOffers.length) : 1;

  for (const target of pool) {
    if (offers.length >= maxOffersThisMd) break;
    const isListed = listedSet.has(target.id);

    // ~26% chance of an incoming 1-season LOAN bid for U24 prospects or non-listed rotation players
    const top8Ids = [...userSquad]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 8)
      .map((p) => p.id);
    const suitableForLoan =
      !isListed &&
      userSquad.length > MIN_SQUAD_SIZE &&
      (target.age <= 24 || !top8Ids.includes(target.id));
    const isLoanBid = suitableForLoan && Math.random() < 0.28;

    if (isLoanBid) {
      const baseLoanFee = getLoanFeeEur(target);
      const loanBorrowers = allClubs.filter(
        (c) =>
          c.id !== userClub.id &&
          c.budget >= baseLoanFee * 1.2 &&
          c.reputation >= Math.max(45, target.overall - 12) &&
          c.reputation <= userClub.reputation + 8
      );
      if (loanBorrowers.length > 0) {
        const borrower = loanBorrowers[Math.floor(Math.random() * loanBorrowers.length)];
        const fromLeagueName = leagueNameMap.get(borrower.leagueId) ?? 'Liga Asia';
        const wageShares = [60, 70, 80, 100];
        const wageSharePct = wageShares[Math.floor(Math.random() * wageShares.length)];
        const offerFeeEur = Math.max(
          5_000,
          Math.round((baseLoanFee * (0.85 + Math.random() * 0.3)) / 5_000) * 5_000
        );
        const maxWillingFeeEur = Math.max(
          offerFeeEur,
          Math.round((offerFeeEur * 1.3) / 5_000) * 5_000
        );
        const offerId = `in-loan-${matchday}-${target.id}-${Date.now()}-${offers.length}`;
        const loanOffer: IncomingTransferOffer = {
          id: offerId,
          season,
          matchday,
          expiresMatchday: matchday + 2,
          offerType: 'LOAN',
          wageSharePct,
          playerId: target.id,
          playerName: target.name,
          playerPosition: target.position,
          playerOvr: target.overall,
          playerAge: target.age,
          fromClubId: borrower.id,
          fromClubName: borrower.name,
          fromLeagueName,
          offerFeeEur,
          marketValueEur: target.marketValue,
          maxWillingFeeEur,
          status: 'PENDING',
          message: `${borrower.name} (${fromLeagueName}) mengajukan pinjaman 1 musim untuk ${target.name} (menanggung ${wageSharePct}% gaji mingguan).`,
        };
        const loanNewsItem: ClubNewsItem = {
          id: `news-offer-${offerId}`,
          season,
          matchday,
          category: 'OFFER',
          title: `Tawaran Pinjaman: ${borrower.name} Ingin Meminjam ${target.name}`,
          body: `${borrower.name} (${fromLeagueName}) mengajukan peminjaman 1 musim untuk ${target.name} dengan tanggungan gaji ${wageSharePct}%. Buka tab Tawaran untuk merespons.`,
          isBreaking: false,
          read: false,
          relatedOfferId: offerId,
          relatedPlayerId: target.id,
          relatedClubId: borrower.id,
        };
        offers.push(loanOffer);
        news.push(loanNewsItem);
        continue;
      }
    }

    // 1) Look for Asian AI clubs that can afford the player (slightly relaxed when transfer-listed)
    const minBudgetRatio = isListed ? 0.72 : 0.9;
    const repTolerance = isListed ? 14 : 10;
    const eligibleBuyers = allClubs.filter(
      (c) =>
        c.id !== userClub.id &&
        c.budget >= target.marketValue * minBudgetRatio &&
        c.reputation >= Math.max(48, target.overall - repTolerance)
    );

    let fromClubId: string;
    let fromClubName: string;
    let fromLeagueName: string;
    let offerFeeEur: number;
    let maxWillingFeeEur: number;

    // 2) For expensive / elite players (or when no Asian club can afford a listed player), European / Global clubs step in!
    const preferExternal =
      eligibleBuyers.length === 0 ||
      (target.overall >= 78 && Math.random() < 0.65) ||
      (target.marketValue >= 5_000_000 && Math.random() < 0.55);

    if (!preferExternal && eligibleBuyers.length > 0) {
      const buyer = eligibleBuyers[Math.floor(Math.random() * eligibleBuyers.length)];
      fromClubId = buyer.id;
      fromClubName = buyer.name;
      fromLeagueName = leagueNameMap.get(buyer.leagueId) ?? 'Liga Asia';
      const baseMult = isListed ? 0.84 + Math.random() * 0.24 : 0.9 + Math.random() * 0.25;
      offerFeeEur = Math.max(
        20_000,
        Math.min(
          Math.floor(buyer.budget * 0.88),
          Math.round((target.marketValue * baseMult) / 5000) * 5000
        )
      );
      maxWillingFeeEur = Math.max(
        offerFeeEur,
        Math.min(
          Math.floor(buyer.budget * 0.95),
          Math.round((offerFeeEur * (1.12 + Math.random() * 0.16)) / 5000) * 5000
        )
      );
    } else if (isListed || target.overall >= 72 || target.marketValue >= 1_500_000) {
      const ext = pickExternalBuyerForPlayer(target);
      fromClubId = EXTERNAL_CLUB_ID;
      fromClubName = ext.name;
      fromLeagueName = ext.league;
      const baseMult = isListed ? 0.88 + Math.random() * 0.24 : 0.95 + Math.random() * 0.25;
      offerFeeEur = Math.max(
        25_000,
        Math.round((target.marketValue * baseMult) / 5000) * 5000
      );
      maxWillingFeeEur = Math.round((offerFeeEur * (1.14 + Math.random() * 0.18)) / 5000) * 5000;
    } else {
      continue;
    }

    const offerId = `in-offer-${matchday}-${target.id}-${Date.now()}-${offers.length}`;
    const offer: IncomingTransferOffer = {
      id: offerId,
      season,
      matchday,
      expiresMatchday: matchday + 2,
      playerId: target.id,
      playerName: target.name,
      playerPosition: target.position,
      playerOvr: target.overall,
      playerAge: target.age,
      fromClubId,
      fromClubName,
      fromLeagueName,
      offerFeeEur,
      marketValueEur: target.marketValue,
      maxWillingFeeEur,
      status: 'PENDING',
      message: `${fromClubName} (${fromLeagueName}) tertarik merekrut ${target.name} (${target.position}, OVR ${target.overall}) dan mengajukan penawaran resmi.`,
    };

    const newsItem: ClubNewsItem = {
      id: `news-offer-${offerId}`,
      season,
      matchday,
      category: 'OFFER',
      title: `Tawaran Masuk: ${fromClubName} Incar ${target.name}`,
      body: `${fromClubName} (${fromLeagueName}) resmi mengajukan penawaran transfer untuk ${target.name}. Buka tab Tawaran Masuk untuk menerima, menego harga, atau menolak.`,
      isBreaking: target.overall >= 72 || offerFeeEur >= 1_000_000,
      read: false,
      relatedOfferId: offerId,
      relatedPlayerId: target.id,
      relatedClubId: fromClubId === EXTERNAL_CLUB_ID ? undefined : fromClubId,
    };

    offers.push(offer);
    news.push(newsItem);
  }

  return { offers, news };
}

export function evaluateIncomingOfferCounter(
  offer: IncomingTransferOffer,
  counterFeeEur: number
): { outcome: 'ACCEPTED' | 'COUNTERED' | 'REJECTED'; message: string; revisedFeeEur?: number } {
  if (counterFeeEur <= offer.maxWillingFeeEur) {
    return {
      outcome: 'ACCEPTED',
      message: `${offer.fromClubName} menyetujui permintaan harga Anda untuk ${offer.playerName}!`,
      revisedFeeEur: counterFeeEur,
    };
  }
  if (counterFeeEur <= Math.round(offer.maxWillingFeeEur * 1.15)) {
    return {
      outcome: 'COUNTERED',
      message: `${offer.fromClubName} merasa harga terlalu tinggi, namun mereka bersedia menaikkan tawaran maksimal mereka.`,
      revisedFeeEur: offer.maxWillingFeeEur,
    };
  }
  return {
    outcome: 'REJECTED',
    message: `${offer.fromClubName} menganggap permintaan harga terlalu mahal dan menarik diri dari negosiasi.`,
  };
}

export function getExpectedRenewalWage(player: Player): {
  expectedWageEur: number;
  demandReason: string | null;
} {
  let mult = 1.0;
  let demandReason: string | null = null;

  // Age curve
  if (player.age >= 33) mult -= 0.12;
  else if (player.age <= 24 && player.potential > player.overall + 3) {
    mult += 0.14;
    demandReason = 'merasa potensinya terus berkembang pesat';
  }

  // Performance-based raise demand (rating, goals, assists)
  const { appearances, goals, assists, avgRating } = player.seasonStats;
  if (appearances >= 5 && avgRating >= 7.2) {
    mult += 0.22;
    demandReason = `merasa performa impresifnya (Rating ${avgRating.toFixed(1)}) layak diganjar kenaikan gaji`;
  } else if (appearances >= 5 && (goals >= 8 || assists >= 6)) {
    mult += 0.18;
    demandReason = `merasa kontribusinya (${goals}G ${assists}A) layak mendapat gaji lebih tinggi`;
  } else if (player.overall >= 74) {
    mult += 0.12;
    demandReason = 'merasa berstatus pemain bintang di tim';
  }

  // Anti-exploit OVR Market Wage Floor: prevents locking an OVR 85 player on an old €5K/wk contract!
  const ovrMarketFloor = Math.round(
    computeRealisticWeeklyWage(player.marketValue, player.overall, player.id) * 0.88
  );
  const reference = Math.max(player.wage, ovrMarketFloor);
  if (ovrMarketFloor > player.wage * 1.35 && !demandReason) {
    demandReason = `merasa gajinya saat ini jauh di bawah standar pasar untuk pemain OVR ${player.overall}`;
  }
  const expectedWageEur = Math.max(350, Math.round((reference * mult) / 50) * 50);

  return { expectedWageEur, demandReason };
}

export function evaluateContractRenewal(
  player: Player,
  years: number,
  offeredWageEur: number
): TransferNegotiationResult {
  const { expectedWageEur, demandReason } = getExpectedRenewalWage(player);

  if (offeredWageEur < Math.round(expectedWageEur * 0.94)) {
    return {
      accepted: false,
      reason: demandReason
        ? `${player.name} menolak tawaran karena ${demandReason}.`
        : `${player.name} menolak perpanjangan kontrak karena gaji di bawah harapannya.`,
      counterWageEur: expectedWageEur,
    };
  }
  return {
    accepted: true,
    reason: `${player.name} resmi memperpanjang kontrak selama ${years} tahun!`,
  };
}

// ---------------------------------------------------------------------------
// Weekly Training & Dynamic Potential Progression
// ---------------------------------------------------------------------------

/**
 * Realistic weekly training progression:
 * - Respects individual growthRate (FAST 1.45x / STANDARD 1.0x / SLOW 0.65x)
 * - Prevents jumping 80 -> 90 in a single season (~1.5 to 3.5 OVR/season depending on trait, training, and form)
 * - Even players at/near their basePotential can break through up to +3 if performing well
 */
export function applyWeeklyTraining(
  squad: Player[],
  focus: TrainingFocus,
  trainingLevel: number,
  leagueId?: string,
  isInEliteContinental = false
): { improvedCount: number } {
  let improvedCount = 0;
  // Balanced weekly base chance: Lv1 = 1.0%, Lv10 = 3.0%, Lv20 = 5.2% per week
  const baseGrowChance = 0.008 + trainingLevel * 0.0022;

  for (const p of squad) {
    // Tick weekly strike countdown; striking players skip training & lose slight form
    tickPlayerStrikeWeekly(p);
    if (isPlayerOnStrike(p)) {
      p.form = Math.max(30, p.form - 2);
      continue;
    }
    if (p.injuryWeeks > 0) continue;
    ensurePlayerPotentialMetadata(p);

    // Physical focus gives extra stamina boost
    if (focus === 'PHYSICAL') {
      p.stamina = Math.min(100, p.stamina + 8);
    }

    // Gradual in-season decline for players over 32 years old
    if (p.age > 32 && p.overall > 46) {
      const yearsOver32 = p.age - 32;
      const gkFactor = p.position === 'GK' ? 0.55 : 1.0;
      const trainingCushion = Math.max(0.65, 1 - trainingLevel * 0.015);
      const weeklyDeclineChance = Math.min(0.08, (0.012 + yearsOver32 * 0.008) * gkFactor * trainingCushion);
      if (Math.random() < weeklyDeclineChance) {
        if (p.position === 'GK') p.stats.gk = Math.max(30, p.stats.gk - 1);
        else if (['CB', 'LB', 'RB'].includes(p.position)) p.stats.def = Math.max(30, p.stats.def - 1);
        else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) p.stats.atk = Math.max(30, p.stats.atk - 1);
        else p.stats.mid = Math.max(30, p.stats.mid - 1);
        p.overall = Math.max(46, p.overall - 1);
        p.potential = Math.max(p.overall, Math.min(p.potential, p.overall));
        p.marketValue = computeGlobalMarketValue(
          p.overall,
          p.age,
          p.position,
          p.potential,
          p.seasonStats.avgRating
        );
      }
      continue;
    }

    const growthRate = getPlayerGrowthRate(p);
    const basePot = p.basePotential ?? p.potential;
    const isLowPotential = basePot <= p.overall + 2;
    // Every player has a dynamic ceiling so nobody is permanently stuck:
    // Low-potential players max out at basePotential + 3; high-potential players can push up to basePotential + 5
    const dynamicCeiling = Math.min(99, basePot + (isLowPotential ? 3 : 5));
    const effectiveCap = Math.max(p.potential, Math.min(dynamicCeiling, p.potential + 1));

    // Max development age: SLOW late bloomers can still grow up to 30; others up to 28 (or 29 in top form)
    const maxGrowAge = growthRate === 'SLOW' ? 30 : p.seasonStats.avgRating >= 7.3 ? 29 : 27;
    if (p.age > maxGrowAge) continue;

    // Can grow if below current potential, OR in standout form to break past potential up to dynamicCeiling
    const canBreakthrough =
      p.overall >= p.potential &&
      p.overall < dynamicCeiling &&
      p.seasonStats.appearances >= 8 &&
      p.seasonStats.avgRating >= 7.35;
    if (p.overall >= p.potential && !canBreakthrough) continue;

    const rateMult = growthRate === 'FAST' ? 1.45 : growthRate === 'SLOW' ? 0.65 : 1.0;
    const ageMult =
      p.age <= 20
        ? 1.25
        : p.age <= 24
        ? 1.0
        : p.age <= 27
        ? growthRate === 'SLOW'
          ? 0.9
          : 0.55
        : 0.3;

    // Playing time & form factor
    const formMult =
      p.seasonStats.appearances >= 3
        ? p.seasonStats.avgRating >= 7.2 || p.form >= 78
          ? 1.3
          : p.seasonStats.avgRating >= 6.6
          ? 1.0
          : 0.7
        : 0.5;

    // Natural high-OVR dampener so 80 -> 90 takes multiple realistic seasons
    const ovrDampener =
      p.overall >= 88
        ? 0.45
        : p.overall >= 84
        ? 0.6
        : p.overall >= 79
        ? 0.78
        : 1.0;

    const breakthroughMult = canBreakthrough ? 0.35 : 1.0;
    const softCapMult = leagueId
      ? getSoftCapGrowthMultiplier(p.overall, leagueId, trainingLevel, isInEliteContinental)
      : 1.0;
    const finalChance =
      baseGrowChance * rateMult * ageMult * formMult * ovrDampener * breakthroughMult * softCapMult;

    if (Math.random() > finalChance) continue;

    let grew = false;
    if (focus === 'ATTACK' && ['LW', 'RW', 'CF', 'ST', 'CAM', 'LM', 'RM'].includes(p.position)) {
      p.stats.atk = Math.min(99, p.stats.atk + 1);
      grew = true;
    } else if (focus === 'DEFENSE' && ['GK', 'CB', 'LB', 'RB', 'CDM'].includes(p.position)) {
      if (p.position === 'GK') p.stats.gk = Math.min(99, p.stats.gk + 1);
      else p.stats.def = Math.min(99, p.stats.def + 1);
      grew = true;
    } else if (focus === 'TACTICS') {
      p.stats.mid = Math.min(99, p.stats.mid + 1);
      p.adaptability = Math.min(98, p.adaptability + 1);
      grew = true;
    } else if (focus === 'BALANCED' || focus === 'PHYSICAL') {
      if (p.position === 'GK') p.stats.gk = Math.min(99, p.stats.gk + 1);
      else if (['CB', 'LB', 'RB'].includes(p.position)) p.stats.def = Math.min(99, p.stats.def + 1);
      else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) p.stats.atk = Math.min(99, p.stats.atk + 1);
      else p.stats.mid = Math.min(99, p.stats.mid + 1);
      grew = true;
    }

    if (grew) {
      p.overall = Math.min(effectiveCap, p.overall + 1);
      if (p.overall > p.potential) {
        p.potential = p.overall;
      }
      p.marketValue = Math.max(
        p.marketValue,
        computeGlobalMarketValue(p.overall, p.age, p.position, p.potential, p.seasonStats.avgRating)
      );
      improvedCount += 1;
    }
  }

  return { improvedCount };
}

/**
 * End-of-season Dynamic Potential & OVR evolution:
 * - Strictly respects the league's development soft-cap (plus Dynasty Override for Training Lv.15+ in UCL/ACLE)
 *   so small clubs in lower-reputation leagues cannot inflate regens to 94-97 OVR.
 * - Potential can rise above basePotential (max +2, or +3 for U21 elite performers in Tier 1),
 *   never exceeding the league's development ceiling + 2.
 * - OVR growth dampens naturally at 85+ so 90+ OVR remains the rare habitat of elite giants.
 */
export function applyEndOfSeasonDevelopment(
  p: Player,
  prevApps: number,
  prevAvgRtg: number,
  prevGA: number,
  context?: {
    leagueId?: string;
    trainingLevel?: number;
    clubReputation?: number;
    isInEliteContinental?: boolean;
  }
): void {
  ensurePlayerPotentialMetadata(p);
  const growthRate = getPlayerGrowthRate(p);
  const basePot = p.basePotential ?? p.potential;
  const isLowPotential = basePot <= p.overall + 2;

  const leagueId = context?.leagueId;
  const trainingLevel = context?.trainingLevel ?? 5;
  const clubReputation = context?.clubReputation ?? 65;
  const isInEliteContinental = context?.isInEliteContinental ?? false;

  const softCap = leagueId
    ? getLeagueDevelopmentSoftCap(leagueId, trainingLevel, isInEliteContinental)
    : 84;
  const softCapMult = leagueId
    ? getSoftCapGrowthMultiplier(p.overall, leagueId, trainingLevel, isInEliteContinental)
    : 0.5;

  // Dynamic Potential ceiling: max +2 (or +3 for U21 breakout stars in strong leagues),
  // capped by the league's soft-cap so small leagues cannot manufacture 94+ POT players.
  const isTier1League = !leagueId || getLeagueTierNumber(leagueId) === 1;
  const dynamicBonusCap =
    isLowPotential ? 2 : p.age <= 21 && isTier1League && clubReputation >= 78 ? 3 : 2;
  const leagueAwarePotCap = Math.min(96, Math.max(basePot, softCap + 2));
  const maxDynamicPot = Math.min(leagueAwarePotCap, basePot + dynamicBonusCap);

  // 1) Dynamic Potential shift based on actual season performance
  if (p.age <= 28) {
    if (prevApps >= 16 && (prevAvgRtg >= 7.5 || prevGA >= 18) && p.potential < maxDynamicPot) {
      const potGain = prevAvgRtg >= 7.85 && p.age <= 22 ? 2 : 1;
      p.potential = Math.min(maxDynamicPot, p.potential + potGain);
    } else if (prevApps >= 10 && prevAvgRtg >= 7.2 && Math.random() < 0.3 && p.potential < maxDynamicPot) {
      p.potential = Math.min(maxDynamicPot, p.potential + 1);
    } else if (
      p.age >= 21 &&
      p.potential > p.overall &&
      ((prevApps >= 8 && prevAvgRtg < 6.4) || (prevApps < 4 && Math.random() < 0.55))
    ) {
      const potDrop = prevAvgRtg > 0 && prevAvgRtg < 6.1 ? 2 : 1;
      p.potential = Math.max(p.overall, p.potential - potDrop);
    }
  }

  // 2) End-of-season OVR evolution (respecting league soft-cap, training facility & elite OVR dampener)
  const maxGrowAge = growthRate === 'SLOW' ? 28 : 26;
  const effectiveOvrCeiling = Math.min(p.potential, softCap + (isInEliteContinental ? 2 : 1));

  if (p.age <= maxGrowAge && p.overall < effectiveOvrCeiling) {
    const gap = effectiveOvrCeiling - p.overall;
    const rateChance = growthRate === 'FAST' ? 0.78 : growthRate === 'SLOW' ? 0.42 : 0.6;
    const perfBonus = prevApps >= 12 && prevAvgRtg >= 7.1 ? 0.2 : prevApps < 4 ? -0.18 : 0;
    const facilityBonus = Math.max(-0.08, Math.min(0.14, (trainingLevel - 6) * 0.012));

    // Strong high-OVR dampener so 88 -> 94 is genuinely rare and requires elite club + form
    const eliteDampener =
      p.overall >= 91
        ? clubReputation >= 85 && prevAvgRtg >= 7.5
          ? 0.22
          : 0.04
        : p.overall >= 88
        ? clubReputation >= 80
          ? 0.42
          : 0.14
        : p.overall >= 84
        ? 0.65
        : 1.0;

    const growProb = Math.max(
      0.04,
      Math.min(0.95, (rateChance + perfBonus + facilityBonus) * softCapMult * eliteDampener)
    );

    if (Math.random() < growProb) {
      let step = 1;
      if (p.overall >= 88) {
        step = 1;
      } else if (p.overall >= 84) {
        step = Math.min(gap, growthRate === 'FAST' && prevAvgRtg >= 7.3 ? 2 : 1);
      } else if (p.age <= 22 && gap >= 10 && growthRate === 'FAST' && softCapMult >= 0.9) {
        // Realistic wonderkid breakout: +3 to +6 OVR in a strong season (instead of +12!)
        const breakoutChance = prevApps >= 8 ? 0.45 : 0.22;
        if (Math.random() < breakoutChance) {
          step = Math.min(gap, 4 + Math.floor(Math.random() * 3)); // +4 to +6 OVR
        } else {
          step = Math.min(gap, 2 + Math.floor(Math.random() * 2)); // +2 to +3 OVR
        }
      } else if (p.age <= 23 && gap >= 5 && softCapMult >= 0.9) {
        step =
          growthRate === 'FAST'
            ? Math.min(gap, 2 + Math.floor(Math.random() * 2)) // +2 to +3
            : Math.min(gap, 1 + (Math.random() < 0.65 ? 1 : 0)); // +1 to +2
      } else if (growthRate === 'FAST' && p.age <= 22 && prevAvgRtg >= 7.2 && softCapMult >= 0.9) {
        step = Math.min(gap, 2);
      }

      const prevOvr = p.overall;
      p.overall = Math.min(effectiveOvrCeiling, p.overall + step);
      const gained = p.overall - prevOvr;
      if (gained > 0) {
        const isGk = p.position === 'GK';
        if (isGk) {
          p.stats.gk = Math.min(99, p.stats.gk + gained);
          p.stats.def = Math.min(99, p.stats.def + Math.ceil(gained * 0.4));
        } else {
          const isAtk = ['LW', 'RW', 'CF', 'ST'].includes(p.position);
          const isMid = ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position);
          const isDef = ['CB', 'LB', 'RB'].includes(p.position);
          p.stats.atk = Math.min(99, p.stats.atk + (isAtk ? gained : Math.ceil(gained * 0.65)));
          p.stats.mid = Math.min(99, p.stats.mid + (isMid ? gained : Math.ceil(gained * 0.75)));
          p.stats.def = Math.min(99, p.stats.def + (isDef ? gained : Math.ceil(gained * 0.55)));
        }
      }
    }
  } else if (p.age > 32 && p.overall > 46) {
    // Gradual age-related performance decline for players over 32 (both OVR & core stats)
    const yearsOver32 = p.age - 32;
    const isGk = p.position === 'GK';
    const declineChance = isGk
      ? Math.min(0.95, 0.45 + yearsOver32 * 0.12)
      : Math.min(0.98, (prevAvgRtg >= 7.3 ? 0.65 : 0.85) + yearsOver32 * 0.05);
    if (Math.random() < declineChance) {
      const baseDrop =
        yearsOver32 >= 5 ? 3 : yearsOver32 >= 3 ? 2 : yearsOver32 >= 2 && Math.random() < 0.45 ? 2 : 1;
      const drop = isGk ? Math.max(1, Math.round(baseDrop * 0.7)) : baseDrop;
      p.overall = Math.max(46, p.overall - drop);
      p.potential = Math.max(p.overall, Math.min(p.potential, p.overall));
      if (isGk) {
        p.stats.gk = Math.max(30, p.stats.gk - drop);
      } else {
        p.stats.atk = Math.max(20, p.stats.atk - (['LW', 'RW', 'CF', 'ST', 'CAM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
        p.stats.mid = Math.max(20, p.stats.mid - (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
        p.stats.def = Math.max(20, p.stats.def - (['CB', 'LB', 'RB', 'CDM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Hybrid Country Name Pools (Dynamic DB + Curated Static Fallback)
// ---------------------------------------------------------------------------

// Dynamic Country Name Pools built from real (non-regen) players in the database
const dynamicCountryNamePools = new Map<string, { first: string[]; last: string[]; surnameFirst?: boolean }>();

/**
 * Splits a real player's full name into { first, last } while preserving compound
 * surname particles such as "van Dijk", "de Jong", "van den Berg", "de la Cruz", "dos Santos".
 */
function parseRealPlayerName(rawName: string, isKorean: boolean): { first: string; last: string } | null {
  const parts = rawName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !/\d/.test(w));
  if (parts.length < 2) return null;

  if (isKorean) {
    // Database Korean players are typically stored as "Choi Ju-ho" (surname first)
    // or occasionally "Jae-Won Kim" (given name with hyphen first).
    const firstHasHyphen = parts[0].includes('-');
    const lastHasHyphen = parts[parts.length - 1].includes('-');
    if (firstHasHyphen && !lastHasHyphen) {
      return { first: parts[0], last: parts[parts.length - 1] };
    }
    return { first: parts[parts.length - 1], last: parts[0] };
  }

  let firstEndIdx = 1;
  // Preserve multi-word given names starting with a particle (e.g. "El Hadji", "Al Hassan")
  if (parts.length >= 3 && SURNAME_PARTICLES.has(parts[0].toLowerCase())) {
    firstEndIdx = 2;
  }
  const first = parts.slice(0, firstEndIdx).join(' ');
  let lastStartIdx = parts.length - 1;
  // Walk backwards to attach surname particles (e.g. "van", "de", "den", "la", "dos")
  while (lastStartIdx > firstEndIdx && SURNAME_PARTICLES.has(parts[lastStartIdx - 1].toLowerCase())) {
    lastStartIdx -= 1;
  }
  const last = parts.slice(lastStartIdx).join(' ');
  if (!first || !last || SURNAME_PARTICLES.has(first.toLowerCase()) || first.toLowerCase() === last.toLowerCase()) return null;
  return { first, last };
}

/**
 * Builds nationality-authentic first & last name pools from real (non-regen) players in the database
 * so newly generated players always receive realistic names matching their exact country.
 */
export function buildCountryNamePools(players: Player[]): void {
  const byNat = new Map<string, { first: Set<string>; last: Set<string> }>();
  for (const p of players) {
    if (!p.nationality || !p.name) continue;
    // Ignore generated players so legacy saves with mismatched regen names never pollute the pool
    if (p.id.startsWith('regen-') || p.id.startsWith('youth-')) continue;
    const code = normalizeNationalityCode(p.nationality);
    if (code.length < 2) continue;

    const parsed = parseRealPlayerName(p.name, code === 'KOR');
    if (!parsed) continue;

    let entry = byNat.get(code);
    if (!entry) {
      entry = { first: new Set<string>(), last: new Set<string>() };
      byNat.set(code, entry);
    }
    entry.first.add(parsed.first);
    entry.last.add(parsed.last);
  }

  dynamicCountryNamePools.clear();
  for (const [code, sets] of byNat.entries()) {
    if (sets.first.size >= 4 && sets.last.size >= 4) {
      dynamicCountryNamePools.set(code, {
        first: Array.from(sets.first),
        last: Array.from(sets.last),
        surnameFirst: code === 'KOR',
      });
    }
  }
}

export function pickAuthenticNameForCountry(
  countryCode: string,
  zone?: string,
  excludeNames?: Set<string>
): string {
  const code = normalizeNationalityCode(countryCode);
  const dynamicPool = dynamicCountryNamePools.get(code);
  const staticCountryPool = STATIC_COUNTRY_NAME_POOLS[code];
  const zonePool = zone ? REGIONAL_ZONE_NAME_POOLS[zone] : undefined;

  const pool =
    dynamicPool && dynamicPool.first.length >= 4 && dynamicPool.last.length >= 4
      ? dynamicPool
      : staticCountryPool ?? zonePool ?? REGIONAL_ZONE_NAME_POOLS.GLOBAL_DEFAULT;

  const surnameFirst = Boolean(pool.surnameFirst ?? staticCountryPool?.surnameFirst);

  for (let attempt = 0; attempt < 12; attempt++) {
    const fn = pool.first[Math.floor(Math.random() * pool.first.length)];
    let ln = pool.last[Math.floor(Math.random() * pool.last.length)];
    if (ln.toLowerCase() === fn.toLowerCase() && pool.last.length > 1) {
      ln = pool.last[(pool.last.indexOf(ln) + 1) % pool.last.length];
    }
    const candidate = surnameFirst ? `${ln} ${fn}` : `${fn} ${ln}`;
    if (!excludeNames || !excludeNames.has(candidate)) {
      return candidate;
    }
  }

  const fn = pool.first[Math.floor(Math.random() * pool.first.length)];
  const ln = pool.last[Math.floor(Math.random() * pool.last.length)];
  return surnameFirst ? `${ln} ${fn}` : `${fn} ${ln}`;
}

/**
 * Rolls an authentic nationality for an academy prospect or club regen:
 * ~88% domestic (`localFifa`), ~12% historical diaspora / neighboring nation when configured.
 */
export function rollAcademyOrClubNationality(localFifa: string, allowDiaspora = true): string {
  const canonical = normalizeNationalityCode(localFifa);
  if (!allowDiaspora) return canonical;
  const diasporaList = DIASPORA_BY_COUNTRY[canonical];
  if (!diasporaList || diasporaList.length === 0) return canonical;
  if (Math.random() < 0.12) {
    return pickWeightedItem(diasporaList).fifaCode;
  }
  return canonical;
}

function pickYouthName(countryCode: string, zone?: string, excludeNames?: Set<string>): string {
  return pickAuthenticNameForCountry(countryCode, zone, excludeNames);
}

const SECONDARY_MAP: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LM', 'CB', 'RB'],
  RB: ['RM', 'CB', 'LB'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'CF', 'LW', 'RW'],
  LM: ['LW', 'LB', 'CM'],
  RM: ['RW', 'RB', 'CM'],
  LW: ['RW', 'LM', 'ST'],
  RW: ['LW', 'RM', 'ST'],
  CF: ['ST', 'CAM', 'LW'],
  ST: ['CF', 'LW', 'RW'],
};

export function generateYouthProspects(
  club: Club,
  count: number,
  seedOffset = 0,
  existingNames?: Set<string>
): YouthProspect[] {
  const acadLvl = club.facilities.academy; // 1..20
  const country = getCountryByLeagueId(club.leagueId);
  const tier = getLeagueTierNumber(club.leagueId);
  const prospects: YouthProspect[] = [];
  const usedNames = new Set<string>(existingNames ? Array.from(existingNames) : []);

  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
    const prospectNat = rollAcademyOrClubNationality(country.fifaCode, true);
    const fullName = pickYouthName(prospectNat, country.zone, usedNames);
    usedNames.add(fullName);
    const age = 16 + Math.floor(Math.random() * 3); // 16-18

    const rolled = rollYouthPotentialByNation(country.code, acadLvl, club.reputation, tier);
    const overall = rolled.overall;
    const potential = rolled.potential;

    const secPool = SECONDARY_MAP[pos];
    const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(3, secPool.length + 1));
    const secondaryPositions = secPool.slice(0, secCount);
    const adaptability = 55 + Math.floor(Math.random() * 35);

    const clamp = (v: number) => Math.max(20, Math.min(95, v));
    const stats =
      pos === 'GK'
        ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
        : ['CB', 'LB', 'RB'].includes(pos)
        ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
        : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
        ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
        : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

    prospects.push({
      id: `youth-${club.id}-${Date.now()}-${seedOffset + i}`,
      name: fullName,
      age,
      nationality: prospectNat,
      position: pos,
      secondaryPositions,
      adaptability,
      overall,
      potential,
      stats,
    });
  }
  return prospects;
}

export function promoteProspectToPlayer(prospect: YouthProspect, clubId: string): Player {
  const marketValue = computeGlobalMarketValue(
    prospect.overall,
    prospect.age,
    prospect.position,
    prospect.potential
  );
  const wage = computeRealisticWeeklyWage(marketValue, prospect.overall);
  const r = Math.random();
  const growthRate: GrowthRate = r < 0.24 ? 'FAST' : r < 0.78 ? 'STANDARD' : 'SLOW';

  return {
    id: prospect.id,
    clubId,
    name: prospect.name,
    age: prospect.age,
    nationality: prospect.nationality,
    position: prospect.position,
    secondaryPositions: prospect.secondaryPositions,
    adaptability: prospect.adaptability,
    stats: prospect.stats,
    overall: prospect.overall,
    potential: prospect.potential,
    basePotential: prospect.potential,
    growthRate,
    stamina: 96,
    morale: 82,
    form: 70,
    marketValue,
    wage,
    contractYears: 3,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    academyOriginClubId: clubId,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

/**
 * Advances the club's Youth Academy by 1 season:
 * 1) Existing prospects age by +1 year and develop OVR/stats based on academy facility level.
 * 2) Any prospect reaching age >= ACADEMY_AUTO_PROMOTE_AGE (22) is automatically promoted to the senior squad.
 * 3) Adds up to ACADEMY_INTAKE_PER_SEASON (4) new 16-18yo prospects, capped at MAX_ACADEMY_SIZE (20).
 */
export function advanceAcademyProspectsOneSeason(
  existingProspects: YouthProspect[],
  club: Club
): {
  autoPromoted: YouthProspect[];
  nextProspects: YouthProspect[];
  newIntakeCount: number;
} {
  const acadLvl = club.facilities.academy;
  const autoPromoted: YouthProspect[] = [];
  const agedRemaining: YouthProspect[] = [];

  for (const raw of existingProspects) {
    const p: YouthProspect = {
      ...raw,
      stats: { ...raw.stats },
      secondaryPositions: [...raw.secondaryPositions],
      age: raw.age + 1,
    };

    // Annual academy development (+1 to +4 OVR depending on academy level & remaining potential gap)
    const gap = Math.max(0, p.potential - p.overall);
    if (gap > 0) {
      const baseGain = 1 + Math.floor((acadLvl - 1) / 7) + (Math.random() < 0.45 ? 1 : 0);
      const gain = Math.min(gap, Math.max(1, Math.min(4, baseGain)));
      p.overall += gain;
      if (p.position === 'GK') {
        p.stats.gk = Math.min(99, p.stats.gk + gain);
      } else if (['CB', 'LB', 'RB'].includes(p.position)) {
        p.stats.def = Math.min(99, p.stats.def + gain);
        p.stats.mid = Math.min(99, p.stats.mid + Math.ceil(gain * 0.5));
      } else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) {
        p.stats.atk = Math.min(99, p.stats.atk + gain);
        p.stats.mid = Math.min(99, p.stats.mid + Math.ceil(gain * 0.5));
      } else {
        p.stats.mid = Math.min(99, p.stats.mid + gain);
        p.stats.atk = Math.min(99, p.stats.atk + Math.ceil(gain * 0.5));
        p.stats.def = Math.min(99, p.stats.def + Math.ceil(gain * 0.5));
      }
    }

    if (p.age >= ACADEMY_AUTO_PROMOTE_AGE) {
      autoPromoted.push(p);
    } else {
      agedRemaining.push(p);
    }
  }

  const freeSlots = Math.max(0, MAX_ACADEMY_SIZE - agedRemaining.length);
  const intakeCount = Math.min(ACADEMY_INTAKE_PER_SEASON, freeSlots);
  const existingNames = new Set(agedRemaining.map((p) => p.name));
  const newIntake =
    intakeCount > 0 ? generateYouthProspects(club, intakeCount, Date.now() % 10000, existingNames) : [];

  return {
    autoPromoted,
    nextProspects: [...agedRemaining, ...newIntake].slice(0, MAX_ACADEMY_SIZE),
    newIntakeCount: newIntake.length,
  };
}

// ---------------------------------------------------------------------------
// Regional Youth Regen Generator & Global Population Maintenance
// (Retired players are permanently removed and NEVER reused)
// ---------------------------------------------------------------------------

let regenSeqCounter = 1;

export function createRegenPlayer(
  clubId: string | null,
  leagueId: string,
  clubReputation: number,
  academyLevel: number,
  season: string,
  preferredPos?: Position,
  ageOverride?: number,
  tierOverride?: 'ELITE_WONDERKID' | 'SLEEPER_WONDERKID',
  nationalityOverride?: string,
  excludeNames?: Set<string>
): Player {
  const country = getCountryByLeagueId(leagueId);
  const nationality = normalizeNationalityCode(nationalityOverride ?? country.fifaCode);
  const fullName = pickAuthenticNameForCountry(nationality, country.zone, excludeNames);
  const pos = preferredPos ?? POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
  const age = ageOverride ?? 16 + Math.floor(Math.random() * 4); // 16-19

  let overall: number;
  let potential: number;
  let growthRate: GrowthRate;

  if (tierOverride === 'ELITE_WONDERKID') {
    // True elite prodigy spawned only at top giants (74-81 OVR, 86-92 POT, ultra-rare 93-94)
    overall = 74 + Math.floor(Math.random() * 8); // 74-81
    const rawPot = 86 + Math.floor(Math.random() * 7) + (Math.random() < 0.12 ? 2 : 0); // 86-92, rare 93-94
    potential = Math.min(94, Math.max(overall + 5, rawPot));
    growthRate = Math.random() < 0.65 ? 'FAST' : 'STANDARD';
  } else if (tierOverride === 'SLEEPER_WONDERKID') {
    // High-upside gem at strong academies (58-66 OVR, 81-87 POT, rare 88-89)
    overall = 58 + Math.floor(Math.random() * 9); // 58-66
    potential = 81 + Math.floor(Math.random() * 7) + (Math.random() < 0.15 ? 2 : 0); // 81-87, rare 88-89
    growthRate = 'FAST';
  } else {
    const tier = getLeagueTierNumber(leagueId);
    const rolled = rollYouthPotentialByNation(country.code, academyLevel, clubReputation, tier);
    overall = rolled.overall;
    potential = rolled.potential;
    if (rolled.isGenerationalWonderkid) {
      growthRate = 'FAST';
    } else {
      const r = Math.random();
      growthRate = r < 0.28 ? 'FAST' : r < 0.8 ? 'STANDARD' : 'SLOW';
    }
  }

  const secPool = SECONDARY_MAP[pos];
  const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(2, secPool.length + 1));
  const secondaryPositions = secPool.slice(0, secCount);
  const adaptability = 55 + Math.floor(Math.random() * 35);

  const clamp = (v: number) => Math.max(20, Math.min(95, v));
  const stats =
    pos === 'GK'
      ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
      : ['CB', 'LB', 'RB'].includes(pos)
      ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
      ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
      : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

  const marketValue = computeGlobalMarketValue(overall, age, pos, potential);
  const wage = computeRealisticWeeklyWage(marketValue, overall);
  const id = `regen-${season.replace('/', '-')}-${clubId ?? 'fa'}-${Date.now()}-${regenSeqCounter++}`;

  return {
    id,
    clubId,
    name: fullName,
    age,
    nationality,
    position: pos,
    secondaryPositions,
    adaptability,
    stats,
    overall,
    potential,
    basePotential: potential,
    growthRate,
    stamina: 95,
    morale: 80,
    form: 70,
    marketValue,
    wage,
    contractYears: clubId ? 3 : 0,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    academyOriginClubId: clubId ?? undefined,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

/**
 * Generates a U21 Free Agent or Wonderkid from a top footballing nation whose domestic
 * league is not yet in the database (e.g. Brazil, Argentina, Uruguay, Colombia, Morocco,
 * Nigeria, Senegal, Ivory Coast, Egypt, Ghana, USA, Mexico).
 */
export function createNonLeagueGlobalRegen(
  season: string,
  preferredPos?: Position,
  ageOverride?: number,
  tierOverride?: 'ELITE_WONDERKID' | 'SLEEPER_WONDERKID',
  excludeNames?: Set<string>
): Player {
  const nation = pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS);
  const fullName = pickAuthenticNameForCountry(nation.fifaCode, nation.zone, excludeNames);
  const pos = preferredPos ?? POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
  const age = ageOverride ?? 17 + Math.floor(Math.random() * 5); // 17-21

  let overall: number;
  let potential: number;
  let growthRate: GrowthRate;

  if (tierOverride === 'ELITE_WONDERKID') {
    overall = 72 + Math.floor(Math.random() * 7); // 72-78
    potential = Math.min(91, Math.max(overall + 5, 85 + Math.floor(Math.random() * 6))); // 85-90
    growthRate = Math.random() < 0.65 ? 'FAST' : 'STANDARD';
  } else if (tierOverride === 'SLEEPER_WONDERKID') {
    overall = 58 + Math.floor(Math.random() * 8); // 58-65
    potential = 80 + Math.floor(Math.random() * 7); // 80-86
    growthRate = 'FAST';
  } else {
    // Scale OVR & POT realistically by nation's youthRating (e.g. BRA 95 -> stronger ceiling than JAM 73)
    const ratingFactor = Math.max(0.55, Math.min(1.0, nation.youthRating / 100));
    const baseOvr = Math.round(52 + ratingFactor * 14 + Math.random() * 8);
    const potSpread = Math.round(6 + ratingFactor * 12 + Math.random() * 7);
    overall = Math.max(50, Math.min(76, baseOvr));
    potential = Math.max(overall + 4, Math.min(86, overall + potSpread));
    const r = Math.random();
    growthRate = potential >= 83 ? 'FAST' : r < 0.25 ? 'FAST' : r < 0.78 ? 'STANDARD' : 'SLOW';
  }

  const secPool = SECONDARY_MAP[pos];
  const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(2, secPool.length + 1));
  const secondaryPositions = secPool.slice(0, secCount);
  const adaptability = 58 + Math.floor(Math.random() * 34);

  const clamp = (v: number) => Math.max(20, Math.min(95, v));
  const stats =
    pos === 'GK'
      ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
      : ['CB', 'LB', 'RB'].includes(pos)
      ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
      ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
      : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

  const marketValue = computeGlobalMarketValue(overall, age, pos, potential);
  const wage = computeRealisticWeeklyWage(marketValue, overall);
  const id = `regen-${season.replace('/', '-')}-global-${nation.fifaCode.toLowerCase()}-${Date.now()}-${regenSeqCounter++}`;

  return {
    id,
    clubId: null,
    name: fullName,
    age,
    nationality: nation.fifaCode,
    position: pos,
    secondaryPositions,
    adaptability,
    stats,
    overall,
    potential,
    basePotential: potential,
    growthRate,
    stamina: 95,
    morale: 80,
    form: 70,
    marketValue,
    wage,
    contractYears: 0,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

interface SquadNeedProfile {
  urgentPositions: Set<Position>;
  neededPositions: Set<Position>;
  overstockedPositions: Set<Position>;
}

/**
 * Evaluates a club's squad depth, quality weak-spots, and aging positions
 * for a healthy 29-32 player roster so AI transfers target genuine club needs.
 */
export function analyzeSquadNeeds(squad: Player[]): SquadNeedProfile {
  const urgentPositions = new Set<Position>();
  const neededPositions = new Set<Position>();
  const overstockedPositions = new Set<Position>();

  const buckets: { positions: Position[]; minUrgent: number; target: number; maxCap: number }[] = [
    { positions: ['GK'], minUrgent: 3, target: 3, maxCap: 4 },
    { positions: ['CB'], minUrgent: 4, target: 5, maxCap: 7 },
    { positions: ['LB'], minUrgent: 2, target: 3, maxCap: 4 },
    { positions: ['RB'], minUrgent: 2, target: 3, maxCap: 4 },
    { positions: ['CDM', 'CM'], minUrgent: 5, target: 6, maxCap: 8 },
    { positions: ['CAM', 'LM', 'RM'], minUrgent: 3, target: 4, maxCap: 6 },
    { positions: ['LW', 'RW'], minUrgent: 3, target: 4, maxCap: 6 },
    { positions: ['ST', 'CF'], minUrgent: 3, target: 4, maxCap: 6 },
  ];

  const avgTop11 =
    squad.length > 0
      ? [...squad]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 11)
          .reduce((s, p) => s + p.overall, 0) / Math.min(11, squad.length)
      : 60;

  for (const b of buckets) {
    const group = squad.filter((p) => b.positions.includes(p.position));
    if (group.length < b.minUrgent) {
      for (const pos of b.positions) {
        urgentPositions.add(pos);
        neededPositions.add(pos);
      }
    } else if (group.length < b.target) {
      for (const pos of b.positions) neededPositions.add(pos);
    } else if (group.length >= b.maxCap) {
      for (const pos of b.positions) overstockedPositions.add(pos);
    }

    // Quality gap or aging starter gap
    if (group.length > 0) {
      const sorted = [...group].sort((a, b2) => b2.overall - a.overall);
      const best = sorted[0];
      const hasYoungSuccessor = group.some((p) => p.age <= 25 && p.overall >= best.overall - 5);
      if (best.overall < avgTop11 - 2.5 || (best.age >= 32 && !hasYoungSuccessor)) {
        for (const pos of b.positions) neededPositions.add(pos);
      }
    }
  }

  return { urgentPositions, neededPositions, overstockedPositions };
}

function pickNeededPositionForSquad(squad: Player[]): Position {
  const gkCount = squad.filter((p) => p.position === 'GK').length;
  if (gkCount < 3) return 'GK';
  const cbCount = squad.filter((p) => p.position === 'CB').length;
  if (cbCount < 5) return 'CB';
  const lbCount = squad.filter((p) => p.position === 'LB').length;
  if (lbCount < 2) return 'LB';
  const rbCount = squad.filter((p) => p.position === 'RB').length;
  if (rbCount < 2) return 'RB';
  const midCount = squad.filter((p) => ['CDM', 'CM'].includes(p.position)).length;
  if (midCount < 6) {
    const mids: Position[] = ['CDM', 'CM', 'CM'];
    return mids[Math.floor(Math.random() * mids.length)];
  }
  const attMidCount = squad.filter((p) => ['CAM', 'LM', 'RM'].includes(p.position)).length;
  if (attMidCount < 4) {
    const ams: Position[] = ['CAM', 'LM', 'RM'];
    return ams[Math.floor(Math.random() * ams.length)];
  }
  const wingCount = squad.filter((p) => ['LW', 'RW'].includes(p.position)).length;
  if (wingCount < 4) {
    return Math.random() < 0.5 ? 'LW' : 'RW';
  }
  const stCount = squad.filter((p) => ['ST', 'CF'].includes(p.position)).length;
  if (stCount < 4) {
    return Math.random() < 0.75 ? 'ST' : 'CF';
  }
  const allOutfield: Position[] = ['CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  return allOutfield[Math.floor(Math.random() * allOutfield.length)];
}

/**
 * Ensures EVERY club meets its minimum squad floor (AI_MIN_SQUAD_SIZE = 29 for AI clubs,
 * MIN_SQUAD_SIZE = 23 for user club when skipUserClub=false).
 * Pulls suitable Free Agents first, then promotes brand-new academy regens matched to squad needs.
 */
export function ensureMinimumSquadSizes(
  clubs: Club[],
  players: Player[],
  season: string,
  userClubId?: string | null,
  skipUserClub = false
): number {
  const squadMap = new Map<string, Player[]>();
  const freeAgents: Player[] = [];
  for (const p of players) {
    if (p.clubId === EXTERNAL_CLUB_ID) continue;
    if (!p.clubId) {
      freeAgents.push(p);
    } else {
      const list = squadMap.get(p.clubId) ?? [];
      list.push(p);
      squadMap.set(p.clubId, list);
    }
  }

  let addedCount = 0;
  for (const club of clubs) {
    if (skipUserClub && club.id === userClubId) continue;
    const squad = squadMap.get(club.id) ?? [];
    if (!squadMap.has(club.id)) squadMap.set(club.id, squad);
    const targetFloor = club.id === userClubId ? MIN_SQUAD_SIZE : AI_MIN_SQUAD_SIZE;

    while (squad.length < targetFloor) {
      const neededPos = pickNeededPositionForSquad(squad);
      const clubCountryFifa = getCountryByLeagueId(club.leagueId).fifaCode;
      // Try signing an affordable, preferably domestic free agent matching position & tier first
      const faIdx = freeAgents.findIndex(
        (fa) =>
          fa.clubId === null &&
          fa.position === neededPos &&
          (fa.nationality === clubCountryFifa ||
            squad.filter((x) => isForeignPlayer(x.nationality, club.leagueId)).length <
              getForeignPlayerLimit(club.leagueId)) &&
          fa.overall <= club.reputation + 10 &&
          fa.wage <= Math.max(3_500, club.wageBudget * 0.09)
      );
      if (faIdx >= 0) {
        const fa = freeAgents.splice(faIdx, 1)[0];
        fa.clubId = club.id;
        fa.contractYears = 2;
        squad.push(fa);
      } else {
        const clubUsedNames = new Set(squad.map((p) => p.name));
        // Mandatory squad filler stays domestic on strict foreign-quota leagues; open/UEFA leagues allow ~12% diaspora
        const allowDiaspora = getForeignPlayerLimit(club.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(clubCountryFifa, allowDiaspora);
        const regen = createRegenPlayer(
          club.id,
          club.leagueId,
          club.reputation,
          club.facilities.academy,
          season,
          neededPos,
          undefined,
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        squad.push(regen);
        addedCount += 1;
      }
    }
  }

  return addedCount;
}

/**
 * Generates up to ~1,000 new players per season distributed across ALL countries in the DB,
 * balanced with annual retirements so every AI club stays supplied at 29-32 (>=28) players
 * every season and young talents never deplete.
 */
export function maintainAnnualYouthPopulation(
  clubs: Club[],
  players: Player[],
  season: string,
  userClubId: string | null,
  retiredCount: number,
  activeLeagueIds?: Set<string>
): number {
  let created = 0;
  const squadMap = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId || p.clubId === EXTERNAL_CLUB_ID) continue;
    const list = squadMap.get(p.clubId) ?? [];
    list.push(p);
    squadMap.set(p.clubId, list);
  }

  // 1) Ensure every AI club meets AI_MIN_SQUAD_SIZE (29) using need-based positions
  created += ensureMinimumSquadSizes(clubs, players, season, userClubId, true);

  // Refresh squadMap after step 1
  squadMap.clear();
  for (const p of players) {
    if (!p.clubId || p.clubId === EXTERNAL_CLUB_ID) continue;
    const list = squadMap.get(p.clubId) ?? [];
    list.push(p);
    squadMap.set(p.clubId, list);
  }

  // 2) Curated Annual Wonderkid Class — Habitat of Big Clubs & Strong Academies!
  //    Exclude reserve/Jong teams and non-league clubs so tiny clubs don't flood 90+ OVR superstars.
  const aiClubsAll = clubs.filter(
    (c) => c.id !== userClubId && !c.leagueId.endsWith('-non-league') && !c.isReserveTeam
  );
  const eliteClubsPool = aiClubsAll
    .filter((c) => {
      const ct = getCountryByLeagueId(c.leagueId);
      const tier = getLeagueTierNumber(c.leagueId);
      return c.reputation >= 82 && tier === 1 && getCountryEconomyIndex(ct.code) >= 0.45;
    })
    .sort(() => Math.random() - 0.5);
  const strongAcademyPool = aiClubsAll
    .filter((c) => {
      const ct = getCountryByLeagueId(c.leagueId);
      const tier = getLeagueTierNumber(c.leagueId);
      return (
        c.reputation >= 72 &&
        tier <= 2 &&
        getCountryEconomyIndex(ct.code) >= 0.25 &&
        c.facilities.academy >= 6
      );
    })
    .sort(() => Math.random() - 0.5);
  const eliteSource =
    eliteClubsPool.length > 0
      ? eliteClubsPool
      : aiClubsAll.filter((c) => c.reputation >= 76).sort(() => Math.random() - 0.5);
  const midSource = strongAcademyPool.length > 0 ? strongAcademyPool : eliteSource;

  // 5 Elite Wonderkids/season at true giant clubs (rotated across positions)
  const shuffledPositions = [...POSITIONS].sort(() => Math.random() - 0.5);
  for (let i = 0; i < 5 && eliteSource.length > 0; i++) {
    const pos = shuffledPositions[i % shuffledPositions.length];
    const hostClub = eliteSource[i % eliteSource.length];
    if (!hostClub) continue;
    const sq = squadMap.get(hostClub.id) ?? [];
    const clubUsedNames = new Set(sq.map((p) => p.name));
    const hostCountry = getCountryByLeagueId(hostClub.leagueId);
    const isOpenLeague = getForeignPlayerLimit(hostClub.leagueId) >= 15;
    const natOverride =
      isOpenLeague && Math.random() < 0.22
        ? pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS).fifaCode
        : rollAcademyOrClubNationality(hostCountry.fifaCode, isOpenLeague);
    const eliteWk = createRegenPlayer(
      hostClub.id,
      hostClub.leagueId,
      hostClub.reputation,
      Math.max(10, hostClub.facilities.academy),
      season,
      pos,
      17 + Math.floor(Math.random() * 4),
      'ELITE_WONDERKID',
      natOverride,
      clubUsedNames
    );
    players.push(eliteWk);
    sq.push(eliteWk);
    squadMap.set(hostClub.id, sq);
    created += 1;
  }

  // 8 Sleeper Wonderkids/season at strong reputable academies (never random tiny clubs)
  for (let i = 0; i < 8 && midSource.length > 0; i++) {
    const pos = shuffledPositions[(i + 5) % shuffledPositions.length];
    const hostClub = midSource[i % midSource.length];
    const sq = squadMap.get(hostClub.id) ?? [];
    const clubUsedNames = new Set(sq.map((p) => p.name));
    const hostCountry = getCountryByLeagueId(hostClub.leagueId);
    const isOpenLeague = getForeignPlayerLimit(hostClub.leagueId) >= 15;
    const natOverride =
      isOpenLeague && Math.random() < 0.18
        ? pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS).fifaCode
        : rollAcademyOrClubNationality(hostCountry.fifaCode, isOpenLeague);
    const sleeperWk = createRegenPlayer(
      hostClub.id,
      hostClub.leagueId,
      hostClub.reputation,
      hostClub.facilities.academy,
      season,
      pos,
      16 + Math.floor(Math.random() * 4),
      'SLEEPER_WONDERKID',
      natOverride,
      clubUsedNames
    );
    players.push(sleeperWk);
    sq.push(sleeperWk);
    squadMap.set(hostClub.id, sq);
    created += 1;
  }

  // 3) Distributed National Youth Generation with 25,000 global population cap:
  //    - Once global population reaches >= 25,000, new regens are capped at retiredCount + 100
  //      (e.g., if 500 retire, at most 600 total new players are generated that season).
  //    - Below 25,000, population can grow smoothly toward the cap up to ANNUAL_REGEN_TARGET_MAX (1,000).
  const preRegenPop = players.length - created + retiredCount;
  const isAtOrOverCap = preRegenPop >= GLOBAL_PLAYER_POPULATION_CAP;
  const targetTotalNew = isAtOrOverCap
    ? Math.min(ANNUAL_REGEN_TARGET_MAX, retiredCount + OVER_CAP_REGEN_SURPLUS_MAX)
    : Math.min(
        ANNUAL_REGEN_TARGET_MAX,
        Math.max(
          retiredCount + OVER_CAP_REGEN_SURPLUS_MAX,
          Math.min(700, GLOBAL_PLAYER_POPULATION_CAP - (players.length - created) + retiredCount)
        )
      );
  let remainingBudget = Math.max(0, targetTotalNew - created);

  // Reserve ~18% of remaining regen budget for top non-league global nations (CONMEBOL, CAF, CONCACAF)
  const nonLeagueGlobalQuota =
    remainingBudget > 0 ? Math.min(remainingBudget, Math.max(8, Math.round(remainingBudget * 0.18))) : 0;
  let domesticBudget = Math.max(0, remainingBudget - nonLeagueGlobalQuota);

  if (domesticBudget > 0 && aiClubsAll.length > 0) {
    // Group clubs by country code so EVERY nation gets a proportional share of new regens
    const clubsByCountry = new Map<string, Club[]>();
    for (const c of aiClubsAll) {
      const code = getCountryByLeagueId(c.leagueId).code;
      const list = clubsByCountry.get(code) ?? [];
      list.push(c);
      clubsByCountry.set(code, list);
    }

    const countryEntries = Array.from(clubsByCountry.entries());
    const totalAiClubs = aiClubsAll.length;

    for (const [, countryClubs] of countryEntries) {
      if (domesticBudget <= 0) break;
      // Proportional share + floor of at least 4 youth regens per country
      const share = Math.min(
        domesticBudget,
        Math.max(4, Math.round((countryClubs.length / totalAiClubs) * targetTotalNew * 0.65))
      );
      const shuffled = [...countryClubs].sort(() => Math.random() - 0.5);

      for (let i = 0; i < share && domesticBudget > 0; i++) {
        const refClub = shuffled[i % shuffled.length];
        const sq = squadMap.get(refClub.id) ?? [];
        const isActive = !activeLeagueIds || activeLeagueIds.has(refClub.leagueId);
        // Place ~65% directly into clubs with room (< AI_MAX_SQUAD_SIZE = 32), ~35% into national Free Agent pool
        const placeInClub = sq.length < AI_MAX_SQUAD_SIZE && (isActive ? Math.random() < 0.7 : Math.random() < 0.6);
        const pos = placeInClub ? pickNeededPositionForSquad(sq) : undefined;
        const refCountry = getCountryByLeagueId(refClub.leagueId);
        const allowDiaspora = !placeInClub || getForeignPlayerLimit(refClub.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(refCountry.fifaCode, allowDiaspora);
        const clubUsedNames = placeInClub ? new Set(sq.map((p) => p.name)) : undefined;
        const regen = createRegenPlayer(
          placeInClub ? refClub.id : null,
          refClub.leagueId,
          refClub.reputation,
          Math.max(3, refClub.facilities.academy),
          season,
          pos,
          16 + Math.floor(Math.random() * 5), // 16-20
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        if (placeInClub) {
          sq.push(regen);
          squadMap.set(refClub.id, sq);
        }
        created += 1;
        domesticBudget -= 1;
        remainingBudget -= 1;
      }
    }
  }

  // 3b) Spawn weighted U21 Free Agents & Wonderkids from top non-league nations (BRA, ARG, CAF, CONCACAF)
  const globalFaUsedNames = new Set<string>();
  for (let i = 0; i < nonLeagueGlobalQuota && remainingBudget > 0; i++) {
    const tier = i === 0 ? 'ELITE_WONDERKID' : i <= 3 ? 'SLEEPER_WONDERKID' : undefined;
    const regen = createNonLeagueGlobalRegen(
      season,
      undefined,
      17 + Math.floor(Math.random() * 5),
      tier,
      globalFaUsedNames
    );
    globalFaUsedNames.add(regen.name);
    players.push(regen);
    created += 1;
    remainingBudget -= 1;
  }

  // 4) Top up any remaining budget into U21 Free Agents across all countries + non-league nations
  while (remainingBudget > 0 && aiClubsAll.length > 0) {
    if (Math.random() < 0.25) {
      const regen = createNonLeagueGlobalRegen(
        season,
        undefined,
        17 + Math.floor(Math.random() * 5),
        undefined,
        globalFaUsedNames
      );
      globalFaUsedNames.add(regen.name);
      players.push(regen);
    } else {
      const refClub = aiClubsAll[Math.floor(Math.random() * aiClubsAll.length)];
      const refCountry = getCountryByLeagueId(refClub.leagueId);
      const regenNat = rollAcademyOrClubNationality(refCountry.fifaCode, true);
      const regen = createRegenPlayer(
        null,
        refClub.leagueId,
        refClub.reputation,
        Math.max(4, refClub.facilities.academy),
        season,
        undefined,
        17 + Math.floor(Math.random() * 5),
        undefined,
        regenNat,
        globalFaUsedNames
      );
      globalFaUsedNames.add(regen.name);
      players.push(regen);
    }
    created += 1;
    remainingBudget -= 1;
  }

  // 5) Cap surplus older Free Agents (keep max 650 Free Agents globally across all ~47 nations)
  const MAX_FREE_AGENTS = 650;
  const allFAs = players.filter((p) => p.clubId === null);
  if (allFAs.length > MAX_FREE_AGENTS) {
    const excess = allFAs.length - MAX_FREE_AGENTS;
    const toDrop = new Set(
      allFAs
        .filter((p) => p.age >= 24)
        .sort((a, b) => a.overall - b.overall || b.age - a.age)
        .slice(0, excess)
        .map((p) => p.id)
    );
    if (toDrop.size > 0) {
      let writeIdx = 0;
      for (let i = 0; i < players.length; i++) {
        if (!toDrop.has(players[i].id)) {
          players[writeIdx++] = players[i];
        }
      }
      players.length = writeIdx;
    }
  }

  return created;
}

// ---------------------------------------------------------------------------
// 3-Tier Per-League AI Intelligence System (Dynamic per Season)
// - ELITE (25%, min 4 clubs per league): Title contenders aggressively chasing highest OVR & squad depth
// - STANDARD (45%): Competitive mid-table clubs that can still punch upward into title/continental races
// - UNDERPERFORMING (30%): Sub-optimal recruitment & planning, creating authentic relegation battles
// ---------------------------------------------------------------------------

export type AiCompetenceTier = 'ELITE' | 'STANDARD' | 'UNDERPERFORMING';

export function computeLeagueAiTiers(
  clubs: Club[],
  playersByClub: Map<string, Player[]>
): Map<string, AiCompetenceTier> {
  const byLeague = new Map<string, Club[]>();
  for (const c of clubs) {
    const arr = byLeague.get(c.leagueId) ?? [];
    arr.push(c);
    byLeague.set(c.leagueId, arr);
  }

  const tiers = new Map<string, AiCompetenceTier>();
  for (const [, leagueClubs] of byLeague.entries()) {
    const ranked = leagueClubs
      .map((c) => {
        const sq = playersByClub.get(c.id) ?? [];
        const top11 =
          sq.length > 0
            ? [...sq]
                .sort((a, b) => b.overall - a.overall)
                .slice(0, 11)
                .reduce((s, p) => s + p.overall, 0) / Math.min(11, sq.length)
            : c.reputation;
        const power = c.reputation * 0.55 + top11 * 0.45;
        return { id: c.id, power };
      })
      .sort((a, b) => b.power - a.power);

    const n = ranked.length;
    const eliteCount = Math.min(n, Math.max(4, Math.round(n * 0.25)));
    const stdCount = Math.min(Math.max(0, n - eliteCount), Math.round(n * 0.45));

    ranked.forEach((entry, idx) => {
      if (idx < eliteCount) tiers.set(entry.id, 'ELITE');
      else if (idx < eliteCount + stdCount) tiers.set(entry.id, 'STANDARD');
      else tiers.set(entry.id, 'UNDERPERFORMING');
    });
  }
  return tiers;
}

// ---------------------------------------------------------------------------
// Smart Financial & Squad-Aware AI Club Management
// ---------------------------------------------------------------------------

export function runAIClubManagement(
  clubs: Club[],
  players: Player[],
  userClubId: string,
  season: string,
  matchday: number,
  recentlySignedPlayers?: Record<string, { season: string; matchday: number }>,
  activeLeagueIds?: Set<string>,
  clubSpendBySeason?: Record<string, Record<string, ClubSeasonSpend>>,
  playerHistory?: Record<string, PlayerClubHistoryEntry[]>,
  lockedPlayerIds?: Set<string>
): TransferNewsItem[] {
  const news: TransferNewsItem[] = [];
  const windowOpen = isTransferWindowOpen(matchday, season);

  const ensureSpendEntry = (clubId: string): ClubSeasonSpend | undefined => {
    if (!clubSpendBySeason) return undefined;
    if (!clubSpendBySeason[clubId]) clubSpendBySeason[clubId] = {};
    if (!clubSpendBySeason[clubId][season]) {
      clubSpendBySeason[clubId][season] = {
        transferSpentEur: 0,
        transferReceivedEur: 0,
        facilitySpentEur: 0,
        wageSpentEur: 0,
        transfersInCount: 0,
      };
    }
    return clubSpendBySeason[clubId][season];
  };

  const recordSpend = (
    clubId: string,
    field: 'transferSpentEur' | 'transferReceivedEur' | 'facilitySpentEur' | 'wageSpentEur',
    amountEur: number
  ) => {
    if (amountEur <= 0) return;
    const entry = ensureSpendEntry(clubId);
    if (entry) entry[field] += amountEur;
  };

  const recordTransferIn = (clubId: string) => {
    const entry = ensureSpendEntry(clubId);
    if (entry) entry.transfersInCount = (entry.transfersInCount ?? 0) + 1;
  };

  const getTransfersInCount = (clubId: string): number =>
    clubSpendBySeason?.[clubId]?.[season]?.transfersInCount ?? 0;

  const playersByClub = new Map<string, Player[]>();
  const freeAgents: Player[] = [];
  const clubById = new Map<string, Club>(clubs.map((c) => [c.id, c]));

  for (const p of players) {
    if (p.clubId === EXTERNAL_CLUB_ID) continue;
    if (!p.clubId) {
      freeAgents.push(p);
    } else {
      const list = playersByClub.get(p.clubId) ?? [];
      list.push(p);
      playersByClub.set(p.clubId, list);
    }
  }

  // Lock players who already moved this season so nobody bounces through 3+ clubs in 1 season (FIFA 2-club limit)
  const movedPlayerIds = new Set<string>();
  const isOnCooldown = (playerId: string, isFreeAgentSigning = false): boolean => {
    if (lockedPlayerIds?.has(playerId)) return true;
    if (movedPlayerIds.has(playerId)) return true;
    if (isFreeAgentSigning) {
      return hasReachedSeasonClubLimit(playerId, null, season, playerHistory);
    }
    const signed = recentlySignedPlayers?.[playerId];
    if (signed && signed.season === season) {
      return true;
    }
    return false;
  };
  const markMoved = (playerId: string) => {
    movedPlayerIds.add(playerId);
    if (recentlySignedPlayers) {
      recentlySignedPlayers[playerId] = { season, matchday };
    }
  };
  const removeFromClubSquad = (clubId: string, playerId: string) => {
    const list = playersByClub.get(clubId);
    if (!list) return;
    const idx = list.findIndex((x) => x.id === playerId);
    if (idx >= 0) list.splice(idx, 1);
  };
  const removeFromFreeAgents = (playerId: string) => {
    const idx = freeAgents.findIndex((x) => x.id === playerId);
    if (idx >= 0) freeAgents.splice(idx, 1);
  };

  // Focus weekly AI club management on active/simulated leagues for lightweight performance
  const leagueAiTiers = computeLeagueAiTiers(clubs, playersByClub);
  const targetClubs = activeLeagueIds
    ? clubs.filter((c) => activeLeagueIds.has(c.leagueId))
    : clubs;
  const shuffledClubs = [...targetClubs];
  for (let i = shuffledClubs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledClubs[i], shuffledClubs[j]] = [shuffledClubs[j], shuffledClubs[i]];
  }

  let clubToClubTransfersCount = 0;
  let freeAgentSigningsCount = 0;
  let aiLoansCount = 0;
  const MAX_CLUB_TO_CLUB_PER_MD = 65;
  const MAX_FA_SIGNINGS_PER_MD = 45;
  const MAX_AI_LOANS_PER_MD = 20;

  // Pre-index transfer & loan pools ONCE per matchday (when window is open)
  // Cuts AI scouting from O(Clubs * 15,000) down to O(Clubs * ~30) via sorted OVR early-exit!
  const clubCountryById = new Map<string, string>();
  for (const c of clubs) {
    clubCountryById.set(c.id, getCountryByLeagueId(c.leagueId).code);
  }
  const transferPool: Player[] = [];
  const loanPool: Player[] = [];
  if (windowOpen) {
    const top8ByClub = new Map<string, Set<string>>();
    for (const [cid, sq] of playersByClub.entries()) {
      if (sq.length >= AI_MIN_SQUAD_SIZE) {
        const top8 = [...sq]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 8)
          .map((x) => x.id);
        top8ByClub.set(cid, new Set(top8));
      }
    }
    for (const p of players) {
      if (
        p.clubId === null ||
        p.clubId === userClubId ||
        p.clubId === EXTERNAL_CLUB_ID ||
        p.loanInfo ||
        isOnCooldown(p.id) ||
        hasReachedSeasonClubLimit(p.id, p.clubId, season, playerHistory)
      ) {
        continue;
      }
      const sellerSquad = playersByClub.get(p.clubId);
      // Keep seller clubs healthy (>= 28 players)
      if (!sellerSquad || sellerSquad.length <= AI_MIN_SQUAD_SIZE - 1) continue;
      transferPool.push(p);
      if (p.age <= 26 && sellerSquad.length >= AI_MIN_SQUAD_SIZE + 1) {
        const top8 = top8ByClub.get(p.clubId);
        if (!(p.age >= 22 && top8?.has(p.id))) {
          loanPool.push(p);
        }
      }
    }
    transferPool.sort((a, b) => b.overall - a.overall);
    loanPool.sort((a, b) => b.overall - a.overall);
    freeAgents.sort((a, b) => b.overall - a.overall);
  }

  for (const club of shuffledClubs) {
    if (club.id === userClubId) continue;
    const squad = playersByClub.get(club.id) ?? [];
    if (!playersByClub.has(club.id)) playersByClub.set(club.id, squad);

    // Dynamically align AI club's wageBudget with its current cash & squad baseline
    const currentWages = squad.reduce((s, p) => s + p.wage, 0);
    const dynamicWageCap = computeDynamicWageBudget(club.budget, 44, Math.max(14_000, currentWages * 0.9));
    club.wageBudget = Math.max(Math.round((currentWages * 1.18) / 500) * 500, dynamicWageCap);
    recordSpend(club.id, 'wageSpentEur', currentWages);

    // 0) Enforce AI_MIN_SQUAD_SIZE (29) for AI clubs using need-based positions!
    while (squad.length < AI_MIN_SQUAD_SIZE) {
      const neededPos = pickNeededPositionForSquad(squad);
      const clubCountryFifa = getCountryByLeagueId(club.leagueId).fifaCode;
      const faIdx = freeAgents.findIndex(
        (fa) =>
          fa.clubId === null &&
          !isOnCooldown(fa.id, true) &&
          fa.position === neededPos &&
          (fa.nationality === clubCountryFifa ||
            squad.filter((x) => isForeignPlayer(x.nationality, club.leagueId)).length <
              getForeignPlayerLimit(club.leagueId)) &&
          fa.wage <= Math.max(3_500, club.wageBudget * 0.09)
      );
      if (faIdx >= 0) {
        const fa = freeAgents.splice(faIdx, 1)[0];
        fa.clubId = club.id;
        fa.contractYears = 2;
        squad.push(fa);
        markMoved(fa.id);
        recordTransferIn(club.id);
      } else {
        const clubUsedNames = new Set(squad.map((p) => p.name));
        const allowDiaspora = getForeignPlayerLimit(club.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(clubCountryFifa, allowDiaspora);
        const regen = createRegenPlayer(
          club.id,
          club.leagueId,
          club.reputation,
          club.facilities.academy,
          season,
          neededPos,
          undefined,
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        squad.push(regen);
        markMoved(regen.id);
      }
    }

    const totalWages = squad.reduce((s, p) => s + p.wage, 0);

    // 1) Financial protection: if budget is low or wages exceed 120% of wageBudget, offload a surplus player (NEVER below AI_MIN_SQUAD_SIZE)
    if (windowOpen && (club.budget < 80_000 || totalWages > club.wageBudget * 1.2) && squad.length > AI_MIN_SQUAD_SIZE) {
      const needsForSell = analyzeSquadNeeds(squad);
      const candidate = [...squad]
        .filter((p) => p.position !== 'GK' && !p.loanInfo && !isOnCooldown(p.id))
        .sort((a, b) => {
          const aOver = needsForSell.overstockedPositions.has(a.position) ? 1 : 0;
          const bOver = needsForSell.overstockedPositions.has(b.position) ? 1 : 0;
          return bOver - aOver || b.wage - a.wage;
        })[0];
      if (candidate) {
        if (playerHistory) {
          recordMidSeasonClubStint(candidate, club.name, season, matchday, playerHistory);
        }
        const fee = Math.round((candidate.marketValue * 0.85) / 5000) * 5000;
        club.budget += fee;
        recordSpend(club.id, 'transferReceivedEur', fee);
        removeFromClubSquad(club.id, candidate.id);
        candidate.clubId = null;
        candidate.contractYears = 0;
        freeAgents.push(candidate);
        markMoved(candidate.id);
        news.push({
          id: `tr-${matchday}-${candidate.id}-${club.id}-sell`,
          season,
          matchday,
          playerName: candidate.name,
          position: candidate.position,
          fromClubName: club.name,
          toClubName: 'Klub Luar / Free Agent',
          feeEur: fee,
          type: 'TRANSFER',
        });
      }
    }

    // 2) Active Need-Based Transfer Window Management scaled by 3-Tier Per-League AI Competence:
    //    - ELITE (25%, min 4/league): aggressively chases highest achievable OVR & fills every weak slot
    //    - STANDARD (45%): smart, balanced mid-table recruitment that can still challenge top spots
    //    - UNDERPERFORMING (30%): less aggressive & less precise recruitment -> authentic relegation battle
    const aiTier: AiCompetenceTier = leagueAiTiers.get(club.id) ?? 'STANDARD';
    const isRichClub = club.budget >= 2_000_000;
    const isUltraRich = club.budget >= 6_000_000;
    const foreignLimit = getForeignPlayerLimit(club.leagueId);
    const transfersInSoFar = getTransfersInCount(club.id);
    const tierMinQuota =
      aiTier === 'ELITE'
        ? AI_MIN_TRANSFERS_IN_PER_SEASON + 1
        : aiTier === 'STANDARD'
        ? AI_MIN_TRANSFERS_IN_PER_SEASON
        : Math.max(2, AI_MIN_TRANSFERS_IN_PER_SEASON - 2);
    const behindSeasonQuota =
      transfersInSoFar < tierMinQuota &&
      (matchday <= 4
        ? transfersInSoFar < Math.min(3, matchday)
        : transfersInSoFar < tierMinQuota);
    const signingsToAttempt =
      (behindSeasonQuota && (matchday === 4 || matchday >= 19 || isUltraRich)) ||
      (aiTier === 'ELITE' && isRichClub && matchday <= 3)
        ? 2
        : 1;

    for (let attempt = 0; attempt < signingsToAttempt; attempt++) {
      const currentForeignCount = squad.filter((p) =>
        isForeignPlayer(p.nationality, club.leagueId)
      ).length;
      const needsForeign = currentForeignCount < foreignLimit;
      const baseActivityChance = behindSeasonQuota
        ? 0.98
        : isUltraRich
        ? 0.95
        : isRichClub
        ? 0.88
        : needsForeign
        ? 0.82
        : 0.62;
      const activityChance =
        aiTier === 'ELITE'
          ? Math.min(0.99, baseActivityChance + 0.08)
          : aiTier === 'UNDERPERFORMING'
          ? Math.max(0.42, baseActivityChance - 0.18)
          : baseActivityChance;

      if (!windowOpen || Math.random() > activityChance) break;

      const squadNeeds = analyzeSquadNeeds(squad);
      const avgTop11 =
        squad.length > 0
          ? [...squad]
              .sort((a, b) => b.overall - a.overall)
              .slice(0, 11)
              .reduce((s, p) => s + p.overall, 0) / Math.min(11, squad.length)
          : 60;

      const seekForeignNow = needsForeign && Math.random() < 0.65;
      let signedThisAttempt = false;

      // Helper to make room if squad is at AI_MAX_SQUAD_SIZE (32) by releasing weakest overstocked/surplus player
      const makeRoomIfFull = (): boolean => {
        if (squad.length < AI_MAX_SQUAD_SIZE) return true;
        const gkCount = squad.filter((p) => p.position === 'GK').length;
        const releasable = [...squad]
          .filter(
            (p) =>
              (p.position !== 'GK' || gkCount > 3) &&
              !p.loanInfo &&
              !isOnCooldown(p.id)
          )
          .sort((a, b) => {
            const aOver = squadNeeds.overstockedPositions.has(a.position) ? 1 : 0;
            const bOver = squadNeeds.overstockedPositions.has(b.position) ? 1 : 0;
            return bOver - aOver || a.overall - b.overall || b.age - a.age;
          })[0];
        if (!releasable) return false;
        if (playerHistory) {
          recordMidSeasonClubStint(releasable, club.name, season, matchday, playerHistory);
        }
        removeFromClubSquad(club.id, releasable.id);
        releasable.clubId = null;
        releasable.contractYears = 0;
        freeAgents.push(releasable);
        markMoved(releasable.id);
        return true;
      };

      // 2a) Active Need-Based Club-to-Club Transfers
      if (
        clubToClubTransfersCount < MAX_CLUB_TO_CLUB_PER_MD &&
        club.budget > 100_000 &&
        Math.random() <
          (aiTier === 'ELITE'
            ? 0.95
            : aiTier === 'UNDERPERFORMING'
            ? 0.56
            : isRichClub
            ? 0.92
            : behindSeasonQuota
            ? 0.82
            : 0.75)
      ) {
        const buyerCountry = clubCountryById.get(club.id) ?? getCountryByLeagueId(club.leagueId).code;
        const tierRepBonus = aiTier === 'ELITE' ? 6 : aiTier === 'UNDERPERFORMING' ? -4 : 1;
        const maxRepReach =
          (isUltraRich
            ? club.reputation + 24
            : isRichClub
            ? club.reputation + 16
            : club.reputation + 11) + tierRepBonus;
        const maxBudgetShare =
          aiTier === 'ELITE'
            ? isUltraRich
              ? 0.72
              : 0.62
            : aiTier === 'UNDERPERFORMING'
            ? 0.34
            : isUltraRich
            ? 0.65
            : isRichClub
            ? 0.55
            : 0.45;
        const maxWageShare =
          aiTier === 'ELITE'
            ? isUltraRich
              ? 0.3
              : 0.24
            : aiTier === 'UNDERPERFORMING'
            ? 0.13
            : isUltraRich
            ? 0.28
            : isRichClub
            ? 0.2
            : 0.16;
        const minTargetOvr = Math.max(
          50,
          Math.round(avgTop11) +
            (aiTier === 'ELITE'
              ? -1
              : aiTier === 'UNDERPERFORMING'
              ? -6
              : behindSeasonQuota || squadNeeds.urgentPositions.size > 0
              ? -3
              : -1)
        );

        const scoredCandidates: { player: Player; score: number }[] = [];
        const maxBudget = club.budget * maxBudgetShare;
        const maxWage = club.wageBudget * maxWageShare;
        const crossLeagueChance = seekForeignNow
          ? 0.92
          : isUltraRich
          ? 0.75
          : isRichClub
          ? 0.5
          : 0.3;

        for (let idx = 0; idx < transferPool.length; idx++) {
          const p = transferPool[idx];
          if (p.overall > maxRepReach) continue;
          if (p.overall < minTargetOvr) break; // Sorted descending by OVR -> early exit!
          if (
            p.clubId === null ||
            p.clubId === club.id ||
            p.loanInfo ||
            isOnCooldown(p.id) ||
            p.marketValue > maxBudget ||
            p.wage > maxWage
          ) {
            continue;
          }
          const playerIsForeign = isForeignPlayer(p.nationality, club.leagueId);
          if (playerIsForeign && !needsForeign) continue;
          if (seekForeignNow && !playerIsForeign) continue;

          const sellerSquad = playersByClub.get(p.clubId);
          if (!sellerSquad || sellerSquad.length <= AI_MIN_SQUAD_SIZE - 1) continue;

          const sellerCountry = clubCountryById.get(p.clubId);
          if (sellerCountry !== buyerCountry && Math.random() > crossLeagueChance) continue;

          // Score by genuine positional need + OVR + youth upside
          const isUrgent =
            squadNeeds.urgentPositions.has(p.position) ||
            p.secondaryPositions.some((sp) => squadNeeds.urgentPositions.has(sp));
          const isNeeded =
            squadNeeds.neededPositions.has(p.position) ||
            p.secondaryPositions.some((sp) => squadNeeds.neededPositions.has(sp));
          const isOverstocked = squadNeeds.overstockedPositions.has(p.position);

          const needScore =
            aiTier === 'ELITE'
              ? isUrgent
                ? 26
                : isNeeded
                ? 15
                : isOverstocked
                ? -16
                : 0
              : aiTier === 'UNDERPERFORMING'
              ? isUrgent
                ? 10
                : isNeeded
                ? 6
                : isOverstocked
                ? -4
                : 0
              : isUrgent
              ? 22
              : isNeeded
              ? 12
              : isOverstocked
              ? -12
              : 0;
          const youthBonus = p.age <= 24 ? (aiTier === 'ELITE' ? 6 : 4) : p.age >= 33 ? -4 : 0;
          const noise = aiTier === 'ELITE' ? Math.random() * 2.5 : aiTier === 'UNDERPERFORMING' ? Math.random() * 12 : Math.random() * 5;
          const ovrWeight = aiTier === 'ELITE' ? p.overall * 1.2 : p.overall;
          const totalScore = ovrWeight + needScore + youthBonus + noise;
          scoredCandidates.push({ player: p, score: totalScore });
          if (scoredCandidates.length >= 24) break;
        }

        if (scoredCandidates.length > 0 && makeRoomIfFull()) {
          scoredCandidates.sort((a, b) => b.score - a.score);
          const pickWidth = aiTier === 'ELITE' ? 2 : aiTier === 'UNDERPERFORMING' ? 10 : 5;
          const topPool = scoredCandidates.slice(0, Math.min(pickWidth, scoredCandidates.length));
          const target = topPool[Math.floor(Math.random() * topPool.length)].player;
          const sellerClubId = target.clubId;
          const sellerClub = sellerClubId ? clubById.get(sellerClubId) : undefined;
          if (sellerClub && sellerClubId && squad.length < AI_MAX_SQUAD_SIZE) {
            if (playerHistory) {
              recordMidSeasonClubStint(target, sellerClub.name, season, matchday, playerHistory);
            }
            const fee = Math.round((target.marketValue * 1.05) / 5_000) * 5_000;
            club.budget -= fee;
            sellerClub.budget += fee;
            recordSpend(club.id, 'transferSpentEur', fee);
            recordSpend(sellerClubId, 'transferReceivedEur', fee);
            removeFromClubSquad(sellerClubId, target.id);
            target.clubId = club.id;
            target.contractYears = 3;
            squad.push(target);
            playersByClub.set(club.id, squad);
            markMoved(target.id);
            recordTransferIn(club.id);
            clubToClubTransfersCount += 1;
            signedThisAttempt = true;
            news.push({
              id: `tr-${matchday}-${target.id}-${club.id}-ai-buy`,
              season,
              matchday,
              playerName: target.name,
              position: target.position,
              fromClubName: sellerClub.name,
              toClubName: club.name,
              feeEur: fee,
              type: 'TRANSFER',
            });
          }
        }
      }

      // 2b) Need-Based Free Agent Signing (also acts as fallback when club-to-club didn't find a match!)
      if (!signedThisAttempt && freeAgentSigningsCount < MAX_FA_SIGNINGS_PER_MD) {
        const scoredFAs: { player: Player; score: number }[] = [];
        for (let idx = 0; idx < freeAgents.length; idx++) {
          const fa = freeAgents[idx];
          if (fa.clubId !== null || isOnCooldown(fa.id, true)) continue;
          const faIsForeign = isForeignPlayer(fa.nationality, club.leagueId);
          if (faIsForeign && !needsForeign) continue;
          if (
            fa.wage <= Math.max(4_000, club.wageBudget * 0.16) &&
            fa.overall >= Math.max(50, Math.round(avgTop11) - (behindSeasonQuota ? 7 : 3)) &&
            fa.overall <= club.reputation + (isRichClub ? 16 : 12)
          ) {
            const isUrgent = squadNeeds.urgentPositions.has(fa.position);
            const isNeeded = squadNeeds.neededPositions.has(fa.position);
            const isOverstocked = squadNeeds.overstockedPositions.has(fa.position);
            const needScore = isUrgent ? 22 : isNeeded ? 12 : isOverstocked ? -10 : 0;
            scoredFAs.push({ player: fa, score: fa.overall + needScore + Math.random() * 4 });
            if (scoredFAs.length >= 16) break;
          }
        }

        if (scoredFAs.length > 0 && makeRoomIfFull()) {
          scoredFAs.sort((a, b) => b.score - a.score);
          const topPool = scoredFAs.slice(0, Math.min(5, scoredFAs.length));
          const affordableFA = topPool[Math.floor(Math.random() * topPool.length)].player;
          const signFee = getFreeAgentSigningBonusEur(affordableFA);
          if (club.budget > signFee * 1.2 || behindSeasonQuota) {
            removeFromFreeAgents(affordableFA.id);
            affordableFA.clubId = club.id;
            affordableFA.contractYears = 2;
            const actualSignFee = Math.min(signFee, Math.max(0, club.budget * 0.4));
            club.budget -= actualSignFee;
            recordSpend(club.id, 'transferSpentEur', actualSignFee);
            squad.push(affordableFA);
            playersByClub.set(club.id, squad);
            markMoved(affordableFA.id);
            recordTransferIn(club.id);
            freeAgentSigningsCount += 1;
            news.push({
              id: `tr-${matchday}-${affordableFA.id}-${club.id}-fa`,
              season,
              matchday,
              playerName: affordableFA.name,
              position: affordableFA.position,
              fromClubName: 'Free Agent',
              toClubName: club.name,
              feeEur: 0,
              type: 'FREE_AGENT',
            });
          }
        }
      }
    }

    // 2c) AI-to-AI Loan Market Activity (need-based)
    if (
      windowOpen &&
      aiLoansCount < MAX_AI_LOANS_PER_MD &&
      squad.length < AI_MAX_SQUAD_SIZE &&
      club.budget >= 35_000 &&
      Math.random() < (isRichClub ? 0.16 : 0.28)
    ) {
      const currentForeignCount = squad.filter((p) =>
        isForeignPlayer(p.nationality, club.leagueId)
      ).length;
      const needsForeign = currentForeignCount < foreignLimit;
      const loanNeeds = analyzeSquadNeeds(squad);
      const borrowerCountry = clubCountryById.get(club.id) ?? getCountryByLeagueId(club.leagueId).code;
      const minLoanOvr = Math.max(52, club.reputation - 8);
      const maxLoanOvr = club.reputation + 9;
      const loanCandidates: { player: Player; score: number }[] = [];
      for (let idx = 0; idx < loanPool.length; idx++) {
        const p = loanPool[idx];
        if (p.overall > maxLoanOvr) continue;
        if (p.overall < minLoanOvr) break;
        if (p.clubId === null || p.clubId === club.id || p.loanInfo || isOnCooldown(p.id)) {
          continue;
        }
        const pIsForeign = isForeignPlayer(p.nationality, club.leagueId);
        if (pIsForeign && !needsForeign) continue;

        const parentSquad = playersByClub.get(p.clubId);
        if (!parentSquad || parentSquad.length < AI_MIN_SQUAD_SIZE + 1) continue;

        const parentCountry = clubCountryById.get(p.clubId);
        if (parentCountry !== borrowerCountry && Math.random() > 0.35) continue;
        const needScore = loanNeeds.urgentPositions.has(p.position)
          ? 20
          : loanNeeds.neededPositions.has(p.position)
          ? 10
          : 0;
        loanCandidates.push({ player: p, score: p.overall + needScore });
        if (loanCandidates.length >= 12) break;
      }

      if (loanCandidates.length > 0) {
        loanCandidates.sort((a, b) => b.score - a.score);
        const pick = loanCandidates[Math.floor(Math.random() * Math.min(6, loanCandidates.length))].player;
        const parentId = pick.clubId!;
        const parentClub = clubById.get(parentId);
        const loanFee = getLoanFeeEur(pick);
        if (parentClub && club.budget >= loanFee * 1.2) {
          if (playerHistory) {
            recordMidSeasonClubStint(pick, parentClub.name, season, matchday, playerHistory);
          }
          club.budget -= loanFee;
          parentClub.budget += loanFee;
          recordSpend(club.id, 'transferSpentEur', loanFee);
          recordSpend(parentId, 'transferReceivedEur', loanFee);
          removeFromClubSquad(parentId, pick.id);
          pick.clubId = club.id;
          pick.loanInfo = {
            fromClubId: parentClub.id,
            fromClubName: parentClub.name,
            toClubId: club.id,
            toClubName: club.name,
            endSeason: season,
            wageSharePct: 70,
          };
          squad.push(pick);
          playersByClub.set(club.id, squad);
          markMoved(pick.id);
          recordTransferIn(club.id);
          aiLoansCount += 1;
          news.push({
            id: `tr-${matchday}-${pick.id}-${club.id}-ai-loan`,
            season,
            matchday,
            playerName: pick.name,
            position: pick.position,
            fromClubName: parentClub.name,
            toClubName: club.name,
            feeEur: loanFee,
            type: 'LOAN',
          });
        }
      }
    }

    // 3) Proactive Facility Reinvestment (up to Lv 20!) with 1x/season cooldown per facility
    // Rich AI clubs actively invest surplus cash in Stadium, Training & Academy instead of hoarding!
    if ((matchday % 4 === 0 || isUltraRich) && club.budget > 750_000 && Math.random() < (isUltraRich ? 0.78 : isRichClub ? 0.55 : 0.35)) {
      const keys: FacilityKey[] = ['training', 'stadium', 'academy', 'commercial'];
      for (const fk of keys) {
        if (club.facilityUpgradedSeason?.[fk] === season) continue;
        const curLv = fk === 'commercial' ? getClubCommercialLevel(club) : club.facilities[fk];
        const cost = getFacilityUpgradeCost(fk, curLv);
        if (cost && club.budget - cost > 350_000) {
          club.budget -= cost;
          recordSpend(club.id, 'facilitySpentEur', cost);
          if (fk === 'stadium') {
            club.stadiumCapacity = computeNextStadiumCapacity(
              club.stadiumCapacity ?? 15000,
              club.facilities.stadium
            );
          }
          club.facilities[fk] = curLv + 1;
          club.facilityUpgradedSeason = {
            ...(club.facilityUpgradedSeason ?? {}),
            [fk]: season,
          };
          break;
        }
      }
    }

    // 4) AI Weekly training progression
    applyWeeklyTraining(squad, 'BALANCED', club.facilities.training);
  }

  return news;
}

// ---------------------------------------------------------------------------
// Player Loan System (Pinjaman Pemain In/Out)
// ---------------------------------------------------------------------------

/**
 * Computes a realistic one-season loan fee (~10-16% of market value).
 */
export function getLoanFeeEur(player: Player): number {
  const pct = player.age <= 22 ? 0.08 : player.age <= 27 ? 0.12 : 0.1;
  return Math.max(10_000, Math.round((player.marketValue * pct) / 5_000) * 5_000);
}

/**
 * Evaluates whether an AI parent club agrees to loan out a player to the user's club.
 */
export function evaluateLoanInOffer(
  player: Player,
  buyer: Club,
  seller: Club | undefined,
  sellerSquad: Player[],
  wageSharePct: number,
  offeredFeeEur?: number
): { accepted: boolean; feeEur: number; counterFeeEur?: number; reason: string } {
  const baseFeeEur = getLoanFeeEur(player);
  // Higher wage coverage (80-100%) discounts the minimum loan fee demanded by parent club
  const wageDiscount =
    wageSharePct >= 100 ? 0.65 : wageSharePct >= 80 ? 0.82 : wageSharePct >= 60 ? 1.0 : 1.25;
  const minRequiredFee = Math.max(
    5_000,
    Math.round((baseFeeEur * wageDiscount) / 5_000) * 5_000
  );
  const feeEur = offeredFeeEur !== undefined ? offeredFeeEur : minRequiredFee;

  if (player.loanInfo) {
    return { accepted: false, feeEur, reason: 'Pemain sedang menjalani masa pinjaman.' };
  }
  if (!seller) {
    return { accepted: false, feeEur, reason: 'Pemain Free Agent tidak bisa dipinjam.' };
  }
  if (sellerSquad.length <= MIN_SQUAD_SIZE) {
    return {
      accepted: false,
      feeEur,
      reason: `${seller.name} menolak karena kedalaman skuad terlalu tipis (${sellerSquad.length}/${MIN_SQUAD_SIZE}).`,
    };
  }
  if (buyer.budget < feeEur) {
    return {
      accepted: false,
      feeEur,
      reason: 'Dana kas klub tidak cukup untuk membayar biaya pinjaman ini.',
    };
  }
  const top11Cut = [...sellerSquad]
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 11)
    .map((p) => p.id);
  const isKeyStarter =
    top11Cut.includes(player.id) && player.age >= 24 && player.overall >= seller.reputation - 2;
  // Key starters require a premium loan fee (1.6x) unless buyer is much more reputable
  const finalMinFee =
    isKeyStarter && buyer.reputation < seller.reputation + 8
      ? Math.round((minRequiredFee * 1.65) / 5_000) * 5_000
      : minRequiredFee;

  if (isKeyStarter && buyer.reputation < seller.reputation - 6) {
    return {
      accepted: false,
      feeEur,
      reason: `${seller.name} menolak meminjamkan bintang utama (${player.name}) ke klub dengan reputasi jauh di bawah mereka.`,
    };
  }
  if (wageSharePct < 40) {
    return {
      accepted: false,
      feeEur,
      reason: `${seller.name} meminta klub Anda menanggung minimal 40% gaji mingguan.`,
    };
  }
  if (feeEur < finalMinFee) {
    return {
      accepted: false,
      feeEur,
      counterFeeEur: finalMinFee,
      reason: `${seller.name} menilai biaya pinjaman untuk ${player.name} terlalu rendah pada skema gaji ${wageSharePct}%.`,
    };
  }
  return {
    accepted: true,
    feeEur,
    reason: `${seller.name} menyetujui peminjaman ${player.name} selama 1 musim (tanggungan gaji ${wageSharePct}%).`,
  };
}

/**
 * Picks a suitable AI destination club to take a user's player on loan
 * (prefers clubs from the same country or slightly lower reputation needing depth).
 */
export function pickLoanDestinationClub(
  player: Player,
  userClub: Club,
  allClubs: Club[]
): Club | undefined {
  const userCountry = getCountryByLeagueId(userClub.leagueId).code;
  const candidates = allClubs
    .filter((c) => c.id !== userClub.id && c.reputation >= 45 && c.reputation <= userClub.reputation + 6)
    .map((c) => {
      const sameCountry = getCountryByLeagueId(c.leagueId).code === userCountry ? 20 : 0;
      const repFit = -Math.abs(player.overall - (c.reputation - 2));
      return { club: c, score: sameCountry + repFit + Math.random() * 12 };
    })
    .sort((a, b) => b.score - a.score);
  return candidates[0]?.club;
}

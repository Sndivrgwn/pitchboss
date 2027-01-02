
import type {
  Club,
  GrowthRate,
  Player,
  Position,
} from '@/lib/types/game';

export const EXTERNAL_CLUB_ID = 'external-abroad';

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
  /** Optional negotiated sell-on percentage (0..25) owed to user club on future resale */
  sellOnPct?: number;
  /** Prevents spamming Spark Bidding War repeatedly on the same offer */
  biddingWarSparked?: boolean;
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
      feeMin: 35_000,
      feeMax: 90_000,
      wageMin: 800,
      wageMax: 1_800,
      regionIndices: [0, 1, 2],
    },
    2: {
      judgingMin: 58,
      judgingMax: 68,
      feeMin: 160_000,
      feeMax: 380_000,
      wageMin: 2_200,
      wageMax: 4_500,
      regionIndices: [0, 1, 2, 3],
    },
    3: {
      judgingMin: 71,
      judgingMax: 80,
      feeMin: 600_000,
      feeMax: 1_500_000,
      wageMin: 5_500,
      wageMax: 10_500,
      regionIndices: [1, 2, 3, 8, 9, 11, 13, 14],
    },
    4: {
      judgingMin: 83,
      judgingMax: 90,
      feeMin: 2_000_000,
      feeMax: 4_200_000,
      wageMin: 12_000,
      wageMax: 22_000,
      regionIndices: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    },
    5: {
      judgingMin: 92,
      judgingMax: 99,
      feeMin: 5_000_000,
      feeMax: 9_500_000,
      wageMin: 25_000,
      wageMax: 45_000,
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
    const step = rawFee >= 1_000_000 ? 100_000 : rawFee >= 200_000 ? 25_000 : 5_000;
    const hiringFeeEur = isTopEliteSlot && judgingPotential >= 98
      ? 9_500_000
      : Math.min(9_500_000, Math.round(rawFee / step) * step);
    const rawWage = cfg.wageMin + tQuality * (cfg.wageMax - cfg.wageMin);
    const wageStep = rawWage >= 5_000 ? 500 : 100;
    const weeklyWageEur = Math.round(rawWage / wageStep) * wageStep;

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


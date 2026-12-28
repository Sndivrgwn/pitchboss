import { getCountryByLeagueId } from '@/lib/constants/countries';
import { normalizeNationalityCode } from '@/lib/utils/flags';
import {
  POSITIONS,
  type Club,
  type Player,
  type Position,
} from '@/lib/types/game';

export type TrainingFocus = 'BALANCED' | 'PHYSICAL' | 'ATTACK' | 'DEFENSE' | 'TACTICS';
export type FacilityKey = 'stadium' | 'training' | 'academy';
export type SponsorTierId = 'SAFE' | 'BALANCED' | 'AMBITIOUS';
export type AutoPickMode = 'OVR' | 'FRESHNESS' | 'YOUTH' | 'FORM' | 'BALANCED';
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
  maxAge?: number;
  minOvr?: number;
}

export interface ScoutReport {
  playerId: string;
  scoutName: string;
  scoutStars: number;
  matchday: number;
  season: string;
  estimatedPotMin: number;
  estimatedPotMax: number;
  estimatedPotMid: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  summary: string;
}

export function generateAvailableScouts(): Scout[] {
  return [
    {
      id: 'scout-1',
      name: 'Bambang Suryanto',
      nationality: 'IDN',
      stars: 1,
      judgingPotential: 48,
      weeklyWageEur: 1_200,
      hiringFeeEur: 15_000,
      status: 'IDLE',
    },
    {
      id: 'scout-2',
      name: 'Hendra Wijaya',
      nationality: 'IDN',
      stars: 2,
      judgingPotential: 62,
      weeklyWageEur: 3_200,
      hiringFeeEur: 35_000,
      status: 'IDLE',
    },
    {
      id: 'scout-3',
      name: 'Kenji Takahashi',
      nationality: 'JPN',
      stars: 3,
      judgingPotential: 76,
      weeklyWageEur: 8_500,
      hiringFeeEur: 90_000,
      status: 'IDLE',
    },
    {
      id: 'scout-4',
      name: 'Park Ji-hoon',
      nationality: 'KOR',
      stars: 4,
      judgingPotential: 87,
      weeklyWageEur: 16_500,
      hiringFeeEur: 180_000,
      status: 'IDLE',
    },
    {
      id: 'scout-5',
      name: 'Marco Rossi',
      nationality: 'ITA',
      stars: 5,
      judgingPotential: 96,
      weeklyWageEur: 30_000,
      hiringFeeEur: 350_000,
      status: 'IDLE',
    },
    {
      id: 'scout-6',
      name: 'Carlos Mendes',
      nationality: 'PRT',
      stars: 5,
      judgingPotential: 98,
      weeklyWageEur: 36_000,
      hiringFeeEur: 420_000,
      status: 'IDLE',
    },
  ];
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
    if (assignment.maxAge && p.age > assignment.maxAge) return false;
    if (assignment.minOvr && p.overall < assignment.minOvr) return false;
    return true;
  });

  if (pool.length === 0) return [];

  // Higher-star scouts are better at spotting high-potential gems
  const scored = pool
    .map((p) => {
      const trueScore = p.potential * (scout.stars * 0.2) + p.overall * 0.4 + Math.random() * (32 - scout.stars * 5);
      return { player: p, score: trueScore };
    })
    .sort((a, b) => b.score - a.score);

  const count = Math.min(scout.stars >= 4 ? 5 : 3, scored.length);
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

export const MIN_SQUAD_SIZE = 21;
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
  // Smooth two-segment curve: realistic Liga 2 (€25K) through top Asian/European elites (capped realistically)
  const basePeak =
    overall <= 76
      ? 25_000 * Math.pow(10, (overall - 51) / 10.6)
      : 5_700_000 * Math.pow(1.2, overall - 76);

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
  // Realistic hard cap (€185M max even for generational 95+ OVR Ballon d'Or season)
  const capped = Math.min(185_000_000, raw);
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
export function computeRealisticWeeklyWage(marketValueEur: number, overall?: number): number {
  if (typeof overall === 'number') {
    const anchors: [number, number][] = [
      [45, 150],
      [50, 200],
      [55, 400],
      [60, 950],
      [65, 2_600],
      [68, 4_800],
      [70, 8_500],
      [74, 22_800],
      [75, 29_000],
      [79, 65_000],
      [80, 85_000],
      [85, 210_000],
      [90, 480_000],
      [92, 600_000],
      [95, 800_000],
      [99, 1_100_000],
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
    const step = base >= 50_000 ? 1_000 : base >= 5_000 ? 250 : 50;
    return Math.max(150, Math.round(base / step) * step);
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
  return Math.max(150, Math.round(w / 250) * 250);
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

export interface AttendanceEstimate {
  expectedFans: number;
  capacity: number;
  occupancyPct: number;
  ticketRevenueEur: number;
  formFactor: number;
  historyFactor: number;
  priceFactor: number;
}

/**
 * Computes realistic matchday attendance & ticket revenue driven by:
 * - Stadium capacity & facility level
 * - User-configured ticket price (base EUR)
 * - Recent 5-match form (W/D/L)
 * - Club reputation & trophy history
 */
export function estimateMatchAttendance(
  club: Club,
  ticketPriceEur: number,
  recentForm: ('W' | 'D' | 'L')[],
  trophyCount: number
): AttendanceEstimate {
  const capacity = club.stadiumCapacity ?? 15000;
  // Base occupancy from reputation & stadium comfort (scales cleanly across Lv 1..20)
  const baseOcc = 0.34 + (club.reputation / 100) * 0.28 + club.facilities.stadium * 0.008;

  // Form factor (-12% to +16%)
  const formScore = recentForm.reduce((acc, r) => acc + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0);
  const formFactor = 1 + formScore * 0.032;

  // History/Trophy factor (+3.5% per trophy won, capped at +25%)
  const historyFactor = 1 + Math.min(0.25, trophyCount * 0.035);

  // Price elasticity: realistic Indonesian stadium ticket baseline (~Rp 122rb Liga 1 / ~Rp 100rb Liga 2)
  const idealPrice = club.leagueId.endsWith('-liga-1') ? 7.0 : 5.75;
  const priceRatio = ticketPriceEur / idealPrice;
  const priceFactor =
    priceRatio <= 1
      ? Math.min(1.22, 1 + (1 - priceRatio) * 0.45)
      : Math.max(0.35, 1 - (priceRatio - 1) * 0.55);

  const occupancy = Math.max(0.18, Math.min(0.98, baseOcc * formFactor * historyFactor * priceFactor));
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
  };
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
  const isL1 = club.leagueId === 'idn-liga-1';
  const repScale = 0.75 + (club.reputation / 100) * 0.65 + Math.min(0.3, trophyCount * 0.05);
  const baseWeekly = (isL1 ? 14_000 : 6_500) * repScale;

  return [
    {
      id: 'SAFE',
      name: 'Nusantara Bank (Tetap & Aman)',
      description: 'Pemasukan mingguan paling stabil tanpa syarat peringkat akhir musim.',
      weeklyIncomeEur: Math.round((baseWeekly * 1.05) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 3) / 5000) * 5000,
      targetDescription: 'Selesaikan musim tanpa degradasi',
    },
    {
      id: 'BALANCED',
      name: 'Garuda Telecom (Seimbang)',
      description: 'Keseimbangan antara dana mingguan dan bonus akhir musim papan atas.',
      weeklyIncomeEur: Math.round((baseWeekly * 0.9) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 10) / 5000) * 5000,
      targetDescription: isL1 ? 'Finis 5 Besar Liga 1' : 'Lolos Playoff / Promosi Liga 2',
    },
    {
      id: 'AMBITIOUS',
      name: 'IndoEnergy Group (Target Juara)',
      description: 'Dana mingguan lebih kecil, namun bonus juara / promosi sangat besar.',
      weeklyIncomeEur: Math.round((baseWeekly * 0.72) / 500) * 500,
      seasonBonusEur: Math.round((baseWeekly * 22) / 5000) * 5000,
      targetDescription: isL1 ? 'Juara Liga 1' : 'Juara Liga 2 / Promosi Langsung',
    },
  ];
}

export type SponsorSlotType = 'MAIN_JERSEY' | 'APPAREL' | 'OFFICIAL_PARTNER';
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
  roundName: string;
  roundIndex: number; // 1=R32, 2=R16, 3=QF, 4=SF, 5=Final
  matchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penalties?: { home: number; away: number };
  winnerId?: string;
}

export interface SponsorContract {
  id: string;
  slot: SponsorSlotType;
  brandName: string;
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
  appearances: number;
  goals: number;
  assists: number;
  avgRating: number;
  marketValueEur?: number;
  wageEur?: number;
}

export function getSponsorSlotLabel(slot: SponsorSlotType): string {
  switch (slot) {
    case 'MAIN_JERSEY':
      return 'Sponsor Utama Jersey';
    case 'APPAREL':
      return 'Sponsor Apparel & Kit';
    case 'OFFICIAL_PARTNER':
      return 'Mitra Resmi Klub';
  }
}

export function generateSponsorOffersForSlot(
  club: Club,
  slot: SponsorSlotType,
  trophyCount: number,
  season: string,
  seasonNumber = 1,
  clubRankMultiplier = 1.0
): SponsorContract[] {
  const isL1 = club.leagueId.endsWith('-liga-1');
  // Progressive economy: +6% commercial growth per season + Club Power Ranking tier multiplier + trophy cabinet
  const progScale = 1 + Math.min(0.8, (seasonNumber - 1) * 0.06);
  const repScale =
    (0.75 + (club.reputation / 100) * 0.45 + Math.min(0.35, trophyCount * 0.05)) *
    clubRankMultiplier *
    progScale;
  const slotWeight = slot === 'MAIN_JERSEY' ? 1.0 : slot === 'APPAREL' ? 0.6 : 0.4;
  const baseWeekly = (isL1 ? 26_000 : 12_000) * repScale * slotWeight;

  const brands: Record<SponsorSlotType, [string, string, string]> = {
    MAIN_JERSEY: ['Bank Nusantara', 'Garuda Telecom', 'IndoEnergy Corp'],
    APPAREL: ['Mills Sport', 'Specs Indonesia', 'Erspo Pro'],
    OFFICIAL_PARTNER: ['Kopi Kapal Prima', 'Aqua Vitalis', 'OtoFast Indonesia'],
  };
  const [b1, b2, b3] = brands[slot];

  // Realistic targets tailored to club stature & league tier!
  type TargetSpec = { type: SponsorTargetType; label: string };
  let t1: TargetSpec;
  let t2: TargetSpec;
  let t3: TargetSpec;

  if (isL1) {
    if (club.reputation >= 78) {
      // Top contender (Persib, Persija, Borneo, Persebaya, Bali United, PSM, Arema)
      t1 = { type: 'TOP_6', label: 'Finis 6 Besar Liga 1' };
      t2 = { type: 'TOP_3', label: 'Finis 3 Besar (Zona Asia)' };
      t3 = { type: 'CHAMPION', label: 'Juara Super League (Liga 1)' };
    } else if (club.reputation >= 70) {
      // Mid-table club
      t1 = { type: 'TOP_10', label: 'Finis 10 Besar Liga 1' };
      t2 = { type: 'TOP_6', label: 'Finis 6 Besar Liga 1' };
      t3 = { type: 'TOP_3', label: 'Finis 3 Besar Liga 1' };
    } else {
      // Newly promoted / relegation battler
      t1 = { type: 'AVOID_RELEGATION', label: 'Hindari Degradasi' };
      t2 = { type: 'TOP_12', label: 'Finis 12 Besar Liga 1' };
      t3 = { type: 'TOP_8', label: 'Finis Papan Atas (Top 8)' };
    }
  } else {
    if (club.reputation >= 63) {
      // Liga 2 promotion favorite (PSS, Persipura, Barito, PSIS, Garudayaksa, etc.)
      t1 = { type: 'TOP_3', label: 'Finis 3 Besar Grup' };
      t2 = { type: 'PROMOTE', label: 'Promosi ke Liga 1' };
      t3 = { type: 'CHAMPION', label: 'Juara Championship (Liga 2)' };
    } else {
      t1 = { type: 'AVOID_RELEGATION', label: 'Hindari Degradasi' };
      t2 = { type: 'TOP_4', label: 'Finis 4 Besar Grup' };
      t3 = { type: 'PROMOTE', label: 'Promosi ke Liga 1' };
    }
  }

  return [
    {
      id: `offer-${slot}-t1-${season}`,
      slot,
      brandName: b1,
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
      weeklyIncomeEur: Math.max(1500, Math.round((baseWeekly * 0.78) / 500) * 500),
      seasonBonusEur: Math.max(40_000, Math.round((baseWeekly * 18) / 5000) * 5000),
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
  const totalLvl = club.facilities.stadium + club.facilities.training + club.facilities.academy;
  return totalLvl * 600;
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
  const baseFan = (isTier1 ? 10_000 : 4_200) * (0.65 + (club.reputation / 100) * 0.9);
  const top3 = [...squad].sort((a, b) => b.overall - a.overall).slice(0, 3);
  let starBoost = 0;
  for (const p of top3) {
    if (p.overall >= 90) starBoost += 42_000;
    else if (p.overall >= 85) starBoost += 22_000;
    else if (p.overall >= 80) starBoost += 11_000;
    else if (p.overall >= 75) starBoost += 5_500;
    else if (p.overall >= 70) starBoost += 2_400;
    else if (p.overall >= 65) starBoost += 900;
  }
  const trophyMult = 1 + Math.min(0.45, trophyCount * 0.06);
  const stadiumMult = 1 + club.facilities.stadium * 0.025;
  return Math.round(((baseFan + starBoost) * trophyMult * stadiumMult) / 500) * 500;
}

/**
 * End-of-season Domestic League Merit Payment (Uang Peringkat Akhir) for EVERY club.
 * Scales smoothly from Rank #1 down to last place, weighted by league's AFC Coefficient Rank & Tier.
 */
export function computeDomesticMeritPaymentEur(
  rank: number,
  totalTeams: number,
  isTier1: boolean,
  afcRank = 8
): number {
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

export function generateNextCupRound(prevMatches: CupMatch[]): CupMatch[] {
  const winners = prevMatches.map((m) => m.winnerId).filter((id): id is string => Boolean(id));
  if (winners.length < 2) return [];
  const nextRoundIdx = (prevMatches[0]?.roundIndex ?? 1) + 1;
  const roundNames: Record<number, { name: string; md: number }> = {
    2: { name: 'Babak 16 Besar', md: 12 },
    3: { name: 'Perempat Final', md: 18 },
    4: { name: 'Semifinal', md: 24 },
    5: { name: 'Final Piala Indonesia', md: 30 },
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
  managerRep: number
): JobOffer[] {
  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const candidates = clubs
    .filter(
      (c) =>
        c.id !== currentClubId &&
        c.reputation <= managerRep + 12 &&
        c.reputation >= Math.max(55, managerRep - 12)
    )
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);

  return candidates.map((c) => ({
    id: `job-${c.id}-${Date.now()}`,
    clubId: c.id,
    clubName: c.name,
    leagueId: c.leagueId,
    leagueName: leagueNameMap.get(c.leagueId) ?? 'Liga Indonesia',
    budgetEur: c.budget,
    reputation: c.reputation,
    reason:
      c.leagueId === 'idn-liga-1'
        ? 'Manajemen terkesan dengan reputasi Anda dan menawarkan kursi pelatih di kasta tertinggi.'
        : 'Klub mencari manajer ambisius untuk membawa mereka promosi ke Super League.',
  }));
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
  type: 'TRANSFER' | 'FREE_AGENT' | 'PROMOTED_YOUTH' | 'FACILITY';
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

export function isTransferWindowOpen(matchday: number): boolean {
  // Real-world style: Awal Musim (Pekan 1-4) & Paruh Musim (Pekan 17-20)
  return matchday <= 4 || (matchday >= 17 && matchday <= 20);
}

export function getFacilityUpgradeCost(key: FacilityKey, currentLevel: number): number | null {
  if (currentLevel >= MAX_FACILITY_LEVEL) return null;
  const base: Record<FacilityKey, number> = {
    stadium: 420_000,
    training: 340_000,
    academy: 320_000,
  };
  // Steep long-term progression across 20 levels (~€420K Lv1->2 up to ~€41M Lv19->20)
  const mult = Math.pow(1.285, currentLevel - 1);
  return Math.round((base[key] * mult) / 10_000) * 10_000;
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
  if (!sellerClub || player.clubId === null) {
    const minWage = Math.max(300, Math.round(player.wage * 0.92));
    const repGap = player.overall - buyerClub.reputation;
    if (repGap > 14 && offerWageEur < Math.round(player.wage * 1.25)) {
      return {
        accepted: false,
        reason: `${player.name} merasa reputasi klub masih di bawah levelnya. Tawarkan gaji lebih tinggi.`,
        counterWageEur: Math.round((player.wage * 1.3) / 50) * 50,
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

  // Club-to-club transfer valuation
  const contractFactor = player.contractYears <= 1 ? 0.85 : player.contractYears >= 3 ? 1.15 : 1.0;
  // Seller with tight budget is more willing to sell
  const sellerFinancialFactor = sellerClub.budget < 120_000 ? 0.88 : sellerClub.budget > 1_200_000 ? 1.12 : 1.0;
  const askingPrice = Math.round(
    (player.marketValue * contractFactor * sellerFinancialFactor) / 5000
  ) * 5000;

  if (offerFeeEur < askingPrice) {
    return {
      accepted: false,
      reason: `${sellerClub.name} menolak tawaran. Mereka meminta minimal biaya transfer yang lebih tinggi.`,
      counterFeeEur: askingPrice,
    };
  }

  const minWage = Math.max(350, Math.round(player.wage * 1.05));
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

  const contractFactor =
    player.contractYears <= 1 ? 0.85 : player.contractYears >= 3 ? 1.15 : 1.0;
  const sellerFinancialFactor =
    sellerClub.budget < 120_000 ? 0.88 : sellerClub.budget > 1_200_000 ? 1.12 : 1.0;
  const askingPrice =
    Math.round((player.marketValue * contractFactor * sellerFinancialFactor) / 5000) * 5000;

  if (offerFeeEur < askingPrice) {
    return {
      accepted: false,
      reason: `${sellerClub.name} menolak tawaran ini dan meminta biaya transfer yang lebih tinggi.`,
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

  let baseExpected = isRenewal
    ? getExpectedRenewalWage(player).expectedWageEur
    : Math.max(350, Math.round((player.wage * (player.clubId === null ? 0.95 : 1.08)) / 50) * 50);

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

  // Longer contracts (4-5 yrs) for older players slightly lower wage demand
  if (years >= 4 && player.age >= 29) {
    baseExpected = Math.round((baseExpected * 0.95) / 50) * 50;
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

/**
 * Generates realistic incoming transfer offers from AI clubs for user's players during open transfer windows.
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
  if (!isTransferWindowOpen(matchday)) return { offers: [], news: [] };
  if (userSquad.length <= 18) return { offers: [], news: [] };

  const pendingOffers = existingOffers.filter((o) => o.status === 'PENDING');
  if (pendingOffers.length >= 4) return { offers: [], news: [] };

  const pendingPlayerIds = new Set(pendingOffers.map((o) => o.playerId));
  const listedSet = new Set(transferListedIds);
  const listedCandidates = userSquad.filter(
    (p) => listedSet.has(p.id) && !pendingPlayerIds.has(p.id) && p.injuryWeeks === 0
  );

  // Much higher trigger chance when user actively listed players on Transfer List!
  const triggerChance =
    listedCandidates.length > 0 ? 0.92 : matchday === 1 || matchday === 17 ? 0.85 : 0.55;
  if (Math.random() > triggerChance) return { offers: [], news: [] };

  const candidates =
    listedCandidates.length > 0
      ? listedCandidates
      : userSquad
          .filter((p) => !pendingPlayerIds.has(p.id) && p.injuryWeeks === 0)
          .sort((a, b) => {
            const scoreA = a.overall * 1.4 + (a.age <= 23 ? 8 : 0) + a.seasonStats.goals * 1.2;
            const scoreB = b.overall * 1.4 + (b.age <= 23 ? 8 : 0) + b.seasonStats.goals * 1.2;
            return scoreB - scoreA;
          })
          .slice(0, 10);

  if (candidates.length === 0) return { offers: [], news: [] };
  const target = candidates[Math.floor(Math.random() * candidates.length)];

  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const eligibleBuyers = allClubs.filter(
    (c) =>
      c.id !== userClub.id &&
      c.budget >= target.marketValue * 0.95 &&
      c.reputation >= Math.max(50, target.overall - 10)
  );
  if (eligibleBuyers.length === 0) return { offers: [], news: [] };

  const buyer = eligibleBuyers[Math.floor(Math.random() * eligibleBuyers.length)];
  const baseMult = 0.88 + Math.random() * 0.27; // 88% to 115% of market value
  const offerFeeEur = Math.max(
    20_000,
    Math.min(Math.floor(buyer.budget * 0.85), Math.round((target.marketValue * baseMult) / 5000) * 5000)
  );
  const maxWillingFeeEur = Math.min(
    Math.floor(buyer.budget * 0.92),
    Math.round((offerFeeEur * (1.12 + Math.random() * 0.16)) / 5000) * 5000
  );

  const offerId = `in-offer-${matchday}-${target.id}-${Date.now()}`;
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
    fromClubId: buyer.id,
    fromClubName: buyer.name,
    fromLeagueName: leagueNameMap.get(buyer.leagueId) ?? 'Liga Asia',
    offerFeeEur,
    marketValueEur: target.marketValue,
    maxWillingFeeEur,
    status: 'PENDING',
    message: `${buyer.name} tertarik merekrut ${target.name} (${target.position}, OVR ${target.overall}) dan mengajukan penawaran resmi.`,
  };

  const newsItem: ClubNewsItem = {
    id: `news-offer-${offerId}`,
    season,
    matchday,
    category: 'OFFER',
    title: `Tawaran Masuk: ${buyer.name} Incar ${target.name}`,
    body: `${buyer.name} (${offer.fromLeagueName}) resmi mengajukan penawaran transfer untuk ${target.name}. Buka tab Tawaran Masuk untuk menerima, menego harga, atau menolak.`,
    isBreaking: target.overall >= 72,
    read: false,
    relatedOfferId: offerId,
    relatedPlayerId: target.id,
    relatedClubId: buyer.id,
  };

  return { offers: [offer], news: [newsItem] };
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

  // Market value alignment: if player is underpaid relative to marketValue
  const fairBase = Math.max(300, Math.round(player.marketValue / 210 / 50) * 50);
  const reference = Math.max(player.wage, fairBase);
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
// Weekly Training Progression
// ---------------------------------------------------------------------------

export function applyWeeklyTraining(
  squad: Player[],
  focus: TrainingFocus,
  trainingLevel: number
): { improvedCount: number } {
  let improvedCount = 0;
  // Higher training ground level (1..20) = higher weekly chance of stat progression (5%..24%)
  const baseGrowChance = 0.04 + trainingLevel * 0.01;

  for (const p of squad) {
    if (p.injuryWeeks > 0) continue;

    // Physical focus gives extra stamina boost
    if (focus === 'PHYSICAL') {
      p.stamina = Math.min(100, p.stamina + 8);
    }

    // Only players below potential (and generally <= 27) grow regularly
    if (p.overall >= p.potential || p.age > 28) continue;

    const ageBoost = p.age <= 21 ? 1.35 : p.age <= 24 ? 1.05 : 0.65;
    if (Math.random() > baseGrowChance * ageBoost) continue;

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
      p.overall = Math.min(p.potential, p.overall + 1);
      p.marketValue = Math.max(
        p.marketValue,
        computeGlobalMarketValue(p.overall, p.age, p.position, p.potential, p.seasonStats.avgRating)
      );
      improvedCount += 1;
    }
  }

  return { improvedCount };
}

// ---------------------------------------------------------------------------
// Youth Academy Regen Generator
// ---------------------------------------------------------------------------

const YOUTH_FIRST = [
  'Arkhan', 'Bagas', 'Daffa', 'Farel', 'Gibran', 'Hafizh', 'Ihsan', 'Jehan',
  'Kadek', 'Luthfi', 'Marselino', 'Nabil', 'Oktavian', 'Pratama', 'Rafi',
  'Rayhan', 'Saddil', 'Sulthan', 'Tegar', 'Witan', 'Yusuf', 'Zaki', 'Zidan',
];
const YOUTH_LAST = [
  'Aditya', 'Alfarizi', 'Ardiansyah', 'Ferdinan', 'Firmansyah', 'Hakim',
  'Hidayat', 'Kaka', 'Mahendra', 'Nugraha', 'Pamungkas', 'Prasetyo', 'Putra',
  'Ramadhan', 'Ridho', 'Saputra', 'Setiawan', 'Syahputra', 'Wibowo', 'Wijaya',
];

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
  seedOffset = 0
): YouthProspect[] {
  const acadLvl = club.facilities.academy; // 1..5
  const isL1 = club.leagueId === 'idn-liga-1';
  const prospects: YouthProspect[] = [];

  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
    const fn = YOUTH_FIRST[Math.floor(Math.random() * YOUTH_FIRST.length)];
    const ln = YOUTH_LAST[Math.floor(Math.random() * YOUTH_LAST.length)];
    const age = 16 + Math.floor(Math.random() * 3); // 16-18

    const baseOvr = (isL1 ? 52 : 48) + Math.round(acadLvl * 0.75) + Math.floor(Math.random() * 5);
    const overall = Math.min(72, baseOvr);

    // Smooth 20-level Academy potential ceiling + rare generational wonderkid roll (89-94)
    const minPot = Math.round(58 + (acadLvl - 1) * 1.05); // Lv1=58 .. Lv20=78
    const maxPot = Math.round(66 + (acadLvl - 1) * 1.1);  // Lv1=66 .. Lv20=87
    const wonderkidChance = 0.005 + (acadLvl - 1) * 0.0045; // Lv1=0.5% .. Lv20=9%

    let potential: number;
    if (Math.random() < wonderkidChance) {
      // Rare generational talent!
      potential = 89 + Math.floor(Math.random() * 6); // 89..94
    } else {
      const rolled = minPot + Math.floor(Math.random() * (maxPot - minPot + 1));
      potential = Math.max(overall + 3, rolled);
    }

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

    const localFifa = getCountryByLeagueId(club.leagueId).fifaCode;
    prospects.push({
      id: `youth-${club.id}-${Date.now()}-${seedOffset + i}`,
      name: `${fn} ${ln}`,
      age,
      nationality: localFifa,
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
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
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
  recentlySignedPlayers?: Record<string, { season: string; matchday: number }>
): TransferNewsItem[] {
  const news: TransferNewsItem[] = [];
  const windowOpen = isTransferWindowOpen(matchday);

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

  // Lock players who already moved this matchday so nobody bounces between clubs in the same week
  const movedPlayerIds = new Set<string>();
  const isOnCooldown = (playerId: string): boolean => {
    if (movedPlayerIds.has(playerId)) return true;
    const signed = recentlySignedPlayers?.[playerId];
    if (signed && signed.season === season && matchday - signed.matchday < 12) {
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

  // Shuffle club processing order each matchday so the same clubs don't always get first pick
  const shuffledClubs = [...clubs];
  for (let i = shuffledClubs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledClubs[i], shuffledClubs[j]] = [shuffledClubs[j], shuffledClubs[i]];
  }

  let clubToClubTransfersCount = 0;
  let freeAgentSigningsCount = 0;
  const MAX_CLUB_TO_CLUB_PER_MD = 6;
  const MAX_FA_SIGNINGS_PER_MD = 5;

  for (const club of shuffledClubs) {
    if (club.id === userClubId) continue;
    const squad = playersByClub.get(club.id) ?? [];
    const totalWages = squad.reduce((s, p) => s + p.wage, 0);

    // 1) Financial protection: if budget is low or wages exceed 115% of wageBudget, offload a surplus player
    if (windowOpen && (club.budget < 80_000 || totalWages > club.wageBudget * 1.15) && squad.length > 21) {
      // Find a non-essential high-wage or aging player not on transfer cooldown
      const candidate = [...squad]
        .filter((p) => p.position !== 'GK' && !isOnCooldown(p.id))
        .sort((a, b) => b.wage - a.wage)[0];
      if (candidate) {
        const fee = Math.round((candidate.marketValue * 0.85) / 5000) * 5000;
        club.budget += fee;
        removeFromClubSquad(club.id, candidate.id);
        candidate.clubId = null; // Moves to free market / external league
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

    // 2) Smart reinvestment during Transfer Window when AI club has healthy budget (from AFC prizes, merit, sales)
    if (windowOpen && club.budget > 350_000 && squad.length < 28 && Math.random() < 0.16) {
      const avgTop11 =
        squad.length > 0
          ? [...squad]
              .sort((a, b) => b.overall - a.overall)
              .slice(0, 11)
              .reduce((s, p) => s + p.overall, 0) / Math.min(11, squad.length)
          : 60;

      // 2a) High-budget AI clubs actively buy upgrades from other AI clubs to stay competitive!
      if (
        clubToClubTransfersCount < MAX_CLUB_TO_CLUB_PER_MD &&
        club.budget > 900_000 &&
        Math.random() < 0.5
      ) {
        const buyerCountry = getCountryByLeagueId(club.leagueId).code;
        const candidates: Player[] = [];
        for (const p of players) {
          if (
            p.clubId === null ||
            p.clubId === club.id ||
            p.clubId === userClubId ||
            p.clubId === EXTERNAL_CLUB_ID ||
            isOnCooldown(p.id)
          ) {
            continue;
          }
          if (
            p.overall < Math.round(avgTop11) + 1 ||
            p.overall > club.reputation + 10 ||
            p.marketValue > club.budget * 0.45 ||
            p.wage > club.wageBudget * 0.14
          ) {
            continue;
          }
          const sellerClub = clubById.get(p.clubId);
          const sellerSquad = playersByClub.get(p.clubId);
          if (!sellerClub || !sellerSquad || sellerSquad.length <= 21) continue;
          // Prefer domestic / same-country targets (85% domestic, 15% cross-league)
          const sellerCountry = getCountryByLeagueId(sellerClub.leagueId).code;
          if (sellerCountry !== buyerCountry && Math.random() > 0.15) continue;
          candidates.push(p);
        }

        if (candidates.length > 0) {
          // Pick randomly among up to 8 good candidates instead of always picking index 0!
          candidates.sort((a, b) => b.overall - a.overall);
          const pool = candidates.slice(0, Math.min(8, candidates.length));
          const target = pool[Math.floor(Math.random() * pool.length)];
          const sellerClubId = target.clubId;
          const sellerClub = sellerClubId ? clubById.get(sellerClubId) : undefined;
          if (sellerClub && sellerClubId) {
            const fee = Math.round((target.marketValue * 1.05) / 5_000) * 5_000;
            club.budget -= fee;
            sellerClub.budget += fee;
            removeFromClubSquad(sellerClubId, target.id);
            target.clubId = club.id;
            target.contractYears = 3;
            squad.push(target);
            playersByClub.set(club.id, squad);
            markMoved(target.id);
            clubToClubTransfersCount += 1;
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
      } else if (freeAgentSigningsCount < MAX_FA_SIGNINGS_PER_MD) {
        // 2b) Sign a quality Free Agent matching club tier
        const affordableFAs = freeAgents
          .filter(
            (fa) =>
              fa.clubId === null &&
              !isOnCooldown(fa.id) &&
              fa.wage <= club.wageBudget * 0.1 &&
              fa.overall >= Math.max(57, Math.round(avgTop11) - 1) &&
              fa.overall <= club.reputation + 12
          )
          .sort((a, b) => b.overall - a.overall);

        if (affordableFAs.length > 0) {
          const topPool = affordableFAs.slice(0, Math.min(5, affordableFAs.length));
          const affordableFA = topPool[Math.floor(Math.random() * topPool.length)];
          const signFee = getFreeAgentSigningBonusEur(affordableFA);
          if (club.budget > signFee * 1.5) {
            removeFromFreeAgents(affordableFA.id);
            affordableFA.clubId = club.id;
            affordableFA.contractYears = 2;
            club.budget -= signFee;
            squad.push(affordableFA);
            playersByClub.set(club.id, squad);
            markMoved(affordableFA.id);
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

    // 3) Smart Facility Reinvestment (up to Lv 20!) when AI club has comfortable surplus from AFC/league prizes
    if (matchday % 5 === 0 && club.budget > 850_000 && Math.random() < 0.35) {
      const keys: FacilityKey[] = ['training', 'stadium', 'academy'];
      for (const fk of keys) {
        const cost = getFacilityUpgradeCost(fk, club.facilities[fk]);
        if (cost && club.budget - cost > 400_000) {
          club.budget -= cost;
          if (fk === 'stadium') {
            club.stadiumCapacity = computeNextStadiumCapacity(
              club.stadiumCapacity ?? 15000,
              club.facilities.stadium
            );
          }
          club.facilities[fk] += 1;
          break;
        }
      }
    }

    // 4) AI Weekly training progression
    applyWeeklyTraining(squad, 'BALANCED', club.facilities.training);
  }

  return news;
}

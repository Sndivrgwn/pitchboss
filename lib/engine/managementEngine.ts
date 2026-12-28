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

export interface FinanceLedgerEntry {
  id: string;
  season: string;
  matchday: number;
  category:
    | 'TICKET'
    | 'SPONSOR'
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
  const basePeak = 25_000 * Math.pow(10, (overall - 51) / 10.6);
  const ageMult = getAgeValueMultiplier(age);
  const posMult = getPositionValueMultiplier(position);
  // Young wonderkids with high potential command a realistic transfer premium
  const potGap = Math.max(0, potential - overall);
  const potMult = age <= 23 ? 1 + Math.min(0.18, potGap * 0.018) : 1;
  // Performance momentum from recent season
  let formMult = 1.0;
  if (avgRating >= 7.4) formMult += 0.16;
  else if (avgRating >= 7.0) formMult += 0.08;
  else if (avgRating > 0 && avgRating < 6.2) formMult -= 0.1;
  if (goalsAndAssists >= 15) formMult += 0.12;
  else if (goalsAndAssists >= 8) formMult += 0.06;

  const raw = basePeak * ageMult * posMult * potMult * formMult;
  return Math.max(25_000, Math.round(raw / 5_000) * 5_000);
}

export function computeRealisticWeeklyWage(marketValueEur: number): number {
  let w: number;
  if (marketValueEur <= 1_000_000) {
    w = marketValueEur / 210;
  } else if (marketValueEur <= 10_000_000) {
    w = 1_000_000 / 210 + (marketValueEur - 1_000_000) / 360;
  } else {
    w = 1_000_000 / 210 + 9_000_000 / 360 + (marketValueEur - 10_000_000) / 550;
  }
  return Math.max(250, Math.round(w / 50) * 50);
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
  // Base occupancy from reputation & stadium comfort (35% .. 72%)
  const baseOcc = 0.34 + (club.reputation / 100) * 0.28 + club.facilities.stadium * 0.03;

  // Form factor (-12% to +16%)
  const formScore = recentForm.reduce((acc, r) => acc + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0);
  const formFactor = 1 + formScore * 0.032;

  // History/Trophy factor (+3.5% per trophy won, capped at +25%)
  const historyFactor = 1 + Math.min(0.25, trophyCount * 0.035);

  // Price elasticity: ideal base ticket price ~€2.2 (Liga 1) / €1.4 (Liga 2)
  const idealPrice = club.leagueId === 'idn-liga-1' ? 2.2 : 1.4;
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
  seasonNumber = 1
): SponsorContract[] {
  const isL1 = club.leagueId === 'idn-liga-1';
  // Progressive economy: +8% commercial growth per season + reputation + trophy cabinet
  const progScale = 1 + Math.min(0.8, (seasonNumber - 1) * 0.08);
  const repScale = (0.78 + (club.reputation / 100) * 0.72 + Math.min(0.35, trophyCount * 0.06)) * progScale;
  const slotWeight = slot === 'MAIN_JERSEY' ? 1.0 : slot === 'APPAREL' ? 0.58 : 0.38;
  const baseWeekly = (isL1 ? 16_000 : 7_000) * repScale * slotWeight;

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
  return totalLvl * 350;
}

export function getWeeklyBroadcastIncome(club: Club, seasonNumber = 1): number {
  const progScale = 1 + Math.min(0.8, (seasonNumber - 1) * 0.08);
  const base = club.leagueId === 'idn-liga-1' ? 18_500 : 8_000;
  return Math.round((base * progScale) / 500) * 500;
}

/**
 * Generates initial Round of 32 bracket for Piala Indonesia (32 clubs from Liga 1 + Liga 2).
 */
export function generatePialaIndonesiaBracket(clubs: Club[]): CupMatch[] {
  const shuffled = [...clubs].sort(() => Math.random() - 0.5).slice(0, 32);
  const matches: CupMatch[] = [];
  for (let i = 0; i < 16; i++) {
    const h = shuffled[i * 2];
    const a = shuffled[i * 2 + 1];
    if (!h || !a) continue;
    matches.push({
      id: `cup-r1-${i + 1}`,
      roundName: 'Babak 32 Besar',
      roundIndex: 1,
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
  if (currentLevel >= 5) return null;
  const base: Record<FacilityKey, number> = {
    stadium: 320_000,
    training: 240_000,
    academy: 220_000,
  };
  // Scales cleanly: Lv1->2 = 1x, Lv2->3 = 1.8x, Lv3->4 = 3x, Lv4->5 = 4.8x
  const multipliers = [1, 1, 1.8, 3.0, 4.8];
  const mult = multipliers[currentLevel] ?? 5;
  return Math.round((base[key] * mult) / 10000) * 10000;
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
  // Higher training ground level = higher weekly chance of stat progression
  const baseGrowChance = 0.045 + trainingLevel * 0.025; // Lv1=7%, Lv5=17%

  for (const p of squad) {
    if (p.injuryWeeks > 0) continue;

    // Physical focus gives extra stamina boost
    if (focus === 'PHYSICAL') {
      p.stamina = Math.min(100, p.stamina + 4);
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

    const baseOvr = (isL1 ? 54 : 50) + acadLvl * 2 + Math.floor(Math.random() * 6);
    const overall = Math.min(72, baseOvr);
    const potential = Math.min(91, overall + 10 + acadLvl * 3 + Math.floor(Math.random() * 8));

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
  const wage = computeRealisticWeeklyWage(marketValue);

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
  matchday: number
): TransferNewsItem[] {
  const news: TransferNewsItem[] = [];
  const windowOpen = isTransferWindowOpen(matchday);

  const playersByClub = new Map<string, Player[]>();
  const freeAgents: Player[] = [];
  for (const p of players) {
    if (!p.clubId) {
      freeAgents.push(p);
    } else {
      const list = playersByClub.get(p.clubId) ?? [];
      list.push(p);
      playersByClub.set(p.clubId, list);
    }
  }

  for (const club of clubs) {
    if (club.id === userClubId) continue;
    const squad = playersByClub.get(club.id) ?? [];
    const totalWages = squad.reduce((s, p) => s + p.wage, 0);

    // 1) Financial protection: if budget is low or wages exceed 115% of wageBudget, offload a surplus player
    if (windowOpen && (club.budget < 80_000 || totalWages > club.wageBudget * 1.15) && squad.length > 20) {
      // Find a non-essential high-wage or aging player
      const candidate = [...squad]
        .filter((p) => p.position !== 'GK')
        .sort((a, b) => b.wage - a.wage)[0];
      if (candidate) {
        const fee = Math.round((candidate.marketValue * 0.85) / 5000) * 5000;
        club.budget += fee;
        candidate.clubId = null; // Moves to free market / external league
        candidate.contractYears = 0;
        freeAgents.push(candidate);
        news.push({
          id: `tr-${matchday}-${candidate.id}-sell`,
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

    // 2) Smart signing during Transfer Window if club has healthy budget & < 27 players
    if (windowOpen && club.budget > 260_000 && squad.length < 27 && Math.random() < 0.14) {
      // Check weakest zone or sign a quality Free Agent matching club tier
      const affordableFA = freeAgents
        .filter(
          (fa) =>
            fa.clubId === null &&
            fa.wage <= club.wageBudget * 0.08 &&
            fa.overall >= (club.leagueId === 'idn-liga-1' ? 63 : 57)
        )
        .sort((a, b) => b.overall - a.overall)[0];

      if (affordableFA) {
        affordableFA.clubId = club.id;
        affordableFA.contractYears = 2;
        club.budget -= Math.round(affordableFA.wage * 4); // signing fee
        news.push({
          id: `tr-${matchday}-${affordableFA.id}-fa`,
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

    // 3) Smart Facility Upgrade when AI club has comfortable surplus
    if (matchday % 6 === 0 && club.budget > 700_000 && Math.random() < 0.2) {
      const keys: FacilityKey[] = ['training', 'academy', 'stadium'];
      for (const fk of keys) {
        const cost = getFacilityUpgradeCost(fk, club.facilities[fk]);
        if (cost && club.budget - cost > 350_000) {
          club.budget -= cost;
          club.facilities[fk] += 1;
          if (fk === 'stadium') {
            club.stadiumCapacity = (club.stadiumCapacity ?? 15000) + 4000;
          }
          break;
        }
      }
    }

    // 4) AI Weekly training progression
    applyWeeklyTraining(squad, 'BALANCED', club.facilities.training);
  }

  return news;
}

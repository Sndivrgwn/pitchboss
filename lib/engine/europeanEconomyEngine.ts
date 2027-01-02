import { ECONOMY_BALANCE } from '@/lib/constants/economyBalance';
import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryEconomyIndex,
  getCountryRegistrationRule,
  getLeagueTierNumber,
  isEuNationality,
} from '@/lib/constants/countries';
import type { Club, Player } from '@/lib/types/game';

export type TicketCompetitionScope = 'LEAGUE' | 'CUP' | 'INTERNATIONAL' | 'FRIENDLY';

/**
 * Global realistic Domestic TV Rights + Merit Payment (EUR) per season, without Parachute Payments.
 * - Premier League (ENG T1): #1 ~€175M, #20 ~€105M
 * - Top 5 Europe T1 (ESP/GER/ITA/FRA): ~€28M..€130M scaled by economyIndex
 * - England Championship (T2): #1 ~€20M, #24 ~€12M
 * - England League One (T3): ~€2.5M..€5.2M
 * - England League Two (T4): ~€1.2M..€2.5M
 * - England National League (T5): ~€350K..€800K
 * - England NL North/South (T6): ~€150K..€380K
 * - Mid/Small UEFA T1: scaled smoothly by economyIndex (€450K..€28M)
 */
export function computeEuropeanTvAndMeritEur(
  leagueId: string,
  rank: number,
  totalTeams: number
): number {
  const country = getCountryByLeagueId(leagueId);
  const tier = getLeagueTierNumber(leagueId);
  const econ = getCountryEconomyIndex(country.code);
  const safeTotal = Math.max(2, totalTeams);
  const safeRank = Math.max(1, Math.min(safeTotal, rank));
  const progress = 1 - (safeRank - 1) / (safeTotal - 1); // 1.0 (#1) -> 0.0 (last)

  let bottomEur: number;
  let topEur: number;

  if (country.code === 'eng') {
    if (tier === 1) {
      bottomEur = 105_000_000;
      topEur = 175_000_000;
    } else if (tier === 2) {
      bottomEur = 12_000_000;
      topEur = 20_000_000;
    } else if (tier === 3) {
      bottomEur = 2_400_000;
      topEur = 5_200_000;
    } else if (tier === 4) {
      bottomEur = 1_150_000;
      topEur = 2_400_000;
    } else if (tier === 5) {
      bottomEur = 320_000;
      topEur = 800_000;
    } else {
      bottomEur = 140_000;
      topEur = 380_000;
    }
  } else if (tier === 1) {
    // Non-England UEFA Tier 1 scaled smoothly by economyIndex (ESP 0.72 -> €42M..€130M, NED 0.34 -> €6M..€18M, Small 0.06 -> €350K..€1.2M)
    const econCurve = Math.pow(econ, 1.85);
    bottomEur = Math.max(250_000, Math.round(78_000_000 * econCurve));
    topEur = Math.max(700_000, Math.round(215_000_000 * econCurve));
  } else if (tier === 2) {
    const econCurve = Math.pow(econ, 1.7);
    bottomEur = Math.max(180_000, Math.round(12_000_000 * econCurve));
    topEur = Math.max(450_000, Math.round(26_000_000 * econCurve));
  } else {
    // Tier 3 (Primera Fed, Serie C, 3. Liga, National 1)
    const econCurve = Math.pow(econ, 1.5);
    bottomEur = Math.max(120_000, Math.round(2_800_000 * econCurve));
    topEur = Math.max(300_000, Math.round(6_500_000 * econCurve));
  }

  const podiumBonus =
    safeRank === 1 ? topEur * 0.08 : safeRank === 2 ? topEur * 0.04 : safeRank === 3 ? topEur * 0.02 : 0;
  const raw = bottomEur + (topEur - bottomEur) * Math.pow(progress, 1.25) + podiumBonus;
  const step = raw >= 1_000_000 ? 50_000 : 5_000;
  return Math.round(raw / step) * step;
}

/**
 * Global Sponsor Commercial Base Weekly EUR per 1.0 slot weight (before repScale/trophy/rank).
 * Ensures balanced, realistic sponsorship at EVERY club level:
 * - Premier League Giants (Arsenal/City/Liverpool): ~€1.2M-€1.8M/wk Main Shirt, ~€6.5M-€9.5M/wk total 12 slots
 * - Premier League Mid-Table: ~€2.5M-€4M/wk total
 * - EFL Championship (T2): ~€450K-€900K/wk | L1 (T3): ~€140K-€260K/wk | L2 (T4): ~€65K-€130K/wk
 * - National League (T5): ~€28K-€55K/wk | NL North/South (T6): ~€14K-€28K/wk
 * - AFC Liga 1 Indonesia: ~€24K base (preserved!) | J1/K1: ~€34K-€44K | Saudi Elite: ~€65K-€90K
 */
export function getGlobalSponsorBaseWeeklyEur(club: Club): number {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);
  const econ = getCountryEconomyIndex(country.code);
  const sp = ECONOMY_BALANCE.sponsors;

  if (conf !== 'UEFA') {
    if (tier >= 2) return sp.afcTier2BaseWeeklyEur;
    // Smooth AFC scaling: IDN (0.08) -> ~€8.5K, JPN (0.22) -> ~€19.5K, SAU (0.35) -> ~€31K
    const afcMult = Math.max(
      0.85,
      0.72 + econ * 5.2 + (econ >= 0.2 ? 0.75 : 0) + (econ >= 0.3 ? 0.85 : 0)
    );
    return Math.round((sp.afcTier1BaseWeeklyEur * afcMult) / 250) * 250;
  }

  // UEFA commercial tier curve (T1..T6) — calibrated for tight, meaningful club budgets
  const tierMult = sp.uefaTierMultipliers[tier] ?? 0.006;
  const t1Base = sp.uefaTier1BaseFloorEur + Math.pow(econ, 1.22) * sp.uefaTier1EconScaleEur;

  return Math.max(1_000, Math.round((t1Base * tierMult) / 250) * 250);
}

/**
 * Global realistic weekly Broadcast / TV Rights installment for UEFA clubs.
 */
export function getEuropeanWeeklyBroadcastEur(club: Club, seasonNumber = 1): number {
  const progScale = 1 + Math.min(0.6, (seasonNumber - 1) * 0.05);
  // Use mid-table annual TV/Merit pool spread across ~38 matchday weeks (35% paid weekly, 65% merit at season end)
  const annualMid = computeEuropeanTvAndMeritEur(club.leagueId, 10, 20);
  const weeklySlice = (annualMid * ECONOMY_BALANCE.broadcast.uefaWeeklyShare) / 38;
  const repAdj = 0.85 + Math.max(0, (club.reputation - 60) / 100) * 0.45;
  const raw = weeklySlice * repAdj * progScale;
  const step = raw >= 100_000 ? 5_000 : 500;
  return Math.max(1_000, Math.round(raw / step) * step);
}

/**
 * Global realistic ticket pricing (EUR) by confederation, country economy index, and tier:
 * - England PL: €48..€80 (UCL €85..€125)
 * - England Championship: €28..€42 | L1/L2: €20..€30 | National League/N/S: €14..€22
 * - Top 5 Europe: €30..€70
 * - AFC: preserves existing €5.75..€20 curve
 */
export function getGlobalIdealTicketPrice(
  club: Club,
  competition: TicketCompetitionScope = 'LEAGUE'
): number {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);

  if (conf !== 'UEFA') {
    const isTier1 = tier === 1;
    const econ = getCountryEconomyIndex(country.code);
    const econBoost = isTier1 && econ > 0.1 ? (econ - 0.1) * 45 : 0;
    const repBoost = Math.max(0, (club.reputation - 68) * 0.28);
    const leagueIdeal = (isTier1 ? 7.0 : 5.75) + econBoost + repBoost;
    switch (competition) {
      case 'CUP':
        return Number((leagueIdeal * 1.12).toFixed(2));
      case 'INTERNATIONAL':
        return Number((leagueIdeal * 1.8).toFixed(2));
      case 'FRIENDLY':
        return Number((leagueIdeal * 0.55).toFixed(2));
      default:
        return Number(leagueIdeal.toFixed(2));
    }
  }

  const econ = getCountryEconomyIndex(country.code);
  let baseLeaguePrice: number;
  if (country.code === 'eng') {
    const engTierBase: Record<number, number> = {
      1: 52,
      2: 32,
      3: 24,
      4: 20,
      5: 16,
      6: 14,
    };
    baseLeaguePrice = engTierBase[tier] ?? 14;
  } else {
    const tierFactor = tier === 1 ? 1.0 : tier === 2 ? 0.62 : 0.42;
    baseLeaguePrice = Math.max(10, (12 + econ * 42) * tierFactor);
  }

  const repBoost = Math.max(0, (club.reputation - 72) * 0.95);
  const leagueIdeal = Math.min(88, baseLeaguePrice + repBoost);

  switch (competition) {
    case 'CUP':
      return Number((leagueIdeal * 1.08).toFixed(2));
    case 'INTERNATIONAL':
      return Number(Math.min(130, leagueIdeal * 1.55).toFixed(2));
    case 'FRIENDLY':
      return Number((leagueIdeal * 0.5).toFixed(2));
    default:
      return Number(leagueIdeal.toFixed(2));
  }
}

/**
 * Safe helper to read a club's Commercial / Merchandising facility level (1..20),
 * providing a clean default for legacy saves created before the 4th facility existed.
 */
export function getClubCommercialLevel(club: Club): number {
  if (typeof club.facilities.commercial === 'number') {
    return Math.max(1, Math.min(20, club.facilities.commercial));
  }
  return Math.max(1, Math.min(20, Math.round((club.facilities.stadium + club.facilities.training) / 2)));
}

/**
 * Commercial / Merchandising revenue multiplier (1.00x at Lv.1 up to 1.76x at Lv.20)
 * applied to sponsor deals & merchandise sales.
 */
export function getCommercialRevenueMultiplier(level: number): number {
  const lv = Math.max(1, Math.min(20, level));
  return Number((1.0 + (lv - 1) * 0.04).toFixed(2));
}

/**
 * Re-calibrated Lv.1..20 facility upgrade curve (Gentle Early Game + Valdebebas/Bernabéu Late-Game Scale):
 * - Early game (Lv.1->6): gentle gaps (€140K..€1M) so Tier 5-6 & Liga 2 clubs can steadily build up.
 * - Late game (Lv.15->20): mega-infrastructure scale (€75M..€480M per level; cumulative ~€1B+ for Lv.20)
 *   so rich European giants have meaningful multi-season capital investments!
 */
export function getGlobalFacilityUpgradeCost(
  key: 'stadium' | 'training' | 'academy' | 'commercial',
  currentLevel: number,
  maxLevel = 20
): number | null {
  if (currentLevel >= maxLevel) return null;
  const lv = Math.max(1, Math.min(19, Math.floor(currentLevel)));
  // Stadium reference curve from Lv.1->2 (idx 0) to Lv.19->20 (idx 18)
  const stadiumCurve: number[] = [
    180_000,     // Lv 1 -> 2
    280_000,     // Lv 2 -> 3
    420_000,     // Lv 3 -> 4
    650_000,     // Lv 4 -> 5
    1_000_000,   // Lv 5 -> 6
    1_600_000,   // Lv 6 -> 7
    2_600_000,   // Lv 7 -> 8
    4_200_000,   // Lv 8 -> 9
    6_800_000,   // Lv 9 -> 10
    11_000_000,  // Lv 10 -> 11
    18_000_000,  // Lv 11 -> 12
    30_000_000,  // Lv 12 -> 13
    50_000_000,  // Lv 13 -> 14
    80_000_000,  // Lv 14 -> 15
    125_000_000, // Lv 15 -> 16
    185_000_000, // Lv 16 -> 17
    260_000_000, // Lv 17 -> 18
    350_000_000, // Lv 18 -> 19
    480_000_000, // Lv 19 -> 20
  ];
  const keyRatio: Record<'stadium' | 'training' | 'academy' | 'commercial', number> = {
    stadium: 1.0,
    training: 0.74,   // Ciudad Real Madrid / Valdebebas scale (~€90M Lv15->16, ~€355M Lv19->20)
    commercial: 0.66, // Megastore & global retail network (~€82M Lv15->16, ~€315M Lv19->20)
    academy: 0.60,    // La Masia / Clairefontaine elite campus (~€75M Lv15->16, ~€288M Lv19->20)
  };
  const raw = stadiumCurve[lv - 1] * keyRatio[key];
  const step = raw >= 10_000_000 ? 500_000 : raw >= 1_000_000 ? 50_000 : 10_000;
  return Math.round(raw / step) * step;
}

// ---------------------------------------------------------------------------
// Squad Registration Validator (Homegrown / Non-EU / Open Europe / UEFA List A)
// ---------------------------------------------------------------------------

export interface SquadRegistrationReport {
  valid: boolean;
  ruleType: 'AFC_FOREIGN_QUOTA' | 'HOMEGROWN_ENGLAND' | 'NON_EU_LIMIT' | 'OPEN_EUROPE';
  summary: string;
  seniorCount: number;
  maxSenior: number;
  homegrownCount: number;
  minHomegrown: number;
  nonEuCount: number;
  maxNonEu: number;
  foreignCount: number;
  maxForeign: number;
  issues: string[];
}

export function isPlayerHomegrownForClub(player: Player, club: Club): boolean {
  if (player.isHomegrown) return true;
  if (player.academyOriginClubId && player.academyOriginClubId === club.id) return true;
  const country = getCountryByLeagueId(club.leagueId);
  return player.nationality.toUpperCase() === country.fifaCode.toUpperCase();
}

export function isPlayerEuCitizen(player: Player): boolean {
  if (typeof player.isEu === 'boolean') return player.isEu;
  return isEuNationality(player.nationality);
}

export function validateSquadRegistration(
  club: Club,
  squad: Player[]
): SquadRegistrationReport {
  const country = getCountryByLeagueId(club.leagueId);
  const ruleType = getCountryRegistrationRule(country);
  const issues: string[] = [];

  const seniorPlayers = squad.filter((p) => p.age > 21);
  const homegrownSenior = seniorPlayers.filter((p) => isPlayerHomegrownForClub(p, club));
  const nonEuPlayers = squad.filter((p) => !isPlayerEuCitizen(p));
  const foreignPlayers = squad.filter(
    (p) => p.nationality.toUpperCase() !== country.fifaCode.toUpperCase()
  );

  const maxSenior = 25;
  const minHomegrown = country.minHomegrown ?? 8;
  const maxNonEu = country.nonEuLimit ?? 99;
  const tier = getLeagueTierNumber(club.leagueId);
  const maxForeign =
    tier === 1
      ? country.foreignRulesTier1.maxRegistered
      : country.foreignRulesTier2.maxRegistered;

  if (ruleType === 'HOMEGROWN_ENGLAND') {
    const nonHomegrownSenior = seniorPlayers.length - homegrownSenior.length;
    const maxNonHomegrown = maxSenior - minHomegrown; // 17
    if (nonHomegrownSenior > maxNonHomegrown) {
      issues.push(
        `Terlalu banyak pemain senior non-Homegrown (${nonHomegrownSenior}/${maxNonHomegrown}). Minimal ${minHomegrown} slot Homegrown (U21 bebas).`
      );
    }
  } else if (ruleType === 'NON_EU_LIMIT') {
    if (nonEuPlayers.length > maxNonEu) {
      issues.push(
        `Melebihi batas pemain Non-EU (${nonEuPlayers.length}/${maxNonEu}). Pemain EU/EEA bebas kuota.`
      );
    }
  } else if (ruleType === 'OPEN_EUROPE') {
    const localCount = squad.length - foreignPlayers.length;
    if (squad.length >= 16 && localCount < 4) {
      issues.push(`Minimal 4 pemain lokal di skuad utama (saat ini ${localCount}).`);
    }
  } else {
    // AFC_FOREIGN_QUOTA
    if (foreignPlayers.length > maxForeign) {
      issues.push(`Melebihi kuota pemain asing terdaftar (${foreignPlayers.length}/${maxForeign}).`);
    }
  }

  return {
    valid: issues.length === 0,
    ruleType,
    summary: issues.length === 0 ? 'Skuad memenuhi aturan registrasi liga.' : issues[0],
    seniorCount: seniorPlayers.length,
    maxSenior,
    homegrownCount: homegrownSenior.length,
    minHomegrown,
    nonEuCount: nonEuPlayers.length,
    maxNonEu,
    foreignCount: foreignPlayers.length,
    maxForeign,
    issues,
  };
}

export function validateUefaListA(
  club: Club,
  squad: Player[]
): { valid: boolean; listACount: number; locallyTrainedCount: number; clubTrainedCount: number; issues: string[] } {
  const senior = squad.filter((p) => p.age > 21);
  const locallyTrained = senior.filter((p) => isPlayerHomegrownForClub(p, club));
  const clubTrained = senior.filter((p) => p.academyOriginClubId === club.id);
  const issues: string[] = [];

  if (senior.length > 25) {
    issues.push(`UEFA List A maksimal 25 pemain senior (saat ini ${senior.length}; U21 masuk List B).`);
  }
  const nonLocal = senior.length - locallyTrained.length;
  if (nonLocal > 17) {
    issues.push(`UEFA List A membutuhkan minimal 8 pemain Locally Trained (maks 17 non-lokal, saat ini ${nonLocal}).`);
  }
  return {
    valid: issues.length === 0,
    listACount: senior.length,
    locallyTrainedCount: locallyTrained.length,
    clubTrainedCount: clubTrained.length,
    issues,
  };
}

// ---------------------------------------------------------------------------
// FFP / PSR (Financial Fair Play & Profit/Sustainability Rules)
// ---------------------------------------------------------------------------

export interface FfpSeasonRecord {
  season: string;
  revenueEur: number;
  expensesEur: number;
  netBalanceEur: number; // revenue - expenses
  annualWagesEur: number;
}

export type FfpSanctionLevel = 'COMPLIANT' | 'WARNING' | 'FINE_EMBARGO' | 'POINTS_DEDUCTION';

export interface FfpEvaluationResult {
  status: FfpSanctionLevel;
  rolling3YearNetEur: number;
  maxAllowed3YearLossEur: number;
  squadCostRatioPct: number;
  maxSquadCostRatioPct: number;
  fineEur: number;
  transferEmbargoWindow: boolean;
  pointsDeduction: number;
  summary: string;
}

/**
 * Readable & fair FFP/PSR evaluation for European leagues:
 * - Tracks rolling 3-season net deficit vs league loss cap + Squad Cost Ratio (wages / revenue).
 * - Escalation: COMPLIANT -> WARNING -> FINE_EMBARGO (1st breach) -> POINTS_DEDUCTION (-4 to -10 pts).
 */
export function evaluateFfpPsrStatus(
  club: Club,
  history: FfpSeasonRecord[],
  priorBreachCount = 0
): FfpEvaluationResult {
  const country = getCountryByLeagueId(club.leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(club.leagueId);
  const econ = getCountryEconomyIndex(country.code);

  // League-scaled 3-year allowable loss cap (EUR)
  let maxAllowed3YearLossEur: number;
  if (conf !== 'UEFA') {
    maxAllowed3YearLossEur = Math.max(1_500_000, Math.round(15_000_000 * econ));
  } else if (country.code === 'eng' && tier === 1) {
    maxAllowed3YearLossEur = 105_000_000; // Premier League PSR ~£105M
  } else if (country.code === 'eng' && tier === 2) {
    maxAllowed3YearLossEur = 45_000_000; // Championship PSR ~£39M
  } else if (tier === 1) {
    maxAllowed3YearLossEur = Math.max(3_000_000, Math.round(85_000_000 * econ));
  } else {
    maxAllowed3YearLossEur = Math.max(500_000, Math.round(15_000_000 * econ / tier));
  }

  const maxSquadCostRatioPct = conf === 'UEFA' ? 80 : 90;
  const recent3 = history.slice(-3);
  const rolling3YearNetEur = recent3.reduce((acc, r) => acc + r.netBalanceEur, 0);
  const latest = recent3[recent3.length - 1];
  const squadCostRatioPct =
    latest && latest.revenueEur > 0
      ? Math.round((latest.annualWagesEur / latest.revenueEur) * 100)
      : 0;

  const currentLoss = Math.max(0, -rolling3YearNetEur);
  const lossRatio = maxAllowed3YearLossEur > 0 ? currentLoss / maxAllowed3YearLossEur : 0;

  // Compliant
  if (lossRatio < 0.8 && squadCostRatioPct <= maxSquadCostRatioPct) {
    return {
      status: 'COMPLIANT',
      rolling3YearNetEur,
      maxAllowed3YearLossEur,
      squadCostRatioPct,
      maxSquadCostRatioPct,
      fineEur: 0,
      transferEmbargoWindow: false,
      pointsDeduction: 0,
      summary: 'Finansial klub sehat dan patuh aturan FFP/PSR.',
    };
  }

  // Warning zone (80%-100% of loss cap OR high wage-to-revenue ratio without breaching loss cap yet)
  if (lossRatio <= 1.0) {
    return {
      status: 'WARNING',
      rolling3YearNetEur,
      maxAllowed3YearLossEur,
      squadCostRatioPct,
      maxSquadCostRatioPct,
      fineEur: 0,
      transferEmbargoWindow: false,
      pointsDeduction: 0,
      summary: `Peringatan FFP/PSR: defisit 3 musim mendekati batas atau rasio gaji (${squadCostRatioPct}%) di atas batas sehat (${maxSquadCostRatioPct}%).`,
    };
  }

  const excessLossEur = currentLoss - maxAllowed3YearLossEur;
  const isSevere = lossRatio >= 1.35 || priorBreachCount >= 1;

  if (isSevere) {
    // -4 to -10 points deduction based on severity of excess loss
    const pts = Math.max(4, Math.min(10, Math.round(4 + (lossRatio - 1.0) * 10)));
    const fineEur = Math.round((excessLossEur * 0.08) / 10_000) * 10_000;
    return {
      status: 'POINTS_DEDUCTION',
      rolling3YearNetEur,
      maxAllowed3YearLossEur,
      squadCostRatioPct,
      maxSquadCostRatioPct,
      fineEur,
      transferEmbargoWindow: true,
      pointsDeduction: pts,
      summary: `Pelanggaran Berat FFP/PSR! Klub dijatuhi pengurangan ${pts} poin liga, denda, dan embargo transfer 1 bursa.`,
    };
  }

  // 1st moderate breach: Fine + Transfer Embargo
  const fineEur = Math.round((excessLossEur * 0.06) / 10_000) * 10_000;
  return {
    status: 'FINE_EMBARGO',
    rolling3YearNetEur,
    maxAllowed3YearLossEur,
    squadCostRatioPct,
    maxSquadCostRatioPct,
    fineEur,
    transferEmbargoWindow: true,
    pointsDeduction: 0,
    summary: `Pelanggaran FFP/PSR: klub dikenai denda dan embargo transfer 1 bursa. Pelanggaran berulang akan berujung pengurangan poin.`,
  };
}

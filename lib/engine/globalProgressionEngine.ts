import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryEconomyIndex,
  getCountryYouthRating,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import type { Club, Player, PlayerAmbitionMeta } from '@/lib/types/game';

export interface YouthPotentialRollResult {
  overall: number;
  potential: number;
  isGenerationalWonderkid: boolean;
}

/**
 * Rolls realistic starting OVR and Potential for a youth prospect / regen using
 * the nation's Youth Rating (1..100), club academy level (1..20), and club reputation.
 *
 * Calibration:
 * - Top Europe (ENG/ESP/FRA/GER/ITA/POR/NED, youthRating 88-96):
 *     Standard pot 72-86, wonderkid roll up to 88-95.
 * - Mid Europe (youthRating 72-86):
 *     Standard pot 66-81, wonderkid roll 82-89 (90+ ultra-rare).
 * - Top Asia (JPN 78, KOR 76, IRN 71, AUS 70):
 *     Standard pot 62-77, strong gem 78-84, generational 85-87 very rare (<0.5%).
 * - Mid Asia / ASEAN (IDN 56, THA 59, SAU 64, etc.):
 *     Standard pot 56-72, top wonderkid 74-80, once-in-a-generation 81-84 (~0.1-0.3%),
 *     never floods 85+.
 */
export function rollYouthPotentialByNation(
  countryCodeOrFifa: string,
  academyLevel: number,
  clubReputation: number,
  tier = 1,
  rand: () => number = Math.random
): YouthPotentialRollResult {
  const youthRating = getCountryYouthRating(countryCodeOrFifa);
  const clampedAcad = Math.max(1, Math.min(20, academyLevel));
  const clampedRep = Math.max(35, Math.min(99, clubReputation));
  const repBonus = Math.max(0, (clampedRep - 55) * 0.22);
  const tierPenalty = Math.max(0, (tier - 1) * 3.0);

  // Club stature factor (0..1): big clubs (rep 82+, tier 1) have vastly better scouting & academy pipelines
  const isEliteClub = clampedRep >= 82 && tier === 1;
  const isStrongClub = clampedRep >= 73 && tier <= 2;
  const repFactor = Math.max(0, Math.min(1, (clampedRep - 52) / 38)); // 0 at rep 52, ~1 at rep 90

  // Starting OVR at age 16-18
  const rawOvr =
    41 +
    youthRating * 0.16 +
    clampedAcad * 0.54 +
    repBonus * 0.55 -
    tierPenalty +
    rand() * 6;
  const maxStartOvr = isEliteClub
    ? 78
    : isStrongClub
    ? 73
    : youthRating >= 85 && tier <= 2
    ? 65
    : youthRating >= 70
    ? 62
    : 59;
  const overall = Math.max(44, Math.min(maxStartOvr, Math.round(rawOvr)));

  // Nation-based soft ceiling & wonderkid probabilities (strictly gated by club stature & tier!)
  const isTopEuro = youthRating >= 88;
  const isMidEuro =
    youthRating >= 72 &&
    youthRating < 88 &&
    !['jpn', 'kor'].includes(countryCodeOrFifa.toLowerCase());
  const isTopAsia = ['jpn', 'kor', 'irn', 'aus'].includes(countryCodeOrFifa.toLowerCase());

  const acadFactor = (clampedAcad - 1) / 19; // 0..1
  const clubQuality = acadFactor * 0.55 + repFactor * 0.45;
  let minPot: number;
  let maxPot: number;
  let wonderkidChance: number;
  let wonderkidMin: number;
  let wonderkidMax: number;

  if (isTopEuro) {
    minPot = Math.round(
      (isEliteClub ? 66 : 58) + clubQuality * 13 + repBonus * 0.34 - tierPenalty * 0.7
    );
    maxPot = Math.round(
      (isEliteClub ? 76 : 69) + clubQuality * 14 + repBonus * 0.38 - tierPenalty * 0.65
    );
    if (isEliteClub) {
      wonderkidChance = 0.065 + acadFactor * 0.085; // 6.5% .. 15% at elite giants
      wonderkidMin = 89;
      wonderkidMax = 95;
      // Generational superstar talent (95..98, cap 99) at elite Tier 1 giants
      if (rand() < 0.012 + acadFactor * 0.022) {
        const pot = Math.min(99, Math.max(overall + 10, 95 + Math.floor(rand() * 4))); // 95..98
        const boostedOvr = Math.min(79, Math.max(overall, 72 + Math.floor(rand() * 7)));
        return { overall: boostedOvr, potential: pot, isGenerationalWonderkid: true };
      }
    } else if (isStrongClub) {
      wonderkidChance = 0.022 + acadFactor * 0.042; // 2.2% .. 6.4%
      wonderkidMin = 85;
      wonderkidMax = 92;
      if (rand() < 0.003 + acadFactor * 0.007) {
        const pot = Math.min(96, Math.max(overall + 8, 92 + Math.floor(rand() * 4))); // 92..95
        return { overall: Math.min(75, overall + 3), potential: pot, isGenerationalWonderkid: true };
      }
    } else {
      // Lower-tier / small-rep clubs in Top Euro nations: rare gem up to 78-83, never 90+
      wonderkidChance = 0.0015 + acadFactor * 0.006;
      wonderkidMin = Math.max(70, 79 - Math.min(9, (tier - 1) * 2));
      wonderkidMax = Math.max(74, 83 - Math.min(9, (tier - 1) * 2));
    }
  } else if (isTopAsia) {
    // Japan / Korea / Iran / Australia: realistic European-caliber stars 77-83; 84-86 generational & rare
    minPot = Math.round(55 + clubQuality * 10 + repBonus * 0.2 - tierPenalty * 0.5);
    maxPot = Math.round(65 + clubQuality * 10 + repBonus * 0.25 - tierPenalty * 0.45);
    wonderkidChance = 0.0015 + clubQuality * 0.012;
    wonderkidMin = 77;
    wonderkidMax = 82;
    if (rand() < 0.0005 + acadFactor * 0.0015) {
      const pot = Math.max(overall + 6, 83 + Math.floor(rand() * 4)); // 83..86
      return { overall, potential: pot, isGenerationalWonderkid: true };
    }
  } else if (isMidEuro) {
    // Mid-Europe (Poland, Czechia, Ukraine, Sweden, Russia, Turkey, Belgium, etc.)
    minPot = Math.round(55 + clubQuality * 10 + repBonus * 0.22 - tierPenalty * 0.55);
    maxPot = Math.round(65 + clubQuality * 10 + repBonus * 0.25 - tierPenalty * 0.5);
    if (isStrongClub) {
      wonderkidChance = 0.003 + acadFactor * 0.012;
      wonderkidMin = 80;
      wonderkidMax = 86;
    } else {
      wonderkidChance = 0.001 + acadFactor * 0.005;
      wonderkidMin = 76;
      wonderkidMax = 82;
    }
  } else if (youthRating >= 50) {
    // Developing Asia / ASEAN / Small Europe (Azerbaijan, IDN, THA, SAU, etc.)
    minPot = Math.round(51 + clubQuality * 8 + repBonus * 0.15 - tierPenalty * 0.5);
    maxPot = Math.round(61 + clubQuality * 8 + repBonus * 0.2 - tierPenalty * 0.45);
    wonderkidChance = 0.0012 + clubQuality * 0.008;
    wonderkidMin = 73;
    wonderkidMax = 78;
    // Ultra-rare once-in-a-generation talent (79..82) — never floods 85+
    if (rand() < 0.0003 + acadFactor * 0.001) {
      const pot = Math.max(overall + 6, 79 + Math.floor(rand() * 4)); // 79..82
      return { overall, potential: pot, isGenerationalWonderkid: true };
    }
  } else {
    // Very small football nations (youthRating < 50)
    minPot = Math.round(47 + clubQuality * 7 - tierPenalty * 0.4);
    maxPot = Math.round(56 + clubQuality * 7 - tierPenalty * 0.35);
    wonderkidChance = 0.0008 + acadFactor * 0.004;
    wonderkidMin = 67;
    wonderkidMax = 73;
  }

  const safeMin = Math.max(overall + 2, minPot);
  const safeMax = Math.max(safeMin + 2, maxPot);

  if (rand() < wonderkidChance) {
    const pot = Math.max(
      overall + 5,
      wonderkidMin + Math.floor(rand() * (wonderkidMax - wonderkidMin + 1))
    );
    return { overall, potential: Math.min(99, pot), isGenerationalWonderkid: true };
  }

  const rolled = safeMin + Math.floor(rand() * (safeMax - safeMin + 1));
  const hardCeiling = isTopEuro
    ? isEliteClub
      ? 93
      : isStrongClub
      ? 88
      : Math.max(70, 80 - (tier - 1) * 2)
    : isMidEuro
    ? isStrongClub
      ? 83
      : 78
    : isTopAsia
    ? 82
    : youthRating >= 50
    ? 77
    : 72;
  return {
    overall,
    potential: Math.max(overall + 2, Math.min(hardCeiling, rolled)),
    isGenerationalWonderkid: false,
  };
}

/**
 * Hybrid League Development Soft-Cap:
 * - Players in lower-reputation leagues slow down once reaching the domestic ceiling,
 *   naturally incentivizing moves to stronger leagues (e.g. Asia -> Europe, L2 -> PL).
 * - Dynasty Override: A club with Training Facility Lv.15+ competing in ACLE or UCL
 *   breaks through the domestic soft-cap (+10 OVR, up to 95), rewarding long-term club building.
 */
export function getLeagueDevelopmentSoftCap(
  leagueId: string,
  trainingLevel: number,
  isInEliteContinental = false
): number {
  const country = getCountryByLeagueId(leagueId);
  const conf = getCountryConfederation(country);
  const tier = getLeagueTierNumber(leagueId);
  const econ = getCountryEconomyIndex(country.code);

  let baseCap: number;
  if (conf === 'UEFA') {
    if (tier === 1 && econ >= 0.55) {
      // Top 5 European top flights: no artificial cap
      baseCap = 99;
    } else if (tier === 1 && econ >= 0.25) {
      // Netherlands, Portugal, Belgium, Turkey, Russia
      baseCap = 86;
    } else if (tier === 1) {
      // Mid/Small UEFA Tier 1
      baseCap = Math.round(70 + econ * 55); // ~73..83
    } else if (tier === 2 && econ >= 0.55) {
      // Championship, Segunda, Serie B, 2. Bundesliga, Ligue 2
      baseCap = 79;
    } else if (tier === 3) {
      baseCap = 72;
    } else if (tier === 4) {
      baseCap = 68;
    } else {
      // England Tier 5-6 (National League / North / South)
      baseCap = 64;
    }
  } else {
    // AFC leagues
    if (tier === 1) {
      if (econ >= 0.30) baseCap = 84; // Saudi Pro League
      else if (econ >= 0.16) baseCap = 78; // J1 / K1 / UAE / Qatar
      else if (econ >= 0.10) baseCap = 74; // CSL / A-League / Iran / Thai League
      else if (econ >= 0.07) baseCap = 71; // Liga 1 Indonesia / Malaysia / Vietnam / India
      else baseCap = 66;
    } else {
      baseCap = 64;
    }
  }

  // Hybrid Dynasty Override: Training Lv.15+ AND active in ACLE / UCL breaks domestic ceiling!
  if (trainingLevel >= 15 && isInEliteContinental) {
    return Math.min(96, baseCap + 10);
  }
  return baseCap;
}

/**
 * Returns growth rate multiplier (0.08..1.0) based on player's OVR relative to the league's soft-cap.
 */
export function getSoftCapGrowthMultiplier(
  playerOverall: number,
  leagueId: string,
  trainingLevel: number,
  isInEliteContinental = false
): number {
  const softCap = getLeagueDevelopmentSoftCap(leagueId, trainingLevel, isInEliteContinental);
  if (playerOverall < softCap) return 1.0;
  if (playerOverall < softCap + 3) return 0.25;
  return 0.08;
}

/**
 * Determines whether a bidding club represents a major career step-up for a player
 * (e.g. European club bidding for an Asian player, or Premier League bidding for a Championship/L1 star).
 */
export function isMajorStepUpClub(currentClub: Club, bidderClub: Club): boolean {
  if (currentClub.id === bidderClub.id) return false;
  const curCountry = getCountryByLeagueId(currentClub.leagueId);
  const bidCountry = getCountryByLeagueId(bidderClub.leagueId);
  const curConf = getCountryConfederation(curCountry);
  const bidConf = getCountryConfederation(bidCountry);
  const curTier = getLeagueTierNumber(currentClub.leagueId);
  const bidTier = getLeagueTierNumber(bidderClub.leagueId);

  // Moving from AFC to a strong UEFA league (Top 15 / econ >= 0.18)
  if (curConf === 'AFC' && bidConf === 'UEFA' && getCountryEconomyIndex(bidCountry.code) >= 0.18 && bidTier <= 2) {
    return bidderClub.reputation >= currentClub.reputation - 2;
  }
  // Jumping 2+ tiers upward within the same pyramid (e.g. League Two -> Championship/PL)
  if (curCountry.code === bidCountry.code && curTier - bidTier >= 2) {
    return true;
  }
  // Significant reputation jump (+10 or more)
  return bidderClub.reputation - currentClub.reputation >= 10;
}

export interface RejectedOfferDramaResult {
  triggered: boolean;
  escalatedToStrike: boolean;
  ambition: PlayerAmbitionMeta;
  moraleDelta: number;
  formDelta: number;
  headline?: string;
  body?: string;
}

/**
 * Handles player ambition & unhappiness escalation when the manager rejects a fair bid
 * from a significantly bigger club (e.g. European club bidding for an Asian star).
 *
 * - Stage 1 (1st rejection): UNSETTLED / TRANSFER_REQUESTED, sharp morale drop.
 * - Stage 2 (2nd+ rejection or broken release promise): ON_STRIKE (2-4 weeks unavailable + form drop).
 */
export function handleRejectedBigClubOffer(
  player: Player,
  currentClub: Club,
  bidderClub: Club,
  offerFeeEur: number,
  currentSeason: string,
  rand: () => number = Math.random
): RejectedOfferDramaResult {
  const existing: PlayerAmbitionMeta = player.ambition ?? {
    status: 'CONTENT',
    rejectedBigOfferCount: 0,
    strikeWeeksRemaining: 0,
  };

  // Only triggers if it's a major step-up club AND the offer is reasonably fair (>= 80% MV or >= agreed asking price)
  const isStepUp = isMajorStepUpClub(currentClub, bidderClub);
  const brokePricePromise =
    typeof existing.agreedAskingPriceEur === 'number' && offerFeeEur >= existing.agreedAskingPriceEur;
  const brokeSeasonPromise =
    existing.releasePromiseSeason !== undefined && existing.releasePromiseSeason === currentSeason;
  const isFairOffer = offerFeeEur >= player.marketValue * 0.8 || brokePricePromise;

  if (!isStepUp || !isFairOffer || player.age >= 34) {
    return {
      triggered: false,
      escalatedToStrike: false,
      ambition: existing,
      moraleDelta: 0,
      formDelta: 0,
    };
  }

  const nextRejectCount = existing.rejectedBigOfferCount + 1;
  const shouldStrike = nextRejectCount >= 2 || brokePricePromise || brokeSeasonPromise;

  if (shouldStrike) {
    const strikeWeeks = 2 + Math.floor(rand() * 3); // 2..4 weeks
    const nextAmbition: PlayerAmbitionMeta = {
      ...existing,
      status: 'ON_STRIKE',
      interestedClubId: bidderClub.id,
      interestedClubName: bidderClub.name,
      rejectedBigOfferCount: nextRejectCount,
      strikeWeeksRemaining: strikeWeeks,
    };
    return {
      triggered: true,
      escalatedToStrike: true,
      ambition: nextAmbition,
      moraleDelta: -25,
      formDelta: -14,
      headline: `${player.name} Mogok Main Usai Tawaran ${bidderClub.name} Ditolak!`,
      body: `${player.name} menolak berlatih dan mogok bertanding selama ${strikeWeeks} pekan karena kecewa kepindahannya ke ${bidderClub.name} terus dihalangi. Pertimbangkan untuk melepasnya (dengan klausul sell-on %) atau menyepakati harga jual wajar.`,
    };
  }

  const nextAmbition: PlayerAmbitionMeta = {
    ...existing,
    status: 'TRANSFER_REQUESTED',
    interestedClubId: bidderClub.id,
    interestedClubName: bidderClub.name,
    rejectedBigOfferCount: nextRejectCount,
    strikeWeeksRemaining: 0,
  };
  return {
    triggered: true,
    escalatedToStrike: false,
    ambition: nextAmbition,
    moraleDelta: -18,
    formDelta: -6,
    headline: `${player.name} Ajukan Transfer Request — Ingin ke ${bidderClub.name}`,
    body: `${player.name} kecewa tawaran dari ${bidderClub.name} ditolak. Moralnya menurun dan ia enggan memperpanjang kontrak. Anda bisa menjanjikan harga jual wajar / lepas akhir musim untuk menenangkannya.`,
  };
}

/**
 * Manager counterplay: calm an unhappy player by setting an Agreed Asking Price
 * or promising to release them at the end of the season.
 */
export function applyPlayerReleasePromise(
  player: Player,
  options: { agreedAskingPriceEur?: number; releasePromiseSeason?: string }
): void {
  const prev: PlayerAmbitionMeta = player.ambition ?? {
    status: 'UNSETTLED',
    rejectedBigOfferCount: 1,
    strikeWeeksRemaining: 0,
  };
  player.ambition = {
    ...prev,
    status: 'UNSETTLED',
    strikeWeeksRemaining: 0,
    agreedAskingPriceEur: options.agreedAskingPriceEur ?? prev.agreedAskingPriceEur,
    releasePromiseSeason: options.releasePromiseSeason ?? prev.releasePromiseSeason,
  };
  player.morale = Math.min(100, player.morale + 14);
}

/** Returns true if the player is currently on strike and refuses to play. */
export function isPlayerOnStrike(player: Player): boolean {
  return (
    player.ambition?.status === 'ON_STRIKE' &&
    (player.ambition.strikeWeeksRemaining ?? 0) > 0
  );
}

/**
 * Weekly tick for strike countdown. When strike ends, player returns to selection
 * as TRANSFER_REQUESTED (still unhappy until sold or reconciled).
 */
export function tickPlayerStrikeWeekly(player: Player): void {
  if (!player.ambition) return;
  if (player.ambition.strikeWeeksRemaining > 0) {
    player.ambition.strikeWeeksRemaining -= 1;
    if (player.ambition.strikeWeeksRemaining <= 0) {
      player.ambition.strikeWeeksRemaining = 0;
      if (player.ambition.status === 'ON_STRIKE') {
        player.ambition.status = 'TRANSFER_REQUESTED';
      }
    }
  }
}

/**
 * Computes sell-on clause payout owed to a player's former club on permanent transfer.
 */
export function computeSellOnPayout(
  player: Player,
  transferFeeEur: number
): { beneficiaryClubId: string; beneficiaryClubName: string; amountEur: number } | null {
  if (!player.sellOnClause || transferFeeEur <= 0) return null;
  const pct = Math.max(0, Math.min(50, player.sellOnClause.percentage));
  const amountEur = Math.round((transferFeeEur * (pct / 100)) / 1_000) * 1_000;
  if (amountEur <= 0) return null;
  return {
    beneficiaryClubId: player.sellOnClause.beneficiaryClubId,
    beneficiaryClubName: player.sellOnClause.beneficiaryClubName,
    amountEur,
  };
}

export interface WillingnessCheckResult {
  willing: boolean;
  reason?: string;
  requiredWageEur?: number;
}

/**
 * Evaluates cross-continent & cross-tier player willingness to join a buyer club:
 * - European stars (OVR 76+) refuse low-reputation Asian or lower-tier clubs unless
 *   offered a massive wage premium (2.0x-2.8x, e.g. Saudi Pro League) or are veterans (age 31+).
 * - Players refuse dropping 2+ tiers below their current level unless compensated heavily.
 */
export function evaluateCrossContinentWillingness(
  player: Player,
  sellerClub: Club | undefined,
  buyerClub: Club,
  offerWageEur: number
): WillingnessCheckResult {
  const buyerCountry = getCountryByLeagueId(buyerClub.leagueId);
  const buyerConf = getCountryConfederation(buyerCountry);
  const buyerTier = getLeagueTierNumber(buyerClub.leagueId);

  const sellerCountry = sellerClub ? getCountryByLeagueId(sellerClub.leagueId) : undefined;
  const sellerConf = sellerCountry ? getCountryConfederation(sellerCountry) : undefined;

  // 1) Europe -> Asia jump for high-OVR players (requires Saudi-style wage premium unless veteran)
  if (sellerConf === 'UEFA' && buyerConf === 'AFC' && player.overall >= 76) {
    const isVeteran = player.age >= 31;
    const wageMultiplierRequired = isVeteran ? 1.55 : player.overall >= 82 ? 2.6 : 2.1;
    const reqWage = Math.round((Math.max(player.wage, 15_000) * wageMultiplierRequired) / 500) * 500;
    if (offerWageEur < reqWage) {
      return {
        willing: false,
        reason: `${player.name} masih ingin berkarier di Eropa. Ia hanya bersedia pindah ke Asia jika ditawari gaji minimal ${wageMultiplierRequired.toFixed(1)}x lipat.`,
        requiredWageEur: reqWage,
      };
    }
  }

  // 2) Strict Pyramid Tier Ceiling: prime players refuse to drop into lower tiers regardless of cash
  const isVeteran = player.age >= 33;
  const tierOvrCeiling: Record<number, number> = {
    6: 63,
    5: 67,
    4: 71,
    3: 75,
    2: 81,
  };
  const maxAllowedForTier = tierOvrCeiling[buyerTier];
  if (maxAllowedForTier && !isVeteran && player.overall > maxAllowedForTier) {
    return {
      willing: false,
      reason: `${player.name} (OVR ${player.overall}) menolak turun ke kompetisi Kasta ${buyerTier} karena terlalu jauh di bawah level permainannya.`,
    };
  }

  // 3) Severe reputation gap: money alone cannot buy world-class stars for low-reputation clubs
  const repGap = player.overall - buyerClub.reputation;
  if (repGap >= 11 && !isVeteran) {
    if (repGap >= 14 || player.overall >= 78) {
      return {
        willing: false,
        reason: `${player.name} (OVR ${player.overall}) merasa reputasi ${buyerClub.name} (${buyerClub.reputation}) masih terlalu jauh di bawah ambisi kariernya.`,
      };
    }
    const reqWage = Math.round((Math.max(player.wage, 6_000) * 2.2) / 500) * 500;
    if (offerWageEur < reqWage) {
      return {
        willing: false,
        reason: `${player.name} merasa level kompetisi & reputasi ${buyerClub.name} masih di bawah ambisi kariernya.`,
        requiredWageEur: reqWage,
      };
    }
  }

  return { willing: true };
}

export type ContinentalStageReached = 'GROUP' | 'KO' | 'SF' | 'FINAL' | 'CHAMPION';

export interface ClubReputationSeasonContext {
  club: Club;
  /** Previous season leagueId (before promotion/relegation swaps) */
  leagueIdBefore: string;
  leagueRank?: number;
  totalTeams?: number;
  promoted: boolean;
  relegated: boolean;
  wonLeague: boolean;
  wonDomesticCup: boolean;
  continentalTier?: 1 | 2 | 3;
  continentalStageReached?: ContinentalStageReached;
}

export interface ClubReputationUpdateResult {
  oldReputation: number;
  newReputation: number;
  delta: number;
  reasons: string[];
}

/**
 * Computes realistic end-of-season Club Reputation evolution (User + AI parity).
 * - Rewards promotions, league titles, domestic cups, and continental runs (UCL/UEL/UECL & ACLE/ACL2/ACGL)
 *   so a lower-league club climbing to the top flight & Europe genuinely grows into a world-class brand.
 * - Applies gentle organic decay when big clubs suffer relegation or repeated bottom-half finishes.
 * - Dampens gains at 88+ so reaching 95–99 requires sustained multi-season dominance.
 */
export function computeEndOfSeasonClubReputationUpdate(
  ctx: ClubReputationSeasonContext
): ClubReputationUpdateResult {
  const oldRep = Math.max(35, Math.min(99, Math.round(ctx.club.reputation)));
  const country = getCountryByLeagueId(ctx.leagueIdBefore);
  const conf = getCountryConfederation(country);
  const econ = getCountryEconomyIndex(country.code);
  const tier = getLeagueTierNumber(ctx.leagueIdBefore);

  let delta = 0;
  const reasons: string[] = [];

  // 1) Promotion / Relegation
  if (ctx.promoted) {
    const gain = oldRep < 70 ? 3 : 2;
    delta += gain;
    reasons.push(`Promosi (+${gain})`);
  } else if (ctx.relegated) {
    const drop = oldRep > 65 ? -3 : -2;
    delta += drop;
    reasons.push(`Degradasi (${drop})`);
  }

  // 2) League Title & Standing Performance
  if (ctx.wonLeague) {
    const titleGain =
      tier === 1 && econ >= 0.55
        ? 3
        : tier === 1 && econ >= 0.25
        ? 2
        : 1;
    delta += titleGain;
    reasons.push(`Juara Liga (+${titleGain})`);
  } else if (ctx.leagueRank && ctx.totalTeams && ctx.totalTeams >= 8) {
    // Top-4 finish boost for rising clubs in Tier 1
    const naturalTop4Cap =
      conf === 'UEFA'
        ? econ >= 0.55
          ? 87
          : econ >= 0.25
          ? 80
          : 73
        : econ >= 0.25
        ? 78
        : 71;
    if (tier === 1 && ctx.leagueRank <= 4 && oldRep < naturalTop4Cap) {
      delta += 1;
      reasons.push(`Finis Papan Atas #${ctx.leagueRank} (+1)`);
    }
    // Gentle organic decay when established big clubs underperform badly
    if (!ctx.relegated && tier === 1) {
      if (oldRep >= 82 && ctx.leagueRank > Math.ceil(ctx.totalTeams * 0.55)) {
        delta -= 1;
        reasons.push(`Performa Liga Menurun (-1)`);
      } else if (oldRep >= 74 && ctx.leagueRank > Math.ceil(ctx.totalTeams * 0.78)) {
        delta -= 1;
        reasons.push(`Finis Papan Bawah (-1)`);
      }
    }
  }

  // 3) Domestic Cup
  if (ctx.wonDomesticCup) {
    const cupGain = econ >= 0.3 ? 2 : 1;
    delta += cupGain;
    reasons.push(`Juara Piala Domestik (+${cupGain})`);
  }

  // 4) Continental Performance (UCL/UEL/UECL or ACLE/ACL2/ACGL)
  if (ctx.continentalTier && ctx.continentalStageReached) {
    const isUefa = conf === 'UEFA';
    let contGain = 0;
    if (ctx.continentalTier === 1) {
      // UCL / ACLE
      if (ctx.continentalStageReached === 'CHAMPION') contGain = isUefa ? 4 : 3;
      else if (ctx.continentalStageReached === 'FINAL') contGain = isUefa ? 3 : 2;
      else if (ctx.continentalStageReached === 'SF') contGain = isUefa ? 2 : 1;
      else if (oldRep < (isUefa ? 85 : 78)) contGain = 1;
    } else if (ctx.continentalTier === 2) {
      // UEL / ACL2
      if (ctx.continentalStageReached === 'CHAMPION') contGain = isUefa ? 3 : 2;
      else if (ctx.continentalStageReached === 'FINAL' || ctx.continentalStageReached === 'SF') {
        contGain = isUefa ? 2 : 1;
      } else if (oldRep < (isUefa ? 78 : 72)) contGain = 1;
    } else {
      // UECL / ACGL
      if (ctx.continentalStageReached === 'CHAMPION') contGain = isUefa ? 2 : 1;
      else if (
        (ctx.continentalStageReached === 'FINAL' || ctx.continentalStageReached === 'SF') &&
        oldRep < (isUefa ? 76 : 70)
      ) {
        contGain = 1;
      }
    }
    if (contGain > 0) {
      delta += contGain;
      const compLabel = isUefa
        ? ctx.continentalTier === 1
          ? 'UCL'
          : ctx.continentalTier === 2
          ? 'UEL'
          : 'UECL'
        : ctx.continentalTier === 1
        ? 'ACLE'
        : ctx.continentalTier === 2
        ? 'ACL2'
        : 'ACGL';
      reasons.push(`Prestasi ${compLabel} (+${contGain})`);
    }
  }

  // 5) Diminishing returns at elite reputation (88+) so 95-99 requires a genuine dynasty
  if (delta > 0 && oldRep >= 90) {
    delta = Math.min(2, Math.max(1, Math.ceil(delta * 0.45)));
  } else if (delta > 0 && oldRep >= 86) {
    delta = Math.min(3, Math.max(1, Math.ceil(delta * 0.7)));
  }

  const maxGain = oldRep >= 85 ? 4 : 6;
  delta = Math.max(-4, Math.min(maxGain, delta));

  const newRep = Math.max(35, Math.min(99, oldRep + delta));
  return {
    oldReputation: oldRep,
    newReputation: newRep,
    delta: newRep - oldRep,
    reasons,
  };
}

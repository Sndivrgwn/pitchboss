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
  const repBonus = Math.max(0, (clubReputation - 55) * 0.22);
  const tierPenalty = Math.max(0, (tier - 1) * 2.5);

  // Starting OVR at age 16-18
  const rawOvr =
    42 +
    youthRating * 0.18 +
    clampedAcad * 0.55 +
    repBonus * 0.45 -
    tierPenalty +
    rand() * 5;
  const maxStartOvr = youthRating >= 85 ? 74 : youthRating >= 70 ? 68 : 63;
  const overall = Math.max(44, Math.min(maxStartOvr, Math.round(rawOvr)));

  // Nation-based soft ceiling & wonderkid probabilities
  const isTopEuro = youthRating >= 88;
  const isMidEuro = youthRating >= 72 && youthRating < 88 && !['jpn', 'kor'].includes(countryCodeOrFifa.toLowerCase());
  const isTopAsia = ['jpn', 'kor', 'irn', 'aus'].includes(countryCodeOrFifa.toLowerCase());

  const acadFactor = (clampedAcad - 1) / 19; // 0..1
  let minPot: number;
  let maxPot: number;
  let wonderkidChance: number;
  let wonderkidMin: number;
  let wonderkidMax: number;

  if (isTopEuro) {
    minPot = Math.round(62 + acadFactor * 12 + repBonus * 0.35 - tierPenalty * 0.6);
    maxPot = Math.round(74 + acadFactor * 12 + repBonus * 0.4 - tierPenalty * 0.5);
    wonderkidChance = 0.008 + acadFactor * 0.055; // 0.8% .. 6.3%
    wonderkidMin = 87;
    wonderkidMax = 95;
  } else if (isTopAsia) {
    // Japan / Korea / Iran / Australia: realistic European-caliber stars 78-84; 85-87 generational & rare
    minPot = Math.round(58 + acadFactor * 10 + repBonus * 0.25 - tierPenalty * 0.5);
    maxPot = Math.round(68 + acadFactor * 10 + repBonus * 0.3 - tierPenalty * 0.4);
    wonderkidChance = 0.002 + acadFactor * 0.018; // 0.2% .. 2.0%
    wonderkidMin = 79;
    wonderkidMax = 84;
    // Ultra-rare once-in-a-decade Asian superstar (Son / Kubo / Mitoma ceiling: 85-87)
    if (rand() < 0.0008 + acadFactor * 0.003) {
      const pot = Math.max(overall + 6, 85 + Math.floor(rand() * 3)); // 85..87
      return { overall, potential: pot, isGenerationalWonderkid: true };
    }
  } else if (isMidEuro) {
    minPot = Math.round(58 + acadFactor * 11 + repBonus * 0.3 - tierPenalty * 0.5);
    maxPot = Math.round(70 + acadFactor * 11 + repBonus * 0.35 - tierPenalty * 0.4);
    wonderkidChance = 0.004 + acadFactor * 0.03; // 0.4% .. 3.4%
    wonderkidMin = 82;
    wonderkidMax = 89;
  } else if (youthRating >= 50) {
    // Developing Asia / ASEAN / Small Europe (IDN, THA, SAU, VIE, MAS, etc.)
    minPot = Math.round(53 + acadFactor * 9 + repBonus * 0.2 - tierPenalty * 0.5);
    maxPot = Math.round(63 + acadFactor * 9 + repBonus * 0.25 - tierPenalty * 0.4);
    wonderkidChance = 0.002 + acadFactor * 0.015; // 0.2% .. 1.7%
    wonderkidMin = 74;
    wonderkidMax = 80;
    // Ultra-rare once-in-a-generation talent (81..84) — never floods 85+
    if (rand() < 0.0005 + acadFactor * 0.002) {
      const pot = Math.max(overall + 6, 81 + Math.floor(rand() * 4)); // 81..84
      return { overall, potential: pot, isGenerationalWonderkid: true };
    }
  } else {
    // Very small football nations (youthRating < 50)
    minPot = Math.round(48 + acadFactor * 8 - tierPenalty * 0.4);
    maxPot = Math.round(58 + acadFactor * 8 - tierPenalty * 0.3);
    wonderkidChance = 0.001 + acadFactor * 0.008;
    wonderkidMin = 68;
    wonderkidMax = 75;
  }

  const safeMin = Math.max(overall + 2, minPot);
  const safeMax = Math.max(safeMin + 2, maxPot);

  if (rand() < wonderkidChance) {
    const pot = Math.max(
      overall + 5,
      wonderkidMin + Math.floor(rand() * (wonderkidMax - wonderkidMin + 1))
    );
    return { overall, potential: Math.min(95, pot), isGenerationalWonderkid: true };
  }

  const rolled = safeMin + Math.floor(rand() * (safeMax - safeMin + 1));
  const hardCeiling = isTopEuro ? 94 : isMidEuro ? 89 : isTopAsia ? 85 : youthRating >= 50 ? 81 : 76;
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

  // 2) Severe reputation gap (e.g. OVR 75+ player asked to join a National League / Tier 5-6 club)
  const repGap = player.overall - buyerClub.reputation;
  if (repGap >= 16 || (player.overall >= 72 && buyerTier >= 4)) {
    const reqWage = Math.round((Math.max(player.wage, 5_000) * 2.2) / 500) * 500;
    if (offerWageEur < reqWage || (player.overall >= 80 && buyerTier >= 3)) {
      return {
        willing: false,
        reason: `${player.name} merasa level kompetisi & reputasi ${buyerClub.name} masih jauh di bawah ambisi kariernya.`,
        requiredWageEur: player.overall >= 80 && buyerTier >= 3 ? undefined : reqWage,
      };
    }
  }

  return { willing: true };
}

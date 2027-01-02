import { ECONOMY_BALANCE } from '@/lib/constants/economyBalance';
import {
  getCountryByLeagueId,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import { evaluateCrossContinentWillingness } from '@/lib/engine/globalProgressionEngine';
import { getTransferWindowStatusForLeague } from '@/lib/utils/calendar';
import type {
  Club,
  Player,
  Position,
} from '@/lib/types/game';
import {
  EXTERNAL_CLUB_ID,
  SQUAD_ROLE_LABELS,
  type ClubNewsItem,
  type IncomingTransferOffer,
  type SquadRole,
} from './scoutingEngine';
import {
  computeRealisticWeeklyWage,
  MIN_SQUAD_SIZE,
} from './economyEngine';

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
  /** Live U-21 Development League seasonal stats */
  youthStats?: {
    appearances: number;
    goals: number;
    assists: number;
    avgRating: number;
  };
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
export function computeSellerAskingPriceEur(
  player: Player,
  sellerClub: Club,
  dofBuyDiscountMult = 1.0
): number {
  const isStarter = Object.values(sellerClub.tactics.lineup).includes(player.id);
  const isYoungStar = player.age <= 24 && (player.overall >= 74 || player.potential >= 84);
  const isEliteStar = player.overall >= 80;

  const tr = ECONOMY_BALANCE.transfers;
  let roleMult: number = tr.squadPlayerMult;
  if (isStarter) {
    if ((isEliteStar || isYoungStar) && player.contractYears >= 2) {
      roleMult = player.overall >= 86 ? tr.superstarMult : tr.keyStarMult;
    } else {
      roleMult = tr.starterMult;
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

  const combinedMult = Math.min(
    tr.maxCombinedMult,
    Math.max(0.7, roleMult * contractFactor * sellerFinancialFactor * unhappyDiscount)
  );
  // Wonderkid potential premium: clubs protect young high-potential stars so they can't be sniped cheaply
  const potGap = Math.max(0, player.potential - player.overall);
  const wonderkidPremium =
    player.age <= 23 && player.potential >= 80 && potGap >= 4
      ? 1 + Math.min(0.55, potGap * 0.045 + (player.potential >= 88 ? 0.15 : 0))
      : 1.0;
  const raw =
    player.marketValue *
    combinedMult *
    wonderkidPremium *
    Math.max(0.82, Math.min(1.0, dofBuyDiscountMult));
  const step = raw >= 10_000_000 ? 100_000 : 5_000;
  return Math.max(25_000, Math.round(raw / step) * step);
}

/**
 * Stage 1 of 2-stage Transfer Negotiation: Club-to-Club Transfer Fee
 */
export interface ActiveBiddingWar {
  playerId: string;
  playerName: string;
  sellerClubId: string | null;
  sellerClubName: string;
  rivalClubId: string;
  rivalClubName: string;
  rivalReputation: number;
  rivalFeeEur: number;
  rivalWageEur: number;
  userFeeEur: number;
  userWageEur: number;
  userYears: number;
  userSquadRole: SquadRole;
  userReleaseClauseEur?: number;
  round: 1 | 2;
}

/**
 * Computes a deterministic Release Clause (EUR) for AI players (mandatory in Spain/Portugal
 * and common for young stars/wonderkids globally), or returns explicit player.releaseClauseEur.
 */
export function getEffectiveReleaseClauseEur(
  player: Player,
  sellerClub?: Club | null
): number | null {
  if (typeof player.releaseClauseEur === 'number' && player.releaseClauseEur > 0) {
    return player.releaseClauseEur;
  }
  if (!sellerClub || !player.clubId) return null;

  const isMandatoryLeague =
    sellerClub.leagueId.startsWith('esp-') || sellerClub.leagueId.startsWith('por-');

  let hash = 0;
  for (let i = 0; i < player.id.length; i++) {
    hash = (hash * 31 + player.id.charCodeAt(i)) | 0;
  }
  const roll = Math.abs(hash) % 100;

  if (!isMandatoryLeague && !(roll < 35 && (player.age <= 26 || player.overall >= 74))) {
    return null;
  }

  const mult =
    player.age <= 22 && player.potential >= player.overall + 5
      ? 2.15 + (roll % 40) / 100
      : 1.7 + (roll % 35) / 100;
  const raw = Math.max(250_000, player.marketValue * mult);
  return Math.round(raw / 50_000) * 50_000;
}

/**
 * Granting a reasonable Release Clause cuts player wage demands by 8%–15% (Risk vs Reward).
 */
export function computeReleaseClauseWageDiscountPct(
  player: Player,
  releaseClauseEur?: number
): number {
  if (!releaseClauseEur || releaseClauseEur <= 0) return 0;
  const ratio = releaseClauseEur / Math.max(100_000, player.marketValue);
  if (ratio <= 1.65) return 0.15;
  if (ratio <= 2.05) return 0.11;
  if (ratio <= 2.45) return 0.08;
  return 0.04;
}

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

  // Pyramid tier & reputation gate: hard block only on extreme leaps (>15), leaving 8..15 for Persuasion!
  const buyerTier = getLeagueTierNumber(buyerClub.leagueId);
  const tierCeiling: Record<number, number> = { 6: 65, 5: 69, 4: 73, 3: 77, 2: 83 };
  const maxForTier = tierCeiling[buyerTier];
  if (maxForTier && player.age < 33 && player.overall > maxForTier) {
    return {
      accepted: false,
      reason: `${player.name} (OVR ${player.overall}) menolak pindah ke kompetisi Kasta ${buyerTier} karena terlalu jauh di bawah levelnya.`,
    };
  }
  if (player.age < 33 && player.overall - buyerClub.reputation > 15) {
    return {
      accepted: false,
      reason: `${player.name} (OVR ${player.overall}) menolak pindah karena reputasi ${buyerClub.name} (${buyerClub.reputation}) masih terlalu jauh di bawah ambisi kariernya.`,
    };
  }

  // Release Clause bypass: if buyer matches or exceeds RC, seller club MUST accept!
  const effectiveRc = getEffectiveReleaseClauseEur(player, sellerClub);
  if (effectiveRc && offerFeeEur >= effectiveRc) {
    return {
      accepted: true,
      reason: `Release Clause ditebus! ${sellerClub.name} wajib melepas ${player.name} — lanjut ke negosiasi kontrak pemain.`,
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
 * Wage + Contract Duration + Squad Role + Optional Release Clause with the Player.
 */
export function evaluatePlayerContractOffer(
  player: Player,
  buyerClub: Club,
  offerWageEur: number,
  years: number,
  squadRole: SquadRole,
  isRenewal = false,
  releaseClauseEur?: number
): TransferNegotiationResult {
  const repGap = player.overall - buyerClub.reputation;
  const isGreyZonePersuasion = !isRenewal && player.age < 33 && repGap > 8 && repGap <= 15;
  const hasSteppingStoneRc =
    typeof releaseClauseEur === 'number' &&
    releaseClauseEur > 0 &&
    releaseClauseEur <= Math.round(player.marketValue * 2.0);

  if (!isRenewal) {
    const buyerTier = getLeagueTierNumber(buyerClub.leagueId);
    const tierCeiling: Record<number, number> = { 6: 65, 5: 69, 4: 73, 3: 77, 2: 83 };
    const maxForTier = tierCeiling[buyerTier];
    if (maxForTier && player.age < 33 && player.overall > maxForTier) {
      return {
        accepted: false,
        reason: `${player.name} (OVR ${player.overall}) menolak bermain di Kasta ${buyerTier} meskipun ditawari gaji tinggi.`,
      };
    }
    if (player.age < 33 && repGap > 15) {
      return {
        accepted: false,
        reason: `${player.name} (OVR ${player.overall}) menolak bergabung karena reputasi ${buyerClub.name} (${buyerClub.reputation}) belum sesuai dengan level kariernya.`,
      };
    }
    if (isGreyZonePersuasion && squadRole !== 'KEY') {
      return {
        accepted: false,
        reason: `${player.name} ragu pindah ke klub bereputasi lebih rendah (${buyerClub.reputation}). Ia hanya mau mempertimbangkan jika dijanjikan peran "Pemain Kunci (Key Player)" plus gaji premium atau Release Clause batu loncatan.`,
      };
    }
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

  // Club reputation gap & Release Clause wage discount
  if (!isRenewal && isGreyZonePersuasion) {
    const persuasionMult = hasSteppingStoneRc ? 1.12 : 1.32;
    baseExpected = Math.round((baseExpected * persuasionMult) / 50) * 50;
  }
  const rcDiscount = computeReleaseClauseWageDiscountPct(player, releaseClauseEur);
  if (rcDiscount > 0) {
    baseExpected = Math.max(350, Math.round((baseExpected * (1 - rcDiscount)) / 50) * 50);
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
  transferListedIds: string[] = [],
  dofSellBonusMult = 1.0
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
      const sellMult = Math.max(1.0, Math.min(1.2, dofSellBonusMult));
      const baseMult = (isListed ? 0.84 + Math.random() * 0.24 : 0.9 + Math.random() * 0.25) * sellMult;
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
      const sellMultExt = Math.max(1.0, Math.min(1.2, dofSellBonusMult));
      const baseMult = (isListed ? 0.88 + Math.random() * 0.24 : 0.95 + Math.random() * 0.25) * sellMultExt;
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
  counterFeeEur: number,
  sellOnPct = 0
): {
  outcome: 'ACCEPTED' | 'COUNTERED' | 'REJECTED';
  message: string;
  revisedFeeEur?: number;
  sellOnPct?: number;
} {
  const clampedSellOn = Math.max(0, Math.min(25, Math.round(sellOnPct)));
  const sellOnUpfrontFactor = 1 - clampedSellOn * 0.0055;
  const effectiveMax = Math.round((offer.maxWillingFeeEur * sellOnUpfrontFactor) / 10_000) * 10_000;

  if (counterFeeEur <= effectiveMax) {
    return {
      outcome: 'ACCEPTED',
      message:
        clampedSellOn > 0
          ? `${offer.fromClubName} menyetujui harga Anda plus klausul Sell-on ${clampedSellOn}% untuk ${offer.playerName}!`
          : `${offer.fromClubName} menyetujui permintaan harga Anda untuk ${offer.playerName}!`,
      revisedFeeEur: counterFeeEur,
      sellOnPct: clampedSellOn,
    };
  }
  if (counterFeeEur <= Math.round(effectiveMax * 1.15)) {
    return {
      outcome: 'COUNTERED',
      message:
        clampedSellOn > 0
          ? `${offer.fromClubName} menerima klausul Sell-on ${clampedSellOn}%, namun menawar uang muka maksimal mereka.`
          : `${offer.fromClubName} merasa harga terlalu tinggi, namun mereka bersedia menaikkan tawaran maksimal mereka.`,
      revisedFeeEur: effectiveMax,
      sellOnPct: clampedSellOn,
    };
  }
  return {
    outcome: 'REJECTED',
    message: `${offer.fromClubName} menganggap paket harga + klausul terlalu berat dan menarik diri dari negosiasi.`,
  };
}

export function evaluateSparkBiddingWar(
  offer: IncomingTransferOffer
): { outcome: 'RAISED' | 'COLLAPSED'; newFeeEur?: number; messageId: string; messageEn: string } {
  const alreadyNearCeiling = offer.offerFeeEur >= Math.round(offer.maxWillingFeeEur * 0.96);
  const collapseChance = alreadyNearCeiling ? 0.36 : 0.22;
  if (Math.random() < collapseChance) {
    return {
      outcome: 'COLLAPSED',
      messageId: `${offer.fromClubName} menolak masuk perang harga dan resmi mundur dari perburuan ${offer.playerName}!`,
      messageEn: `${offer.fromClubName} refused to enter a bidding war and withdrew their offer for ${offer.playerName}!`,
    };
  }
  const bump = 1.12 + Math.random() * 0.13;
  const newFeeEur = Math.max(
    offer.offerFeeEur + 25_000,
    Math.round((offer.offerFeeEur * bump) / 25_000) * 25_000
  );
  return {
    outcome: 'RAISED',
    newFeeEur,
    messageId: `PERANG HARGA! ${offer.fromClubName} panik takut kalah saing dan menaikkan tawaran untuk ${offer.playerName}!`,
    messageEn: `BIDDING WAR! ${offer.fromClubName} feared losing out and raised their offer for ${offer.playerName}!`,
  };
}

export function maybeTriggerBuyBiddingWar(params: {
  player: Player;
  buyerClub: Club;
  sellerClub: Club | undefined;
  allClubs: Club[];
  offerFeeEur: number;
  offerWageEur: number;
  years: number;
  squadRole: SquadRole;
  releaseClauseEur?: number;
}): ActiveBiddingWar | null {
  const {
    player,
    buyerClub,
    sellerClub,
    allClubs,
    offerFeeEur,
    offerWageEur,
    years,
    squadRole,
    releaseClauseEur,
  } = params;

  const isHotTarget =
    (player.age <= 22 && player.potential >= 78) ||
    player.overall >= 76 ||
    player.clubId === null;
  if (!isHotTarget) return null;

  const triggerChance = player.age <= 22 && player.potential >= 82 ? 0.34 : 0.22;
  if (Math.random() > triggerChance) return null;

  const rivals = allClubs.filter(
    (c) =>
      c.id !== buyerClub.id &&
      c.id !== sellerClub?.id &&
      !c.isReserveTeam &&
      c.reputation >= Math.max(55, buyerClub.reputation - 4) &&
      c.reputation <= buyerClub.reputation + 10 &&
      c.budget >= Math.round(offerFeeEur * 1.1)
  );
  if (rivals.length === 0) return null;

  const rival = rivals[Math.floor(Math.random() * rivals.length)];
  const rivalFeeEur =
    offerFeeEur > 0
      ? Math.round((offerFeeEur * (1.06 + Math.random() * 0.08)) / 25_000) * 25_000
      : 0;
  const rivalWageEur = Math.round((offerWageEur * (1.08 + Math.random() * 0.1)) / 50) * 50;

  return {
    playerId: player.id,
    playerName: player.name,
    sellerClubId: sellerClub?.id ?? null,
    sellerClubName: sellerClub?.name ?? 'Free Agent',
    rivalClubId: rival.id,
    rivalClubName: rival.name,
    rivalReputation: rival.reputation,
    rivalFeeEur,
    rivalWageEur,
    userFeeEur: offerFeeEur,
    userWageEur: offerWageEur,
    userYears: years,
    userSquadRole: squadRole,
    userReleaseClauseEur: releaseClauseEur,
    round: 1,
  };
}

export function evaluateBiddingWarResolution(
  war: ActiveBiddingWar,
  userClubRep: number,
  newFeeEur: number,
  newWageEur: number,
  newSquadRole: SquadRole
): {
  outcome: 'WON' | 'RIVAL_RAISED' | 'LOST';
  nextWar?: ActiveBiddingWar;
  messageId: string;
  messageEn: string;
} {
  const roleBonus =
    newSquadRole === 'KEY' ? 12 : newSquadRole === 'FIRST_TEAM' ? 5 : 0;
  const feeRatio = war.rivalFeeEur > 0 ? newFeeEur / war.rivalFeeEur : 1.05;
  const wageRatio = war.rivalWageEur > 0 ? newWageEur / war.rivalWageEur : 1.05;
  const userScore = feeRatio * 45 + wageRatio * 45 + (userClubRep - war.rivalReputation) * 0.8 + roleBonus;
  const rivalScore = 90 + (war.round === 2 ? 4 : 0);

  if (userScore >= rivalScore) {
    return {
      outcome: 'WON',
      messageId: `MENANG PERANG TAWARAN! ${war.playerName} memilih bergabung dengan Anda mengalahkan ${war.rivalClubName}!`,
      messageEn: `BIDDING WAR WON! ${war.playerName} chose your club ahead of ${war.rivalClubName}!`,
    };
  }

  if (war.round === 1 && userScore >= rivalScore - 10) {
    const nextRivalFee =
      war.rivalFeeEur > 0
        ? Math.round((Math.max(war.rivalFeeEur, newFeeEur) * 1.06) / 25_000) * 25_000
        : 0;
    const nextRivalWage =
      Math.round((Math.max(war.rivalWageEur, newWageEur) * 1.08) / 50) * 50;
    return {
      outcome: 'RIVAL_RAISED',
      nextWar: {
        ...war,
        userFeeEur: newFeeEur,
        userWageEur: newWageEur,
        userSquadRole: newSquadRole,
        rivalFeeEur: nextRivalFee,
        rivalWageEur: nextRivalWage,
        round: 2,
      },
      messageId: `${war.rivalClubName} belum menyerah dan menaikkan tawarannya! Ini ronde terakhir.`,
      messageEn: `${war.rivalClubName} raised their bid! Final round to seal the deal.`,
    };
  }

  return {
    outcome: 'LOST',
    messageId: `${war.playerName} lebih memilih tawaran ${war.rivalClubName}. Negosiasi berakhir.`,
    messageEn: `${war.playerName} opted for ${war.rivalClubName}'s offer. Negotiations collapsed.`,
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

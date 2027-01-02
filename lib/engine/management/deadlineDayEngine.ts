import { getTransferWindowStatusForLeague } from '@/lib/utils/calendar';
import type { Club, Player } from '@/lib/types/game';
import type { IncomingTransferOffer } from './scoutingEngine';

export const DEADLINE_HOUR_SLOTS = ['12:00', '16:00', '20:00', '23:00'] as const;
export type DeadlineHourSlot = (typeof DEADLINE_HOUR_SLOTS)[number];

export interface DeadlineTickerItem {
  id: string;
  hour: DeadlineHourSlot;
  headlineId: string;
  headlineEn: string;
  feeEur?: number;
  isMajor: boolean;
}

export interface DeadlineBargainItem {
  id: string;
  playerId: string;
  playerName: string;
  position: Player['position'];
  age: number;
  overall: number;
  potential: number;
  sellerClubId: string;
  sellerClubName: string;
  marketValueEur: number;
  discountedFeeEur: number;
  discountPct: number;
  reasonId: string;
  reasonEn: string;
  loanAvailable: boolean;
  loanFeeEur: number;
  loanOptionToBuyEur: number;
  claimed?: boolean;
}

export interface DeadlineDayWindowInfo {
  isDeadlineDay: boolean;
  windowType: 'SUMMER' | 'WINTER' | null;
  windowKey: string | null;
  labelId: string;
  labelEn: string;
}

export interface DeadlineDaySession {
  windowKey: string;
  hourIndex: number; // 0..3
  ticker: DeadlineTickerItem[];
  bargains: DeadlineBargainItem[];
  claimedCount: number;
}

/**
 * Deterministically detects whether the current matchday is the final open matchday
 * of either the Summer or Winter transfer window for the user's league.
 */
export function getDeadlineDayWindowInfo(
  season: string,
  matchday: number,
  totalMatchdays = 38,
  leagueId?: string
): DeadlineDayWindowInfo {
  const cur = getTransferWindowStatusForLeague(season, matchday, totalMatchdays, leagueId);
  if (!cur.open) {
    return {
      isDeadlineDay: false,
      windowType: null,
      windowKey: null,
      labelId: '',
      labelEn: '',
    };
  }
  const next = getTransferWindowStatusForLeague(
    season,
    Math.min(totalMatchdays + 1, matchday + 1),
    totalMatchdays,
    leagueId
  );
  if (next.open) {
    return {
      isDeadlineDay: false,
      windowType: null,
      windowKey: null,
      labelId: '',
      labelEn: '',
    };
  }
  const windowType: 'SUMMER' | 'WINTER' = matchday <= Math.ceil(totalMatchdays * 0.3) ? 'SUMMER' : 'WINTER';
  return {
    isDeadlineDay: true,
    windowType,
    windowKey: `${season}::${windowType}`,
    labelId: windowType === 'SUMMER' ? 'Deadline Day Bursa Musim Panas' : 'Deadline Day Bursa Musim Dingin',
    labelEn: windowType === 'SUMMER' ? 'Summer Transfer Deadline Day' : 'Winter Transfer Deadline Day',
  };
}

/**
 * Generates one turn-based hour batch (12:00 / 16:00 / 20:00 / 23:00) of
 * World Transfer Ticker items, AI Panic Bids for user players, and Last-Minute Bargains/Loans.
 */
export function generateDeadlineDayHourBatch(params: {
  hourIndex: number;
  season: string;
  matchday: number;
  userClub: Club;
  clubs: Club[];
  players: Player[];
  existingOfferPlayerIds: string[];
  existingBargainPlayerIds: string[];
}): {
  hour: DeadlineHourSlot;
  ticker: DeadlineTickerItem[];
  panicOffers: IncomingTransferOffer[];
  bargains: DeadlineBargainItem[];
} {
  const {
    hourIndex,
    season,
    matchday,
    userClub,
    clubs,
    players,
    existingOfferPlayerIds,
    existingBargainPlayerIds,
  } = params;

  const hour = DEADLINE_HOUR_SLOTS[Math.max(0, Math.min(3, hourIndex))];
  const aiClubs = clubs.filter((c) => c.id !== userClub.id && !c.isReserveTeam);
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  // 1) World Transfer Ticker (3 dramatic headlines)
  const ticker: DeadlineTickerItem[] = [];
  const starPool = players
    .filter((p) => p.clubId && p.clubId !== userClub.id && p.overall >= 74)
    .sort(() => Math.random() - 0.5)
    .slice(0, 6);

  for (let i = 0; i < Math.min(3, starPool.length); i++) {
    const p = starPool[i];
    const fromClub = clubMap.get(p.clubId!);
    const buyers = aiClubs.filter(
      (c) => c.id !== p.clubId && c.reputation >= Math.max(60, p.overall - 6)
    );
    const toClub = buyers[Math.floor(Math.random() * buyers.length)];
    if (!fromClub || !toClub) continue;
    const fee = Math.round((p.marketValue * (0.95 + Math.random() * 0.35)) / 50_000) * 50_000;
    const isMajor = p.overall >= 80 || fee >= 15_000_000;
    ticker.push({
      id: `dd-tick-${hourIndex}-${i}-${Date.now()}`,
      hour,
      feeEur: fee,
      isMajor,
      headlineId: isMajor
        ? `BOMBASTIS! ${toClub.name} rampungkan transfer ${p.name} (OVR ${p.overall}) dari ${fromClub.name}.`
        : `${toClub.name} resmi memboyong ${p.name} (${p.position}) dari ${fromClub.name} di menit akhir.`,
      headlineEn: isMajor
        ? `DONE DEAL! ${toClub.name} complete blockbuster signing of ${p.name} (OVR ${p.overall}) from ${fromClub.name}.`
        : `${toClub.name} snap up ${p.name} (${p.position}) from ${fromClub.name} before the window shuts.`,
    });
  }

  // 2) AI Panic Bids for user players (1-2 urgent premium bids!)
  const panicOffers: IncomingTransferOffer[] = [];
  const userSquad = players
    .filter(
      (p) =>
        p.clubId === userClub.id &&
        !p.loanInfo &&
        !existingOfferPlayerIds.includes(p.id) &&
        p.overall >= 65
    )
    .sort(() => Math.random() - 0.5);

  const panicCount = hourIndex >= 2 ? 2 : 1;
  for (const target of userSquad.slice(0, panicCount)) {
    const suitors = aiClubs.filter(
      (c) =>
        c.reputation >= Math.max(50, target.overall - 12) &&
        c.budget >= Math.min(35_000_000, Math.round(target.marketValue * 0.45))
    );
    const buyer = suitors[Math.floor(Math.random() * suitors.length)];
    if (!buyer) continue;
    const panicPremium = 1.15 + Math.random() * 0.16; // +15%..+31%
    const feeEur = Math.max(
      50_000,
      Math.round((target.marketValue * panicPremium) / 25_000) * 25_000
    );
    const maxWillingFeeEur = Math.round((feeEur * 1.18) / 25_000) * 25_000;
    panicOffers.push({
      id: `dd-panic-${target.id}-${hourIndex}-${Date.now()}`,
      season,
      matchday,
      expiresMatchday: matchday + 1,
      offerType: 'TRANSFER',
      playerId: target.id,
      playerName: target.name,
      playerPosition: target.position,
      playerOvr: target.overall,
      playerAge: target.age,
      fromClubId: buyer.id,
      fromClubName: buyer.name,
      fromLeagueName: `Deadline Day Panic Bid (${hour})`,
      offerFeeEur: feeEur,
      marketValueEur: target.marketValue,
      maxWillingFeeEur,
      status: 'PENDING',
      message: `${buyer.name} mengirim tawaran panik menit akhir (${hour}) dengan premi khusus untuk memboyong ${target.name}!`,
    });
  }

  // 3) Realistic Last-Minute Bargains & Panic Loans:
  // ONLY surplus/bench players, expiring contracts (<=1 yr), or veterans (30+) — NEVER untouchable superstars!
  const bargains: DeadlineBargainItem[] = [];
  const starterSetByClub = new Map<string, Set<string>>();
  for (const c of aiClubs) {
    starterSetByClub.set(c.id, new Set(Object.values(c.tactics?.lineup ?? {})));
  }

  const bargainPool = players
    .filter((p) => {
      if (!p.clubId || p.clubId === userClub.id || p.loanInfo) return false;
      if (existingBargainPlayerIds.includes(p.id)) return false;
      const seller = clubMap.get(p.clubId);
      if (!seller || seller.isReserveTeam) return false;

      const isStarter = starterSetByClub.get(seller.id)?.has(p.id) ?? false;
      const isExpiring = p.contractYears <= 1;
      const isVeteranSurplus = p.age >= 30 && p.overall <= seller.reputation + 1;
      const isBenchSurplus = !isStarter && p.overall <= seller.reputation + 1;

      // Must have a realistic reason to be fire-sold on Deadline Day
      if (!isExpiring && !isVeteranSurplus && !isBenchSurplus) return false;
      // Never put world-class 88+ untouchable stars on fire-sale unless expiring contract
      if (p.overall >= 87 && !isExpiring) return false;

      return (
        p.overall >= Math.max(58, userClub.reputation - 12) &&
        p.overall <= userClub.reputation + 4 &&
        p.marketValue <= Math.max(3_000_000, userClub.budget * 1.3)
      );
    })
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);

  for (const p of bargainPool) {
    const seller = clubMap.get(p.clubId!);
    if (!seller) continue;
    const isStarter = starterSetByClub.get(seller.id)?.has(p.id) ?? false;
    const isExpiring = p.contractYears <= 1;
    const reasonId = isExpiring
      ? 'Kontrak Sisa ≤ 1 Thn'
      : !isStarter
      ? 'Surplus / Cadangan'
      : 'Veteran Dilepas Murah';
    const reasonEn = isExpiring
      ? 'Expiring Contract'
      : !isStarter
      ? 'Bench Surplus'
      : 'Veteran Cut-Price';

    const discountPct = isExpiring ? 18 + Math.floor(Math.random() * 10) : 12 + Math.floor(Math.random() * 11);
    const discountedFeeEur = Math.max(
      25_000,
      Math.round((p.marketValue * (1 - discountPct / 100)) / 10_000) * 10_000
    );
    const loanFeeEur = Math.max(15_000, Math.round((p.marketValue * 0.06) / 5_000) * 5_000);
    const loanOptionToBuyEur = Math.round((p.marketValue * 0.94) / 25_000) * 25_000;
    bargains.push({
      id: `dd-bargain-${p.id}-${hourIndex}-${Date.now()}`,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      age: p.age,
      overall: p.overall,
      potential: p.potential,
      sellerClubId: seller.id,
      sellerClubName: seller.name,
      marketValueEur: p.marketValue,
      discountedFeeEur,
      discountPct,
      reasonId,
      reasonEn,
      loanAvailable: p.age <= 29,
      loanFeeEur,
      loanOptionToBuyEur,
    });
  }

  return { hour, ticker, panicOffers, bargains };
}

import { getCountryByLeagueId, UEFA_COUNTRIES } from '@/lib/constants/countries';
import type { Club } from '@/lib/types/game';
import type { UefaTournament } from '@/lib/competition/uefaContinentalEngine';

export interface UefaCoefficientHistory {
  /** Rolling 5-season coefficient history per UEFA country code (oldest -> most recent) */
  byCountry: Record<string, number[]>;
  /** Single-season points from the most recently completed season (used for 2 European Performance Spots) */
  lastSeasonPoints: Record<string, number>;
  /** Snapshot of each country's 5-year total at the end of the previous season (for season-over-season delta) */
  previousFiveYearTotal?: Record<string, number>;
  /** Snapshot of each country's rank at the end of the previous season (for rank change arrows) */
  previousRank?: Record<string, number>;
}

export interface UefaSlotAllocation {
  uclDirect: number;
  uclQualifying: number;
  uelDirect: number;
  uelQualifying: number;
  ueclQualifying: number;
  hasEpsBonus: boolean;
}

export interface UefaCoefficientRow {
  countryCode: string;
  fifaCode: string;
  countryName: string;
  rank: number;
  fiveYearTotal: number;
  lastSeasonPoints: number;
  /** Live points accumulated in the current active UEFA season */
  currentSeasonLivePoints: number;
  /** 5-year total from the previous season */
  previousFiveYearTotal: number;
  /** Change in 5-year total compared to previous season (positive = gained) */
  pointsDelta: number;
  /** Rank from the previous season */
  previousRank: number;
  /** Change in rank compared to previous season (positive = moved up, negative = dropped) */
  rankDelta: number;
  /** Rolling 5-season breakdown (oldest -> newest) */
  seasonHistory: number[];
  epsBonus: boolean;
  slots: UefaSlotAllocation;
}

/**
 * Baseline 2024/25 UEFA 5-year association coefficient seed values (official scale, e.g. ENG ~104.3)
 * across all 55 UEFA associations (including Russia active & Liechtenstein).
 */
const INITIAL_UEFA_5YR_TOTAL: Record<string, number> = {
  eng: 104.3, ita: 90.2, esp: 89.4, ger: 86.6, fra: 66.8, ned: 61.3,
  por: 56.3, bel: 48.8, tur: 38.6, cze: 36.0, sco: 36.0, sui: 32.9,
  aut: 32.6, nor: 31.6, gre: 31.5, den: 31.4, isr: 31.1, ukr: 28.0,
  srb: 27.7, cro: 25.5, pol: 25.3, rus: 24.5, cyp: 22.1, hun: 21.8,
  swe: 21.5, rou: 21.3, bul: 20.3, aze: 20.1, svk: 19.6, svn: 16.5,
  mda: 13.1, kos: 11.5, kaz: 11.5, fin: 11.1, irl: 10.8, arm: 10.6,
  lva: 10.6, fro: 10.6, bih: 9.8, lie: 9.5, isl: 9.5, nir: 9.5,
  lux: 9.0, ltu: 8.7, mlt: 8.5, geo: 7.6, alb: 7.3, est: 7.1,
  blr: 6.6, mkd: 6.0, and: 5.9, wal: 5.7, mne: 5.7, gib: 4.9, smr: 1.8,
};

export function createInitialUefaCoefficients(): UefaCoefficientHistory {
  const byCountry: Record<string, number[]> = {};
  const lastSeasonPoints: Record<string, number> = {};
  for (const ct of UEFA_COUNTRIES) {
    const total = INITIAL_UEFA_5YR_TOTAL[ct.code] ?? 5.0;
    const avg = Math.round((total / 5) * 100) / 100;
    byCountry[ct.code] = [avg, avg, avg, avg, avg];
    lastSeasonPoints[ct.code] = avg;
  }
  return { byCountry, lastSeasonPoints };
}

/**
 * Computes official 2024/25+ UEFA slot allocation for a country based on its 5-year rank
 * and whether it earned one of the 2 European Performance Spots (EPS).
 */
export function getUefaSlotsForRank(
  countryCode: string,
  rank: number,
  hasEpsBonus: boolean
): UefaSlotAllocation {
  // Liechtenstein has no domestic league; Liechtenstein Cup winner gets 1 UECL Q2 slot
  if (countryCode === 'lie') {
    return { uclDirect: 0, uclQualifying: 0, uelDirect: 0, uelQualifying: 0, ueclQualifying: 1, hasEpsBonus: false };
  }

  let base: UefaSlotAllocation;
  if (rank <= 4) {
    base = { uclDirect: 4, uclQualifying: 0, uelDirect: 2, uelQualifying: 0, ueclQualifying: 1, hasEpsBonus };
  } else if (rank === 5) {
    base = { uclDirect: 3, uclQualifying: 1, uelDirect: 2, uelQualifying: 0, ueclQualifying: 1, hasEpsBonus };
  } else if (rank === 6) {
    base = { uclDirect: 2, uclQualifying: 1, uelDirect: 1, uelQualifying: 1, ueclQualifying: 1, hasEpsBonus };
  } else if (rank === 7) {
    base = { uclDirect: 1, uclQualifying: 1, uelDirect: 1, uelQualifying: 1, ueclQualifying: 1, hasEpsBonus };
  } else if (rank <= 10) {
    base = { uclDirect: 1, uclQualifying: 1, uelDirect: 0, uelQualifying: 2, ueclQualifying: 1, hasEpsBonus };
  } else if (rank <= 15) {
    base = { uclDirect: 0, uclQualifying: 2, uelDirect: 0, uelQualifying: 1, ueclQualifying: 2, hasEpsBonus };
  } else if (rank <= 33) {
    base = { uclDirect: 0, uclQualifying: 1, uelDirect: 0, uelQualifying: 1, ueclQualifying: 2, hasEpsBonus };
  } else {
    base = { uclDirect: 0, uclQualifying: 1, uelDirect: 0, uelQualifying: 0, ueclQualifying: 2, hasEpsBonus };
  }

  if (hasEpsBonus) {
    base = { ...base, uclDirect: base.uclDirect + 1 };
  }
  return base;
}

/**
 * Computes live UEFA Association Coefficient points for the current active season
 * directly from UCL, UEL, and UECL match results & stage bonuses:
 * - Qualifying rounds (Q1–Play-off): Win = 1.0, Draw = 0.5
 * - League Phase & Knockouts: Win = 2.0, Draw = 1.0
 * - UCL League Phase participation bonus: +6.0
 * - Knockout round bonuses (R16 / QF / SF / Final): UCL +1.5, UEL +1.0, UECL +0.5
 * - Country points = Total Club Points / Number of Participating Clubs from that country.
 */
export function computeCurrentSeasonUefaPoints(
  tournaments: UefaTournament[],
  clubs: Club[]
): Record<string, { totalPoints: number; clubsCount: number; averagePoints: number }> {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const clubPoints = new Map<string, number>();
  const clubCountry = new Map<string, string>();

  const registerClub = (cid: string) => {
    if (clubCountry.has(cid)) return;
    const club = clubMap.get(cid);
    if (!club) return;
    const ct = getCountryByLeagueId(club.leagueId);
    if (ct.confederation !== 'UEFA') return;
    clubCountry.set(cid, ct.code);
    clubPoints.set(cid, clubPoints.get(cid) ?? 0);
  };

  const addPts = (cid: string, pts: number) => {
    registerClub(cid);
    if (clubCountry.has(cid)) {
      clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts);
    }
  };

  for (const tourn of tournaments) {
    if (tourn.id === 'UEFA_SUPER_CUP') continue;
    const koBonus = tourn.id === 'UCL' ? 1.5 : tourn.id === 'UEL' ? 1.0 : 0.5;
    const r16Clubs = new Set<string>();
    const qfClubs = new Set<string>();
    const sfClubs = new Set<string>();
    const finalClubs = new Set<string>();

    // Participation bonus for League Phase
    for (const cid of tourn.leaguePhaseClubIds) {
      registerClub(cid);
      if (tourn.id === 'UCL') {
        addPts(cid, 6.0);
      } else if (tourn.id === 'UEL') {
        addPts(cid, 2.0);
      } else {
        addPts(cid, 1.0);
      }
    }

    for (const m of tourn.matches) {
      registerClub(m.homeClubId);
      registerClub(m.awayClubId);

      if (m.stage === 'R16') {
        r16Clubs.add(m.homeClubId);
        r16Clubs.add(m.awayClubId);
      } else if (m.stage === 'QF') {
        qfClubs.add(m.homeClubId);
        qfClubs.add(m.awayClubId);
      } else if (m.stage === 'SF') {
        sfClubs.add(m.homeClubId);
        sfClubs.add(m.awayClubId);
      } else if (m.stage === 'FINAL') {
        finalClubs.add(m.homeClubId);
        finalClubs.add(m.awayClubId);
      }

      if (!m.played) continue;
      const isQual =
        m.stage === 'Q1' || m.stage === 'Q2' || m.stage === 'Q3' || m.stage === 'PLAYOFF';
      const winPts = isQual ? 1.0 : 2.0;
      const drawPts = isQual ? 0.5 : 1.0;
      const hg = m.homeGoals ?? 0;
      const ag = m.awayGoals ?? 0;

      if (hg > ag) {
        addPts(m.homeClubId, winPts);
      } else if (ag > hg) {
        addPts(m.awayClubId, winPts);
      } else {
        addPts(m.homeClubId, drawPts);
        addPts(m.awayClubId, drawPts);
      }
    }

    for (const cid of r16Clubs) addPts(cid, koBonus);
    for (const cid of qfClubs) addPts(cid, koBonus);
    for (const cid of sfClubs) addPts(cid, koBonus);
    for (const cid of finalClubs) addPts(cid, koBonus);
  }

  const byCountry: Record<
    string,
    { totalPoints: number; clubsCount: number; averagePoints: number }
  > = {};
  for (const [cid, pts] of clubPoints.entries()) {
    const code = clubCountry.get(cid);
    if (!code) continue;
    if (!byCountry[code]) {
      byCountry[code] = { totalPoints: 0, clubsCount: 0, averagePoints: 0 };
    }
    byCountry[code].totalPoints += pts;
    byCountry[code].clubsCount += 1;
  }

  for (const code of Object.keys(byCountry)) {
    const entry = byCountry[code];
    entry.averagePoints =
      entry.clubsCount > 0 ? Math.round((entry.totalPoints / entry.clubsCount) * 100) / 100 : 0;
  }

  return byCountry;
}

/**
 * Computes full 55-nation UEFA Coefficient table, identifies the 2 European Performance Spots (EPS)
 * awarded to the Top 2 single-season nations, attaches exact UCL/UEL/UECL slot allocations,
 * and computes season-over-season point & rank deltas.
 */
export function computeUefaCoefficientRankings(
  history: UefaCoefficientHistory,
  liveTournaments?: UefaTournament[],
  clubs?: Club[]
): UefaCoefficientRow[] {
  const livePointsMap =
    liveTournaments && liveTournaments.length > 0 && clubs && clubs.length > 0
      ? computeCurrentSeasonUefaPoints(liveTournaments, clubs)
      : {};

  // Determine Top 2 nations by last single-season points (European Performance Spots)
  const epsEligible = UEFA_COUNTRIES
    .filter((c) => c.code !== 'lie')
    .map((c) => ({ code: c.code, pts: history.lastSeasonPoints[c.code] ?? 0 }))
    .sort((a, b) => b.pts - a.pts);
  const epsSet = new Set(epsEligible.slice(0, 2).map((x) => x.code));

  const rows: UefaCoefficientRow[] = UEFA_COUNTRIES.map((ct) => {
    const seasons = (history.byCountry[ct.code] ?? [0, 0, 0, 0, 0]).slice(-5);
    const total = Math.round(seasons.reduce((a, b) => a + b, 0) * 100) / 100;
    const lastPts = Math.round((history.lastSeasonPoints[ct.code] ?? 0) * 100) / 100;
    const prevTotal =
      history.previousFiveYearTotal?.[ct.code] !== undefined
        ? Math.round(history.previousFiveYearTotal[ct.code] * 100) / 100
        : total;
    const pointsDelta = Math.round((total - prevTotal) * 100) / 100;
    const currentSeasonLivePoints = livePointsMap[ct.code]?.averagePoints ?? 0;

    return {
      countryCode: ct.code,
      fifaCode: ct.fifaCode,
      countryName: ct.name,
      rank: 0,
      fiveYearTotal: total,
      lastSeasonPoints: lastPts,
      currentSeasonLivePoints,
      previousFiveYearTotal: prevTotal,
      pointsDelta,
      previousRank: 0,
      rankDelta: 0,
      seasonHistory: seasons,
      epsBonus: epsSet.has(ct.code),
      slots: {
        uclDirect: 0,
        uclQualifying: 0,
        uelDirect: 0,
        uelQualifying: 0,
        ueclQualifying: 0,
        hasEpsBonus: false,
      },
    };
  });

  rows.sort((a, b) => b.fiveYearTotal - a.fiveYearTotal || b.lastSeasonPoints - a.lastSeasonPoints);
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
    const prevRank = history.previousRank?.[r.countryCode] ?? r.rank;
    r.previousRank = prevRank;
    r.rankDelta = prevRank - r.rank; // positive = moved up, negative = dropped
    r.slots = getUefaSlotsForRank(r.countryCode, r.rank, r.epsBonus);
  });
  return rows;
}

/**
 * Rolls the 5-year UEFA coefficient history forward by one season using completed season points,
 * while preserving the previous season's 5-year total & rank for season-over-season delta comparison.
 */
export function rollUefaCoefficientHistory(
  prev: UefaCoefficientHistory,
  newSeasonPointsByCountry: Record<string, number>
): UefaCoefficientHistory {
  const prevRankings = computeUefaCoefficientRankings(prev);
  const previousFiveYearTotal: Record<string, number> = {};
  const previousRank: Record<string, number> = {};
  for (const r of prevRankings) {
    previousFiveYearTotal[r.countryCode] = r.fiveYearTotal;
    previousRank[r.countryCode] = r.rank;
  }

  const byCountry: Record<string, number[]> = {};
  const lastSeasonPoints: Record<string, number> = {};
  for (const ct of UEFA_COUNTRIES) {
    const prevArr = (prev.byCountry[ct.code] ?? [0, 0, 0, 0, 0]).slice(-4);
    const pts = Math.round((newSeasonPointsByCountry[ct.code] ?? 0) * 100) / 100;
    byCountry[ct.code] = [...prevArr, pts];
    lastSeasonPoints[ct.code] = pts;
  }
  return { byCountry, lastSeasonPoints, previousFiveYearTotal, previousRank };
}

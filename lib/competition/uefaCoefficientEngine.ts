import { UEFA_COUNTRIES } from '@/lib/constants/countries';

export interface UefaCoefficientHistory {
  /** Rolling 5-season coefficient history per UEFA country code (oldest -> most recent) */
  byCountry: Record<string, number[]>;
  /** Single-season points from the most recently completed season (used for 2 European Performance Spots) */
  lastSeasonPoints: Record<string, number>;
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
 * Computes full 55-nation UEFA Coefficient table, identifies the 2 European Performance Spots (EPS)
 * awarded to the Top 2 single-season nations, and attaches exact UCL/UEL/UECL slot allocations.
 */
export function computeUefaCoefficientRankings(
  history: UefaCoefficientHistory
): UefaCoefficientRow[] {
  // Determine Top 2 nations by last single-season points (European Performance Spots)
  const epsEligible = UEFA_COUNTRIES
    .filter((c) => c.code !== 'lie')
    .map((c) => ({ code: c.code, pts: history.lastSeasonPoints[c.code] ?? 0 }))
    .sort((a, b) => b.pts - a.pts);
  const epsSet = new Set(epsEligible.slice(0, 2).map((x) => x.code));

  const rows = UEFA_COUNTRIES.map((ct) => {
    const seasons = (history.byCountry[ct.code] ?? [0, 0, 0, 0, 0]).slice(-5);
    const total = Math.round(seasons.reduce((a, b) => a + b, 0) * 100) / 100;
    const lastPts = Math.round((history.lastSeasonPoints[ct.code] ?? 0) * 100) / 100;
    return {
      countryCode: ct.code,
      fifaCode: ct.fifaCode,
      countryName: ct.name,
      rank: 0,
      fiveYearTotal: total,
      lastSeasonPoints: lastPts,
      epsBonus: epsSet.has(ct.code),
      slots: { uclDirect: 0, uclQualifying: 0, uelDirect: 0, uelQualifying: 0, ueclQualifying: 0, hasEpsBonus: false },
    };
  });

  rows.sort((a, b) => b.fiveYearTotal - a.fiveYearTotal || b.lastSeasonPoints - a.lastSeasonPoints);
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
    r.slots = getUefaSlotsForRank(r.countryCode, r.rank, r.epsBonus);
  });
  return rows;
}

/**
 * Rolls the 5-year UEFA coefficient history forward by one season using completed season points.
 */
export function rollUefaCoefficientHistory(
  prev: UefaCoefficientHistory,
  newSeasonPointsByCountry: Record<string, number>
): UefaCoefficientHistory {
  const byCountry: Record<string, number[]> = {};
  const lastSeasonPoints: Record<string, number> = {};
  for (const ct of UEFA_COUNTRIES) {
    const prevArr = (prev.byCountry[ct.code] ?? [0, 0, 0, 0, 0]).slice(-4);
    const pts = Math.round((newSeasonPointsByCountry[ct.code] ?? 0) * 100) / 100;
    byCountry[ct.code] = [...prevArr, pts];
    lastSeasonPoints[ct.code] = pts;
  }
  return { byCountry, lastSeasonPoints };
}

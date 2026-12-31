import {
  AFC_COUNTRIES,
  getCountryByLeagueId,
  type AfcRegion,
  type AfcZone,
} from '@/lib/constants/countries';
import type {
  AfcCompetitionId,
  AfcSlotAllocation,
  AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import type { Club } from '@/lib/types/game';

/**
 * Official AFC Club Competitions Coefficient Points (Thousand-Scale).
 */
export const AFC_COEFF_POINTS: Record<
  AfcCompetitionId,
  {
    win: number;
    draw: number;
    playoffWin: number;
    playoffDraw: number;
    groupBonus: number;
    r16Bonus: number;
    qfBonus: number;
    sfBonus: number;
    finalBonus: number;
  }
> = {
  ACLE: {
    win: 3000,
    draw: 1000,
    playoffWin: 300,
    playoffDraw: 150,
    groupBonus: 3000,
    r16Bonus: 3000,
    qfBonus: 1500,
    sfBonus: 1500,
    finalBonus: 1500,
  },
  ACL2: {
    win: 2000,
    draw: 667,
    playoffWin: 200,
    playoffDraw: 100,
    groupBonus: 2000,
    r16Bonus: 2000,
    qfBonus: 1000,
    sfBonus: 1000,
    finalBonus: 1000,
  },
  ACGL: {
    win: 1500,
    draw: 500,
    playoffWin: 150,
    playoffDraw: 75,
    groupBonus: 1500,
    r16Bonus: 0,
    qfBonus: 750,
    sfBonus: 750,
    finalBonus: 750,
  },
};

/**
 * Rolling 8-Season Weights:
 * Most recent season = 100%, 2nd = 90%, ..., 8th = 30%.
 */
export const ROLLING_8_WEIGHTS = [1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];

/**
 * Stored historical season points per country (most recent completed season at index 0, up to 7 past seasons).
 * Current live season points are computed dynamically from active `afcTournaments` and prepended as index 0 (100%).
 */
export type AfcCoefficientHistory = Record<string, number[]>;

export interface CountryCoefficientRow {
  countryCode: string;
  fifaCode: string;
  countryName: string;
  zone: AfcZone;
  region: AfcRegion;
  activeClubsCount: number;
  currentSeasonPoints: number; // Average across active clubs in thousand-scale
  pastSeasons: number[]; // Up to 7 previous seasons (raw season points)
  weightedTotal: number; // Rolling 8-season weighted sum (thousand-scale)
  overallRank: number;
  regionRank: number;
  slots: AfcSlotAllocation;
}

/**
 * Realistic baseline annual average points (thousand-scale) for seeding 7 historical seasons
 * so the AFC Member Association Ranking is authentic from Season 1 Day 1.
 */
const BASELINE_ANNUAL_POINTS: Record<string, number> = {
  // West Region (WAFF + CAFA + SAFF)
  sau: 21500,
  uae: 15200,
  qat: 14600,
  irn: 13800,
  uzb: 11200,
  irq: 8800,
  jor: 7400,
  bhr: 6200,
  kuw: 5800,
  oma: 5400,
  ind: 5100,
  tjk: 4600,
  tkm: 4100,
  kgz: 3600,
  lbn: 3300,
  syr: 3100,
  ban: 2800,
  ple: 2400,
  mdv: 2000,
  nep: 1500,
  bhu: 1300,
  yem: 1100,
  afg: 950,
  pak: 850,
  sri: 750,

  // East Region (AFF + EAFF)
  jpn: 20800,
  kor: 18600,
  chn: 12400,
  tha: 11400,
  aus: 10600,
  mas: 8200,
  vie: 6600,
  hkg: 5200,
  idn: 4900,
  sgp: 4400,
  phi: 3800,
  cam: 3400,
  prk: 2800,
  mya: 2400,
  tpe: 2100,
  mng: 1500,
  lao: 1200,
  mac: 1000,
  bru: 850,
  tls: 650,
  gum: 450,
  nmi: 300,
};

/**
 * Creates 7 historical seasons of realistic coefficient points per AFC country.
 */
export function createInitialAfcCoefficients(): AfcCoefficientHistory {
  const hist: AfcCoefficientHistory = {};
  const wave = [1.05, 0.96, 1.02, 0.92, 1.08, 0.95, 0.98];
  for (const ct of AFC_COUNTRIES) {
    const base = BASELINE_ANNUAL_POINTS[ct.code] ?? 1000;
    hist[ct.code] = wave.map((w) => Math.round(base * w));
  }
  return hist;
}

/**
 * Computes each country's live current-season coefficient points (thousand-scale)
 * directly from the active ACLE, ACL2, and ACGL tournaments.
 */
export function computeCurrentSeasonCountryPoints(
  tournaments: AfcTournament[],
  clubs: Club[]
): Record<string, { totalClubPoints: number; clubsCount: number; averagePoints: number }> {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const clubPoints = new Map<string, number>();
  const clubCountry = new Map<string, string>();

  for (const tourn of tournaments) {
    const pts = AFC_COEFF_POINTS[tourn.id];
    const r16Clubs = new Set<string>();
    const qfClubs = new Set<string>();
    const sfClubs = new Set<string>();
    const finalClubs = new Set<string>();

    // 1. Group / League stage participation bonus
    for (const grp of tourn.groups) {
      for (const cid of grp.clubIds) {
        const club = clubMap.get(cid);
        if (!club) continue;
        const countryCode = getCountryByLeagueId(club.leagueId).code;
        clubCountry.set(cid, countryCode);
        clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts.groupBonus);
      }
    }

    // 2. Match results (playoff + main stage win / draw) + track knockout appearances
    for (const m of tourn.matches) {
      // Ensure playoff-only clubs are registered in country divisor
      if (m.stage === 'PLAYOFF') {
        for (const cid of [m.homeClubId, m.awayClubId]) {
          if (!clubCountry.has(cid)) {
            const club = clubMap.get(cid);
            if (club) {
              clubCountry.set(cid, getCountryByLeagueId(club.leagueId).code);
              clubPoints.set(cid, clubPoints.get(cid) ?? 0);
            }
          }
        }
      } else if (m.stage === 'R16') {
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
      const hg = m.homeGoals ?? 0;
      const ag = m.awayGoals ?? 0;
      const winPts = m.stage === 'PLAYOFF' ? pts.playoffWin : pts.win;
      const drawPts = m.stage === 'PLAYOFF' ? pts.playoffDraw : pts.draw;
      if (hg > ag) {
        clubPoints.set(m.homeClubId, (clubPoints.get(m.homeClubId) ?? 0) + winPts);
      } else if (ag > hg) {
        clubPoints.set(m.awayClubId, (clubPoints.get(m.awayClubId) ?? 0) + winPts);
      } else {
        clubPoints.set(m.homeClubId, (clubPoints.get(m.homeClubId) ?? 0) + drawPts);
        clubPoints.set(m.awayClubId, (clubPoints.get(m.awayClubId) ?? 0) + drawPts);
      }
    }

    // 3. Stage advancement bonuses
    for (const cid of r16Clubs) {
      if (pts.r16Bonus > 0) clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts.r16Bonus);
    }
    for (const cid of qfClubs) {
      clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts.qfBonus);
    }
    for (const cid of sfClubs) {
      clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts.sfBonus);
    }
    for (const cid of finalClubs) {
      clubPoints.set(cid, (clubPoints.get(cid) ?? 0) + pts.finalBonus);
    }
  }

  // Aggregate per country: Total Club Points / Number of Participating Clubs
  const byCountry: Record<string, { totalClubPoints: number; clubsCount: number; averagePoints: number }> = {};
  for (const [cid, ptsVal] of clubPoints.entries()) {
    const code = clubCountry.get(cid);
    if (!code) continue;
    if (!byCountry[code]) {
      byCountry[code] = { totalClubPoints: 0, clubsCount: 0, averagePoints: 0 };
    }
    byCountry[code].totalClubPoints += ptsVal;
    byCountry[code].clubsCount += 1;
  }

  for (const code of Object.keys(byCountry)) {
    const entry = byCountry[code];
    entry.averagePoints =
      entry.clubsCount > 0 ? Math.round((entry.totalClubPoints / entry.clubsCount) * 10) / 10 : 0;
  }

  return byCountry;
}

/**
 * Official AFC 2024/25+ Direct + Play-off Slot Allocation by Regional Rank (same for West & East):
 * - Rank #1:      ACLE 3+0 | ACL2 1+0 | ACGL 0+0 (4 clubs)
 * - Rank #2-#3:   ACLE 2+1 | ACL2 1+0 | ACGL 0+0 (4 clubs)
 * - Rank #4:      ACLE 1+1 | ACL2 1+0 | ACGL 0+0 (3 clubs)
 * - Rank #5:      ACLE 1+0 | ACL2 1+0 | ACGL 0+0 (2 clubs)
 * - Rank #6:      ACLE 1+0 | ACL2 0+1 | ACGL 0+0 (2 clubs)
 * - Rank #7-#10:  ACLE 0+0 | ACL2 1+1 | ACGL 0+0 (2 clubs)
 * - Rank #11-#12: ACLE 0+0 | ACL2 0+1 | ACGL 0+1 (2 clubs)
 * - Rank #13+:    ACLE 0+0 | ACL2 0+0 | ACGL 0+1 (1 club)
 */
export function getSlotsForRegionRank(
  region: AfcRegion,
  regionRank: number
): AfcSlotAllocation {
  const mk = (
    acleDirect: number,
    aclePlayoff: number,
    acl2Direct: number,
    acl2Playoff: number,
    acglDirect: number,
    acglPlayoff: number
  ): AfcSlotAllocation => ({
    acle: acleDirect + aclePlayoff,
    acl2: acl2Direct + acl2Playoff,
    acgl: acglDirect + acglPlayoff,
    acleDirect,
    aclePlayoff,
    acl2Direct,
    acl2Playoff,
    acglDirect,
    acglPlayoff,
    region,
  });

  if (regionRank === 1) return mk(3, 0, 1, 0, 0, 0);
  if (regionRank === 2 || regionRank === 3) return mk(2, 1, 1, 0, 0, 0);
  if (regionRank === 4) return mk(1, 1, 1, 0, 0, 0);
  if (regionRank === 5) return mk(1, 0, 1, 0, 0, 0);
  if (regionRank === 6) return mk(1, 0, 0, 1, 0, 0);
  if (regionRank >= 7 && regionRank <= 10) return mk(0, 0, 1, 1, 0, 0);
  if (regionRank === 11 || regionRank === 12) return mk(0, 0, 0, 1, 0, 1);
  return mk(0, 0, 0, 0, 0, 1);
}

/**
 * Computes the complete live AFC Member Association Coefficient Ranking table
 * using the 8-season rolling weight (100%, 90%, 80%, 70%, 60%, 50%, 40%, 30%).
 */
export function computeAfcCoefficientRankings(
  history: AfcCoefficientHistory,
  tournaments: AfcTournament[],
  clubs: Club[]
): CountryCoefficientRow[] {
  const liveSeason = computeCurrentSeasonCountryPoints(tournaments, clubs);
  const rows: CountryCoefficientRow[] = [];

  for (const ct of AFC_COUNTRIES) {
    const past = (history[ct.code] ?? []).slice(0, 7);
    const live = liveSeason[ct.code];
    const currentPts = live ? live.averagePoints : 0;

    // 8-season array: [currentSeason, prev1, prev2, ..., prev7]
    const eightSeasons = [currentPts, ...past].slice(0, 8);
    let weighted = 0;
    eightSeasons.forEach((pts, idx) => {
      weighted += pts * (ROLLING_8_WEIGHTS[idx] ?? 0);
    });

    rows.push({
      countryCode: ct.code,
      fifaCode: ct.fifaCode,
      countryName: ct.name,
      zone: ct.zone as AfcZone,
      region: ct.region,
      activeClubsCount: live?.clubsCount ?? 0,
      currentSeasonPoints: currentPts,
      pastSeasons: past,
      weightedTotal: Math.round(weighted * 10) / 10,
      overallRank: 0,
      regionRank: 0,
      slots: { acle: 0, acl2: 0, acgl: 0, region: ct.region },
    });
  }

  // Sort overall descending
  rows.sort((a, b) => b.weightedTotal - a.weightedTotal);
  rows.forEach((r, idx) => {
    r.overallRank = idx + 1;
  });

  // Assign regional ranks & dynamic slots
  let westRank = 0;
  let eastRank = 0;
  for (const r of rows) {
    if (r.region === 'WEST') {
      westRank += 1;
      r.regionRank = westRank;
      r.slots = getSlotsForRegionRank('WEST', westRank);
    } else {
      eastRank += 1;
      r.regionRank = eastRank;
      r.slots = getSlotsForRegionRank('EAST', eastRank);
    }
  }

  return rows;
}

/**
 * Builds a dynamic `Record<leagueId, AfcSlotAllocation>` from the live coefficient rankings
 * so next season's ACLE / ACL2 / ACGL qualification reflects countries rising or falling!
 */
export function buildDynamicSlotsByLeague(
  rankings: CountryCoefficientRow[]
): Record<string, AfcSlotAllocation> {
  const map: Record<string, AfcSlotAllocation> = {};
  for (const r of rankings) {
    map[`${r.countryCode}-liga-1`] = r.slots;
  }
  return map;
}

/**
 * Rolls the finished season's coefficient points into the 7-season history buffer
 * when advancing to the next season.
 */
export function rollAfcCoefficientHistory(
  history: AfcCoefficientHistory,
  tournaments: AfcTournament[],
  clubs: Club[]
): AfcCoefficientHistory {
  const finished = computeCurrentSeasonCountryPoints(tournaments, clubs);
  const next: AfcCoefficientHistory = {};
  for (const ct of AFC_COUNTRIES) {
    const prev = history[ct.code] ?? [];
    const pts = finished[ct.code]?.averagePoints ?? 0;
    next[ct.code] = [pts, ...prev].slice(0, 7);
  }
  return next;
}

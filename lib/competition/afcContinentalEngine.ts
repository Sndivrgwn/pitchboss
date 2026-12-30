import { computeStandings } from '@/lib/competition/competitionEngine';
import { getEffectiveContinentalConfigs } from '@/lib/competition/continentalConfig';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import type {
  AfcCompetitionId,
  Club,
  ContinentalFormatType,
  ContinentalTournamentConfig,
  Fixture,
  StandingRow,
} from '@/lib/types/game';

export type { AfcCompetitionId };
export type AfcStage = 'PLAYOFF' | 'LEAGUE' | 'GROUP' | 'R16' | 'QF' | 'SF' | 'FINAL';

export interface AfcGroup {
  id: string; // e.g. 'ACLE-WEST', 'ACL2-A', 'ACGL-D'
  name: string;
  region: 'WEST' | 'EAST';
  clubIds: string[];
  qualifyTop: number; // e.g. 8 for ACLE League Stage, 2 for ACL2/ACGL East, 1 for ACGL West (+1 best runner-up)
  bestRunnerUpEligible?: boolean;
}

export interface AfcMatch {
  id: string;
  competitionId: AfcCompetitionId;
  stage: AfcStage;
  groupId?: string;
  tieId?: string; // Links Leg 1 & Leg 2 of a two-legged knockout tie
  leg?: 1 | 2;
  neutralVenue?: boolean;
  roundName: string;
  matchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penalties?: { home: number; away: number };
  /** Aggregate winner for single-leg knockout or Leg 2 of a two-legged tie */
  winnerId?: string;
}

export interface AfcTournament {
  id: AfcCompetitionId;
  name: string;
  shortName: string;
  logoUrl?: string;
  formatType?: ContinentalFormatType;
  tier: 1 | 2 | 3;
  formatLabel: string;
  season: string;
  groups: AfcGroup[];
  matches: AfcMatch[];
  championId?: string;
  runnerUpId?: string;
  prizeParticipationEur?: number;
  travelSubsidyEur?: number;
  prizeR16Eur?: number;
  prizeQfEur?: number;
  prizeSfEur?: number;
  prizeChampionEur: number;
  prizeRunnerUpEur: number;
  prizeGroupWinEur: number;
  prizeKnockoutEur: number;
}

export interface AfcChampionRecord {
  season: string;
  competitionId: AfcCompetitionId;
  clubId: string;
  clubName: string;
}

export interface AfcSlotAllocation {
  acle: number;
  acl2: number;
  acgl: number;
  acleDirect?: number;
  aclePlayoff?: number;
  acl2Direct?: number;
  acl2Playoff?: number;
  acglDirect?: number;
  acglPlayoff?: number;
  region: 'WEST' | 'EAST';
}

/**
 * Official-scale slot distribution across all 14 AFC Tier 1 leagues:
 * - ACLE: 12 West + 12 East = 24 clubs
 * - ACL2: 16 West + 16 East = 32 clubs
 * - ACGL: 12 West + 6 East  = 18 clubs
 */
export const AFC_SLOTS_BY_LEAGUE: Record<string, AfcSlotAllocation> = {
  // West & South (12 ACLE, 16 ACL2, 12 ACGL)
  'sau-liga-1': { acle: 4, acl2: 3, acgl: 1, region: 'WEST' },
  'uae-liga-1': { acle: 3, acl2: 3, acgl: 2, region: 'WEST' },
  'qat-liga-1': { acle: 3, acl2: 3, acgl: 2, region: 'WEST' },
  'irn-liga-1': { acle: 2, acl2: 4, acgl: 3, region: 'WEST' },
  'ind-liga-1': { acle: 0, acl2: 3, acgl: 4, region: 'WEST' },

  // East & ASEAN (12 ACLE, 16 ACL2, 6 ACGL)
  'jpn-liga-1': { acle: 4, acl2: 2, acgl: 0, region: 'EAST' },
  'kor-liga-1': { acle: 3, acl2: 2, acgl: 0, region: 'EAST' },
  'chn-liga-1': { acle: 3, acl2: 2, acgl: 0, region: 'EAST' },
  'tha-liga-1': { acle: 2, acl2: 2, acgl: 0, region: 'EAST' },
  'idn-liga-1': { acle: 0, acl2: 2, acgl: 1, region: 'EAST' },
  'mas-liga-1': { acle: 0, acl2: 2, acgl: 1, region: 'EAST' },
  'vie-liga-1': { acle: 0, acl2: 2, acgl: 1, region: 'EAST' },
  'hkg-liga-1': { acle: 0, acl2: 1, acgl: 1, region: 'EAST' },
  'sgp-liga-1': { acle: 0, acl2: 1, acgl: 2, region: 'EAST' },
};

// Schedule triggers (league matchdays)
const ACLE_LEAGUE_TRIGGERS = [3, 5, 7, 9, 11, 13, 15, 17]; // 8 matches per team
const ACL2_GROUP_TRIGGERS = [4, 6, 8, 10, 12, 14]; // 6 matches per team (home & away)
const ACGL_GROUP_TRIGGERS = [5, 8, 11]; // 3 matchdays centralized single-leg

/**
 * Generates an exact 8-match Swiss/League-Stage schedule for 12 teams (4 Home, 4 Away each,
 * against 8 distinct opponents) with strict COUNTRY PROTECTION:
 * clubs from the same country NEVER face each other in the League Stage.
 */
function generateAcleLeagueStageMatches(
  group: AfcGroup,
  clubMap: Map<string, Club>
): AfcMatch[] {
  const ids = [...group.clubIds].slice(0, 12);
  if (ids.length < 12) return [];
  const n = 12;

  const getCountry = (cid: string) => {
    const c = clubMap.get(cid);
    return c ? getCountryByLeagueId(c.leagueId).code : cid;
  };
  const countryOf = ids.map(getCountry);

  // Build 8 disjoint perfect matchings where no edge connects same-country clubs
  const findCountryProtectedRounds = (): [number, number][][] | null => {
    const usedEdge = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    const rounds: [number, number][][] = [];

    // Pre-mark same-country edges as forbidden
    for (let i = 0; i < n; i++) {
      usedEdge[i][i] = true;
      for (let j = i + 1; j < n; j++) {
        if (countryOf[i] === countryOf[j]) {
          usedEdge[i][j] = true;
          usedEdge[j][i] = true;
        }
      }
    }

    const availableDegree = (u: number, inRound: boolean[]) => {
      let d = 0;
      for (let v = 0; v < n; v++) {
        if (!inRound[v] && !usedEdge[u][v]) d++;
      }
      return d;
    };

    const solveMatching = (
      inRound: boolean[],
      pairs: [number, number][],
      attemptSeed: number
    ): boolean => {
      if (pairs.length === n / 2) return true;
      // Pick unmatched vertex with minimum available degree (MRV heuristic)
      let pick = -1;
      let bestDeg = 999;
      for (let u = 0; u < n; u++) {
        if (inRound[u]) continue;
        const d = availableDegree(u, inRound);
        if (d === 0) return false;
        if (d < bestDeg) {
          bestDeg = d;
          pick = u;
        }
      }
      if (pick < 0) return false;

      // Collect candidate partners sorted by remaining degree (with slight deterministic variety)
      const cands: number[] = [];
      for (let v = 0; v < n; v++) {
        if (!inRound[v] && !usedEdge[pick][v]) cands.push(v);
      }
      cands.sort((a, b) => {
        const da = availableDegree(a, inRound);
        const db = availableDegree(b, inRound);
        if (da !== db) return da - db;
        return ((a * 7 + attemptSeed) % 13) - ((b * 7 + attemptSeed) % 13);
      });

      inRound[pick] = true;
      for (const v of cands) {
        inRound[v] = true;
        pairs.push([pick, v]);
        if (solveMatching(inRound, pairs, attemptSeed)) return true;
        pairs.pop();
        inRound[v] = false;
      }
      inRound[pick] = false;
      return false;
    };

    for (let attempt = 0; attempt < 24; attempt++) {
      // Reset allowed edges
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          usedEdge[i][j] = i === j || countryOf[i] === countryOf[j];
        }
      }
      rounds.length = 0;
      let ok = true;
      for (let r = 0; r < 8; r++) {
        const inRound = new Array<boolean>(n).fill(false);
        const pairs: [number, number][] = [];
        if (!solveMatching(inRound, pairs, attempt * 17 + r * 5)) {
          ok = false;
          break;
        }
        for (const [u, v] of pairs) {
          usedEdge[u][v] = true;
          usedEdge[v][u] = true;
        }
        rounds.push(pairs);
      }
      if (ok) return rounds;
    }
    return null;
  };

  const protectedRounds = findCountryProtectedRounds();
  const matches: AfcMatch[] = [];

  if (protectedRounds) {
    const homeCount = new Array<number>(n).fill(0);
    protectedRounds.forEach((pairs, round) => {
      const trigger = ACLE_LEAGUE_TRIGGERS[round];
      pairs.forEach(([u, v], i) => {
        // Balance 4 Home / 4 Away per team
        const swap = homeCount[u] > homeCount[v] || (homeCount[u] === homeCount[v] && (round + i) % 2 === 1);
        const hIdx = swap ? v : u;
        const aIdx = swap ? u : v;
        homeCount[hIdx] += 1;
        matches.push({
          id: `acle-${group.id.toLowerCase()}-md${round + 1}-${i + 1}`,
          competitionId: 'ACLE',
          stage: 'LEAGUE',
          groupId: group.id,
          roundName: `League Stage MD ${round + 1}`,
          matchdayTrigger: trigger,
          homeClubId: ids[hIdx],
          awayClubId: ids[aIdx],
          played: false,
        });
      });
    });
    return matches;
  }

  // Fallback circle method if mathematically impossible (e.g. >4 clubs from same country)
  const arr = [...ids];
  for (let round = 0; round < 8; round++) {
    const trigger = ACLE_LEAGUE_TRIGGERS[round];
    for (let i = 0; i < n / 2; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      const swap = (round + i) % 2 === 1;
      matches.push({
        id: `acle-${group.id.toLowerCase()}-md${round + 1}-${i + 1}`,
        competitionId: 'ACLE',
        stage: 'LEAGUE',
        groupId: group.id,
        roundName: `League Stage MD ${round + 1}`,
        matchdayTrigger: trigger,
        homeClubId: swap ? t2 : t1,
        awayClubId: swap ? t1 : t2,
        played: false,
      });
    }
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }
  return matches;
}

/**
 * Generates 6-match double round-robin (home & away) for a 4-team ACL2 group.
 */
function generateAcl2GroupMatches(group: AfcGroup): AfcMatch[] {
  const ids = group.clubIds;
  if (ids.length < 4) return [];
  const [c0, c1, c2, c3] = ids;
  const schedule: [string, string][][] = [
    [[c0, c1], [c2, c3]],
    [[c1, c2], [c3, c0]],
    [[c0, c2], [c1, c3]],
    [[c1, c0], [c3, c2]],
    [[c2, c1], [c0, c3]],
    [[c2, c0], [c3, c1]],
  ];
  const matches: AfcMatch[] = [];
  schedule.forEach((pairs, mdIdx) => {
    const trigger = ACL2_GROUP_TRIGGERS[mdIdx];
    pairs.forEach(([homeClubId, awayClubId], pIdx) => {
      matches.push({
        id: `acl2-${group.id.toLowerCase()}-md${mdIdx + 1}-${pIdx + 1}`,
        competitionId: 'ACL2',
        stage: 'GROUP',
        groupId: group.id,
        roundName: `Fase Grup MD ${mdIdx + 1}`,
        matchdayTrigger: trigger,
        homeClubId,
        awayClubId,
        played: false,
      });
    });
  });
  return matches;
}

/**
 * Generates centralized single-leg round-robin matches for ACGL:
 * - 4-team West groups: 3 matchdays (2 matches/day = 6 matches total, 3 per team)
 * - 3-team East groups: 3 matchdays (1 match/day = 3 matches total, 2 per team)
 */
function generateAcglGroupMatches(group: AfcGroup): AfcMatch[] {
  const ids = group.clubIds;
  const matches: AfcMatch[] = [];
  if (ids.length === 4) {
    const [c0, c1, c2, c3] = ids;
    const schedule: [string, string][][] = [
      [[c0, c1], [c2, c3]],
      [[c0, c2], [c1, c3]],
      [[c0, c3], [c1, c2]],
    ];
    schedule.forEach((pairs, mdIdx) => {
      const trigger = ACGL_GROUP_TRIGGERS[mdIdx];
      pairs.forEach(([homeClubId, awayClubId], pIdx) => {
        matches.push({
          id: `acgl-${group.id.toLowerCase()}-md${mdIdx + 1}-${pIdx + 1}`,
          competitionId: 'ACGL',
          stage: 'GROUP',
          groupId: group.id,
          neutralVenue: true,
          roundName: `Fase Grup Terpusat MD ${mdIdx + 1}`,
          matchdayTrigger: trigger,
          homeClubId,
          awayClubId,
          played: false,
        });
      });
    });
  } else if (ids.length === 3) {
    const [c0, c1, c2] = ids;
    const schedule: [string, string][] = [
      [c0, c1],
      [c1, c2],
      [c2, c0],
    ];
    schedule.forEach(([homeClubId, awayClubId], mdIdx) => {
      matches.push({
        id: `acgl-${group.id.toLowerCase()}-md${mdIdx + 1}-1`,
        competitionId: 'ACGL',
        stage: 'GROUP',
        groupId: group.id,
        neutralVenue: true,
        roundName: `Fase Grup Terpusat MD ${mdIdx + 1}`,
        matchdayTrigger: ACGL_GROUP_TRIGGERS[mdIdx],
        homeClubId,
        awayClubId,
        played: false,
      });
    });
  }
  return matches;
}

/**
 * Helper to create a two-legged knockout tie (Leg 1 at away-seeded/first club, Leg 2 at second club).
 */
function createTwoLegTie(
  competitionId: AfcCompetitionId,
  stage: 'R16' | 'QF' | 'SF',
  tieKey: string,
  roundLabel: string,
  leg1HomeId: string,
  leg2HomeId: string,
  leg1Trigger: number,
  leg2Trigger: number
): AfcMatch[] {
  const tieId = `${competitionId.toLowerCase()}-${stage.toLowerCase()}-${tieKey}`;
  return [
    {
      id: `${tieId}-leg1`,
      competitionId,
      stage,
      tieId,
      leg: 1,
      roundName: `${roundLabel} (Leg 1)`,
      matchdayTrigger: leg1Trigger,
      homeClubId: leg1HomeId,
      awayClubId: leg2HomeId,
      played: false,
    },
    {
      id: `${tieId}-leg2`,
      competitionId,
      stage,
      tieId,
      leg: 2,
      roundName: `${roundLabel} (Leg 2)`,
      matchdayTrigger: leg2Trigger,
      homeClubId: leg2HomeId,
      awayClubId: leg1HomeId,
      played: false,
    },
  ];
}

/**
 * Country-protected group draw for ACL2 & ACGL:
 * Distributes clubs into `groupCount` equal-sized groups so no two clubs from the same country
 * are placed in the same group (whenever mathematically possible).
 */
function countryProtectedGroupSplit(
  clubIds: string[],
  groupCount: number,
  clubMap: Map<string, Club>
): string[][] {
  const maxSize = Math.ceil(clubIds.length / groupCount);
  const getCountry = (cid: string) => {
    const c = clubMap.get(cid);
    return c ? getCountryByLeagueId(c.leagueId).code : cid;
  };

  // Count clubs per country; assign most-represented countries first for guaranteed feasibility
  const counts = new Map<string, number>();
  for (const cid of clubIds) {
    const ct = getCountry(cid);
    counts.set(ct, (counts.get(ct) ?? 0) + 1);
  }
  const ordered = [...clubIds].sort((a, b) => {
    const ca = counts.get(getCountry(a)) ?? 0;
    const cb = counts.get(getCountry(b)) ?? 0;
    if (cb !== ca) return cb - ca;
    return 0;
  });

  const buckets: string[][] = Array.from({ length: groupCount }, () => []);
  const bucketCountries: Set<string>[] = Array.from({ length: groupCount }, () => new Set<string>());

  for (const cid of ordered) {
    const ct = getCountry(cid);
    // Find bucket with smallest size that doesn't already contain this country
    let bestIdx = -1;
    let bestSize = 999;
    for (let g = 0; g < groupCount; g++) {
      if (buckets[g].length >= maxSize) continue;
      if (bucketCountries[g].has(ct)) continue;
      if (buckets[g].length < bestSize) {
        bestSize = buckets[g].length;
        bestIdx = g;
      }
    }
    // Fallback if a country somehow has more clubs than groupCount
    if (bestIdx === -1) {
      for (let g = 0; g < groupCount; g++) {
        if (buckets[g].length < bestSize) {
          bestSize = buckets[g].length;
          bestIdx = g;
        }
      }
    }
    buckets[bestIdx].push(cid);
    bucketCountries[bestIdx].add(ct);
  }
  return buckets;
}

/**
 * Quick deterministic pre-season Play-off resolver between two clubs (reputation + variance)
 * so ACLE Play-off losers drop into ACL2 Groups and ACL2 Play-off losers drop into ACGL Groups,
 * while recording official played Play-off matches (for AFC coefficient points + UI history!).
 */
function resolvePreSeasonPlayoffMatch(
  id: string,
  competitionId: AfcCompetitionId,
  roundName: string,
  homeClub: Club,
  awayClub: Club,
  seedNum: number
): { match: AfcMatch; winnerId: string; loserId: string } {
  const diff = (homeClub.reputation - awayClub.reputation) * 0.04;
  // Lightweight deterministic score biased by club reputation + home advantage
  const s1 = Math.abs(Math.sin(seedNum * 12.9898 + homeClub.reputation) * 43758.5453) % 1;
  const s2 = Math.abs(Math.sin(seedNum * 78.233 + awayClub.reputation) * 43758.5453) % 1;
  const hGoals = Math.max(0, Math.min(4, Math.floor((1.35 + diff) * (0.4 + s1 * 1.4))));
  const aGoals = Math.max(0, Math.min(4, Math.floor((1.05 - diff) * (0.4 + s2 * 1.4))));

  let winnerId: string;
  let penalties: { home: number; away: number } | undefined;
  if (hGoals > aGoals) {
    winnerId = homeClub.id;
  } else if (aGoals > hGoals) {
    winnerId = awayClub.id;
  } else {
    const pH = 4 + (s1 > 0.5 ? 1 : 0);
    const pA = 4 + (s2 > 0.5 ? 1 : 0);
    const adjH = pH === pA ? pH + 1 : pH;
    penalties = { home: adjH, away: pA };
    winnerId = adjH > pA ? homeClub.id : awayClub.id;
  }
  const loserId = winnerId === homeClub.id ? awayClub.id : homeClub.id;

  return {
    match: {
      id,
      competitionId,
      stage: 'PLAYOFF',
      roundName,
      matchdayTrigger: 1,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      played: true,
      homeGoals: hGoals,
      awayGoals: aGoals,
      penalties,
      winnerId,
    },
    winnerId,
    loserId,
  };
}

/**
 * Generates all 3 AFC Continental Tournaments following the official 2024/25+ structure:
 * - Official Direct + Play-off slots by regional coefficient rank
 * - Drop-down mechanism: ACLE Play-off losers -> ACL2 Group Stage; ACL2 Play-off losers -> ACGL Group Stage
 * - ACLE (24 teams): 2 League Stage tables (12 West, 12 East, 8 matches each) -> R16 (2-leg) -> Centralized Final Stage in Saudi Arabia (QF/SF/Final 1-leg cross-region)
 * - ACL2 (32 teams): 8 Groups of 4 (A-D West, E-H East, 6 matches each) -> R16/QF/SF (2-leg per region) -> Final (1-leg)
 * - ACGL (18 teams): 3 West groups of 4 + 2 East groups of 3 (centralized 1-leg) -> QF/SF (2-leg per region) -> Final (1-leg)
 */
export function generateAfcTournaments(
  season: string,
  clubs: Club[],
  leagueRankings?: Record<string, string[]>,
  slotsOverride?: Record<string, AfcSlotAllocation>,
  continentalConfigsOverride?: Partial<
    Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>
  >
): AfcTournament[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const activeSlots = slotsOverride ?? AFC_SLOTS_BY_LEAGUE;
  const contCfgs = getEffectiveContinentalConfigs(continentalConfigsOverride);

  const acleDirectW: string[] = [], aclePoW: string[] = [];
  const acleDirectE: string[] = [], aclePoE: string[] = [];
  const acl2DirectW: string[] = [], acl2PoW: string[] = [];
  const acl2DirectE: string[] = [], acl2PoE: string[] = [];
  const acglPoolW: string[] = [], acglPoolE: string[] = [];

  for (const [leagueId, alloc] of Object.entries(activeSlots)) {
    if (alloc.acle === 0 && alloc.acl2 === 0 && alloc.acgl === 0) continue;
    const leagueClubs = clubs.filter((c) => c.leagueId === leagueId);
    if (leagueClubs.length === 0) continue;

    let orderedIds: string[];
    if (leagueRankings && leagueRankings[leagueId] && leagueRankings[leagueId].length > 0) {
      const validSet = new Set(leagueClubs.map((c) => c.id));
      orderedIds = leagueRankings[leagueId].filter((id) => validSet.has(id));
      for (const c of leagueClubs) {
        if (!orderedIds.includes(c.id)) orderedIds.push(c.id);
      }
    } else {
      orderedIds = [...leagueClubs]
        .sort((a, b) => b.reputation - a.reputation)
        .map((c) => c.id);
    }

    let cursor = 0;
    const take = (n: number) => {
      const slice = orderedIds.slice(cursor, cursor + n);
      cursor += n;
      return slice;
    };

    const aDir = alloc.acleDirect ?? alloc.acle;
    const aPo = alloc.aclePlayoff ?? 0;
    const bDir = alloc.acl2Direct ?? alloc.acl2;
    const bPo = alloc.acl2Playoff ?? 0;
    const cTot = (alloc.acglDirect ?? 0) + (alloc.acglPlayoff ?? alloc.acgl);

    const qAcleDir = take(aDir);
    const qAclePo = take(aPo);
    const qAcl2Dir = take(bDir);
    const qAcl2Po = take(bPo);
    const qAcgl = take(cTot);

    if (alloc.region === 'WEST') {
      acleDirectW.push(...qAcleDir);
      aclePoW.push(...qAclePo);
      acl2DirectW.push(...qAcl2Dir);
      acl2PoW.push(...qAcl2Po);
      acglPoolW.push(...qAcgl);
    } else {
      acleDirectE.push(...qAcleDir);
      aclePoE.push(...qAclePo);
      acl2DirectE.push(...qAcl2Dir);
      acl2PoE.push(...qAcl2Po);
      acglPoolE.push(...qAcgl);
    }
  }

  const aclePlayoffMatches: AfcMatch[] = [];
  const acl2PlayoffMatches: AfcMatch[] = [];
  const acglPlayoffMatches: AfcMatch[] = [];
  let seedCounter = 1;

  // Resolve Regional Play-offs with official Drop-Down mechanism!
  const runRegionPlayoffs = (
    regionLabel: string,
    acleDir: string[],
    aclePo: string[],
    acl2Dir: string[],
    acl2Po: string[],
    acglPool: string[],
    acglTarget: number
  ) => {
    const finalAcle = [...acleDir];
    const finalAcl2 = [...acl2Dir];
    const finalAcgl: string[] = [];

    // 1) ACLE Play-off: reach exactly 12 clubs; losers DROP DOWN to ACL2 Group Stage!
    const aclePoQueue = [...aclePo];
    const acleNeeded = Math.max(0, 12 - finalAcle.length);
    const acleMatchesToPlay = Math.max(
      0,
      Math.min(aclePoQueue.length - acleNeeded, Math.floor(aclePoQueue.length / 2))
    );
    // Higher-seeded play-off clubs get byes if fewer matches needed; lowest seeds play off
    const acleByes = aclePoQueue.length - acleMatchesToPlay * 2;
    for (let i = 0; i < acleByes && finalAcle.length < 12; i++) {
      finalAcle.push(aclePoQueue.shift()!);
    }
    for (let i = 0; i < acleMatchesToPlay; i++) {
      const hId = aclePoQueue.shift()!;
      const aId = aclePoQueue.pop()!;
      const hC = clubMap.get(hId);
      const aC = clubMap.get(aId);
      if (hC && aC) {
        const res = resolvePreSeasonPlayoffMatch(
          `acle-po-${regionLabel.toLowerCase()}-${seedCounter}`,
          'ACLE',
          `Play-off ACLE (${regionLabel})`,
          hC,
          aC,
          seedCounter++
        );
        aclePlayoffMatches.push(res.match);
        finalAcle.push(res.winnerId);
        // Official rule: ACLE Play-off loser drops directly to ACL2 Group Stage!
        finalAcl2.push(res.loserId);
      }
    }

    // 2) ACL2 Play-off: reach exactly 16 clubs; losers DROP DOWN to ACGL Group Stage!
    const acl2PoQueue = [...acl2Po];
    const acl2Needed = Math.max(0, 16 - finalAcl2.length);
    const acl2MatchesToPlay = Math.max(
      0,
      Math.min(acl2PoQueue.length - acl2Needed, Math.floor(acl2PoQueue.length / 2))
    );
    const acl2Byes = acl2PoQueue.length - acl2MatchesToPlay * 2;
    for (let i = 0; i < acl2Byes && finalAcl2.length < 16; i++) {
      finalAcl2.push(acl2PoQueue.shift()!);
    }
    for (let i = 0; i < acl2MatchesToPlay; i++) {
      const hId = acl2PoQueue.shift()!;
      const aId = acl2PoQueue.pop()!;
      const hC = clubMap.get(hId);
      const aC = clubMap.get(aId);
      if (hC && aC) {
        const res = resolvePreSeasonPlayoffMatch(
          `acl2-po-${regionLabel.toLowerCase()}-${seedCounter}`,
          'ACL2',
          `Play-off ACL2 (${regionLabel})`,
          hC,
          aC,
          seedCounter++
        );
        acl2PlayoffMatches.push(res.match);
        finalAcl2.push(res.winnerId);
        // Official rule: ACL2 Play-off loser drops directly to ACGL Group Stage!
        finalAcgl.push(res.loserId);
      }
    }

    // 3) ACGL Play-off: reach exact target (12 West, 6 East) from Rank #11+ associations
    const acglQueue = [...acglPool];
    const acglNeeded = Math.max(0, acglTarget - finalAcgl.length);
    const acglMatchesToPlay = Math.max(
      0,
      Math.min(acglQueue.length - acglNeeded, Math.floor(acglQueue.length / 2))
    );
    const acglByes = Math.max(0, acglNeeded - acglMatchesToPlay);
    for (let i = 0; i < acglByes && acglQueue.length > 0 && finalAcgl.length < acglTarget; i++) {
      finalAcgl.push(acglQueue.shift()!);
    }
    for (let i = 0; i < acglMatchesToPlay && acglQueue.length >= 2 && finalAcgl.length < acglTarget; i++) {
      const hId = acglQueue.shift()!;
      const aId = acglQueue.shift()!;
      const hC = clubMap.get(hId);
      const aC = clubMap.get(aId);
      if (hC && aC) {
        const res = resolvePreSeasonPlayoffMatch(
          `acgl-po-${regionLabel.toLowerCase()}-${seedCounter}`,
          'ACGL',
          `Play-off ACGL (${regionLabel})`,
          hC,
          aC,
          seedCounter++
        );
        acglPlayoffMatches.push(res.match);
        finalAcgl.push(res.winnerId);
      }
    }
    while (finalAcgl.length < acglTarget && acglQueue.length > 0) {
      finalAcgl.push(acglQueue.shift()!);
    }

    return { finalAcle, finalAcl2, finalAcgl };
  };

  const westRes = runRegionPlayoffs('Barat', acleDirectW, aclePoW, acl2DirectW, acl2PoW, acglPoolW, 12);
  const eastRes = runRegionPlayoffs('Timur', acleDirectE, aclePoE, acl2DirectE, acl2PoE, acglPoolE, 6);

  const acleWest = westRes.finalAcle;
  const acleEast = eastRes.finalAcle;
  const acl2West = westRes.finalAcl2;
  const acl2East = eastRes.finalAcl2;
  const acglWest = westRes.finalAcgl;
  const acglEast = eastRes.finalAcgl;

  const tournaments: AfcTournament[] = [];

  // 1. ACLE (24 teams -> 2 League Stage tables of 12)
  if (contCfgs.ACLE.enabled && acleWest.length >= 12 && acleEast.length >= 12) {
    const cfg = contCfgs.ACLE;
    const groups: AfcGroup[] = [
      {
        id: 'ACLE-WEST',
        name: 'League Stage • Wilayah Barat (12 Tim)',
        region: 'WEST',
        clubIds: acleWest.slice(0, 12),
        qualifyTop: 8,
      },
      {
        id: 'ACLE-EAST',
        name: 'League Stage • Wilayah Timur (12 Tim)',
        region: 'EAST',
        clubIds: acleEast.slice(0, 12),
        qualifyTop: 8,
      },
    ];
    const matches = [
      ...aclePlayoffMatches,
      ...groups.flatMap((g) => generateAcleLeagueStageMatches(g, clubMap)),
    ];
    tournaments.push({
      id: 'ACLE',
      name: cfg.name,
      shortName: cfg.shortName,
      logoUrl: cfg.logoUrl,
      formatType: cfg.formatType,
      tier: 1,
      formatLabel: cfg.formatLabel,
      season,
      groups,
      matches,
      prizeParticipationEur: cfg.prizeParticipationEur,
      travelSubsidyEur: cfg.travelSubsidyEur,
      prizeR16Eur: cfg.prizeR16Eur,
      prizeQfEur: cfg.prizeQfEur,
      prizeSfEur: cfg.prizeSfEur,
      prizeChampionEur: cfg.prizeChampionEur,
      prizeRunnerUpEur: cfg.prizeRunnerUpEur,
      prizeGroupWinEur: cfg.prizeGroupWinEur,
      prizeKnockoutEur: cfg.prizeQfEur,
    });
  }

  // 2. ACL2 (32 teams -> 8 Groups: A-D West, E-H East) with Country Protection
  if (contCfgs.ACL2.enabled && acl2West.length >= 16 && acl2East.length >= 16) {
    const cfg = contCfgs.ACL2;
    const wBuckets = countryProtectedGroupSplit(acl2West.slice(0, 16), 4, clubMap);
    const eBuckets = countryProtectedGroupSplit(acl2East.slice(0, 16), 4, clubMap);
    const lettersW = ['A', 'B', 'C', 'D'];
    const lettersE = ['E', 'F', 'G', 'H'];
    const groups: AfcGroup[] = [
      ...wBuckets.map((ids, i) => ({
        id: `ACL2-${lettersW[i]}`,
        name: `Grup ${lettersW[i]} (Barat)`,
        region: 'WEST' as const,
        clubIds: ids,
        qualifyTop: 2,
      })),
      ...eBuckets.map((ids, i) => ({
        id: `ACL2-${lettersE[i]}`,
        name: `Grup ${lettersE[i]} (Timur)`,
        region: 'EAST' as const,
        clubIds: ids,
        qualifyTop: 2,
      })),
    ];
    const matches = [...acl2PlayoffMatches, ...groups.flatMap((g) => generateAcl2GroupMatches(g))];
    tournaments.push({
      id: 'ACL2',
      name: cfg.name,
      shortName: cfg.shortName,
      logoUrl: cfg.logoUrl,
      formatType: cfg.formatType,
      tier: 2,
      formatLabel: cfg.formatLabel,
      season,
      groups,
      matches,
      prizeParticipationEur: cfg.prizeParticipationEur,
      travelSubsidyEur: cfg.travelSubsidyEur,
      prizeR16Eur: cfg.prizeR16Eur,
      prizeQfEur: cfg.prizeQfEur,
      prizeSfEur: cfg.prizeSfEur,
      prizeChampionEur: cfg.prizeChampionEur,
      prizeRunnerUpEur: cfg.prizeRunnerUpEur,
      prizeGroupWinEur: cfg.prizeGroupWinEur,
      prizeKnockoutEur: cfg.prizeQfEur,
    });
  }

  // 3. ACGL (18 teams -> 3 West groups of 4 + 2 East groups of 3, centralized 1-leg) with Country Protection
  if (contCfgs.ACGL.enabled && acglWest.length >= 12 && acglEast.length >= 6) {
    const cfg = contCfgs.ACGL;
    const wBuckets = countryProtectedGroupSplit(acglWest.slice(0, 12), 3, clubMap);
    const eBuckets = countryProtectedGroupSplit(acglEast.slice(0, 6), 2, clubMap);
    const lettersW = ['A', 'B', 'C'];
    const lettersE = ['D', 'E'];
    const groups: AfcGroup[] = [
      ...wBuckets.map((ids, i) => ({
        id: `ACGL-${lettersW[i]}`,
        name: `Grup ${lettersW[i]} (Barat • Terpusat)`,
        region: 'WEST' as const,
        clubIds: ids,
        qualifyTop: 1,
        bestRunnerUpEligible: true,
      })),
      ...eBuckets.map((ids, i) => ({
        id: `ACGL-${lettersE[i]}`,
        name: `Grup ${lettersE[i]} (Timur • Terpusat)`,
        region: 'EAST' as const,
        clubIds: ids,
        qualifyTop: 2,
      })),
    ];
    const matches = [...acglPlayoffMatches, ...groups.flatMap((g) => generateAcglGroupMatches(g))];
    tournaments.push({
      id: 'ACGL',
      name: cfg.name,
      shortName: cfg.shortName,
      logoUrl: cfg.logoUrl,
      formatType: cfg.formatType,
      tier: 3,
      formatLabel: cfg.formatLabel,
      season,
      groups,
      matches,
      prizeParticipationEur: cfg.prizeParticipationEur,
      travelSubsidyEur: cfg.travelSubsidyEur,
      prizeR16Eur: cfg.prizeR16Eur,
      prizeQfEur: cfg.prizeQfEur,
      prizeSfEur: cfg.prizeSfEur,
      prizeChampionEur: cfg.prizeChampionEur,
      prizeRunnerUpEur: cfg.prizeRunnerUpEur,
      prizeGroupWinEur: cfg.prizeGroupWinEur,
      prizeKnockoutEur: cfg.prizeQfEur,
    });
  }

  return tournaments;
}

/**
 * Computes standings for an AFC League Stage table or Group using the shared tie-breaker engine.
 */
export function computeAfcGroupStandings(
  tournament: AfcTournament,
  groupId: string
): StandingRow[] {
  const grp = tournament.groups.find((g) => g.id === groupId);
  if (!grp) return [];
  const fixturesLike: Fixture[] = tournament.matches
    .filter((m) => (m.stage === 'GROUP' || m.stage === 'LEAGUE') && m.groupId === groupId)
    .map((m) => ({
      id: m.id,
      leagueId: tournament.id,
      stage: 'GROUP',
      groupId: m.groupId,
      matchday: m.matchdayTrigger,
      homeClubId: m.homeClubId,
      awayClubId: m.awayClubId,
      played: m.played,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
    }));
  return computeStandings(grp.clubIds, fixturesLike);
}

/**
 * Resolves the aggregate winner of a completed two-legged tie (called after Leg 2 finishes).
 */
export function getTwoLegWinners(matches: AfcMatch[], stage: 'R16' | 'QF' | 'SF'): string[] {
  const leg2s = matches.filter((m) => m.stage === stage && m.leg === 2);
  if (leg2s.length === 0 || !leg2s.every((m) => m.played && m.winnerId)) return [];
  return leg2s.map((m) => m.winnerId!);
}

/**
 * Progresses ACLE, ACL2, and ACGL through their official 2024/25+ knockout rounds.
 */
export function progressAfcTournamentKnockout(tournament: AfcTournament): {
  newMatches: AfcMatch[];
  qualifiedKnockoutClubIds: string[];
} {
  const newMatches: AfcMatch[] = [];
  const qualifiedKnockoutClubIds: string[] = [];

  const initialMatches = tournament.matches.filter(
    (m) => m.stage === 'GROUP' || m.stage === 'LEAGUE'
  );
  if (initialMatches.length === 0 || !initialMatches.every((m) => m.played)) {
    return { newMatches, qualifiedKnockoutClubIds };
  }

  const hasR16 = tournament.matches.some((m) => m.stage === 'R16');
  const hasQF = tournament.matches.some((m) => m.stage === 'QF');
  const hasSF = tournament.matches.some((m) => m.stage === 'SF');
  const hasFinal = tournament.matches.some((m) => m.stage === 'FINAL');

  // ==================== 1. ACLE (24 teams) ====================
  if (tournament.id === 'ACLE') {
    if (!hasR16) {
      const west = computeAfcGroupStandings(tournament, 'ACLE-WEST').slice(0, 8);
      const east = computeAfcGroupStandings(tournament, 'ACLE-EAST').slice(0, 8);
      if (west.length === 8 && east.length === 8) {
        // 1v8, 2v7, 3v6, 4v5 (lower seed hosts Leg 1, higher seed hosts Leg 2)
        for (let i = 0; i < 4; i++) {
          const wHigh = west[i].clubId;
          const wLow = west[7 - i].clubId;
          qualifiedKnockoutClubIds.push(wHigh, wLow);
          newMatches.push(
            ...createTwoLegTie('ACLE', 'R16', `w${i + 1}`, `16 Besar Barat ${i + 1}`, wLow, wHigh, 20, 22)
          );
        }
        for (let i = 0; i < 4; i++) {
          const eHigh = east[i].clubId;
          const eLow = east[7 - i].clubId;
          qualifiedKnockoutClubIds.push(eHigh, eLow);
          newMatches.push(
            ...createTwoLegTie('ACLE', 'R16', `e${i + 1}`, `16 Besar Timur ${i + 1}`, eLow, eHigh, 20, 22)
          );
        }
      }
    } else if (!hasQF) {
      const winners = getTwoLegWinners(tournament.matches, 'R16');
      if (winners.length === 8) {
        // Final Stage in Saudi Arabia: single-leg cross-region QF (West vs East!)
        const westW = winners.slice(0, 4);
        const eastW = winners.slice(4, 8);
        for (let i = 0; i < 4; i++) {
          newMatches.push({
            id: `acle-qf-${i + 1}`,
            competitionId: 'ACLE',
            stage: 'QF',
            neutralVenue: true,
            roundName: `Perempat Final (Arab Saudi) #${i + 1}`,
            matchdayTrigger: 26,
            homeClubId: westW[i],
            awayClubId: eastW[3 - i],
            played: false,
          });
        }
      }
    } else if (!hasSF) {
      const qfs = tournament.matches.filter((m) => m.stage === 'QF');
      if (qfs.length === 4 && qfs.every((m) => m.played && m.winnerId)) {
        newMatches.push(
          {
            id: 'acle-sf-1',
            competitionId: 'ACLE',
            stage: 'SF',
            neutralVenue: true,
            roundName: 'Semifinal ACLE (Arab Saudi) #1',
            matchdayTrigger: 28,
            homeClubId: qfs[0].winnerId!,
            awayClubId: qfs[1].winnerId!,
            played: false,
          },
          {
            id: 'acle-sf-2',
            competitionId: 'ACLE',
            stage: 'SF',
            neutralVenue: true,
            roundName: 'Semifinal ACLE (Arab Saudi) #2',
            matchdayTrigger: 28,
            homeClubId: qfs[2].winnerId!,
            awayClubId: qfs[3].winnerId!,
            played: false,
          }
        );
      }
    } else if (!hasFinal) {
      const sfs = tournament.matches.filter((m) => m.stage === 'SF');
      if (sfs.length === 2 && sfs.every((m) => m.played && m.winnerId)) {
        newMatches.push({
          id: 'acle-final',
          competitionId: 'ACLE',
          stage: 'FINAL',
          neutralVenue: true,
          roundName: 'Final ACLE (Arab Saudi)',
          matchdayTrigger: 31,
          homeClubId: sfs[0].winnerId!,
          awayClubId: sfs[1].winnerId!,
          played: false,
        });
      }
    }
  }

  // ==================== 2. ACL2 (32 teams) ====================
  if (tournament.id === 'ACL2') {
    if (!hasR16) {
      const g = (ltr: string) => computeAfcGroupStandings(tournament, `ACL2-${ltr}`);
      const A = g('A'), B = g('B'), C = g('C'), D = g('D');
      const E = g('E'), F = g('F'), G = g('G'), H = g('H');
      if ([A, B, C, D, E, F, G, H].every((t) => t.length >= 2)) {
        const pairs: [string, string, string, string][] = [
          ['w1', '16 Besar Barat 1', B[1].clubId, A[0].clubId],
          ['w2', '16 Besar Barat 2', A[1].clubId, B[0].clubId],
          ['w3', '16 Besar Barat 3', D[1].clubId, C[0].clubId],
          ['w4', '16 Besar Barat 4', C[1].clubId, D[0].clubId],
          ['e1', '16 Besar Timur 1', F[1].clubId, E[0].clubId],
          ['e2', '16 Besar Timur 2', E[1].clubId, F[0].clubId],
          ['e3', '16 Besar Timur 3', H[1].clubId, G[0].clubId],
          ['e4', '16 Besar Timur 4', G[1].clubId, H[0].clubId],
        ];
        for (const [key, label, leg1H, leg2H] of pairs) {
          qualifiedKnockoutClubIds.push(leg1H, leg2H);
          newMatches.push(...createTwoLegTie('ACL2', 'R16', key, label, leg1H, leg2H, 18, 20));
        }
      }
    } else if (!hasQF) {
      const w = getTwoLegWinners(tournament.matches, 'R16');
      if (w.length === 8) {
        newMatches.push(
          ...createTwoLegTie('ACL2', 'QF', 'w1', 'Perempat Final Barat 1', w[0], w[2], 23, 25),
          ...createTwoLegTie('ACL2', 'QF', 'w2', 'Perempat Final Barat 2', w[1], w[3], 23, 25),
          ...createTwoLegTie('ACL2', 'QF', 'e1', 'Perempat Final Timur 1', w[4], w[6], 23, 25),
          ...createTwoLegTie('ACL2', 'QF', 'e2', 'Perempat Final Timur 2', w[5], w[7], 23, 25)
        );
      }
    } else if (!hasSF) {
      const w = getTwoLegWinners(tournament.matches, 'QF');
      if (w.length === 4) {
        newMatches.push(
          ...createTwoLegTie('ACL2', 'SF', 'west', 'Semifinal Wilayah Barat', w[0], w[1], 27, 29),
          ...createTwoLegTie('ACL2', 'SF', 'east', 'Semifinal Wilayah Timur', w[2], w[3], 27, 29)
        );
      }
    } else if (!hasFinal) {
      const w = getTwoLegWinners(tournament.matches, 'SF');
      if (w.length === 2) {
        newMatches.push({
          id: 'acl2-final',
          competitionId: 'ACL2',
          stage: 'FINAL',
          neutralVenue: false,
          roundName: 'Final ACL2 (1 Leg)',
          matchdayTrigger: 31,
          homeClubId: w[0],
          awayClubId: w[1],
          played: false,
        });
      }
    }
  }

  // ==================== 3. ACGL (18 teams) ====================
  if (tournament.id === 'ACGL') {
    if (!hasQF) {
      const A = computeAfcGroupStandings(tournament, 'ACGL-A');
      const B = computeAfcGroupStandings(tournament, 'ACGL-B');
      const C = computeAfcGroupStandings(tournament, 'ACGL-C');
      const D = computeAfcGroupStandings(tournament, 'ACGL-D');
      const E = computeAfcGroupStandings(tournament, 'ACGL-E');

      if ([A, B, C, D, E].every((t) => t.length >= 2)) {
        // West: 3 group winners + 1 best runner-up across A, B, C
        const bestRunnerUp = [A[1], B[1], C[1]].sort(
          (x, y) =>
            y.points - x.points ||
            y.goalDifference - x.goalDifference ||
            y.goalsFor - x.goalsFor
        )[0];

        const pairs: [string, string, string, string][] = [
          ['w1', 'Perempat Final Barat 1', bestRunnerUp.clubId, A[0].clubId],
          ['w2', 'Perempat Final Barat 2', C[0].clubId, B[0].clubId],
          ['e1', 'Perempat Final Timur 1', E[1].clubId, D[0].clubId],
          ['e2', 'Perempat Final Timur 2', D[1].clubId, E[0].clubId],
        ];
        for (const [key, label, leg1H, leg2H] of pairs) {
          qualifiedKnockoutClubIds.push(leg1H, leg2H);
          newMatches.push(...createTwoLegTie('ACGL', 'QF', key, label, leg1H, leg2H, 20, 22));
        }
      }
    } else if (!hasSF) {
      const w = getTwoLegWinners(tournament.matches, 'QF');
      if (w.length === 4) {
        newMatches.push(
          ...createTwoLegTie('ACGL', 'SF', 'west', 'Semifinal Wilayah Barat', w[0], w[1], 26, 28),
          ...createTwoLegTie('ACGL', 'SF', 'east', 'Semifinal Wilayah Timur', w[2], w[3], 26, 28)
        );
      }
    } else if (!hasFinal) {
      const w = getTwoLegWinners(tournament.matches, 'SF');
      if (w.length === 2) {
        newMatches.push({
          id: 'acgl-final',
          competitionId: 'ACGL',
          stage: 'FINAL',
          neutralVenue: false,
          roundName: 'Final ACGL (1 Leg)',
          matchdayTrigger: 31,
          homeClubId: w[0],
          awayClubId: w[1],
          played: false,
        });
      }
    }
  }

  if (newMatches.length > 0) {
    tournament.matches.push(...newMatches);
  }
  return { newMatches, qualifiedKnockoutClubIds };
}

/**
 * Helper to find which AFC tournament (if any) a club is currently participating in.
 */
export function findClubAfcTournament(
  tournaments: AfcTournament[],
  clubId: string
): AfcTournament | undefined {
  return tournaments.find((t) => t.groups.some((g) => g.clubIds.includes(clubId)));
}

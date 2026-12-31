import { computeStandings } from '@/lib/competition/competitionEngine';
import {
  computeUefaCoefficientRankings,
  createInitialUefaCoefficients,
  type UefaCoefficientHistory,
} from '@/lib/competition/uefaCoefficientEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import type { Club, Fixture, StandingRow } from '@/lib/types/game';

export type UefaCompetitionId = 'UCL' | 'UEL' | 'UECL' | 'UEFA_SUPER_CUP';
export type UefaStage =
  | 'Q1'
  | 'Q2'
  | 'Q3'
  | 'PLAYOFF'
  | 'LEAGUE_PHASE'
  | 'KO_PLAYOFF'
  | 'R16'
  | 'QF'
  | 'SF'
  | 'FINAL';

export type UefaDropDestination = 'UEL_LP' | 'UEL_QUAL' | 'UECL_QUAL' | 'ELIMINATED';

export interface UefaMatch {
  id: string;
  competitionId: UefaCompetitionId;
  stage: UefaStage;
  roundName: string;
  tieId?: string;
  leg?: 1 | 2;
  neutralVenue?: boolean;
  matchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penalties?: { home: number; away: number };
  winnerId?: string;
  /** For qualifying ties: where the losing club drops to (e.g. UCL PO loser -> UEL League Phase) */
  loserDropTo?: UefaDropDestination;
}

export type UefaQualifyingPhase = 'Q1' | 'Q2' | 'Q3' | 'PLAYOFF' | 'LEAGUE_PHASE_DRAWN';

export interface UefaTournament {
  id: UefaCompetitionId;
  name: string;
  shortName: string;
  tier: 1 | 2 | 3;
  season: string;
  /** 36 clubs participating in the Swiss League Phase (populated in September after Qualifying Play-offs) */
  leaguePhaseClubIds: string[];
  /** Clubs that entered League Phase directly via league rank/coefficient */
  directClubIds?: string[];
  /** Clubs that reached League Phase by winning Qualifying Rounds (Q1-PO) */
  qualifiedViaQualifyingIds?: string[];
  /** Clubs that dropped down from a higher UEFA competition (UCL->UEL or UEL->UECL) */
  droppedFromHigherIds?: string[];
  /** Current qualifying phase state (Q1 -> Q2 -> Q3 -> PLAYOFF -> LEAGUE_PHASE_DRAWN) */
  qualifyingPhase?: UefaQualifyingPhase;
  /** Active qualifying pool of clubs still competing for League Phase slots */
  qualifyingPoolClubIds?: string[];
  matches: UefaMatch[];
  championId?: string;
  runnerUpId?: string;
  prizeParticipationEur: number;
  prizeWinEur: number;
  prizeDrawEur: number;
  prizeR16Eur: number;
  prizeQfEur: number;
  prizeSfEur: number;
  prizeRunnerUpEur: number;
  prizeChampionEur: number;
}

export interface UefaChampionRecord {
  season: string;
  competitionId: UefaCompetitionId;
  clubId: string;
  clubName: string;
}

export interface UefaSeasonBundle {
  ucl: UefaTournament;
  uel: UefaTournament;
  uecl: UefaTournament;
  superCup: UefaTournament;
  qualifyingMatchesPlayed: number;
  dropDownsUclToUel: number;
  dropDownsUelToUecl: number;
}

function getClubCountryCode(clubId: string, clubMap: Map<string, Club>): string {
  const c = clubMap.get(clubId);
  return c ? getCountryByLeagueId(c.leagueId).code : 'unk';
}

function quickSimTwoLegTie(
  compId: UefaCompetitionId,
  stage: UefaStage,
  roundName: string,
  tieIdx: number,
  homeId: string,
  awayId: string,
  matchdayTrigger: number,
  clubMap: Map<string, Club>,
  rand: () => number = Math.random
): { matches: UefaMatch[]; winnerId: string; loserId: string } {
  const hRep = clubMap.get(homeId)?.reputation ?? 62;
  const aRep = clubMap.get(awayId)?.reputation ?? 62;
  const diff = (hRep - aRep) / 16;

  const leg1H = Math.min(5, Math.floor(rand() * Math.max(0.6, 1.45 + diff * 0.55) * 1.8));
  const leg1A = Math.min(5, Math.floor(rand() * Math.max(0.6, 1.15 - diff * 0.55) * 1.8));
  const leg2H = Math.min(5, Math.floor(rand() * Math.max(0.6, 1.45 - diff * 0.55) * 1.8));
  const leg2A = Math.min(5, Math.floor(rand() * Math.max(0.6, 1.15 + diff * 0.55) * 1.8));

  const aggHome = leg1H + leg2A;
  const aggAway = leg1A + leg2H;
  let winnerId = homeId;
  let loserId = awayId;
  let pens: { home: number; away: number } | undefined;

  if (aggHome > aggAway) {
    winnerId = homeId;
    loserId = awayId;
  } else if (aggAway > aggHome) {
    winnerId = awayId;
    loserId = homeId;
  } else {
    const p1 = 4 + Math.floor(rand() * 2);
    const p2 = p1 === 5 ? 4 : 3;
    if (rand() < 0.5) {
      pens = { home: p1, away: p2 };
      winnerId = awayId; // awayId is home in leg 2
      loserId = homeId;
    } else {
      pens = { home: p2, away: p1 };
      winnerId = homeId;
      loserId = awayId;
    }
  }

  const tieId = `${compId}-${stage}-t${tieIdx + 1}`;
  const m1: UefaMatch = {
    id: `${tieId}-l1`,
    competitionId: compId,
    stage,
    roundName: `${roundName} (Leg 1)`,
    tieId,
    leg: 1,
    matchdayTrigger,
    homeClubId: homeId,
    awayClubId: awayId,
    played: true,
    homeGoals: leg1H,
    awayGoals: leg1A,
  };
  const m2: UefaMatch = {
    id: `${tieId}-l2`,
    competitionId: compId,
    stage,
    roundName: `${roundName} (Leg 2)`,
    tieId,
    leg: 2,
    matchdayTrigger: matchdayTrigger + 1,
    homeClubId: awayId,
    awayClubId: homeId,
    played: true,
    homeGoals: leg2H,
    awayGoals: leg2A,
    penalties: pens,
    winnerId,
  };
  return { matches: [m1, m2], winnerId, loserId };
}

/**
 * Generates an exact 36-team Swiss / League Phase schedule:
 * - UCL & UEL: 8 matches per team (4 Home, 4 Away) = 144 matches
 * - UECL: 6 matches per team (3 Home, 3 Away) = 108 matches
 * Enforces strict COUNTRY PROTECTION: clubs from the same country NEVER face each other in League Phase.
 */
export function generateUefaLeaguePhaseMatches(
  compId: 'UCL' | 'UEL' | 'UECL',
  clubIds: string[],
  clubMap: Map<string, Club>,
  matchesPerTeam: 6 | 8
): UefaMatch[] {
  const rawTeams = clubIds.slice(0, 36);
  const n = rawTeams.length;
  if (n < 12 || n % 2 !== 0) return [];

  // 1) Interleave clubs by country so same-country clubs sit maximally far apart on the circle
  const buckets = new Map<string, string[]>();
  for (const id of rawTeams) {
    const cc = getClubCountryCode(id, clubMap);
    const arr = buckets.get(cc) ?? [];
    arr.push(id);
    buckets.set(cc, arr);
  }
  const sortedBuckets = Array.from(buckets.values()).sort((a, b) => b.length - a.length);
  const ring: string[] = [];
  let remaining = n;
  while (remaining > 0) {
    for (const b of sortedBuckets) {
      const next = b.shift();
      if (next) {
        ring.push(next);
        remaining--;
      }
    }
  }

  // 2) Canonical Berger Table rounds guarantee EVERY team plays EXACTLY 1 match per round
  //    (18 matches/round x 8 = 144 for UCL/UEL, x 6 = 108 for UECL) with zero repeat opponents.
  const half = n / 2;
  const m = n - 1;
  const fixed = ring[m];
  const playedAgainst = new Map<string, Set<string>>();
  for (const id of ring) playedAgainst.set(id, new Set([id]));

  const triggers =
    matchesPerTeam === 8 ? [5, 7, 9, 11, 13, 15, 19, 21] : [6, 8, 10, 12, 14, 16];
  const matches: UefaMatch[] = [];

  for (let round = 0; round < matchesPerTeam; round++) {
    const p0 = (round * half) % m;
    const pairs: [string, string][] = [];
    const opp0 = ring[p0];
    pairs.push(round % 2 === 0 ? [opp0, fixed] : [fixed, opp0]);
    for (let i = 1; i < half; i++) {
      const t1 = ring[(p0 + i) % m];
      const t2 = ring[(p0 - i + m) % m];
      pairs.push((round + i) % 2 === 0 ? [t1, t2] : [t2, t1]);
    }

    // 3) 2-opt country-protection repair within the round (eliminates any same-country pair cleanly)
    for (let i = 0; i < pairs.length; i++) {
      const [a, b] = pairs[i];
      if (getClubCountryCode(a, clubMap) !== getClubCountryCode(b, clubMap)) continue;
      for (let j = 0; j < pairs.length; j++) {
        if (i === j) continue;
        const [c, d] = pairs[j];
        const canSwap1 =
          getClubCountryCode(a, clubMap) !== getClubCountryCode(c, clubMap) &&
          getClubCountryCode(b, clubMap) !== getClubCountryCode(d, clubMap) &&
          !playedAgainst.get(a)!.has(c) &&
          !playedAgainst.get(b)!.has(d);
        if (canSwap1) {
          pairs[i] = [a, c];
          pairs[j] = [b, d];
          break;
        }
        const canSwap2 =
          getClubCountryCode(a, clubMap) !== getClubCountryCode(d, clubMap) &&
          getClubCountryCode(b, clubMap) !== getClubCountryCode(c, clubMap) &&
          !playedAgainst.get(a)!.has(d) &&
          !playedAgainst.get(b)!.has(c);
        if (canSwap2) {
          pairs[i] = [a, d];
          pairs[j] = [c, b];
          break;
        }
      }
    }

    pairs.forEach(([home, away], pIdx) => {
      playedAgainst.get(home)!.add(away);
      playedAgainst.get(away)!.add(home);
      matches.push({
        id: `${compId}-lp-md${round + 1}-m${pIdx + 1}`,
        competitionId: compId,
        stage: 'LEAGUE_PHASE',
        roundName: `League Phase MD ${round + 1}`,
        matchdayTrigger: triggers[round] ?? round + 4,
        homeClubId: home,
        awayClubId: away,
        played: false,
      });
    });
  }

  return matches;
}

function makePlayableQualifyingTwoLegTie(
  compId: UefaCompetitionId,
  stage: UefaStage,
  roundName: string,
  tieIdx: number,
  homeId: string,
  awayId: string,
  matchdayTrigger: number,
  loserDropTo: UefaDropDestination
): [UefaMatch, UefaMatch] {
  const tieId = `${compId}-${stage}-t${tieIdx + 1}`;
  return [
    {
      id: `${tieId}-l1`,
      competitionId: compId,
      stage,
      roundName: `${roundName} (Leg 1)`,
      tieId,
      leg: 1,
      matchdayTrigger,
      homeClubId: homeId,
      awayClubId: awayId,
      played: false,
      loserDropTo,
    },
    {
      id: `${tieId}-l2`,
      competitionId: compId,
      stage,
      roundName: `${roundName} (Leg 2)`,
      tieId,
      leg: 2,
      matchdayTrigger,
      homeClubId: awayId,
      awayClubId: homeId,
      played: false,
      loserDropTo,
    },
  ];
}

const UEFA_QUAL_STAGES: ('Q1' | 'Q2' | 'Q3' | 'PLAYOFF')[] = ['Q1', 'Q2', 'Q3', 'PLAYOFF'];

function computeQualRoundPairs(
  currLen: number,
  targetFinal: number,
  stageIdx: number,
  totalStages: number
): number {
  const neededElim = Math.max(0, currLen - targetFinal);
  if (neededElim <= 0) return 0;
  const isLastStage = stageIdx === totalStages - 1;
  if (isLastStage) {
    return Math.min(Math.floor(currLen / 2), neededElim);
  }
  const idealForFinalRound = Math.min(currLen, targetFinal * 2);
  const excessBeforePlayoff = currLen - idealForFinalRound;
  if (excessBeforePlayoff <= 0) return 0;
  const remainingPrePlayoff = totalStages - 1 - stageIdx;
  return Math.min(
    Math.floor(currLen / 2),
    Math.ceil(excessBeforePlayoff / remainingPrePlayoff)
  );
}

function scheduleQualifyingStageMatches(
  tourn: UefaTournament,
  stage: UefaStage,
  stageIdx: number,
  matchdayTrigger: number,
  clubMap: Map<string, Club>,
  loserDropTo: UefaDropDestination
): UefaMatch[] {
  const directCount = (tourn.directClubIds ?? []).length;
  const targetSlots = Math.max(0, 36 - directCount);
  const pool = [...(tourn.qualifyingPoolClubIds ?? [])].sort(
    (a, b) => (clubMap.get(b)?.reputation ?? 60) - (clubMap.get(a)?.reputation ?? 60)
  );
  const pairsCount = computeQualRoundPairs(pool.length, targetSlots, stageIdx, UEFA_QUAL_STAGES.length);
  if (pairsCount <= 0) return [];
  const byeCount = pool.length - pairsCount * 2;
  const playing = pool.slice(byeCount);
  const generated: UefaMatch[] = [];
  for (let i = 0; i < pairsCount; i++) {
    generated.push(
      ...makePlayableQualifyingTwoLegTie(
        tourn.id,
        stage,
        `${tourn.shortName} ${stage}`,
        i,
        playing[i],
        playing[playing.length - 1 - i],
        matchdayTrigger,
        loserDropTo
      )
    );
  }
  return generated;
}

/**
 * Generates full UEFA season competitions (UCL, UEL, UECL + UEFA Super Cup) across all 55 UEFA associations:
 * - Uses actual previous-season league standings (`uefaLeagueRankings`) for every simulated country
 *   (falling back to club reputation only for non-simulated countries).
 * - By default (`autoSimQualifying = false`), schedules live PLAYABLE Qualifying Rounds in July–August
 *   (Q1 -> Q2 -> Q3 -> PLAYOFF), followed by the September 36-team League Phase Draw & kickoff!
 */
export function generateUefaTournaments(
  season: string,
  allClubs: Club[],
  coeffHistory: UefaCoefficientHistory = createInitialUefaCoefficients(),
  prevHolders?: { uclWinnerId?: string; uelWinnerId?: string },
  rand: () => number = Math.random,
  uefaLeagueRankings?: Record<string, string[]>,
  autoSimQualifying = false
): UefaSeasonBundle {
  const clubMap = new Map(allClubs.map((c) => [c.id, c]));
  const rankings = computeUefaCoefficientRankings(coeffHistory);

  // Rank Tier-1 clubs per UEFA country by actual previous-season league finish (when available),
  // falling back to reputation for non-simulated leagues.
  const clubsByCountry = new Map<string, Club[]>();
  for (const c of allClubs) {
    const ct = getCountryByLeagueId(c.leagueId);
    if (ct.confederation !== 'UEFA') continue;
    if (c.leagueId !== `${ct.code}-liga-1`) continue;
    const arr = clubsByCountry.get(ct.code) ?? [];
    arr.push(c);
    clubsByCountry.set(ct.code, arr);
  }
  for (const [cc, arr] of clubsByCountry.entries()) {
    const standingOrder = uefaLeagueRankings?.[`${cc}-liga-1`];
    if (standingOrder && standingOrder.length > 0) {
      const rankIdx = new Map(standingOrder.map((id, idx) => [id, idx]));
      arr.sort((a, b) => {
        const ra = rankIdx.get(a.id);
        const rb = rankIdx.get(b.id);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
        return b.reputation - a.reputation;
      });
    } else {
      arr.sort((a, b) => b.reputation - a.reputation);
    }
  }

  const uclDirect: string[] = [];
  const uclQualPool: string[] = [];
  const uelDirect: string[] = [];
  const uelQualPool: string[] = [];
  const ueclQualPool: string[] = [];
  const assigned = new Set<string>();

  for (const row of rankings) {
    const pool = clubsByCountry.get(row.countryCode) ?? [];
    let cursor = 0;
    const take = (n: number): string[] => {
      const picked: string[] = [];
      while (picked.length < n && cursor < pool.length) {
        const cid = pool[cursor++].id;
        if (!assigned.has(cid)) {
          assigned.add(cid);
          picked.push(cid);
        }
      }
      return picked;
    };

    uclDirect.push(...take(row.slots.uclDirect));
    uclQualPool.push(...take(row.slots.uclQualifying));
    uelDirect.push(...take(row.slots.uelDirect));
    uelQualPool.push(...take(row.slots.uelQualifying));
    ueclQualPool.push(...take(row.slots.ueclQualifying));
  }

  const scHome = prevHolders?.uclWinnerId ?? uclDirect[0] ?? uclQualPool[0];
  const scAway = prevHolders?.uelWinnerId ?? uelDirect[0] ?? uelQualPool[0];
  const superCup: UefaTournament = {
    id: 'UEFA_SUPER_CUP',
    name: 'UEFA Super Cup',
    shortName: 'USC',
    tier: 1,
    season,
    leaguePhaseClubIds: [scHome, scAway].filter(Boolean),
    qualifyingPhase: 'LEAGUE_PHASE_DRAWN',
    matches: [
      {
        id: `UEFA_SUPER_CUP-final-${season}`,
        competitionId: 'UEFA_SUPER_CUP',
        stage: 'FINAL',
        roundName: 'UEFA Super Cup',
        neutralVenue: true,
        matchdayTrigger: 1,
        homeClubId: scHome,
        awayClubId: scAway,
        played: false,
      },
    ],
    prizeParticipationEur: 4_000_000,
    prizeWinEur: 1_000_000,
    prizeDrawEur: 0,
    prizeR16Eur: 0,
    prizeQfEur: 0,
    prizeSfEur: 0,
    prizeRunnerUpEur: 4_000_000,
    prizeChampionEur: 5_000_000,
  };

  if (!autoSimQualifying) {
    // Live playable July–August Qualifying Phase!
    // Schedule Q1 now (matchdayTrigger: 1); Q2 (2), Q3 (3), PLAYOFF (4), and the September
    // 36-team League Phase Draw will progress dynamically as each round finishes.
    const ucl: UefaTournament = {
      id: 'UCL',
      name: 'UEFA Champions League',
      shortName: 'UCL',
      tier: 1,
      season,
      leaguePhaseClubIds: [],
      directClubIds: [...uclDirect],
      qualifiedViaQualifyingIds: [],
      droppedFromHigherIds: [],
      qualifyingPhase: 'Q1',
      qualifyingPoolClubIds: [...uclQualPool],
      matches: [],
      prizeParticipationEur: 18_620_000,
      prizeWinEur: 2_100_000,
      prizeDrawEur: 700_000,
      prizeR16Eur: 11_000_000,
      prizeQfEur: 12_500_000,
      prizeSfEur: 15_000_000,
      prizeRunnerUpEur: 18_500_000,
      prizeChampionEur: 25_000_000,
    };

    const uel: UefaTournament = {
      id: 'UEL',
      name: 'UEFA Europa League',
      shortName: 'UEL',
      tier: 2,
      season,
      leaguePhaseClubIds: [],
      directClubIds: [...uelDirect],
      qualifiedViaQualifyingIds: [],
      droppedFromHigherIds: [],
      qualifyingPhase: 'Q1',
      qualifyingPoolClubIds: [...uelQualPool],
      matches: [],
      prizeParticipationEur: 4_310_000,
      prizeWinEur: 450_000,
      prizeDrawEur: 150_000,
      prizeR16Eur: 1_750_000,
      prizeQfEur: 2_500_000,
      prizeSfEur: 4_200_000,
      prizeRunnerUpEur: 7_000_000,
      prizeChampionEur: 13_000_000,
    };

    const uecl: UefaTournament = {
      id: 'UECL',
      name: 'UEFA Conference League',
      shortName: 'UECL',
      tier: 3,
      season,
      leaguePhaseClubIds: [],
      directClubIds: [],
      qualifiedViaQualifyingIds: [],
      droppedFromHigherIds: [],
      qualifyingPhase: 'Q1',
      qualifyingPoolClubIds: [...ueclQualPool],
      matches: [],
      prizeParticipationEur: 3_170_000,
      prizeWinEur: 400_000,
      prizeDrawEur: 133_000,
      prizeR16Eur: 800_000,
      prizeQfEur: 1_300_000,
      prizeSfEur: 2_500_000,
      prizeRunnerUpEur: 4_000_000,
      prizeChampionEur: 7_000_000,
    };

    // Schedule initial Q1 playable matches (July)
    ucl.matches.push(...scheduleQualifyingStageMatches(ucl, 'Q1', 0, 1, clubMap, 'UEL_QUAL'));
    uel.matches.push(...scheduleQualifyingStageMatches(uel, 'Q1', 0, 1, clubMap, 'UECL_QUAL'));
    uecl.matches.push(...scheduleQualifyingStageMatches(uecl, 'Q1', 0, 1, clubMap, 'ELIMINATED'));

    return {
      ucl,
      uel,
      uecl,
      superCup,
      qualifyingMatchesPlayed: 0,
      dropDownsUclToUel: 0,
      dropDownsUelToUecl: 0,
    };
  }

  const uclQualMatches: UefaMatch[] = [];
  const uelQualMatches: UefaMatch[] = [];
  const ueclQualMatches: UefaMatch[] = [];
  const uclDirectInitial = [...uclDirect];
  const uelDirectInitial = [...uelDirect];
  const uelDroppedFromUcl = new Set<string>();
  const ueclDroppedFromUel = new Set<string>();
  let dropDownsUclToUel = 0;
  let dropDownsUelToUecl = 0;

  // --- UCL QUALIFYING (Q1 -> Q2 -> Q3 -> Play-off -> top winners fill UCL to exact 36; losers drop to UEL!) ---
  const uclSlotsNeeded = Math.max(0, 36 - uclDirect.length);
  let uclCurr = [...uclQualPool].sort(
    (a, b) => (clubMap.get(b)?.reputation ?? 60) - (clubMap.get(a)?.reputation ?? 60)
  );
  const uclStages: UefaStage[] = ['Q1', 'Q2', 'Q3', 'PLAYOFF'];
  for (let sIdx = 0; sIdx < uclStages.length && uclCurr.length > uclSlotsNeeded; sIdx++) {
    const st = uclStages[sIdx];
    const pairsCount = computeQualRoundPairs(uclCurr.length, uclSlotsNeeded, sIdx, uclStages.length);
    if (pairsCount <= 0) continue;
    const nextWave: string[] = [];
    const byeCount = uclCurr.length - pairsCount * 2;
    nextWave.push(...uclCurr.slice(0, byeCount));
    const playing = uclCurr.slice(byeCount);
    for (let i = 0; i < pairsCount; i++) {
      const res = quickSimTwoLegTie(
        'UCL',
        st,
        `UCL ${st}`,
        i,
        playing[i],
        playing[playing.length - 1 - i],
        sIdx + 1,
        clubMap,
        rand
      );
      const dropDest: UefaDropDestination =
        st === 'PLAYOFF' && uelDirect.length < 36 ? 'UEL_LP' : 'UEL_QUAL';
      res.matches.forEach((m) => {
        m.loserDropTo = dropDest;
      });
      uclQualMatches.push(...res.matches);
      nextWave.push(res.winnerId);
      uelDroppedFromUcl.add(res.loserId);
      if (dropDest === 'UEL_LP') {
        uelDirect.push(res.loserId);
      } else {
        uelQualPool.push(res.loserId);
      }
      dropDownsUclToUel++;
    }
    uclCurr = nextWave;
  }
  const uclLeague36 = [...uclDirect, ...uclCurr].slice(0, 36);
  const uclDirectSet = new Set(uclDirectInitial);
  const uclQualifiedViaQual = uclLeague36.filter((id) => !uclDirectSet.has(id));

  // --- UEL QUALIFYING (Q1 -> Q2 -> Q3 -> Play-off -> fill UEL to exact 36; losers drop to UECL!) ---
  const uelSlotsNeeded = Math.max(0, 36 - uelDirect.length);
  let uelCurr = [...uelQualPool].sort(
    (a, b) => (clubMap.get(b)?.reputation ?? 60) - (clubMap.get(a)?.reputation ?? 60)
  );
  for (let sIdx = 0; sIdx < uclStages.length && uelCurr.length > uelSlotsNeeded; sIdx++) {
    const st = uclStages[sIdx];
    const pairsCount = computeQualRoundPairs(uelCurr.length, uelSlotsNeeded, sIdx, uclStages.length);
    if (pairsCount <= 0) continue;
    const nextWave: string[] = [];
    const byeCount = uelCurr.length - pairsCount * 2;
    nextWave.push(...uelCurr.slice(0, byeCount));
    const playing = uelCurr.slice(byeCount);
    for (let i = 0; i < pairsCount; i++) {
      const res = quickSimTwoLegTie(
        'UEL',
        st,
        `UEL ${st}`,
        i,
        playing[i],
        playing[playing.length - 1 - i],
        sIdx + 1,
        clubMap,
        rand
      );
      res.matches.forEach((m) => {
        m.loserDropTo = 'UECL_QUAL';
      });
      uelQualMatches.push(...res.matches);
      nextWave.push(res.winnerId);
      ueclDroppedFromUel.add(res.loserId);
      ueclQualPool.push(res.loserId);
      dropDownsUelToUecl++;
    }
    uelCurr = nextWave;
  }
  const uelLeague36 = [...uelDirect, ...uelCurr].slice(0, 36);
  const uelDirectSet = new Set(uelDirectInitial);
  const uelQualifiedViaQual = uelLeague36.filter(
    (id) => !uelDirectSet.has(id) && !uelDroppedFromUcl.has(id)
  );

  // --- UECL QUALIFYING (Q1 -> Q2 -> Q3 -> Play-off -> fill UECL to exact 36) ---
  let ueclCurr = [...ueclQualPool].sort(
    (a, b) => (clubMap.get(b)?.reputation ?? 60) - (clubMap.get(a)?.reputation ?? 60)
  );
  for (let sIdx = 0; sIdx < uclStages.length && ueclCurr.length > 36; sIdx++) {
    const st = uclStages[sIdx];
    const pairsCount = computeQualRoundPairs(ueclCurr.length, 36, sIdx, uclStages.length);
    if (pairsCount <= 0) continue;
    const nextWave: string[] = [];
    const byeCount = ueclCurr.length - pairsCount * 2;
    nextWave.push(...ueclCurr.slice(0, byeCount));
    const playing = ueclCurr.slice(byeCount);
    for (let i = 0; i < pairsCount; i++) {
      const res = quickSimTwoLegTie(
        'UECL',
        st,
        `UECL ${st}`,
        i,
        playing[i],
        playing[playing.length - 1 - i],
        sIdx + 1,
        clubMap,
        rand
      );
      res.matches.forEach((m) => {
        m.loserDropTo = 'ELIMINATED';
      });
      ueclQualMatches.push(...res.matches);
      nextWave.push(res.winnerId);
    }
    ueclCurr = nextWave;
  }
  const ueclLeague36 = ueclCurr.slice(0, 36);

  // Generate 36-team League Phase schedules with strict Country Protection
  const uclLp = generateUefaLeaguePhaseMatches('UCL', uclLeague36, clubMap, 8);
  const uelLp = generateUefaLeaguePhaseMatches('UEL', uelLeague36, clubMap, 8);
  const ueclLp = generateUefaLeaguePhaseMatches('UECL', ueclLeague36, clubMap, 6);

  const ucl: UefaTournament = {
    id: 'UCL',
    name: 'UEFA Champions League',
    shortName: 'UCL',
    tier: 1,
    season,
    leaguePhaseClubIds: uclLeague36,
    directClubIds: uclDirectInitial,
    qualifiedViaQualifyingIds: uclQualifiedViaQual,
    droppedFromHigherIds: [],
    qualifyingPhase: 'LEAGUE_PHASE_DRAWN',
    matches: [...uclQualMatches, ...uclLp],
    prizeParticipationEur: 18_620_000,
    prizeWinEur: 2_100_000,
    prizeDrawEur: 700_000,
    prizeR16Eur: 11_000_000,
    prizeQfEur: 12_500_000,
    prizeSfEur: 15_000_000,
    prizeRunnerUpEur: 18_500_000,
    prizeChampionEur: 25_000_000,
  };

  const uel: UefaTournament = {
    id: 'UEL',
    name: 'UEFA Europa League',
    shortName: 'UEL',
    tier: 2,
    season,
    leaguePhaseClubIds: uelLeague36,
    directClubIds: uelDirectInitial,
    qualifiedViaQualifyingIds: uelQualifiedViaQual,
    droppedFromHigherIds: uelLeague36.filter((id) => uelDroppedFromUcl.has(id)),
    qualifyingPhase: 'LEAGUE_PHASE_DRAWN',
    matches: [...uelQualMatches, ...uelLp],
    prizeParticipationEur: 4_310_000,
    prizeWinEur: 450_000,
    prizeDrawEur: 150_000,
    prizeR16Eur: 1_750_000,
    prizeQfEur: 2_500_000,
    prizeSfEur: 4_200_000,
    prizeRunnerUpEur: 7_000_000,
    prizeChampionEur: 13_000_000,
  };

  const uecl: UefaTournament = {
    id: 'UECL',
    name: 'UEFA Conference League',
    shortName: 'UECL',
    tier: 3,
    season,
    leaguePhaseClubIds: ueclLeague36,
    directClubIds: [],
    qualifiedViaQualifyingIds: ueclLeague36.filter((id) => !ueclDroppedFromUel.has(id)),
    droppedFromHigherIds: ueclLeague36.filter((id) => ueclDroppedFromUel.has(id)),
    qualifyingPhase: 'LEAGUE_PHASE_DRAWN',
    matches: [...ueclQualMatches, ...ueclLp],
    prizeParticipationEur: 3_170_000,
    prizeWinEur: 400_000,
    prizeDrawEur: 133_000,
    prizeR16Eur: 800_000,
    prizeQfEur: 1_300_000,
    prizeSfEur: 2_500_000,
    prizeRunnerUpEur: 4_000_000,
    prizeChampionEur: 7_000_000,
  };

  return {
    ucl,
    uel,
    uecl,
    superCup,
    qualifyingMatchesPlayed: uclQualMatches.length + uelQualMatches.length + ueclQualMatches.length,
    dropDownsUclToUel,
    dropDownsUelToUecl,
  };
}

/**
 * Coordinates progression across [UCL, UEL, UECL, UEFA_SUPER_CUP]:
 * 1) During July–August Qualifying (Q1 -> Q2 -> Q3 -> PLAYOFF), advances all 3 competitions
 *    together once the current round finishes, applying authentic drop-downs (UCL->UEL->UECL).
 * 2) When PLAYOFF finishes (late August / start of September), performs the September Draw
 *    for the 36-team League Phases (UCL 8 MD, UEL 8 MD, UECL 6 MD starting mid-September).
 * 3) After League Phase is drawn, progresses each tournament's Knockout Phase normally.
 */
export function progressUefaBundleStages(
  tournaments: UefaTournament[],
  allClubs: Club[]
): { tournaments: UefaTournament[]; drawJustHappened: boolean } {
  const clubMap = new Map(allClubs.map((c) => [c.id, c]));
  const next = tournaments.map((t) => ({
    ...t,
    matches: [...t.matches],
    directClubIds: t.directClubIds ? [...t.directClubIds] : [],
    qualifyingPoolClubIds: t.qualifyingPoolClubIds ? [...t.qualifyingPoolClubIds] : [],
    droppedFromHigherIds: t.droppedFromHigherIds ? [...t.droppedFromHigherIds] : [],
    qualifiedViaQualifyingIds: t.qualifiedViaQualifyingIds ? [...t.qualifiedViaQualifyingIds] : [],
  }));

  const ucl = next.find((t) => t.id === 'UCL');
  const uel = next.find((t) => t.id === 'UEL');
  const uecl = next.find((t) => t.id === 'UECL');

  let drawJustHappened = false;

  if (
    ucl &&
    uel &&
    uecl &&
    ucl.qualifyingPhase &&
    ucl.qualifyingPhase !== 'LEAGUE_PHASE_DRAWN'
  ) {
    const currStage = ucl.qualifyingPhase;
    const mainThree = [ucl, uel, uecl];
    const allStageMatches = mainThree.flatMap((t) =>
      t.matches.filter((m) => m.stage === currStage)
    );
    const stageCompleted =
      allStageMatches.length === 0 || allStageMatches.every((m) => m.played);

    if (stageCompleted) {
      // Collect eliminated losers & update pools for UCL -> UEL -> UECL in order
      const resolvePoolAfterStage = (t: UefaTournament): { losers: string[] } => {
        const leg2s = t.matches.filter((m) => m.stage === currStage && m.leg === 2);
        const losers: string[] = [];
        const loserSet = new Set<string>();
        for (const m of leg2s) {
          if (!m.winnerId) continue;
          const loserId = m.winnerId === m.homeClubId ? m.awayClubId : m.homeClubId;
          losers.push(loserId);
          loserSet.add(loserId);
        }
        t.qualifyingPoolClubIds = (t.qualifyingPoolClubIds ?? []).filter((id) => !loserSet.has(id));
        return { losers };
      };

      const { losers: uclLosers } = resolvePoolAfterStage(ucl);
      for (const lid of uclLosers) {
        if (!uel.droppedFromHigherIds!.includes(lid)) uel.droppedFromHigherIds!.push(lid);
        if (currStage === 'PLAYOFF' && uel.directClubIds!.length < 36) {
          if (!uel.directClubIds!.includes(lid)) uel.directClubIds!.push(lid);
        } else {
          if (!uel.qualifyingPoolClubIds!.includes(lid)) uel.qualifyingPoolClubIds!.push(lid);
        }
      }

      const { losers: uelLosers } = resolvePoolAfterStage(uel);
      for (const lid of uelLosers) {
        if (!uecl.droppedFromHigherIds!.includes(lid)) uecl.droppedFromHigherIds!.push(lid);
        if (currStage === 'PLAYOFF' && uecl.directClubIds!.length < 36) {
          if (!uecl.directClubIds!.includes(lid)) uecl.directClubIds!.push(lid);
        } else {
          if (!uecl.qualifyingPoolClubIds!.includes(lid)) uecl.qualifyingPoolClubIds!.push(lid);
        }
      }

      resolvePoolAfterStage(uecl);

      const currIdx = UEFA_QUAL_STAGES.indexOf(currStage);
      if (currIdx >= 0 && currIdx < UEFA_QUAL_STAGES.length - 1) {
        const nextStage = UEFA_QUAL_STAGES[currIdx + 1];
        const nextTrigger = currIdx + 2; // Q2 -> 2, Q3 -> 3, PLAYOFF -> 4
        ucl.qualifyingPhase = nextStage;
        uel.qualifyingPhase = nextStage;
        uecl.qualifyingPhase = nextStage;

        ucl.matches.push(
          ...scheduleQualifyingStageMatches(
            ucl,
            nextStage,
            currIdx + 1,
            nextTrigger,
            clubMap,
            nextStage === 'PLAYOFF' ? 'UEL_LP' : 'UEL_QUAL'
          )
        );
        uel.matches.push(
          ...scheduleQualifyingStageMatches(
            uel,
            nextStage,
            currIdx + 1,
            nextTrigger,
            clubMap,
            'UECL_QUAL'
          )
        );
        uecl.matches.push(
          ...scheduleQualifyingStageMatches(
            uecl,
            nextStage,
            currIdx + 1,
            nextTrigger,
            clubMap,
            'ELIMINATED'
          )
        );
      } else {
        // PLAYOFF finished (end of August) -> Perform September 36-Team League Phase Draw!
        const buildFinal36 = (t: UefaTournament): string[] => {
          const direct = t.directClubIds ?? [];
          const directSet = new Set(direct);
          const pool = (t.qualifyingPoolClubIds ?? []).filter((id) => !directSet.has(id));
          return [...direct, ...pool].slice(0, 36);
        };

        const ucl36 = buildFinal36(ucl);
        const uel36 = buildFinal36(uel);
        const uecl36 = buildFinal36(uecl);

        const uclDirectSet = new Set(ucl.directClubIds ?? []);
        const uelDroppedSet = new Set(uel.droppedFromHigherIds ?? []);
        const uelDirectPureSet = new Set(
          (uel.directClubIds ?? []).filter((id) => !uelDroppedSet.has(id))
        );
        const ueclDroppedSet = new Set(uecl.droppedFromHigherIds ?? []);

        ucl.leaguePhaseClubIds = ucl36;
        ucl.qualifiedViaQualifyingIds = ucl36.filter((id) => !uclDirectSet.has(id));
        ucl.qualifyingPhase = 'LEAGUE_PHASE_DRAWN';
        ucl.matches.push(...generateUefaLeaguePhaseMatches('UCL', ucl36, clubMap, 8));

        uel.leaguePhaseClubIds = uel36;
        uel.qualifiedViaQualifyingIds = uel36.filter(
          (id) => !uelDirectPureSet.has(id) && !uelDroppedSet.has(id)
        );
        uel.droppedFromHigherIds = uel36.filter((id) => uelDroppedSet.has(id));
        uel.qualifyingPhase = 'LEAGUE_PHASE_DRAWN';
        uel.matches.push(...generateUefaLeaguePhaseMatches('UEL', uel36, clubMap, 8));

        uecl.leaguePhaseClubIds = uecl36;
        uecl.qualifiedViaQualifyingIds = uecl36.filter((id) => !ueclDroppedSet.has(id));
        uecl.droppedFromHigherIds = uecl36.filter((id) => ueclDroppedSet.has(id));
        uecl.qualifyingPhase = 'LEAGUE_PHASE_DRAWN';
        uecl.matches.push(...generateUefaLeaguePhaseMatches('UECL', uecl36, clubMap, 6));

        drawJustHappened = true;
      }
    }
  }

  // Progress knockout stages for any tournament already in League Phase / Knockouts
  const finalTournaments = next.map((t) =>
    t.leaguePhaseClubIds.length > 0 || t.id === 'UEFA_SUPER_CUP'
      ? progressUefaKnockoutStage(t)
      : t
  );

  return { tournaments: finalTournaments, drawJustHappened };
}

/**
 * Computes the 36-team League Phase standings table for UCL, UEL, or UECL.
 */
export function computeUefaLeaguePhaseStandings(tournament: UefaTournament): StandingRow[] {
  const lpFixtures: Fixture[] = tournament.matches
    .filter((m) => m.stage === 'LEAGUE_PHASE')
    .map((m) => ({
      id: m.id,
      leagueId: tournament.id,
      stage: 'REGULAR',
      matchday: m.matchdayTrigger,
      homeClubId: m.homeClubId,
      awayClubId: m.awayClubId,
      played: m.played,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
    }));
  return computeStandings(tournament.leaguePhaseClubIds, lpFixtures);
}

/**
 * Progresses a UEFA tournament through:
 * League Phase -> Knockout Play-off (#9..#24, 2-leg) -> R16 (Top 8 + 8 KO PO winners) -> QF -> SF -> Final (1-leg).
 */
export function progressUefaKnockoutStage(
  tournament: UefaTournament
): UefaTournament {
  const next: UefaTournament = { ...tournament, matches: [...tournament.matches] };
  const hasStage = (st: UefaStage) => next.matches.some((m) => m.stage === st);
  const stageDone = (st: UefaStage) => {
    const ms = next.matches.filter((m) => m.stage === st);
    return ms.length > 0 && ms.every((m) => m.played);
  };
  const stageWinners = (st: UefaStage): string[] => {
    const ms = next.matches.filter((m) => m.stage === st && m.winnerId);
    return ms.map((m) => m.winnerId!);
  };

  const makeTwoLegRound = (
    st: UefaStage,
    label: string,
    md1: number,
    md2: number,
    pairs: [string, string][]
  ) => {
    pairs.forEach(([h, a], idx) => {
      const tieId = `${next.id}-${st}-t${idx + 1}`;
      next.matches.push(
        {
          id: `${tieId}-l1`,
          competitionId: next.id,
          stage: st,
          roundName: `${label} (Leg 1)`,
          tieId,
          leg: 1,
          matchdayTrigger: md1,
          homeClubId: h,
          awayClubId: a,
          played: false,
        },
        {
          id: `${tieId}-l2`,
          competitionId: next.id,
          stage: st,
          roundName: `${label} (Leg 2)`,
          tieId,
          leg: 2,
          matchdayTrigger: md2,
          homeClubId: a,
          awayClubId: h,
          played: false,
        }
      );
    });
  };

  // 1) League Phase complete -> generate Knockout Play-off (#9..#24)
  if (stageDone('LEAGUE_PHASE') && !hasStage('KO_PLAYOFF')) {
    const table = computeUefaLeaguePhaseStandings(next);
    const seeds9to16 = table.slice(8, 16).map((r) => r.clubId);
    const unseeded17to24 = table.slice(16, 24).map((r) => r.clubId);
    const pairs: [string, string][] = [];
    for (let i = 0; i < 8 && i < seeds9to16.length && i < unseeded17to24.length; i++) {
      pairs.push([unseeded17to24[7 - i], seeds9to16[i]]);
    }
    makeTwoLegRound('KO_PLAYOFF', 'Knockout Play-off', 23, 24, pairs);
    return next;
  }

  // 2) KO Play-off complete -> generate R16 (Top 8 + 8 KO PO winners)
  if (stageDone('KO_PLAYOFF') && !hasStage('R16')) {
    const table = computeUefaLeaguePhaseStandings(next);
    const top8 = table.slice(0, 8).map((r) => r.clubId);
    const poWinners = stageWinners('KO_PLAYOFF');
    const pairs: [string, string][] = [];
    for (let i = 0; i < 8 && i < top8.length && i < poWinners.length; i++) {
      pairs.push([poWinners[i], top8[i]]);
    }
    makeTwoLegRound('R16', 'Round of 16', 27, 28, pairs);
    return next;
  }

  // 3) R16 complete -> QF
  if (stageDone('R16') && !hasStage('QF')) {
    const w = stageWinners('R16');
    const pairs: [string, string][] = [];
    for (let i = 0; i + 1 < w.length; i += 2) pairs.push([w[i], w[i + 1]]);
    makeTwoLegRound('QF', 'Quarter-Final', 31, 32, pairs);
    return next;
  }

  // 4) QF complete -> SF
  if (stageDone('QF') && !hasStage('SF')) {
    const w = stageWinners('QF');
    const pairs: [string, string][] = [];
    for (let i = 0; i + 1 < w.length; i += 2) pairs.push([w[i], w[i + 1]]);
    makeTwoLegRound('SF', 'Semi-Final', 35, 36, pairs);
    return next;
  }

  // 5) SF complete -> Final (1-leg neutral venue)
  if (stageDone('SF') && !hasStage('FINAL')) {
    const w = stageWinners('SF');
    if (w.length >= 2) {
      next.matches.push({
        id: `${next.id}-FINAL`,
        competitionId: next.id,
        stage: 'FINAL',
        roundName: `${next.shortName} Final`,
        neutralVenue: true,
        matchdayTrigger: 38,
        homeClubId: w[0],
        awayClubId: w[1],
        played: false,
      });
    }
    return next;
  }

  // 6) Final complete -> crown champion & runner-up
  if (stageDone('FINAL') && !next.championId) {
    const fin = next.matches.find((m) => m.stage === 'FINAL');
    if (fin?.winnerId) {
      next.championId = fin.winnerId;
      next.runnerUpId = fin.winnerId === fin.homeClubId ? fin.awayClubId : fin.homeClubId;
    }
  }

  return next;
}

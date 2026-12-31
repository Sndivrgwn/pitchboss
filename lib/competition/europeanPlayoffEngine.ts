import {
  computeStandings,
  getFixtureWinnerAndLoser,
  type CountrySeasonResolution,
  type DivisionSeasonSummary,
} from '@/lib/competition/competitionEngine';
import {
  getCountryTiers,
  type CountryConfig,
  type LeagueTierConfig,
} from '@/lib/constants/countries';
import type { Club, Fixture, League, StandingRow } from '@/lib/types/game';

export interface PlayoffTieResult {
  roundName: string;
  homeClubId: string;
  awayClubId: string;
  twoLegs: boolean;
  homeGoals: number;
  awayGoals: number;
  penalties?: { home: number; away: number };
  winnerId: string;
  loserId: string;
}

export interface PlayoffBracketSummary {
  format: string;
  winnerId: string;
  ties: PlayoffTieResult[];
  periodWinners?: string[];
}

export type TieSimulator = (
  homeClubId: string,
  awayClubId: string,
  twoLegs: boolean,
  roundName: string
) => PlayoffTieResult;

/**
 * Default deterministic-capable strength-weighted tie simulator (used when simulating
 * background leagues or automated multi-tier playoff resolution).
 */
export function createWeightedTieSimulator(
  clubMap: Map<string, Club>,
  rand: () => number = Math.random
): TieSimulator {
  return (homeClubId, awayClubId, twoLegs, roundName) => {
    const homeRep = clubMap.get(homeClubId)?.reputation ?? 60;
    const awayRep = clubMap.get(awayClubId)?.reputation ?? 60;
    const legs = twoLegs ? 2 : 1;
    let hg = 0;
    let ag = 0;

    for (let leg = 0; leg < legs; leg++) {
      const homeAdv = twoLegs ? (leg === 0 ? 2 : -2) : 1.5;
      const diff = (homeRep - awayRep + homeAdv) / 18;
      const homeExp = Math.max(0.45, Math.min(2.8, 1.25 + diff * 0.55));
      const awayExp = Math.max(0.45, Math.min(2.8, 1.15 - diff * 0.55));
      hg += Math.min(5, Math.floor(rand() * (homeExp * 1.9)));
      ag += Math.min(5, Math.floor(rand() * (awayExp * 1.9)));
    }

    let penalties: { home: number; away: number } | undefined;
    let winnerId = homeClubId;
    let loserId = awayClubId;

    if (hg > ag) {
      winnerId = homeClubId;
      loserId = awayClubId;
    } else if (ag > hg) {
      winnerId = awayClubId;
      loserId = homeClubId;
    } else {
      const pHome = 3 + Math.floor(rand() * 3);
      const pAway = pHome === 5 ? 4 : pHome + (rand() < 0.5 ? 1 : -1);
      const finalHome = Math.max(2, pHome);
      const finalAway = finalHome === pAway ? pAway + 1 : Math.max(2, pAway);
      penalties = { home: finalHome, away: finalAway };
      if (finalHome > finalAway) {
        winnerId = homeClubId;
        loserId = awayClubId;
      } else {
        winnerId = awayClubId;
        loserId = homeClubId;
      }
    }

    return {
      roundName,
      homeClubId,
      awayClubId,
      twoLegs,
      homeGoals: hg,
      awayGoals: ag,
      penalties,
      winnerId,
      loserId,
    };
  };
}

/**
 * Filters out reserve / B-teams / Jong teams from promotion eligibility.
 * In Spain, Italy, Germany, and the Netherlands, reserve teams cannot be promoted
 * to the same (or higher) tier as their parent club (and in Netherlands/Italy/Germany
 * cannot play in Tier 1 at all).
 */
export function filterPromotionEligible(
  standings: StandingRow[],
  clubMap: Map<string, Club>,
  targetTierLeagueId?: string
): StandingRow[] {
  return standings.filter((row) => {
    const club = clubMap.get(row.clubId);
    if (!club) return false;
    if (!club.isReserveTeam) return true;
    // Reserve teams can never promote to Tier 1
    if (targetTierLeagueId?.endsWith('-liga-1')) return false;
    // Reserve teams cannot promote into the same league as their parent club
    if (club.parentClubId && targetTierLeagueId) {
      const parent = clubMap.get(club.parentClubId);
      if (parent && parent.leagueId === targetTierLeagueId) return false;
    }
    return false;
  });
}

/**
 * EFL Championship 6-Team Playoff (2026–27 Official Format):
 * - Auto promotion: #1 and #2.
 * - Semifinal Bye: #3 and #4.
 * - Eliminators (1-leg, higher seed home): #5 vs #8, #6 vs #7.
 * - Semifinals (2-leg, no away goals, ET+penalties on tie): #3 vs winner(6v7), #4 vs winner(5v8).
 * - Final (1-leg, Wembley neutral venue): determines 3rd promoted club.
 */
export function resolveEfl6ChampionshipPlayoff(
  eligiblePlayoffIds: string[],
  simTie: TieSimulator
): PlayoffBracketSummary {
  const s = eligiblePlayoffIds.slice(0, 6); // indices 0..5 = #3..#8
  if (s.length < 6) {
    return { format: 'EFL_6_CHAMPIONSHIP', winnerId: s[0] ?? '', ties: [] };
  }
  const elim1 = simTie(s[2], s[5], false, 'Championship Playoff Eliminator 1 (#5 vs #8)');
  const elim2 = simTie(s[3], s[4], false, 'Championship Playoff Eliminator 2 (#6 vs #7)');
  const sf1 = simTie(s[0], elim2.winnerId, true, 'Championship Playoff Semifinal 1');
  const sf2 = simTie(s[1], elim1.winnerId, true, 'Championship Playoff Semifinal 2');
  const final = simTie(sf1.winnerId, sf2.winnerId, false, 'Championship Playoff Final (Wembley)');
  return {
    format: 'EFL_6_CHAMPIONSHIP',
    winnerId: final.winnerId,
    ties: [elim1, elim2, sf1, sf2, final],
  };
}

/**
 * EFL 4-Team Playoff (League One, League Two, Segunda División):
 * - 2-leg Semifinals (#1 seed vs #4 seed, #2 seed vs #3 seed)
 * - 1-leg Final (Wembley)
 */
export function resolveEfl4Playoff(
  eligiblePlayoffIds: string[],
  simTie: TieSimulator
): PlayoffBracketSummary {
  const seeds = eligiblePlayoffIds.slice(0, 4);
  if (seeds.length < 4) {
    return { format: 'EFL_4', winnerId: seeds[0] ?? '', ties: [] };
  }
  const sf1 = simTie(seeds[0], seeds[3], true, 'Playoff Semifinal 1');
  const sf2 = simTie(seeds[1], seeds[2], true, 'Playoff Semifinal 2');
  const final = simTie(sf1.winnerId, sf2.winnerId, false, 'Playoff Final (Wembley)');
  return {
    format: 'EFL_4',
    winnerId: final.winnerId,
    ties: [sf1, sf2, final],
  };
}

/**
 * National League 6-Team Playoff (National League, NL North, NL South):
 * - Eliminators: #4 vs #7 (1-leg), #5 vs #6 (1-leg)
 * - Semifinals: #2 vs winner(5v6), #3 vs winner(4v7) (1-leg)
 * - Final: 1-leg
 */
export function resolveNationalLeague6Playoff(
  eligiblePlayoffIds: string[],
  simTie: TieSimulator
): PlayoffBracketSummary {
  const s = eligiblePlayoffIds.slice(0, 6); // indices 0..5 represent ranks #2..#7
  if (s.length < 6) {
    return { format: 'NL_6', winnerId: s[0] ?? '', ties: [] };
  }
  const elim1 = simTie(s[2], s[5], false, 'Playoff Eliminator 1 (#4 vs #7)');
  const elim2 = simTie(s[3], s[4], false, 'Playoff Eliminator 2 (#5 vs #6)');
  const sf1 = simTie(s[0], elim2.winnerId, false, 'Playoff Semifinal 1');
  const sf2 = simTie(s[1], elim1.winnerId, false, 'Playoff Semifinal 2');
  const final = simTie(sf1.winnerId, sf2.winnerId, false, 'National League Playoff Final');
  return {
    format: 'NL_6',
    winnerId: final.winnerId,
    ties: [elim1, elim2, sf1, sf2, final],
  };
}

/**
 * Serie B 6-Team Playoff (#3..#8):
 * - Real Serie B rule: if #3 is >= 15 points ahead of #4, #3 promotes directly (no playoff).
 * - Otherwise: Prelim (#5 vs #8, #6 vs #7 single-leg) -> 2-leg SF (#3, #4 enter) -> 2-leg Final.
 */
export function resolveSerieB6Playoff(
  standings: StandingRow[],
  clubMap: Map<string, Club>,
  simTie: TieSimulator
): PlayoffBracketSummary {
  const eligible = filterPromotionEligible(standings, clubMap, 'ita-liga-1');
  const s = eligible.slice(2, 8); // #3..#8
  if (s.length < 6) {
    return { format: 'SERIE_B_6', winnerId: s[0]?.clubId ?? '', ties: [] };
  }
  if (s[0].points - s[1].points >= 15) {
    return { format: 'SERIE_B_6', winnerId: s[0].clubId, ties: [] };
  }
  const p1 = simTie(s[2].clubId, s[5].clubId, false, 'Serie B Playoff Prelim 1 (#5 vs #8)');
  const p2 = simTie(s[3].clubId, s[4].clubId, false, 'Serie B Playoff Prelim 2 (#6 vs #7)');
  const sf1 = simTie(s[0].clubId, p2.winnerId, true, 'Serie B Playoff Semifinal 1');
  const sf2 = simTie(s[1].clubId, p1.winnerId, true, 'Serie B Playoff Semifinal 2');
  const final = simTie(sf1.winnerId, sf2.winnerId, true, 'Serie B Playoff Final');
  return {
    format: 'SERIE_B_6',
    winnerId: final.winnerId,
    ties: [p1, p2, sf1, sf2, final],
  };
}

/**
 * Authentic 28-Team Serie C Playoff across Girone A, B, and C:
 * - 3 Group Champions (#1 A/B/C) promote directly.
 * - 28 Playoff teams: #2..#10 from each group (27 teams) + best #11 (1 team) = 28 teams.
 *   1) Group Phase R1 (18 teams: #5..#10 each group -> 9 single-leg ties -> 9 winners)
 *   2) Group Phase R2 (#4 from each group enters -> 12 teams -> 6 single-leg ties -> 6 winners)
 *   3) National Phase R1 (#3 from each group + best #11/Coppa slot enter -> 10 teams -> 5 two-leg ties -> 5 winners)
 *   4) National Phase R2 / QF (#2 from each group enters -> 8 teams -> 4 two-leg ties -> 4 winners)
 *   5) Semifinals (4 teams -> 2 two-leg ties -> 2 winners)
 *   6) Final (2-leg) -> 1 overall Serie C Playoff Winner promoted to Serie B!
 */
export function resolveSerieC28Playoff(
  groupTables: StandingRow[][],
  clubMap: Map<string, Club>,
  simTie: TieSimulator
): PlayoffBracketSummary {
  const ties: PlayoffTieResult[] = [];
  if (groupTables.length < 3) {
    return { format: 'SERIE_C_28', winnerId: '', ties };
  }

  const eligibleGroups = groupTables.map((t) =>
    filterPromotionEligible(t, clubMap, 'ita-liga-2')
  );

  // Stage 1: Group Phase R1 (#5 vs #10, #6 vs #9, #7 vs #8 in each of the 3 groups)
  const gpR2Winners: string[] = [];
  for (let g = 0; g < 3; g++) {
    const gt = eligibleGroups[g];
    const gLabel = ['A', 'B', 'C'][g];
    const r1Pairs: [number, number][] = [
      [4, 9],
      [5, 8],
      [6, 7],
    ];
    const r1Winners: string[] = [];
    for (const [hi, ai] of r1Pairs) {
      if (gt[hi] && gt[ai]) {
        const res = simTie(gt[hi].clubId, gt[ai].clubId, false, `Serie C Girone ${gLabel} Playoff R1`);
        ties.push(res);
        r1Winners.push(res.winnerId);
      }
    }
    // Stage 2: Group Phase R2 (#4 enters + 3 R1 winners -> 2 ties per group)
    const r2Pool = [gt[3]?.clubId, ...r1Winners].filter(Boolean) as string[];
    if (r2Pool.length >= 4) {
      const m1 = simTie(r2Pool[0], r2Pool[3], false, `Serie C Girone ${gLabel} Playoff R2`);
      const m2 = simTie(r2Pool[1], r2Pool[2], false, `Serie C Girone ${gLabel} Playoff R2`);
      ties.push(m1, m2);
      gpR2Winners.push(m1.winnerId, m2.winnerId);
    } else if (r2Pool.length >= 2) {
      const m1 = simTie(r2Pool[0], r2Pool[1], false, `Serie C Girone ${gLabel} Playoff R2`);
      ties.push(m1);
      gpR2Winners.push(m1.winnerId);
    }
  }

  // Stage 3: National Phase R1 (6 Group Phase winners + 3x #3 seeds + 1 best #11/Coppa = 10 teams -> 5 two-leg ties)
  const thirdSeeds = eligibleGroups.map((gt) => gt[2]?.clubId).filter(Boolean) as string[];
  const bestEleventh = eligibleGroups
    .map((gt) => gt[10])
    .filter(Boolean)
    .sort((a, b) => b.points - a.points)[0]?.clubId;

  const natR1Pool = [...thirdSeeds, ...(bestEleventh ? [bestEleventh] : []), ...gpR2Winners];
  const natR1Winners: string[] = [];
  for (let i = 0; i + 1 < natR1Pool.length && natR1Winners.length < 5; i += 2) {
    const res = simTie(natR1Pool[i], natR1Pool[i + 1], true, 'Serie C National Playoff R1');
    ties.push(res);
    natR1Winners.push(res.winnerId);
  }

  // Stage 4: National Phase R2 / Quarter-Finals (3x #2 seeds enter + 5 R1 winners = 8 teams -> 4 two-leg ties)
  const secondSeeds = eligibleGroups.map((gt) => gt[1]?.clubId).filter(Boolean) as string[];
  const qfPool = [...secondSeeds, ...natR1Winners].slice(0, 8);
  const qfWinners: string[] = [];
  for (let i = 0; i < 4 && i * 2 + 1 < qfPool.length; i++) {
    const res = simTie(qfPool[i], qfPool[qfPool.length - 1 - i], true, `Serie C Playoff QF ${i + 1}`);
    ties.push(res);
    qfWinners.push(res.winnerId);
  }

  // Stage 5: Semifinals (2 two-leg ties)
  const sf1 = simTie(qfWinners[0], qfWinners[3], true, 'Serie C Playoff Semifinal 1');
  const sf2 = simTie(qfWinners[1], qfWinners[2], true, 'Serie C Playoff Semifinal 2');
  ties.push(sf1, sf2);

  // Stage 6: Final (2-leg)
  const final = simTie(sf1.winnerId, sf2.winnerId, true, 'Serie C Playoff Final');
  ties.push(final);

  return {
    format: 'SERIE_C_28',
    winnerId: final.winnerId,
    ties,
  };
}

/**
 * Authentic Dutch Eerste Divisie 4 Period Titles + Eredivisie #16 Promotion/Relegation Playoff:
 * - Period 1 (MD 1-9), Period 2 (MD 10-19), Period 3 (MD 20-29), Period 4 (MD 30-38).
 * - Jong (reserve) teams are ineligible for Period Titles & Promotion.
 * - Top 2 eligible overall promote directly; 4 Period Winners + next highest eligible fill 6 Eerste Divisie playoff slots.
 * - Round 1: 6 Eerste Divisie clubs (3 two-leg ties) -> 3 winners.
 * - Semifinals: 3 winners + Eredivisie #16 (2 two-leg ties) -> 2 winners.
 * - Final: 2-leg -> winner plays in Eredivisie next season!
 */
export function resolveEersteDivisiePeriodsPlayoff(
  eersteClubIds: string[],
  eersteFixtures: Fixture[],
  overallStandings: StandingRow[],
  eredivisie16ClubId: string,
  clubMap: Map<string, Club>,
  simTie: TieSimulator
): PlayoffBracketSummary {
  const ties: PlayoffTieResult[] = [];
  const eligibleOverall = filterPromotionEligible(overallStandings, clubMap, 'ned-liga-1');
  const autoPromoted = new Set(eligibleOverall.slice(0, 2).map((r) => r.clubId));

  const periods: [number, number][] = [
    [1, 9],
    [10, 19],
    [20, 29],
    [30, 38],
  ];
  const periodWinners: string[] = [];
  const chosenForPlayoff = new Set<string>();

  for (const [startMd, endMd] of periods) {
    const periodFixtures = eersteFixtures.filter(
      (f) => f.stage === 'REGULAR' && f.matchday >= startMd && f.matchday <= endMd
    );
    const pTable = computeStandings(eersteClubIds, periodFixtures);
    const pEligible = filterPromotionEligible(pTable, clubMap, 'ned-liga-1');
    const winner = pEligible.find(
      (r) => !autoPromoted.has(r.clubId) && !chosenForPlayoff.has(r.clubId)
    );
    if (winner) {
      periodWinners.push(winner.clubId);
      chosenForPlayoff.add(winner.clubId);
    }
  }

  // Fill remaining playoff slots up to 6 from overall eligible standings
  for (const row of eligibleOverall) {
    if (chosenForPlayoff.size >= 6) break;
    if (!autoPromoted.has(row.clubId) && !chosenForPlayoff.has(row.clubId)) {
      chosenForPlayoff.add(row.clubId);
    }
  }

  // Seed the 6 Eerste Divisie playoff teams by overall league rank
  const seeds = eligibleOverall
    .map((r) => r.clubId)
    .filter((id) => chosenForPlayoff.has(id))
    .slice(0, 6);

  if (seeds.length < 6) {
    return { format: 'EERSTE_DIVISIE_PERIODS', winnerId: eredivisie16ClubId, ties, periodWinners };
  }

  // Round 1 (3 two-leg ties)
  const r1a = simTie(seeds[0], seeds[5], true, 'Keuken Kampioen Playoff R1 (1)');
  const r1b = simTie(seeds[1], seeds[4], true, 'Keuken Kampioen Playoff R1 (2)');
  const r1c = simTie(seeds[2], seeds[3], true, 'Keuken Kampioen Playoff R1 (3)');
  ties.push(r1a, r1b, r1c);

  // Semifinals (Eredivisie #16 enters!)
  const sf1 = simTie(eredivisie16ClubId, r1c.winnerId, true, 'Eredivisie/Eerste Divisie Playoff SF 1');
  const sf2 = simTie(r1a.winnerId, r1b.winnerId, true, 'Eredivisie/Eerste Divisie Playoff SF 2');
  ties.push(sf1, sf2);

  // Final (2-leg)
  const final = simTie(sf1.winnerId, sf2.winnerId, true, 'Eredivisie/Eerste Divisie Playoff Final');
  ties.push(final);

  return {
    format: 'EERSTE_DIVISIE_PERIODS',
    winnerId: final.winnerId,
    ties,
    periodWinners,
  };
}

/**
 * 2-Leg Promotion/Relegation Playoff (Bundesliga #16 vs 2. Bundesliga #3, etc.)
 */
export function resolveRelegation2LegPlayoff(
  upperClubId: string,
  lowerClubId: string,
  simTie: TieSimulator,
  label = 'Relegation/Promotion Playoff'
): PlayoffBracketSummary {
  const tie = simTie(upperClubId, lowerClubId, true, label);
  return {
    format: 'RELEGATION_2LEG',
    winnerId: tie.winnerId,
    ties: [tie],
  };
}

// ============================================================================
// INTERACTIVE MULTI-TIER PLAYOFF FIXTURE PROGRESSION & FULL PYRAMID RESOLUTION
// ============================================================================

function getUpperLeagueConfig(
  tiers: LeagueTierConfig[],
  lowerCfg: LeagueTierConfig
): LeagueTierConfig | undefined {
  if (lowerCfg.tier <= 1) return undefined;
  return tiers.find((t) => t.tier === lowerCfg.tier - 1);
}

function getLeagueStandingsForPlayoff(
  leagueId: string,
  clubs: Club[],
  fixtures: Fixture[]
): StandingRow[] {
  const ids = clubs.filter((c) => c.leagueId === leagueId).map((c) => c.id);
  if (ids.length === 0) return [];
  const regFixtures = fixtures.filter(
    (f) => f.leagueId === leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
  );
  if (regFixtures.length === 0) return [];
  return computeStandings(ids, regFixtures);
}

function isLeagueRegularFinished(leagueId: string, fixtures: Fixture[]): boolean {
  const reg = fixtures.filter(
    (f) => f.leagueId === leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
  );
  return reg.length > 0 && reg.every((f) => f.played);
}

function makePlayoffFixture(params: {
  id: string;
  leagueId: string;
  stage: 'PROMOTION_PLAYOFF' | 'RELEGATION_PLAYOFF';
  matchday: number;
  homeClubId: string;
  awayClubId: string;
  roundLabel: string;
  playoffKey: string;
  tieId?: string;
  leg?: 1 | 2;
  neutralVenue?: boolean;
  targetLeagueId?: string;
}): Fixture {
  return {
    id: params.id,
    leagueId: params.leagueId,
    stage: params.stage,
    matchday: params.matchday,
    homeClubId: params.homeClubId,
    awayClubId: params.awayClubId,
    played: false,
    roundLabel: params.roundLabel,
    playoffKey: params.playoffKey,
    tieId: params.tieId,
    leg: params.leg,
    neutralVenue: params.neutralVenue,
    targetLeagueId: params.targetLeagueId,
  };
}

/**
 * Creates a realistic 2-legged Home & Away playoff tie (Leg 1 at lowerSeed/firstHome,
 * Leg 2 at higherSeed/secondHome on nextMatchday + 1; no away goals, penalties on aggregate tie).
 */
function makeTwoLegPlayoffFixtures(params: {
  tieId: string;
  leagueId: string;
  stage: 'PROMOTION_PLAYOFF' | 'RELEGATION_PLAYOFF';
  leg1Matchday: number;
  leg1HomeClubId: string;
  leg2HomeClubId: string;
  roundLabel: string;
  playoffKey: string;
  targetLeagueId?: string;
}): [Fixture, Fixture] {
  return [
    makePlayoffFixture({
      id: `${params.tieId}-l1`,
      leagueId: params.leagueId,
      stage: params.stage,
      matchday: params.leg1Matchday,
      homeClubId: params.leg1HomeClubId,
      awayClubId: params.leg2HomeClubId,
      roundLabel: `${params.roundLabel} (Leg 1)`,
      playoffKey: params.playoffKey,
      tieId: params.tieId,
      leg: 1,
      neutralVenue: false,
      targetLeagueId: params.targetLeagueId,
    }),
    makePlayoffFixture({
      id: `${params.tieId}-l2`,
      leagueId: params.leagueId,
      stage: params.stage,
      matchday: params.leg1Matchday + 1,
      homeClubId: params.leg2HomeClubId,
      awayClubId: params.leg1HomeClubId,
      roundLabel: `${params.roundLabel} (Leg 2)`,
      playoffKey: params.playoffKey,
      tieId: params.tieId,
      leg: 2,
      neutralVenue: false,
      targetLeagueId: params.targetLeagueId,
    }),
  ];
}

/**
 * Determines the winner of either a single-leg playoff fixture or a 2-legged playoff tie
 * (standard aggregate without away goals rule; Leg 2 penalties break ties).
 */
export function getPlayoffTieWinners(stageFixtures: Fixture[]): string[] {
  const winners: string[] = [];
  const handledTies = new Set<string>();

  for (const f of stageFixtures) {
    if (f.tieId) {
      if (handledTies.has(f.tieId)) continue;
      handledTies.add(f.tieId);
      const leg1 = stageFixtures.find((x) => x.tieId === f.tieId && x.leg === 1);
      const leg2 = stageFixtures.find((x) => x.tieId === f.tieId && x.leg === 2);
      if (leg1 && leg2 && leg1.played && leg2.played) {
        // leg2.homeClubId was away in leg1; leg2.awayClubId was home in leg1
        const leg2HomeAgg = (leg2.homeGoals ?? 0) + (leg1.awayGoals ?? 0);
        const leg2AwayAgg = (leg2.awayGoals ?? 0) + (leg1.homeGoals ?? 0);
        if (leg2HomeAgg > leg2AwayAgg) {
          winners.push(leg2.homeClubId);
        } else if (leg2AwayAgg > leg2HomeAgg) {
          winners.push(leg2.awayClubId);
        } else if (leg2.penalties) {
          winners.push(
            leg2.penalties.home >= leg2.penalties.away ? leg2.homeClubId : leg2.awayClubId
          );
        } else {
          // Higher seed (Leg 2 host) advances if no penalty data
          winners.push(leg2.homeClubId);
        }
      } else if (f.played) {
        winners.push(getFixtureWinnerAndLoser(f).winner);
      }
    } else if (f.played) {
      winners.push(getFixtureWinnerAndLoser(f).winner);
    }
  }
  return winners;
}

/**
 * Generates the next round of interactive playoff fixtures for any league in `country`
 * whose regular season (and upper-tier regular season, for cross-tier playoffs) has just finished.
 * Called after every completed matchday so users in a playoff zone can play their own playoff matches!
 */
export function generateNextInteractivePlayoffFixtures(params: {
  country: CountryConfig;
  leagues: League[];
  clubs: Club[];
  fixtures: Fixture[];
  nextMatchday: number;
}): Fixture[] {
  const { country, leagues, clubs, fixtures, nextMatchday } = params;
  if (country.code === 'idn') return []; // Indonesia Liga 2 uses its own regional playoff generator

  const tiers = getCountryTiers(country);
  if (tiers.length <= 1) return [];

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const leagueMap = new Map(leagues.map((l) => [l.id, l]));
  const newFixtures: Fixture[] = [];

  for (const lowerCfg of tiers) {
    if (lowerCfg.tier <= 1) continue;
    const lowerLeague = leagueMap.get(lowerCfg.leagueId);
    if (!lowerLeague) continue;

    // Upgrade legacy saved eng-liga-2 to 2026-27 EFL Championship 6-team format automatically
    const format =
      lowerCfg.playoffFormat === 'EFL_6_CHAMPIONSHIP'
        ? 'EFL_6_CHAMPIONSHIP'
        : lowerLeague.playoffFormat ?? lowerCfg.playoffFormat ?? 'NONE';
    const promoPlayoffSpots =
      format === 'EFL_6_CHAMPIONSHIP'
        ? 6
        : lowerLeague.promotionPlayoffSpots ?? lowerCfg.promotionPlayoffSpots ?? 0;
    if (format === 'NONE' || promoPlayoffSpots <= 0) continue;

    const upperCfg = getUpperLeagueConfig(tiers, lowerCfg);
    if (!upperCfg) continue;

    if (!isLeagueRegularFinished(lowerCfg.leagueId, fixtures)) continue;

    const isCrossTier = format === 'RELEGATION_2LEG' || format === 'EERSTE_DIVISIE_PERIODS';
    if (isCrossTier && !isLeagueRegularFinished(upperCfg.leagueId, fixtures)) continue;

    const lowerTable = getLeagueStandingsForPlayoff(lowerCfg.leagueId, clubs, fixtures);
    const eligible = filterPromotionEligible(lowerTable, clubMap, upperCfg.leagueId);
    const directPromoCount = Math.max(
      0,
      lowerLeague.promotionSpots ?? lowerCfg.promotionSpots ?? 0
    );
    const poPool = eligible.slice(directPromoCount, directPromoCount + promoPlayoffSpots);
    if (poPool.length < 2 && format !== 'RELEGATION_2LEG') continue;

    const existing = fixtures.filter(
      (f) =>
        f.leagueId === lowerCfg.leagueId &&
        (f.stage === 'PROMOTION_PLAYOFF' || f.stage === 'RELEGATION_PLAYOFF')
    );
    const byKey = (key: string) => existing.filter((f) => f.playoffKey === key);
    const keyDone = (key: string) => {
      const list = byKey(key);
      return list.length > 0 && list.every((f) => f.played);
    };

    // 0) EFL Championship 2026-27 6-Team Playoff (#3-#4 Bye, #5v#8 & #6v#7 1-leg Elim, 2-leg SF, 1-leg Wembley Final)
    if (format === 'EFL_6_CHAMPIONSHIP' && poPool.length >= 6) {
      if (byKey('CHAMP_ELIM').length === 0) {
        newFixtures.push(
          makePlayoffFixture({
            id: `${lowerCfg.leagueId}-po-elim1`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            matchday: nextMatchday,
            homeClubId: poPool[2].clubId, // #5 at home
            awayClubId: poPool[5].clubId, // #8
            roundLabel: `${lowerLeague.name} Eliminator 1 (#5 vs #8)`,
            playoffKey: 'CHAMP_ELIM',
            neutralVenue: false,
            targetLeagueId: upperCfg.leagueId,
          }),
          makePlayoffFixture({
            id: `${lowerCfg.leagueId}-po-elim2`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            matchday: nextMatchday,
            homeClubId: poPool[3].clubId, // #6 at home
            awayClubId: poPool[4].clubId, // #7
            roundLabel: `${lowerLeague.name} Eliminator 2 (#6 vs #7)`,
            playoffKey: 'CHAMP_ELIM',
            neutralVenue: false,
            targetLeagueId: upperCfg.leagueId,
          })
        );
      } else if (keyDone('CHAMP_ELIM') && byKey('CHAMP_SF').length === 0) {
        const elims = byKey('CHAMP_ELIM');
        const elimWinners = getPlayoffTieWinners(elims);
        if (elimWinners.length >= 2) {
          // 2-leg Semifinals: Eliminator winners host Leg 1; #3 & #4 host Leg 2!
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: elimWinners[1], // Winner (#6 vs #7) hosts Leg 1
              leg2HomeClubId: poPool[0].clubId, // #3 hosts Leg 2
              roundLabel: `${lowerLeague.name} Playoff Semifinal 1`,
              playoffKey: 'CHAMP_SF',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: elimWinners[0], // Winner (#5 vs #8) hosts Leg 1
              leg2HomeClubId: poPool[1].clubId, // #4 hosts Leg 2
              roundLabel: `${lowerLeague.name} Playoff Semifinal 2`,
              playoffKey: 'CHAMP_SF',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      } else if (keyDone('CHAMP_SF') && byKey('CHAMP_FINAL').length === 0) {
        const sfWinners = getPlayoffTieWinners(byKey('CHAMP_SF'));
        if (sfWinners.length >= 2) {
          newFixtures.push(
            makePlayoffFixture({
              id: `${lowerCfg.leagueId}-po-final`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              matchday: nextMatchday,
              homeClubId: sfWinners[0],
              awayClubId: sfWinners[1],
              roundLabel: `${lowerLeague.name} Playoff Final (Wembley)`,
              playoffKey: 'CHAMP_FINAL',
              neutralVenue: true,
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      }
      continue;
    }

    // 1) EFL 4-Team Playoff (League One, League Two: 2-leg SF + 1-leg Wembley Final; Spain Segunda/Primera Fed: 2-leg SF + 2-leg Final)
    if (format === 'EFL_4') {
      const isTwoLegFinal = lowerCfg.leagueId.startsWith('esp-');
      const isDoubleBracket = promoPlayoffSpots >= 8 && poPool.length >= 8;
      if (isDoubleBracket) {
        // Two parallel 4-team brackets (e.g. Primera Federación: 8 teams -> 2 winners)
        if (byKey('EFL_SF_A').length === 0) {
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf-a1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[7].clubId,
              leg2HomeClubId: poPool[0].clubId,
              roundLabel: `${lowerLeague.name} Playoff SF A1`,
              playoffKey: 'EFL_SF_A',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf-a2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[4].clubId,
              leg2HomeClubId: poPool[3].clubId,
              roundLabel: `${lowerLeague.name} Playoff SF A2`,
              playoffKey: 'EFL_SF_A',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf-b1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[6].clubId,
              leg2HomeClubId: poPool[1].clubId,
              roundLabel: `${lowerLeague.name} Playoff SF B1`,
              playoffKey: 'EFL_SF_B',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf-b2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[5].clubId,
              leg2HomeClubId: poPool[2].clubId,
              roundLabel: `${lowerLeague.name} Playoff SF B2`,
              playoffKey: 'EFL_SF_B',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        } else if (keyDone('EFL_SF_A') && keyDone('EFL_SF_B') && byKey('EFL_FINAL').length === 0) {
          const wA = getPlayoffTieWinners(byKey('EFL_SF_A'));
          const wB = getPlayoffTieWinners(byKey('EFL_SF_B'));
          if (wA.length >= 2 && wB.length >= 2) {
            newFixtures.push(
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-final-a`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: wA[1],
                leg2HomeClubId: wA[0],
                roundLabel: `${lowerLeague.name} Playoff Final A`,
                playoffKey: 'EFL_FINAL',
                targetLeagueId: upperCfg.leagueId,
              }),
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-final-b`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: wB[1],
                leg2HomeClubId: wB[0],
                roundLabel: `${lowerLeague.name} Playoff Final B`,
                playoffKey: 'EFL_FINAL',
                targetLeagueId: upperCfg.leagueId,
              })
            );
          }
        }
      } else if (poPool.length >= 4) {
        if (byKey('EFL_SF').length === 0) {
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[3].clubId, // Lower seed hosts Leg 1
              leg2HomeClubId: poPool[0].clubId, // Higher seed hosts Leg 2
              roundLabel: `${lowerLeague.name} Playoff Semifinal 1`,
              playoffKey: 'EFL_SF',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: poPool[2].clubId,
              leg2HomeClubId: poPool[1].clubId,
              roundLabel: `${lowerLeague.name} Playoff Semifinal 2`,
              playoffKey: 'EFL_SF',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        } else if (keyDone('EFL_SF') && byKey('EFL_FINAL').length === 0) {
          const sfWinners = getPlayoffTieWinners(byKey('EFL_SF'));
          if (sfWinners.length >= 2) {
            if (isTwoLegFinal) {
              newFixtures.push(
                ...makeTwoLegPlayoffFixtures({
                  tieId: `${lowerCfg.leagueId}-po-final`,
                  leagueId: lowerCfg.leagueId,
                  stage: 'PROMOTION_PLAYOFF',
                  leg1Matchday: nextMatchday,
                  leg1HomeClubId: sfWinners[1],
                  leg2HomeClubId: sfWinners[0],
                  roundLabel: `${lowerLeague.name} Playoff Final`,
                  playoffKey: 'EFL_FINAL',
                  targetLeagueId: upperCfg.leagueId,
                })
              );
            } else {
              newFixtures.push(
                makePlayoffFixture({
                  id: `${lowerCfg.leagueId}-po-final`,
                  leagueId: lowerCfg.leagueId,
                  stage: 'PROMOTION_PLAYOFF',
                  matchday: nextMatchday,
                  homeClubId: sfWinners[0],
                  awayClubId: sfWinners[1],
                  roundLabel: `${lowerLeague.name} Playoff Final (Wembley)`,
                  playoffKey: 'EFL_FINAL',
                  neutralVenue: true,
                  targetLeagueId: upperCfg.leagueId,
                })
              );
            }
          }
        }
      }
      continue;
    }

    // 2) 6-Team Playoff (National League, NL North, NL South: 1-leg; Serie B: 1-leg Prelim + 2-leg SF + 2-leg Final)
    if ((format === 'NL_6' || format === 'SERIE_B_6') && poPool.length >= 6) {
      // Serie B 15-point rule: #3 promotes directly without playoff
      if (format === 'SERIE_B_6' && poPool[0].points - poPool[1].points >= 15) {
        continue;
      }
      const isSerieB = format === 'SERIE_B_6';
      if (byKey('NL_ELIM').length === 0) {
        newFixtures.push(
          makePlayoffFixture({
            id: `${lowerCfg.leagueId}-po-elim1`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            matchday: nextMatchday,
            homeClubId: poPool[2].clubId,
            awayClubId: poPool[5].clubId,
            roundLabel: isSerieB
              ? `${lowerLeague.name} Playoff Prelim 1 (#5 vs #8)`
              : `${lowerLeague.name} Playoff Eliminator 1 (#4 vs #7)`,
            playoffKey: 'NL_ELIM',
            neutralVenue: false,
            targetLeagueId: upperCfg.leagueId,
          }),
          makePlayoffFixture({
            id: `${lowerCfg.leagueId}-po-elim2`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            matchday: nextMatchday,
            homeClubId: poPool[3].clubId,
            awayClubId: poPool[4].clubId,
            roundLabel: isSerieB
              ? `${lowerLeague.name} Playoff Prelim 2 (#6 vs #7)`
              : `${lowerLeague.name} Playoff Eliminator 2 (#5 vs #6)`,
            playoffKey: 'NL_ELIM',
            neutralVenue: false,
            targetLeagueId: upperCfg.leagueId,
          })
        );
      } else if (keyDone('NL_ELIM') && byKey('NL_SF').length === 0) {
        const elimWinners = getPlayoffTieWinners(byKey('NL_ELIM'));
        if (elimWinners.length >= 2) {
          const [w1, w2] = elimWinners;
          if (isSerieB) {
            newFixtures.push(
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-sf1`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: w2,
                leg2HomeClubId: poPool[0].clubId,
                roundLabel: `${lowerLeague.name} Playoff Semifinal 1`,
                playoffKey: 'NL_SF',
                targetLeagueId: upperCfg.leagueId,
              }),
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-sf2`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: w1,
                leg2HomeClubId: poPool[1].clubId,
                roundLabel: `${lowerLeague.name} Playoff Semifinal 2`,
                playoffKey: 'NL_SF',
                targetLeagueId: upperCfg.leagueId,
              })
            );
          } else {
            newFixtures.push(
              makePlayoffFixture({
                id: `${lowerCfg.leagueId}-po-sf1`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                matchday: nextMatchday,
                homeClubId: poPool[0].clubId,
                awayClubId: w2,
                roundLabel: `${lowerLeague.name} Playoff Semifinal 1`,
                playoffKey: 'NL_SF',
                neutralVenue: false,
                targetLeagueId: upperCfg.leagueId,
              }),
              makePlayoffFixture({
                id: `${lowerCfg.leagueId}-po-sf2`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                matchday: nextMatchday,
                homeClubId: poPool[1].clubId,
                awayClubId: w1,
                roundLabel: `${lowerLeague.name} Playoff Semifinal 2`,
                playoffKey: 'NL_SF',
                neutralVenue: false,
                targetLeagueId: upperCfg.leagueId,
              })
            );
          }
        }
      } else if (keyDone('NL_SF') && byKey('NL_FINAL').length === 0) {
        const sfWinners = getPlayoffTieWinners(byKey('NL_SF'));
        if (sfWinners.length >= 2) {
          if (isSerieB) {
            newFixtures.push(
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-final`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: sfWinners[1],
                leg2HomeClubId: sfWinners[0],
                roundLabel: `${lowerLeague.name} Playoff Final`,
                playoffKey: 'NL_FINAL',
                targetLeagueId: upperCfg.leagueId,
              })
            );
          } else {
            newFixtures.push(
              makePlayoffFixture({
                id: `${lowerCfg.leagueId}-po-final`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                matchday: nextMatchday,
                homeClubId: sfWinners[0],
                awayClubId: sfWinners[1],
                roundLabel: `${lowerLeague.name} Playoff Final`,
                playoffKey: 'NL_FINAL',
                neutralVenue: true,
                targetLeagueId: upperCfg.leagueId,
              })
            );
          }
        }
      }
      continue;
    }

    // 3) Serie C Playoff (Top 8 playoff qualifiers -> QF -> 2-leg SF -> 2-leg Final)
    if (format === 'SERIE_C_28' && poPool.length >= 8) {
      if (byKey('SC_QF').length === 0) {
        for (let i = 0; i < 4; i++) {
          newFixtures.push(
            makePlayoffFixture({
              id: `${lowerCfg.leagueId}-po-qf${i + 1}`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              matchday: nextMatchday,
              homeClubId: poPool[i].clubId,
              awayClubId: poPool[7 - i].clubId,
              roundLabel: `${lowerLeague.name} Playoff QF ${i + 1}`,
              playoffKey: 'SC_QF',
              neutralVenue: false,
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      } else if (keyDone('SC_QF') && byKey('SC_SF').length === 0) {
        const qfWinners = getPlayoffTieWinners(byKey('SC_QF'));
        if (qfWinners.length >= 4) {
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: qfWinners[3],
              leg2HomeClubId: qfWinners[0],
              roundLabel: `${lowerLeague.name} Playoff Semifinal 1`,
              playoffKey: 'SC_SF',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: qfWinners[2],
              leg2HomeClubId: qfWinners[1],
              roundLabel: `${lowerLeague.name} Playoff Semifinal 2`,
              playoffKey: 'SC_SF',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      } else if (keyDone('SC_SF') && byKey('SC_FINAL').length === 0) {
        const sfWinners = getPlayoffTieWinners(byKey('SC_SF'));
        if (sfWinners.length >= 2) {
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-final`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: sfWinners[1],
              leg2HomeClubId: sfWinners[0],
              roundLabel: `${lowerLeague.name} Playoff Final`,
              playoffKey: 'SC_FINAL',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      }
      continue;
    }

    // 4) Cross-Tier Relegation/Promotion Playoff (Germany: 2-leg Relegation; France: Ligue 2 R1->R2 + 2-leg Barrage)
    if (format === 'RELEGATION_2LEG') {
      const upperTable = getLeagueStandingsForPlayoff(upperCfg.leagueId, clubs, fixtures);
      const upperDirectReleg = Math.max(
        0,
        leagueMap.get(upperCfg.leagueId)?.relegationSpots ?? upperCfg.relegationSpots ?? 0
      );
      const upperPlayoffClub =
        upperTable[upperTable.length - upperDirectReleg - 1]?.clubId;
      if (!upperPlayoffClub || poPool.length === 0) continue;

      // France Ligue 2 has a 3-team mini-playoff (#4 vs #5 -> winner vs #3 -> winner vs Ligue 1 #16 2-leg Barrage)
      if (promoPlayoffSpots >= 3 && poPool.length >= 3) {
        if (byKey('FRA_R1').length === 0) {
          newFixtures.push(
            makePlayoffFixture({
              id: `${lowerCfg.leagueId}-po-r1`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              matchday: nextMatchday,
              homeClubId: poPool[1].clubId,
              awayClubId: poPool[2].clubId,
              roundLabel: `${lowerLeague.name} Playoff R1 (#4 vs #5)`,
              playoffKey: 'FRA_R1',
              neutralVenue: false,
              targetLeagueId: upperCfg.leagueId,
            })
          );
        } else if (keyDone('FRA_R1') && byKey('FRA_R2').length === 0) {
          const r1Winner = getPlayoffTieWinners(byKey('FRA_R1'))[0];
          if (r1Winner) {
            newFixtures.push(
              makePlayoffFixture({
                id: `${lowerCfg.leagueId}-po-r2`,
                leagueId: lowerCfg.leagueId,
                stage: 'PROMOTION_PLAYOFF',
                matchday: nextMatchday,
                homeClubId: poPool[0].clubId,
                awayClubId: r1Winner,
                roundLabel: `${lowerLeague.name} Playoff R2 (#3 vs Pemenang R1)`,
                playoffKey: 'FRA_R2',
                neutralVenue: false,
                targetLeagueId: upperCfg.leagueId,
              })
            );
          }
        } else if (keyDone('FRA_R2') && byKey('CROSS_REL_FINAL').length === 0) {
          const challenger = getPlayoffTieWinners(byKey('FRA_R2'))[0];
          if (challenger) {
            newFixtures.push(
              ...makeTwoLegPlayoffFixtures({
                tieId: `${lowerCfg.leagueId}-po-cross-final`,
                leagueId: lowerCfg.leagueId,
                stage: 'RELEGATION_PLAYOFF',
                leg1Matchday: nextMatchday,
                leg1HomeClubId: challenger,
                leg2HomeClubId: upperPlayoffClub,
                roundLabel: `Barrage ${upperCfg.name} / ${lowerLeague.name}`,
                playoffKey: 'CROSS_REL_FINAL',
                targetLeagueId: upperCfg.leagueId,
              })
            );
          }
        }
      } else if (byKey('CROSS_REL_FINAL').length === 0) {
        // Germany Bundesliga #16 hosts Leg 1, 2. Bundesliga #3 hosts Leg 2
        newFixtures.push(
          ...makeTwoLegPlayoffFixtures({
            tieId: `${lowerCfg.leagueId}-po-cross-final`,
            leagueId: lowerCfg.leagueId,
            stage: 'RELEGATION_PLAYOFF',
            leg1Matchday: nextMatchday,
            leg1HomeClubId: upperPlayoffClub,
            leg2HomeClubId: poPool[0].clubId,
            roundLabel: `Playoff ${upperCfg.name} / ${lowerLeague.name}`,
            playoffKey: 'CROSS_REL_FINAL',
            targetLeagueId: upperCfg.leagueId,
          })
        );
      }
      continue;
    }

    // 5) Netherlands Eerste Divisie 6-team + Eredivisie #16 Playoff (all 2-legged!)
    if (format === 'EERSTE_DIVISIE_PERIODS' && poPool.length >= 6) {
      const upperTable = getLeagueStandingsForPlayoff(upperCfg.leagueId, clubs, fixtures);
      const upperDirectReleg = Math.max(
        0,
        leagueMap.get(upperCfg.leagueId)?.relegationSpots ?? upperCfg.relegationSpots ?? 2
      );
      const eredivisie16 = upperTable[upperTable.length - upperDirectReleg - 1]?.clubId;
      if (!eredivisie16) continue;

      if (byKey('NED_R1').length === 0) {
        newFixtures.push(
          ...makeTwoLegPlayoffFixtures({
            tieId: `${lowerCfg.leagueId}-po-r1a`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            leg1Matchday: nextMatchday,
            leg1HomeClubId: poPool[5].clubId,
            leg2HomeClubId: poPool[0].clubId,
            roundLabel: 'Keuken Kampioen Playoff R1 (1)',
            playoffKey: 'NED_R1',
            targetLeagueId: upperCfg.leagueId,
          }),
          ...makeTwoLegPlayoffFixtures({
            tieId: `${lowerCfg.leagueId}-po-r1b`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            leg1Matchday: nextMatchday,
            leg1HomeClubId: poPool[4].clubId,
            leg2HomeClubId: poPool[1].clubId,
            roundLabel: 'Keuken Kampioen Playoff R1 (2)',
            playoffKey: 'NED_R1',
            targetLeagueId: upperCfg.leagueId,
          }),
          ...makeTwoLegPlayoffFixtures({
            tieId: `${lowerCfg.leagueId}-po-r1c`,
            leagueId: lowerCfg.leagueId,
            stage: 'PROMOTION_PLAYOFF',
            leg1Matchday: nextMatchday,
            leg1HomeClubId: poPool[3].clubId,
            leg2HomeClubId: poPool[2].clubId,
            roundLabel: 'Keuken Kampioen Playoff R1 (3)',
            playoffKey: 'NED_R1',
            targetLeagueId: upperCfg.leagueId,
          })
        );
      } else if (keyDone('NED_R1') && byKey('NED_SF').length === 0) {
        const r1Winners = getPlayoffTieWinners(byKey('NED_R1'));
        if (r1Winners.length >= 3) {
          const [w1, w2, w3] = r1Winners;
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf1`,
              leagueId: lowerCfg.leagueId,
              stage: 'RELEGATION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: w3,
              leg2HomeClubId: eredivisie16,
              roundLabel: 'Playoff Eredivisie Semifinal 1',
              playoffKey: 'NED_SF',
              targetLeagueId: upperCfg.leagueId,
            }),
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-sf2`,
              leagueId: lowerCfg.leagueId,
              stage: 'PROMOTION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: w2,
              leg2HomeClubId: w1,
              roundLabel: 'Playoff Eredivisie Semifinal 2',
              playoffKey: 'NED_SF',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      } else if (keyDone('NED_SF') && byKey('CROSS_REL_FINAL').length === 0) {
        const sfWinners = getPlayoffTieWinners(byKey('NED_SF'));
        if (sfWinners.length >= 2) {
          newFixtures.push(
            ...makeTwoLegPlayoffFixtures({
              tieId: `${lowerCfg.leagueId}-po-cross-final`,
              leagueId: lowerCfg.leagueId,
              stage: 'RELEGATION_PLAYOFF',
              leg1Matchday: nextMatchday,
              leg1HomeClubId: sfWinners[1],
              leg2HomeClubId: sfWinners[0],
              roundLabel: 'Playoff Eredivisie Final',
              playoffKey: 'CROSS_REL_FINAL',
              targetLeagueId: upperCfg.leagueId,
            })
          );
        }
      }
    }
  }

  return newFixtures;
}

export interface ClubLeagueMove {
  clubId: string;
  fromLeagueId: string;
  toLeagueId: string;
  isPromotion: boolean;
}

export interface CountryMultiTierResult {
  resolution: CountrySeasonResolution;
  moves: ClubLeagueMove[];
}

/**
 * Resolves the complete multi-tier promotion, relegation, and playoff outcome for ANY country
 * (1 tier up to 6+ tiers, including parallel divisions like National League North & South).
 * Uses played interactive playoff fixtures when available, with strength-weighted fallback
 * for background leagues, and guarantees 1-to-1 symmetric swaps so league sizes NEVER drift.
 */
export function resolveCountryMultiTierSeason(params: {
  country: CountryConfig;
  leagues: League[];
  clubs: Club[];
  fixtures: Fixture[];
}): CountryMultiTierResult {
  const { country, leagues, clubs, fixtures } = params;
  const tiers = getCountryTiers(country);
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const leagueMap = new Map(leagues.map((l) => [l.id, l]));
  const simTie = createWeightedTieSimulator(clubMap);

  // Compute regular-season standings for every simulated tier in this country
  const tableByLeague = new Map<string, StandingRow[]>();
  for (const tCfg of tiers) {
    const tb = getLeagueStandingsForPlayoff(tCfg.leagueId, clubs, fixtures);
    if (tb.length > 0) tableByLeague.set(tCfg.leagueId, tb);
  }

  const promotedByLeague = new Map<string, string[]>();
  const relegatedByLeague = new Map<string, string[]>();
  const playoffWinnersByLeague = new Map<string, string[]>();
  const playoffNoteByLeague = new Map<string, string>();
  const moves: ClubLeagueMove[] = [];

  const addUnique = (map: Map<string, string[]>, key: string, ids: string[]) => {
    const arr = map.get(key) ?? [];
    for (const id of ids) {
      if (id && !arr.includes(id)) arr.push(id);
    }
    map.set(key, arr);
  };

  // Group tiers by tier number so parallel divisions (e.g. ENG Tier 6 North & South) are resolved together
  const tierNumbers = Array.from(new Set(tiers.map((t) => t.tier))).sort((a, b) => a - b);

  for (let i = 0; i < tierNumbers.length - 1; i++) {
    const upperTierNum = tierNumbers[i];
    const lowerTierNum = tierNumbers[i + 1];
    const upperCfgs = tiers.filter((t) => t.tier === upperTierNum && tableByLeague.has(t.leagueId));
    const lowerCfgs = tiers.filter((t) => t.tier === lowerTierNum && tableByLeague.has(t.leagueId));
    if (upperCfgs.length === 0 || lowerCfgs.length === 0) continue;

    // Standard case: 1 upper league <-> 1 or more parallel lower leagues (e.g. NL <-> NL North + NL South)
    const upperCfg = upperCfgs[0];
    const upperLeague = leagueMap.get(upperCfg.leagueId);
    const upperTable = tableByLeague.get(upperCfg.leagueId) ?? [];
    // Use Math.max so parallel lower divisions (e.g. ENG Tier 6 North + South -> 4 spots)
    // always receive their full relegation slot count even on legacy saves.
    const upperDirectReleg = Math.max(
      0,
      upperLeague?.relegationSpots ?? 0,
      upperCfg.relegationSpots ?? 0
    );
    const upperRelegPlayoff = upperCfg.relegationPlayoffSpots ?? 0;

    // 1) Resolve each lower division's promoted clubs (direct + playoff)
    const lowerDirectPromos: { lowerLeagueId: string; clubId: string }[] = [];
    const lowerPlayoffPromos: { lowerLeagueId: string; clubId: string }[] = [];
    let crossTierChallengerWon: {
      lowerLeagueId: string;
      promotedId: string;
      relegatedId: string;
    } | null = null;

    for (const lowerCfg of lowerCfgs) {
      const lowerLeague = leagueMap.get(lowerCfg.leagueId);
      const lowerTable = tableByLeague.get(lowerCfg.leagueId) ?? [];
      if (lowerTable.length === 0) continue;

      const eligible = filterPromotionEligible(lowerTable, clubMap, upperCfg.leagueId);
      const directSpots = Math.max(
        0,
        lowerLeague?.promotionSpots ?? lowerCfg.promotionSpots ?? 0
      );
      const format =
        lowerCfg.playoffFormat === 'EFL_6_CHAMPIONSHIP'
          ? 'EFL_6_CHAMPIONSHIP'
          : lowerLeague?.playoffFormat ?? lowerCfg.playoffFormat ?? 'NONE';
      const promoPlayoffSpots =
        format === 'EFL_6_CHAMPIONSHIP'
          ? 6
          : lowerLeague?.promotionPlayoffSpots ?? lowerCfg.promotionPlayoffSpots ?? 0;

      const directIds = eligible.slice(0, directSpots).map((r) => r.clubId);
      for (const cid of directIds) {
        lowerDirectPromos.push({ lowerLeagueId: lowerCfg.leagueId, clubId: cid });
      }

      if (format === 'NONE' || promoPlayoffSpots <= 0) continue;

      const playedPo = fixtures.filter(
        (f) =>
          f.leagueId === lowerCfg.leagueId &&
          f.played &&
          (f.stage === 'PROMOTION_PLAYOFF' || f.stage === 'RELEGATION_PLAYOFF')
      );

      // Cross-tier playoff (Germany, France, Netherlands)
      if (format === 'RELEGATION_2LEG' || format === 'EERSTE_DIVISIE_PERIODS') {
        const upperPlayoffClub =
          upperRelegPlayoff > 0
            ? upperTable[upperTable.length - upperDirectReleg - 1]?.clubId
            : undefined;
        if (!upperPlayoffClub) continue;

        const crossFinals = playedPo.filter((f) => f.playoffKey === 'CROSS_REL_FINAL');
        let winnerId: string | undefined;
        if (crossFinals.length > 0) {
          winnerId = getPlayoffTieWinners(crossFinals)[0];
        } else if (format === 'EERSTE_DIVISIE_PERIODS') {
          const summary = resolveEersteDivisiePeriodsPlayoff(
            clubs.filter((c) => c.leagueId === lowerCfg.leagueId).map((c) => c.id),
            fixtures.filter((f) => f.leagueId === lowerCfg.leagueId),
            lowerTable,
            upperPlayoffClub,
            clubMap,
            simTie
          );
          winnerId = summary.winnerId;
        } else {
          const challengerId = eligible[directSpots]?.clubId;
          if (challengerId) {
            const summary = resolveRelegation2LegPlayoff(upperPlayoffClub, challengerId, simTie);
            winnerId = summary.winnerId;
          }
        }

        if (winnerId && winnerId !== upperPlayoffClub) {
          crossTierChallengerWon = {
            lowerLeagueId: lowerCfg.leagueId,
            promotedId: winnerId,
            relegatedId: upperPlayoffClub,
          };
          addUnique(playoffWinnersByLeague, lowerCfg.leagueId, [winnerId]);
          const wName = clubMap.get(winnerId)?.name ?? winnerId;
          const uName = clubMap.get(upperPlayoffClub)?.name ?? upperPlayoffClub;
          playoffNoteByLeague.set(
            lowerCfg.leagueId,
            `${wName} menang Playoff Promosi/Degradasi atas ${uName}`
          );
          playoffNoteByLeague.set(
            upperCfg.leagueId,
            `${uName} kalah Playoff Degradasi dari ${wName}`
          );
        } else {
          const uName = clubMap.get(upperPlayoffClub)?.name ?? upperPlayoffClub;
          playoffNoteByLeague.set(
            upperCfg.leagueId,
            `${uName} bertahan lewat Playoff Degradasi`
          );
          playoffNoteByLeague.set(
            lowerCfg.leagueId,
            `${uName} menjuarai Playoff Promosi/Degradasi`
          );
        }
        continue;
      }

      // Intra-tier playoff (EFL_6_CHAMPIONSHIP, EFL_4, NL_6, SERIE_B_6, SERIE_C_28)
      const finalFixtures = playedPo.filter(
        (f) =>
          f.playoffKey === 'CHAMP_FINAL' ||
          f.playoffKey === 'EFL_FINAL' ||
          f.playoffKey === 'NL_FINAL' ||
          f.playoffKey === 'SC_FINAL'
      );

      let winners: string[] = [];
      if (finalFixtures.length > 0) {
        winners = getPlayoffTieWinners(finalFixtures);
      } else {
        // Fallback simulation if playoff fixtures were not generated
        const poIds = eligible
          .slice(directSpots, directSpots + promoPlayoffSpots)
          .map((r) => r.clubId);
        if (format === 'EFL_6_CHAMPIONSHIP') {
          const w = resolveEfl6ChampionshipPlayoff(poIds, simTie).winnerId;
          if (w) winners = [w];
        } else if (format === 'EFL_4' && promoPlayoffSpots >= 8 && poIds.length >= 8) {
          const w1 = resolveEfl4Playoff([poIds[0], poIds[3], poIds[4], poIds[7]], simTie).winnerId;
          const w2 = resolveEfl4Playoff([poIds[1], poIds[2], poIds[5], poIds[6]], simTie).winnerId;
          winners = [w1, w2].filter(Boolean);
        } else if (format === 'EFL_4') {
          const w = resolveEfl4Playoff(poIds, simTie).winnerId;
          if (w) winners = [w];
        } else if (format === 'NL_6') {
          const w = resolveNationalLeague6Playoff(poIds, simTie).winnerId;
          if (w) winners = [w];
        } else if (format === 'SERIE_B_6') {
          const w = resolveSerieB6Playoff(lowerTable, clubMap, simTie).winnerId;
          if (w) winners = [w];
        } else if (format === 'SERIE_C_28' && poIds.length > 0) {
          const w = resolveEfl4Playoff(poIds.slice(0, 4), simTie).winnerId;
          if (w) winners = [w];
        }
      }

      if (winners.length > 0) {
        addUnique(playoffWinnersByLeague, lowerCfg.leagueId, winners);
        const wNames = winners.map((id) => clubMap.get(id)?.name ?? id).join(', ');
        playoffNoteByLeague.set(
          lowerCfg.leagueId,
          `Juara Playoff Promosi: ${wNames}`
        );
        for (const wid of winners) {
          lowerPlayoffPromos.push({ lowerLeagueId: lowerCfg.leagueId, clubId: wid });
        }
      }
    }

    // 2) Execute symmetric swaps between upperLeague and lowerCfgs.
    //    For parallel divisions (e.g. National League North & South -> 2 from North + 2 from South),
    //    interleave per-division promotions so EVERY parallel division gets both direct & playoff slots!
    const allStandardPromos: { lowerLeagueId: string; clubId: string }[] = [];
    if (lowerCfgs.length > 1) {
      const byDiv = lowerCfgs.map((cfg) => [
        ...lowerDirectPromos.filter((p) => p.lowerLeagueId === cfg.leagueId),
        ...lowerPlayoffPromos.filter((p) => p.lowerLeagueId === cfg.leagueId),
      ]);
      const maxLen = Math.max(0, ...byDiv.map((a) => a.length));
      for (let idx = 0; idx < maxLen; idx++) {
        for (const arr of byDiv) {
          if (arr[idx]) allStandardPromos.push(arr[idx]);
        }
      }
    } else {
      allStandardPromos.push(...lowerDirectPromos, ...lowerPlayoffPromos);
    }
    const directRelegCandidates =
      upperDirectReleg > 0
        ? upperTable.slice(-upperDirectReleg).map((r) => r.clubId)
        : [];
    const swapCount = Math.min(allStandardPromos.length, directRelegCandidates.length);

    for (let k = 0; k < swapCount; k++) {
      const promo = allStandardPromos[k];
      const relegId = directRelegCandidates[k];
      addUnique(promotedByLeague, promo.lowerLeagueId, [promo.clubId]);
      addUnique(relegatedByLeague, upperCfg.leagueId, [relegId]);
      moves.push(
        {
          clubId: promo.clubId,
          fromLeagueId: promo.lowerLeagueId,
          toLeagueId: upperCfg.leagueId,
          isPromotion: true,
        },
        {
          clubId: relegId,
          fromLeagueId: upperCfg.leagueId,
          toLeagueId: promo.lowerLeagueId,
          isPromotion: false,
        }
      );
    }

    // 3) If a cross-tier playoff challenger won, add the extra swap
    if (crossTierChallengerWon) {
      addUnique(promotedByLeague, crossTierChallengerWon.lowerLeagueId, [
        crossTierChallengerWon.promotedId,
      ]);
      addUnique(relegatedByLeague, upperCfg.leagueId, [crossTierChallengerWon.relegatedId]);
      moves.push(
        {
          clubId: crossTierChallengerWon.promotedId,
          fromLeagueId: crossTierChallengerWon.lowerLeagueId,
          toLeagueId: upperCfg.leagueId,
          isPromotion: true,
        },
        {
          clubId: crossTierChallengerWon.relegatedId,
          fromLeagueId: upperCfg.leagueId,
          toLeagueId: crossTierChallengerWon.lowerLeagueId,
          isPromotion: false,
        }
      );
    }
  }

  // Build per-division summaries for all simulated tiers
  const divisions: DivisionSeasonSummary[] = [];
  for (const tCfg of tiers) {
    const tb = tableByLeague.get(tCfg.leagueId);
    if (!tb || tb.length === 0) continue;
    const lg = leagueMap.get(tCfg.leagueId);
    const poWinners = playoffWinnersByLeague.get(tCfg.leagueId) ?? [];
    divisions.push({
      leagueId: tCfg.leagueId,
      leagueName: lg?.name ?? tCfg.name,
      tier: tCfg.tier,
      championId: tb[0]?.clubId ?? '',
      promotedIds: promotedByLeague.get(tCfg.leagueId) ?? [],
      relegatedIds: relegatedByLeague.get(tCfg.leagueId) ?? [],
      playoffWinnerId: poWinners[0],
      playoffWinnerIds: poWinners.length > 0 ? poWinners : undefined,
      playoffNote: playoffNoteByLeague.get(tCfg.leagueId),
    });
  }

  const t1Div = divisions.find((d) => d.leagueId === country.tier1LeagueId);
  const t2Div = divisions.find((d) => d.leagueId === country.tier2LeagueId);

  const resolution: CountrySeasonResolution = {
    countryCode: country.code,
    tier1LeagueId: country.tier1LeagueId,
    tier1LeagueName: t1Div?.leagueName ?? leagueMap.get(country.tier1LeagueId)?.name ?? country.tier1LeagueId,
    tier2LeagueId: t2Div?.leagueId,
    tier2LeagueName: t2Div?.leagueName,
    tier1Champion: t1Div?.championId ?? '',
    tier2Champion: t2Div?.championId,
    promotedToTier1: t2Div?.promotedIds ?? [],
    relegatedFromTier1: t1Div?.relegatedIds ?? [],
    relegatedFromTier2: t2Div?.relegatedIds ?? [],
    divisions,
  };

  return { resolution, moves };
}

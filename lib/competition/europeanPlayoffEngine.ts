import { computeStandings } from '@/lib/competition/competitionEngine';
import type { Club, Fixture, StandingRow } from '@/lib/types/game';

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
 * EFL 4-Team Playoff (Championship, League One, League Two, Segunda División):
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

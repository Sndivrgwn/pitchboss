import type { Fixture, League, StandingRow } from '@/lib/types/game';

function shuffleArray<T>(items: T[], rand: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a randomized, balanced double round-robin schedule (Berger circle method)
 * for any number of clubs. Shuffles club seeding every season so Matchday 1 matchups
 * are freshly drawn while strictly preserving Home/Away alternation (max 2 consecutive
 * home or away matches per team across the entire season).
 */
export function generateDoubleRoundRobinFixtures(
  leagueId: string,
  clubIds: string[],
  stage: Fixture['stage'] = 'REGULAR',
  groupId?: string
): Fixture[] {
  const teams = shuffleArray(clubIds);
  if (teams.length % 2 !== 0) {
    teams.push('BYE');
  }
  const n = teams.length;
  const half = n / 2;
  const m = n - 1;
  const firstHalfRounds: { home: string; away: string }[][] = [];

  // Canonical Berger Table algorithm:
  // Stepping the pivot by `half` mod (n - 1) each round guarantees every club
  // strictly alternates Home/Away with at most 2 consecutive home or away matches
  // across the entire double round-robin season.
  const fixed = teams[m];
  for (let round = 0; round < m; round++) {
    const roundPairs: { home: string; away: string }[] = [];
    const p0 = (round * half) % m;
    const opp = teams[p0];

    if (fixed !== 'BYE' && opp !== 'BYE') {
      roundPairs.push(
        round % 2 === 0
          ? { home: opp, away: fixed }
          : { home: fixed, away: opp }
      );
    }

    for (let i = 1; i < half; i++) {
      const t1 = teams[(p0 + i) % m];
      const t2 = teams[(p0 - i + m) % m];
      if (t1 === 'BYE' || t2 === 'BYE') continue;
      roundPairs.push({ home: t1, away: t2 });
    }

    firstHalfRounds.push(roundPairs);
  }

  // Second half mirrors the first half in reverse round order with Home/Away swapped,
  // guaranteeing an immediate H/A flip at the mid-season boundary and strictly at most
  // 2 consecutive home or away matches per club across the entire season.
  const secondHalfRounds = [...firstHalfRounds]
    .reverse()
    .map((pairs) => pairs.map((p) => ({ home: p.away, away: p.home })));

  const fixtures: Fixture[] = [];
  const totalFirstHalf = firstHalfRounds.length;

  firstHalfRounds.forEach((pairs, idx) => {
    const matchday = idx + 1;
    pairs.forEach((p, pIdx) => {
      fixtures.push({
        id: `${leagueId}-${groupId ?? 'all'}-md${matchday}-${pIdx + 1}`,
        leagueId,
        stage,
        groupId,
        matchday,
        homeClubId: p.home,
        awayClubId: p.away,
        played: false,
      });
    });
  });

  secondHalfRounds.forEach((pairs, idx) => {
    const matchday = totalFirstHalf + idx + 1;
    pairs.forEach((p, pIdx) => {
      fixtures.push({
        id: `${leagueId}-${groupId ?? 'all'}-md${matchday}-${pIdx + 1}`,
        leagueId,
        stage,
        groupId,
        matchday,
        homeClubId: p.home,
        awayClubId: p.away,
        played: false,
      });
    });
  });

  return fixtures;
}

/**
 * Generates initial season fixtures for a League:
 * - ROUND_ROBIN (Liga 1): 18 clubs -> 34 matchdays
 * - REGIONAL_GROUPS_PLAYOFF (Liga 2): Grup Barat & Grup Timur double round-robin (18 matchdays each)
 */
export function generateLeagueRegularFixtures(league: League, clubIds: string[]): Fixture[] {
  if (league.format === 'REGIONAL_GROUPS_PLAYOFF' && league.groups && league.groups.length > 0) {
    return league.groups.flatMap((group) =>
      generateDoubleRoundRobinFixtures(league.id, group.clubIds, 'GROUP', group.id)
    );
  }
  return generateDoubleRoundRobinFixtures(league.id, clubIds, 'REGULAR');
}

/**
 * Computes standings with real-world tie-breakers:
 * 1. Points
 * 2. Head-to-Head points & goal difference among tied clubs
 * 3. Overall Goal Difference
 * 4. Goals For
 */
export function computeStandings(
  clubIds: string[],
  fixtures: Fixture[],
  pointsDeductions?: Record<string, number>
): StandingRow[] {
  const map = new Map<string, StandingRow>();
  for (const cid of clubIds) {
    map.set(cid, {
      clubId: cid,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [],
    });
  }

  // Only count regular-season / group-stage fixtures in league standings —
  // promotion/relegation playoff and final matches must NEVER pollute the league table!
  const playedFixtures = fixtures
    .filter(
      (f) =>
        f.played &&
        f.homeGoals !== undefined &&
        f.awayGoals !== undefined &&
        (f.stage === 'REGULAR' || f.stage === 'GROUP')
    )
    .sort((a, b) => a.matchday - b.matchday);

  for (const f of playedFixtures) {
    const home = map.get(f.homeClubId);
    const away = map.get(f.awayClubId);
    if (!home || !away) continue;

    const hg = f.homeGoals!;
    const ag = f.awayGoals!;

    home.played += 1;
    away.played += 1;
    home.goalsFor += hg;
    home.goalsAgainst += ag;
    away.goalsFor += ag;
    away.goalsAgainst += hg;

    if (hg > ag) {
      home.won += 1;
      home.points += 3;
      home.form.push('W');
      away.lost += 1;
      away.form.push('L');
    } else if (hg < ag) {
      away.won += 1;
      away.points += 3;
      away.form.push('W');
      home.lost += 1;
      home.form.push('L');
    } else {
      home.drawn += 1;
      home.points += 1;
      home.form.push('D');
      away.drawn += 1;
      away.points += 1;
      away.form.push('D');
    }
  }

  for (const row of map.values()) {
    row.goalDifference = row.goalsFor - row.goalsAgainst;
    if (pointsDeductions && pointsDeductions[row.clubId]) {
      row.points -= Math.abs(pointsDeductions[row.clubId]);
    }
    if (row.form.length > 5) {
      row.form = row.form.slice(-5);
    }
  }

  const rows = Array.from(map.values());

  // Helper to compute H2H points & GD between two specific clubs
  const getH2H = (aId: string, bId: string): { ptsDiff: number; gdDiff: number } => {
    let aPts = 0;
    let bPts = 0;
    let aGd = 0;
    let bGd = 0;
    for (const f of playedFixtures) {
      if (f.homeClubId === aId && f.awayClubId === bId) {
        const hg = f.homeGoals!;
        const ag = f.awayGoals!;
        aGd += hg - ag;
        bGd += ag - hg;
        if (hg > ag) aPts += 3;
        else if (hg < ag) bPts += 3;
        else {
          aPts += 1;
          bPts += 1;
        }
      } else if (f.homeClubId === bId && f.awayClubId === aId) {
        const hg = f.homeGoals!;
        const ag = f.awayGoals!;
        bGd += hg - ag;
        aGd += ag - hg;
        if (hg > ag) bPts += 3;
        else if (hg < ag) aPts += 3;
        else {
          aPts += 1;
          bPts += 1;
        }
      }
    }
    return { ptsDiff: aPts - bPts, gdDiff: aGd - bGd };
  };

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const h2h = getH2H(a.clubId, b.clubId);
    if (h2h.ptsDiff !== 0) return -h2h.ptsDiff;
    if (h2h.gdDiff !== 0) return -h2h.gdDiff;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubId.localeCompare(b.clubId);
  });

  return rows;
}

/**
 * Generates Liga 2 Indonesia Post-Season Playoffs (Opsi A - Realistis Penuh):
 * - Final Juara Liga 2: #1 Grup Barat vs #1 Grup Timur (both already promoted)
 * - Playoff Promosi (Tiket ke-3): #2 Grup Barat vs #2 Grup Timur
 * - Playoff Degradasi: #9 Grup Barat vs #9 Grup Timur (loser relegated with #10 Barat & #10 Timur)
 */
export function generateLiga2PlayoffFixtures(
  leagueId: string,
  westTable: StandingRow[],
  eastTable: StandingRow[],
  playoffMatchday = 19
): Fixture[] {
  if (westTable.length < 2 || eastTable.length < 2) return [];

  const west1 = westTable[0].clubId;
  const east1 = eastTable[0].clubId;
  const west2 = westTable[1].clubId;
  const east2 = eastTable[1].clubId;
  const westSecondLast = westTable[westTable.length - 2].clubId;
  const eastSecondLast = eastTable[eastTable.length - 2].clubId;

  return [
    {
      id: `${leagueId}-final`,
      leagueId,
      stage: 'FINAL',
      matchday: playoffMatchday,
      homeClubId: west1,
      awayClubId: east1,
      played: false,
    },
    {
      id: `${leagueId}-promo-playoff`,
      leagueId,
      stage: 'PROMOTION_PLAYOFF',
      matchday: playoffMatchday,
      homeClubId: west2,
      awayClubId: east2,
      played: false,
    },
    {
      id: `${leagueId}-releg-playoff`,
      leagueId,
      stage: 'RELEGATION_PLAYOFF',
      matchday: playoffMatchday,
      homeClubId: westSecondLast,
      awayClubId: eastSecondLast,
      played: false,
    },
  ];
}

export function getFixtureWinnerAndLoser(f: Fixture): { winner: string; loser: string } {
  const hg = f.homeGoals ?? 0;
  const ag = f.awayGoals ?? 0;
  if (hg > ag) return { winner: f.homeClubId, loser: f.awayClubId };
  if (ag > hg) return { winner: f.awayClubId, loser: f.homeClubId };
  if (f.penalties) {
    return f.penalties.home > f.penalties.away
      ? { winner: f.homeClubId, loser: f.awayClubId }
      : { winner: f.awayClubId, loser: f.homeClubId };
  }
  return { winner: f.homeClubId, loser: f.awayClubId };
}

export interface DivisionSeasonSummary {
  leagueId: string;
  leagueName: string;
  tier: number;
  championId: string;
  promotedIds: string[];
  relegatedIds: string[];
  playoffWinnerId?: string;
  playoffWinnerIds?: string[];
  playoffNote?: string;
}

export interface CountrySeasonResolution {
  countryCode: string;
  tier1LeagueId: string;
  tier1LeagueName: string;
  tier2LeagueId?: string;
  tier2LeagueName?: string;
  tier1Champion: string;
  tier2Champion?: string;
  promotedToTier1: string[];
  relegatedFromTier1: string[];
  relegatedFromTier2: string[];
  /** Complete per-division breakdown across ALL tiers of the country (Tier 1..6+) */
  divisions?: DivisionSeasonSummary[];
}

export interface SeasonResolution {
  liga1Champion: string;
  relegatedFromLiga1: string[];
  liga2Champion: string;
  promotedToLiga1: string[];
  relegatedFromLiga2: string[];
  /** Resolution for the user's active country (works for ALL 47 AFC nations, not just Indonesia) */
  userCountryResolution?: CountrySeasonResolution;
}

export function resolveIndonesiaSeason(
  liga1Table: StandingRow[],
  liga2WestTable: StandingRow[],
  liga2EastTable: StandingRow[],
  liga2Playoffs: Fixture[]
): SeasonResolution {
  const liga1Champion = liga1Table[0].clubId;
  const relegatedFromLiga1 = liga1Table.slice(-3).map((r) => r.clubId);

  const finalFix = liga2Playoffs.find((f) => f.stage === 'FINAL');
  const promoFix = liga2Playoffs.find((f) => f.stage === 'PROMOTION_PLAYOFF');
  const relegFix = liga2Playoffs.find((f) => f.stage === 'RELEGATION_PLAYOFF');

  const liga2Champion = finalFix
    ? getFixtureWinnerAndLoser(finalFix).winner
    : liga2WestTable[0].clubId;

  const promotedToLiga1 = [liga2WestTable[0].clubId, liga2EastTable[0].clubId];
  if (promoFix) {
    promotedToLiga1.push(getFixtureWinnerAndLoser(promoFix).winner);
  }

  const relegatedFromLiga2 = [
    liga2WestTable[liga2WestTable.length - 1].clubId,
    liga2EastTable[liga2EastTable.length - 1].clubId,
  ];
  if (relegFix) {
    relegatedFromLiga2.push(getFixtureWinnerAndLoser(relegFix).loser);
  }

  return {
    liga1Champion,
    relegatedFromLiga1,
    liga2Champion,
    promotedToLiga1,
    relegatedFromLiga2,
  };
}

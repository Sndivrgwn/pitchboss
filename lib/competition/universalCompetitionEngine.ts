import type {
  CompetitionFormatSpec,
  Fixture,
  StandingRow,
  UniversalCompetitionFormat,
} from '@/lib/types/game';

export interface CompetitionPreset {
  id: string;
  label: string;
  category: 'LEAGUE' | 'CONTINENTAL' | 'CUP';
  regionTag: 'AFC' | 'UEFA' | 'GLOBAL';
  spec: CompetitionFormatSpec;
}

/**
 * Built-in modular competition presets covering AFC, UEFA (ready for European expansion),
 * and classic tournament structures.
 */
export const COMPETITION_PRESETS: CompetitionPreset[] = [
  {
    id: 'league-18-double',
    label: 'Liga 18 Tim (Liga 1 / Bundesliga / Ligue 1)',
    category: 'LEAGUE',
    regionTag: 'GLOBAL',
    spec: {
      format: 'LEAGUE_ROUND_ROBIN',
      teamCount: 18,
      rounds: 2,
      knockoutTwoLegs: false,
      extraTime: false,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'league-20-double',
    label: 'Liga 20 Tim (Premier League / La Liga / Serie A)',
    category: 'LEAGUE',
    regionTag: 'UEFA',
    spec: {
      format: 'LEAGUE_ROUND_ROBIN',
      teamCount: 20,
      rounds: 2,
      knockoutTwoLegs: false,
      extraTime: false,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'league-regional-playoff',
    label: 'Liga 2 Grup + Playoff (Liga 2 Indonesia)',
    category: 'LEAGUE',
    regionTag: 'AFC',
    spec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 20,
      rounds: 2,
      groupCount: 2,
      qualifyPerGroup: 2,
      bestThirdCount: 0,
      knockoutTwoLegs: false,
      extraTime: true,
      thirdPlaceMatch: true,
      penaltyKicks: 5,
    },
  },
  {
    id: 'continental-acle-24',
    label: 'ACLE 24 Tim (Swiss Barat/Timur • 8 Laga)',
    category: 'CONTINENTAL',
    regionTag: 'AFC',
    spec: {
      format: 'SWISS_LEAGUE_STAGE',
      teamCount: 24,
      rounds: 1,
      swissMatchesPerTeam: 8,
      swissQualifyCount: 16,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'continental-ucl-36',
    label: 'UCL / UEL 36 Tim (Swiss Eropa • 8 Laga)',
    category: 'CONTINENTAL',
    regionTag: 'UEFA',
    spec: {
      format: 'SWISS_LEAGUE_STAGE',
      teamCount: 36,
      rounds: 1,
      swissMatchesPerTeam: 8,
      swissQualifyCount: 16,
      regionSplit: false,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'continental-acl2-32',
    label: 'ACL2 / Classic UCL 32 Tim (8 Grup • 2 Putaran)',
    category: 'CONTINENTAL',
    regionTag: 'GLOBAL',
    spec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 32,
      rounds: 2,
      groupCount: 8,
      qualifyPerGroup: 2,
      bestThirdCount: 0,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'continental-24-euro',
    label: 'Turnamen 24 Tim (6 Grup + 4 Peringkat 3 Terbaik)',
    category: 'CONTINENTAL',
    regionTag: 'GLOBAL',
    spec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 24,
      rounds: 1,
      groupCount: 6,
      qualifyPerGroup: 2,
      bestThirdCount: 4,
      regionSplit: false,
      knockoutTwoLegs: false,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'continental-acgl-18',
    label: 'ACGL 18 Tim (5 Grup 1 Putaran Terpusat)',
    category: 'CONTINENTAL',
    regionTag: 'AFC',
    spec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 18,
      rounds: 1,
      groupCount: 5,
      qualifyPerGroup: 1,
      bestThirdCount: 3,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'cup-knockout-single',
    label: 'Piala Gugur 1 Leg (FA Cup / Piala Domestik)',
    category: 'CUP',
    regionTag: 'GLOBAL',
    spec: {
      format: 'KNOCKOUT',
      teamCount: 32,
      rounds: 1,
      knockoutTwoLegs: false,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
  {
    id: 'cup-knockout-two-legs',
    label: 'Piala Gugur 2 Leg Home-Away + Final 1 Leg',
    category: 'CUP',
    regionTag: 'GLOBAL',
    spec: {
      format: 'KNOCKOUT',
      teamCount: 16,
      rounds: 1,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
  },
];

export interface FormatSpecDescription {
  summary: string;
  knockoutSize: number;
  byeCount: number;
  valid: boolean;
  warning?: string;
}

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/**
 * Computes a live human-readable Broadcast Formula summary and structural validation
 * for ANY CompetitionFormatSpec (used in DB Editor preview & tournament generators).
 */
export function describeFormatSpec(spec: CompetitionFormatSpec): FormatSpecDescription {
  const n = Math.max(2, Math.min(48, Math.round(spec.teamCount || 16)));
  const legsTag = spec.knockoutTwoLegs ? '2 LEG' : '1 LEG';

  if (spec.format === 'LEAGUE_ROUND_ROBIN') {
    const matchdays = (n % 2 === 0 ? n - 1 : n) * spec.rounds;
    const totalMatches = Math.floor((n * (n - 1)) / 2) * spec.rounds;
    return {
      summary: `${n} TIM → LIGA PENUH (${spec.rounds} PUTARAN • ${matchdays} PEKAN • ${totalMatches} LAGA)`,
      knockoutSize: 0,
      byeCount: 0,
      valid: n >= 4,
      warning: n < 4 ? 'Minimal 4 tim untuk format Liga Penuh.' : undefined,
    };
  }

  if (spec.format === 'KNOCKOUT') {
    const bracketSize = nextPowerOfTwo(n);
    const byes = bracketSize - n;
    const byeText = byes > 0 ? ` (${byes} BYE)` : '';
    const extraTags = [legsTag, spec.thirdPlaceMatch ? '+ JUARA 3' : ''].filter(Boolean).join(' • ');
    return {
      summary: `${n} TIM → GUGUR LANGSUNG${byeText} → BAGAN ${bracketSize} (${extraTags})`,
      knockoutSize: n,
      byeCount: byes,
      valid: n >= 4,
      warning: n < 4 ? 'Minimal 4 tim untuk format Gugur.' : undefined,
    };
  }

  if (spec.format === 'SWISS_LEAGUE_STAGE') {
    const matchesPerTeam = Math.max(2, Math.min(10, spec.swissMatchesPerTeam ?? 8));
    const qual = Math.max(4, Math.min(n, spec.swissQualifyCount ?? 16));
    const regionTxt = spec.regionSplit ? 'BARAT/TIMUR' : 'KLASEMEN TUNGGAL';
    return {
      summary: `${n} TIM → LEAGUE STAGE (${regionTxt} • ${matchesPerTeam} LAGA/TIM) → ${qual} TIM GUGUR (${legsTag})`,
      knockoutSize: qual,
      byeCount: nextPowerOfTwo(qual) - qual,
      valid: n >= 8 && qual <= n,
      warning:
        n < 8
          ? 'Minimal 8 tim untuk format Swiss / League Stage.'
          : qual > n
          ? 'Jumlah tim lolos tidak boleh melebihi jumlah peserta.'
          : undefined,
    };
  }

  // GROUP_KNOCKOUT
  const groups = Math.max(2, Math.min(12, spec.groupCount ?? 4));
  const perGroupBase = Math.floor(n / groups);
  const perGroupRem = n % groups;
  const perGroupLabel =
    perGroupRem === 0 ? `${perGroupBase} TIM/GRUP` : `${perGroupBase}–${perGroupBase + 1} TIM/GRUP`;
  const autoPerGroup = spec.qualifyPerGroup ?? 2;
  const bestThird = Math.max(0, Math.min(groups, spec.bestThirdCount ?? 0));
  const koSize = groups * autoPerGroup + bestThird;
  const posLabel = autoPerGroup === 1 ? 'POS 1' : 'POS 1-2';
  const thirdLabel = bestThird > 0 ? ` + ${bestThird} P3 TERBAIK` : '';
  const roundsLabel = spec.rounds === 2 ? ' • 2 PUTARAN' : '';

  let warning: string | undefined;
  if (perGroupBase < 3) {
    warning = `Terlalu banyak grup untuk ${n} tim (minimal 3 tim per grup).`;
  } else if (koSize < 2) {
    warning = 'Minimal 2 tim harus lolos ke fase gugur.';
  } else if (bestThird > 0 && perGroupBase < 3) {
    warning = 'Peringkat 3 terbaik membutuhkan minimal 3 tim per grup.';
  }

  return {
    summary: `${n} TIM → ${groups} GRUP (${perGroupLabel}${roundsLabel}) → ${koSize} TIM GUGUR (${posLabel}${thirdLabel})`,
    knockoutSize: koSize,
    byeCount: nextPowerOfTwo(koSize) - koSize,
    valid: !warning,
    warning,
  };
}

/**
 * Generates a balanced single or double round-robin schedule (Berger circle method)
 * for any list of clubs.
 */
export function generateUniversalRoundRobin(
  competitionId: string,
  clubIds: string[],
  rounds: 1 | 2 = 2,
  stage: Fixture['stage'] = 'REGULAR',
  groupId?: string
): Fixture[] {
  const teams = [...clubIds];
  if (teams.length < 2) return [];
  if (teams.length % 2 !== 0) teams.push('BYE');

  const n = teams.length;
  const half = n / 2;
  const m = n - 1;
  const firstHalf: { home: string; away: string }[][] = [];
  const fixed = teams[m];

  for (let round = 0; round < m; round++) {
    const pairs: { home: string; away: string }[] = [];
    const p0 = (round * half) % m;
    const opp = teams[p0];
    if (fixed !== 'BYE' && opp !== 'BYE') {
      pairs.push(round % 2 === 0 ? { home: opp, away: fixed } : { home: fixed, away: opp });
    }
    for (let i = 1; i < half; i++) {
      const t1 = teams[(p0 + i) % m];
      const t2 = teams[(p0 - i + m) % m];
      if (t1 === 'BYE' || t2 === 'BYE') continue;
      pairs.push({ home: t1, away: t2 });
    }
    firstHalf.push(pairs);
  }

  const allRounds =
    rounds === 2
      ? [
          ...firstHalf,
          ...[...firstHalf].reverse().map((r) => r.map((p) => ({ home: p.away, away: p.home }))),
        ]
      : firstHalf;

  const fixtures: Fixture[] = [];
  allRounds.forEach((pairs, rIdx) => {
    const md = rIdx + 1;
    pairs.forEach((p, pIdx) => {
      fixtures.push({
        id: `${competitionId}-${groupId ?? 'all'}-md${md}-${pIdx + 1}`,
        leagueId: competitionId,
        stage,
        groupId,
        matchday: md,
        homeClubId: p.home,
        awayClubId: p.away,
        played: false,
      });
    });
  });
  return fixtures;
}

export interface UniversalGroupBucket {
  id: string;
  name: string;
  clubIds: string[];
  fixtures: Fixture[];
}

/**
 * Splits any club list into `groupCount` balanced groups (2..12) using snake seeding
 * and generates 1-leg or 2-leg group-stage fixtures.
 */
export function generateUniversalGroupStage(
  competitionId: string,
  seededClubIds: string[],
  groupCount: number,
  rounds: 1 | 2 = 2
): UniversalGroupBucket[] {
  const gCount = Math.max(2, Math.min(12, groupCount));
  const buckets: string[][] = Array.from({ length: gCount }, () => []);

  // Snake draft seeding so top seeds are balanced across groups
  seededClubIds.forEach((cid, idx) => {
    const pot = Math.floor(idx / gCount);
    const slot = pot % 2 === 0 ? idx % gCount : gCount - 1 - (idx % gCount);
    buckets[slot].push(cid);
  });

  const letters = 'ABCDEFGHIJKL';
  return buckets.map((clubIds, idx) => {
    const letter = letters[idx] ?? String(idx + 1);
    const id = `${competitionId}-G${letter}`;
    return {
      id,
      name: `Grup ${letter}`,
      clubIds,
      fixtures: generateUniversalRoundRobin(competitionId, clubIds, rounds, 'GROUP', id),
    };
  });
}

export interface UniversalKnockoutPairing {
  tieId: string;
  homeClubId: string;
  awayClubId: string | null; // null = automatic BYE!
  twoLegs: boolean;
}

/**
 * Generates a modular knockout round for ANY team count (2..48) with automatic BYEs
 * for top seeds when team count is not a power of 2.
 */
export function generateUniversalKnockoutPairings(
  competitionId: string,
  roundKey: string,
  seededClubIds: string[],
  twoLegs: boolean
): UniversalKnockoutPairing[] {
  const n = seededClubIds.length;
  if (n < 2) return [];
  const bracketSize = nextPowerOfTwo(n);
  const byeCount = bracketSize - n;
  const pairings: UniversalKnockoutPairing[] = [];

  // Top seeds receive automatic BYEs
  for (let i = 0; i < byeCount; i++) {
    pairings.push({
      tieId: `${competitionId}-${roundKey}-bye-${i + 1}`,
      homeClubId: seededClubIds[i],
      awayClubId: null,
      twoLegs: false,
    });
  }

  // Remaining clubs play head-to-head (highest remaining vs lowest remaining)
  const playing = seededClubIds.slice(byeCount);
  const matchCount = Math.floor(playing.length / 2);
  for (let i = 0; i < matchCount; i++) {
    pairings.push({
      tieId: `${competitionId}-${roundKey}-m${i + 1}`,
      homeClubId: playing[i],
      awayClubId: playing[playing.length - 1 - i],
      twoLegs,
    });
  }
  return pairings;
}

/**
 * Extracts advancing clubs from a Group Stage:
 * - Top `qualifyPerGroup` (1 or 2) from each group
 * - Plus `bestThirdCount` best 3rd-place (or runner-up if qualifyPerGroup===1) clubs ranked by Pts -> GD -> GF
 */
export function resolveUniversalGroupQualifiers(
  groupStandings: StandingRow[][],
  qualifyPerGroup: 1 | 2,
  bestThirdCount = 0
): string[] {
  const autoQualifiers: StandingRow[] = [];
  const extraPool: StandingRow[] = [];

  for (const rows of groupStandings) {
    for (let i = 0; i < Math.min(qualifyPerGroup, rows.length); i++) {
      autoQualifiers.push(rows[i]);
    }
    const nextIdx = qualifyPerGroup;
    if (bestThirdCount > 0 && rows[nextIdx]) {
      extraPool.push(rows[nextIdx]);
    }
  }

  const sortRows = (a: StandingRow, b: StandingRow) =>
    b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor;

  autoQualifiers.sort(sortRows);
  extraPool.sort(sortRows);

  return [
    ...autoQualifiers.map((r) => r.clubId),
    ...extraPool.slice(0, bestThirdCount).map((r) => r.clubId),
  ];
}

/**
 * Dynamic standings calculator supporting custom point systems (e.g. 3/1/0 or custom rules).
 */
export function computeStandingsWithRules(
  clubIds: string[],
  fixtures: Fixture[],
  rules?: { pointsWin?: number; pointsDraw?: number; pointsLoss?: number }
): StandingRow[] {
  const pWin = rules?.pointsWin ?? 3;
  const pDraw = rules?.pointsDraw ?? 1;
  const pLoss = rules?.pointsLoss ?? 0;

  const table = new Map<string, StandingRow>();
  for (const id of clubIds) {
    table.set(id, {
      clubId: id,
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

  for (const f of fixtures) {
    if (!f.played || f.homeGoals === undefined || f.awayGoals === undefined) continue;
    const h = table.get(f.homeClubId);
    const a = table.get(f.awayClubId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.goalsFor += f.homeGoals;
    h.goalsAgainst += f.awayGoals;
    a.goalsFor += f.awayGoals;
    a.goalsAgainst += f.homeGoals;

    if (f.homeGoals > f.awayGoals) {
      h.won += 1;
      a.lost += 1;
      h.points += pWin;
      a.points += pLoss;
      h.form.push('W');
      a.form.push('L');
    } else if (f.homeGoals < f.awayGoals) {
      a.won += 1;
      h.lost += 1;
      a.points += pWin;
      h.points += pLoss;
      h.form.push('L');
      a.form.push('W');
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += pDraw;
      a.points += pDraw;
      h.form.push('D');
      a.form.push('D');
    }
  }

  const rows = Array.from(table.values()).map((r) => ({
    ...r,
    goalDifference: r.goalsFor - r.goalsAgainst,
    form: r.form.slice(-5),
  }));

  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor ||
      a.clubId.localeCompare(b.clubId)
  );
  return rows;
}

export function getDefaultFormatSpecForType(
  format: UniversalCompetitionFormat,
  teamCount = 24
): CompetitionFormatSpec {
  if (format === 'LEAGUE_ROUND_ROBIN') {
    return {
      format,
      teamCount,
      rounds: 2,
      knockoutTwoLegs: false,
      extraTime: false,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    };
  }
  if (format === 'KNOCKOUT') {
    return {
      format,
      teamCount,
      rounds: 1,
      knockoutTwoLegs: false,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    };
  }
  if (format === 'SWISS_LEAGUE_STAGE') {
    return {
      format,
      teamCount,
      rounds: 1,
      swissMatchesPerTeam: 8,
      swissQualifyCount: 16,
      regionSplit: false,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    };
  }
  return {
    format: 'GROUP_KNOCKOUT',
    teamCount,
    rounds: 1,
    groupCount: Math.max(2, Math.min(8, Math.floor(teamCount / 4))),
    qualifyPerGroup: 2,
    bestThirdCount: teamCount === 24 ? 4 : 0,
    regionSplit: false,
    knockoutTwoLegs: false,
    extraTime: true,
    thirdPlaceMatch: false,
    penaltyKicks: 5,
  };
}

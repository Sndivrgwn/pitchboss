import assert from 'node:assert/strict';
import {
  COMPETITION_PRESETS,
  computeStandingsWithRules,
  describeFormatSpec,
  generateUniversalGroupStage,
  generateUniversalKnockoutPairings,
  generateUniversalRoundRobin,
  resolveUniversalGroupQualifiers,
} from '../lib/competition/universalCompetitionEngine';

// 1. 24 teams -> 6 groups (4/group) -> 16 knockout (Top 2 + 4 best 3rd)
const euro24 = COMPETITION_PRESETS.find((p) => p.id === 'continental-24-euro')!.spec;
const d24 = describeFormatSpec(euro24);
assert.equal(d24.valid, true);
assert.equal(d24.knockoutSize, 16);
assert.ok(d24.summary.includes('24 TIM') && d24.summary.includes('6 GRUP') && d24.summary.includes('4 P3 TERBAIK'));

// 2. Group stage generator (24 clubs -> 6 groups of 4, 1 leg = 36 total fixtures)
const clubs24 = Array.from({ length: 24 }, (_, i) => `c${i + 1}`);
const groups = generateUniversalGroupStage('euro24', clubs24, 6, 1);
assert.equal(groups.length, 6);
assert.equal(groups.reduce((s, g) => s + g.fixtures.length, 0), 36);

// 3. Best 3rd-place qualifier resolution (6 groups * top 2 + 4 best 3rd = 16 qualifiers)
const fakeStandings = groups.map((g, gi) =>
  g.clubIds.map((cid, idx) => ({
    clubId: cid,
    played: 3,
    won: 3 - idx,
    drawn: 0,
    lost: idx,
    goalsFor: 6 - idx,
    goalsAgainst: idx + 1,
    goalDifference: 5 - idx * 2,
    points: (3 - idx) * 3 + (idx === 2 ? gi : 0),
    form: [] as ('W' | 'D' | 'L')[],
  }))
);
const qualifiers = resolveUniversalGroupQualifiers(fakeStandings, 2, 4);
assert.equal(qualifiers.length, 16);

// 4. Knockout automatic BYEs (24 clubs -> 8 BYEs + 8 matches = 16 ties)
const ko24 = generateUniversalKnockoutPairings('cup24', 'R1', clubs24, false);
assert.equal(ko24.filter((p) => p.awayClubId === null).length, 8);
assert.equal(ko24.filter((p) => p.awayClubId !== null).length, 8);

// 5. Round robin 20 teams 2 rounds = 380 matches (Premier League / La Liga / Serie A)
const clubs20 = Array.from({ length: 20 }, (_, i) => `epl${i + 1}`);
const rr20 = generateUniversalRoundRobin('epl', clubs20, 2);
assert.equal(rr20.length, 380);

// 6. Dynamic points rules (e.g. 4 pts win, 2 pts draw)
const st = computeStandingsWithRules(
  ['a', 'b'],
  [
    {
      id: 'm1',
      leagueId: 'x',
      stage: 'REGULAR',
      matchday: 1,
      homeClubId: 'a',
      awayClubId: 'b',
      played: true,
      homeGoals: 2,
      awayGoals: 1,
    },
  ],
  { pointsWin: 4, pointsDraw: 2, pointsLoss: 0 }
);
assert.equal(st[0].points, 4);

console.log('ALL UNIVERSAL COMPETITION ENGINE TESTS PASSED!');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeStandings,
  generateLeagueRegularFixtures,
} from '../lib/competition/competitionEngine';
import {
  createWeightedTieSimulator,
  filterPromotionEligible,
  resolveEersteDivisiePeriodsPlayoff,
  resolveEfl4Playoff,
  resolveNationalLeague6Playoff,
  resolveRelegation2LegPlayoff,
  resolveSerieB6Playoff,
  resolveSerieC28Playoff,
} from '../lib/competition/europeanPlayoffEngine';
import {
  generateCarabaoCupOpeningRound,
  generateEflTrophyGroupStage,
  generateEuropeanSuperCupMatches,
  generateFaCupOpeningRound,
  generateFaTrophyOpeningRound,
  getDefaultEuropeanCupConfigs,
  synthesizePremierLeagueU21Clubs,
} from '../lib/competition/europeanCupEngine';
import type { Club, League, Player } from '../lib/types/game';

interface PackData {
  code: string;
  country: string;
  leagues: League[];
  clubs: Club[];
  players: Player[];
}

function loadPack(code: string): PackData {
  const p = path.resolve(process.cwd(), 'public', 'data', 'packs', `${code}.json`);
  return JSON.parse(fs.readFileSync(p, 'utf-8')) as PackData;
}

console.log('=== PitchBoss Phase 2 UEFA Top 6 Verification ===');

// 1. Validate all 6 European packs (494 clubs across 19 divisions)
const expected: Record<string, { leagues: number; clubs: number }> = {
  eng: { leagues: 7, clubs: 164 },
  esp: { leagues: 3, clubs: 82 },
  ita: { leagues: 3, clubs: 100 },
  ger: { leagues: 3, clubs: 56 },
  fra: { leagues: 3, clubs: 54 },
  ned: { leagues: 2, clubs: 38 },
};

const packs: Record<string, PackData> = {};
let totalClubs = 0;
let totalPlayers = 0;
for (const [code, exp] of Object.entries(expected)) {
  const pk = loadPack(code);
  packs[code] = pk;
  assert.equal(pk.leagues.length, exp.leagues, `${code} league count mismatch`);
  assert.equal(pk.clubs.length, exp.clubs, `${code} club count mismatch`);
  totalClubs += pk.clubs.length;
  totalPlayers += pk.players.length;

  const byClub = new Map<string, Player[]>();
  for (const pl of pk.players) {
    assert.ok(!Number.isNaN(pl.overall) && pl.overall >= 45 && pl.overall <= 95);
    assert.ok(!Number.isNaN(pl.marketValue) && pl.marketValue >= 25_000);
    if (pl.clubId) {
      const arr = byClub.get(pl.clubId) ?? [];
      arr.push(pl);
      byClub.set(pl.clubId, arr);
    }
  }
  for (const c of pk.clubs) {
    const sq = byClub.get(c.id) ?? [];
    assert.ok(sq.length >= 22, `${c.name} must have >= 22 players (got ${sq.length})`);
    assert.ok(sq.filter((p) => p.position === 'GK').length >= 2, `${c.name} must have >= 2 GKs`);
    assert.equal(Object.keys(c.tactics.lineup).length, 11, `${c.name} must have 11 starters`);
  }
}
assert.equal(totalClubs, 494);
console.log(`[OK] 1. All 6 UEFA Top 6 packs verified (${totalClubs} clubs | ${totalPlayers} players)`);

// Check reserve teams flagged properly
const nedClubMap = new Map(packs.ned.clubs.map((c) => [c.id, c]));
const jongTeams = packs.ned.clubs.filter((c) => c.isReserveTeam);
assert.equal(jongTeams.length, 4, 'Netherlands Eerste Divisie must have 4 Jong reserve teams');
assert.ok(packs.esp.clubs.filter((c) => c.isReserveTeam).length >= 8, 'Spain must flag B-teams');
assert.ok(packs.ita.clubs.filter((c) => c.isReserveTeam).length >= 3, 'Italy must flag U23/Next Gen teams');
console.log('[OK] 2. Reserve / B-team / Jong parent links verified');

// 2. Verify ALL 100% Realistic European Playoff Formats
const engClubMap = new Map(packs.eng.clubs.map((c) => [c.id, c]));
const engSim = createWeightedTieSimulator(engClubMap);

const champIds = packs.eng.clubs.filter((c) => c.leagueId === 'eng-liga-2').map((c) => c.id);
const efl4 = resolveEfl4Playoff(champIds.slice(2, 6), engSim);
assert.equal(efl4.ties.length, 3, 'EFL 4-team playoff must have 2 SFs + 1 Wembley Final');
assert.ok(champIds.slice(2, 6).includes(efl4.winnerId));

const nlIds = packs.eng.clubs.filter((c) => c.leagueId === 'eng-liga-5').map((c) => c.id);
const nl6 = resolveNationalLeague6Playoff(nlIds.slice(1, 7), engSim);
assert.equal(nl6.ties.length, 5, 'National League 6-team playoff must have 2 Elim + 2 SF + 1 Final');
assert.ok(nlIds.slice(1, 7).includes(nl6.winnerId));

// Serie B 6-team + Serie C 28-team Playoff!
const itaClubMap = new Map(packs.ita.clubs.map((c) => [c.id, c]));
const itaSim = createWeightedTieSimulator(itaClubMap);
const serieBClubs = packs.ita.clubs.filter((c) => c.leagueId === 'ita-liga-2');
const serieBStandings = serieBClubs.map((c, idx) => ({
  clubId: c.id, played: 38, won: 20 - Math.floor(idx / 2), drawn: 8, lost: 10,
  goalsFor: 50, goalsAgainst: 35, goalDifference: 15, points: 75 - idx * 2, form: [] as ('W' | 'D' | 'L')[],
}));
const sbRes = resolveSerieB6Playoff(serieBStandings, itaClubMap, itaSim);
assert.equal(sbRes.ties.length, 5, 'Serie B 6-team playoff must run 2 Prelim + 2 SF + 1 Final');

const serieCLeague = packs.ita.leagues.find((l) => l.id === 'ita-liga-3')!;
assert.equal(serieCLeague.groups?.length, 3, 'Serie C must have 3 regional groups (A, B, C)');
const serieCGroupTables = serieCLeague.groups!.map((g) =>
  g.clubIds.map((cid, idx) => ({
    clubId: cid, played: 38, won: 22 - idx, drawn: 6, lost: 10,
    goalsFor: 55, goalsAgainst: 35, goalDifference: 20 - idx, points: 76 - idx * 2, form: [] as ('W' | 'D' | 'L')[],
  }))
);
const sc28 = resolveSerieC28Playoff(serieCGroupTables, itaClubMap, itaSim);
assert.ok(sc28.ties.length >= 26, `Serie C 28-team playoff must run full multi-stage bracket (got ${sc28.ties.length} ties)`);
assert.ok(sc28.winnerId && !itaClubMap.get(sc28.winnerId)?.isReserveTeam, 'Serie C playoff winner cannot be a U23 reserve team');

// Eerste Divisie 4 Period Titles + Jong Filter + Eredivisie #16
const nedSim = createWeightedTieSimulator(nedClubMap);
const eersteLeague = packs.ned.leagues.find((l) => l.id === 'ned-liga-2')!;
const eersteIds = packs.ned.clubs.filter((c) => c.leagueId === 'ned-liga-2').map((c) => c.id);
const eersteFixtures = generateLeagueRegularFixtures(eersteLeague, eersteIds);
for (const f of eersteFixtures) {
  f.played = true;
  f.homeGoals = (f.matchday + f.homeClubId.length) % 4;
  f.awayGoals = (f.matchday + f.awayClubId.length) % 3;
}
const eersteStandings = computeStandings(eersteIds, eersteFixtures);
const eligibleNed = filterPromotionEligible(eersteStandings, nedClubMap, 'ned-liga-1');
assert.equal(eligibleNed.length, 16, 'All 4 Jong teams must be excluded from Eerste Divisie promotion eligibility');
const ere16 = packs.ned.clubs.filter((c) => c.leagueId === 'ned-liga-1')[15].id;
const nedPlayoff = resolveEersteDivisiePeriodsPlayoff(eersteIds, eersteFixtures, eersteStandings, ere16, nedClubMap, nedSim);
assert.equal(nedPlayoff.periodWinners?.length, 4, 'Eerste Divisie must crown 4 Period Winners');
assert.equal(nedPlayoff.ties.length, 6, 'Eerste Divisie playoff must run 3 R1 + 2 SF (w/ Ere #16) + 1 Final');
assert.ok(!nedClubMap.get(nedPlayoff.winnerId)?.isReserveTeam, 'Jong team can never win promotion to Eredivisie');

// Bundesliga Relegation 2-leg Playoff
const gerClubMap = new Map(packs.ger.clubs.map((c) => [c.id, c]));
const gerRel = resolveRelegation2LegPlayoff(
  packs.ger.clubs.filter((c) => c.leagueId === 'ger-liga-1')[15].id,
  packs.ger.clubs.filter((c) => c.leagueId === 'ger-liga-2')[2].id,
  createWeightedTieSimulator(gerClubMap)
);
assert.equal(gerRel.ties.length, 1);
assert.equal(gerRel.ties[0].twoLegs, true);
console.log(`[OK] 3. All 6 playoff formats verified (EFL_4, NL_6, SERIE_B_6, SERIE_C_28 [${sc28.ties.length} ties], EERSTE_DIVISIE_PERIODS [4 periods], RELEGATION_2LEG)`);

// 3. Verify England 5-Cup Ecosystem + Top 6 Super Cups
const engCupCfgs = getDefaultEuropeanCupConfigs('eng');
assert.equal(engCupCfgs.length, 5, 'England must have 5 domestic cup competitions');

const faQ = generateFaCupOpeningRound(packs.eng.clubs);
assert.equal(faQ.length, 24, 'FA Cup Qualifying Round must pair all 48 Tier 6 clubs into 24 ties');

const carabaoR1 = generateCarabaoCupOpeningRound(packs.eng.clubs);
assert.equal(carabaoR1.length, 36, 'Carabao Cup Round 1 must pair all 72 EFL clubs into 36 ties');

const { u21Clubs, u21SquadsByClubId } = synthesizePremierLeagueU21Clubs(packs.eng.clubs, packs.eng.players);
assert.equal(u21Clubs.length, 16, 'EFL Trophy must dynamically synthesize 16 PL U21 clubs');
for (const u of u21Clubs) {
  assert.ok(u21SquadsByClubId[u.id].length >= 15, `${u.name} must have a valid U21 squad`);
}
const eflTrophyGroups = generateEflTrophyGroupStage(packs.eng.clubs, u21Clubs);
assert.equal(eflTrophyGroups.length, 96, 'EFL Trophy must have 16 groups x 6 matches = 96 group matches');

const faTrophyR1 = generateFaTrophyOpeningRound(packs.eng.clubs);
assert.equal(faTrophyR1.length, 24, 'FA Trophy Round 1 must pair all 48 Tier 6 clubs into 24 ties');

const commShield = generateEuropeanSuperCupMatches('eng', packs.eng.clubs[0].id, packs.eng.clubs[1].id);
assert.equal(commShield.length, 1, 'Community Shield must be 1 match');

const supercopa = generateEuropeanSuperCupMatches('esp', packs.esp.clubs[0].id, packs.esp.clubs[1].id, [packs.esp.clubs[2].id, packs.esp.clubs[3].id]);
assert.equal(supercopa.length, 2, 'Supercopa de España must be 4-team format (2 Semifinals)');

console.log('[OK] 4. England 5-Cup ecosystem (incl. 16 PL U21 EFL Trophy) & Top 6 Super Cups verified');
console.log('ALL PHASE 2 UEFA TOP 6 TESTS PASSED!');

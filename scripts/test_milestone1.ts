import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeStandings,
  generateLeagueRegularFixtures,
  generateLiga2PlayoffFixtures,
  resolveIndonesiaSeason,
} from '../lib/competition/competitionEngine';
import {
  applySubstitution,
  applyTacticChange,
  createLiveMatch,
  extractMatchSummary,
  simulateMatchInstant,
  stepMatchMinute,
} from '../lib/engine/matchEngine';
import type { Club, Player } from '../lib/types/game';
import { DatabaseSchema } from '../lib/types/gameSchemas';
import { formatMoney } from '../lib/utils/currency';
import { getPositionFit } from '../lib/utils/positions';

function runTests() {
  console.log('=== PitchBoss Milestone 1 Verification Suite ===\n');

  // 1. Validate public/data/database.json against Zod schema
  const dbPath = path.join(process.cwd(), 'public', 'data', 'database.json');
  const rawJson = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
  const db = DatabaseSchema.parse(rawJson);

  assert.equal(db.leagues.length, 2, 'Expected 2 leagues (Liga 1 & Liga 2)');
  const liga1 = db.leagues.find((l) => l.id === 'idn-liga-1')!;
  const liga2 = db.leagues.find((l) => l.id === 'idn-liga-2')!;
  assert.ok(liga1 && liga2);

  const liga1Clubs = db.clubs.filter((c) => c.leagueId === liga1.id);
  const liga2Clubs = db.clubs.filter((c) => c.leagueId === liga2.id);
  assert.equal(liga1Clubs.length, 18, 'Liga 1 should have 18 clubs');
  assert.equal(liga2Clubs.length, 20, 'Liga 2 should have 20 clubs');

  // Verify every club has 11 starters and >= 20 players
  const playersByClub = new Map<string, Player[]>();
  for (const p of db.players) {
    if (!p.clubId) continue;
    const list = playersByClub.get(p.clubId) ?? [];
    list.push(p);
    playersByClub.set(p.clubId, list);
  }
  for (const c of db.clubs) {
    const squad = playersByClub.get(c.id) ?? [];
    assert.ok(squad.length >= 20, `Club ${c.name} has too few players (${squad.length})`);
    assert.equal(Object.keys(c.tactics.lineup).length, 11, `Club ${c.name} must have 11 starters`);
  }

  // Verify variable secondary positions (0, 1, 2, 3) exist
  const secCounts = new Set(db.players.map((p) => p.secondaryPositions.length));
  assert.ok(secCounts.has(0) && secCounts.has(1) && secCounts.has(2) && secCounts.has(3), 'Expected variable secondary position counts (0..3)');
  console.log(`[PASS] Database Zod validation: ${db.clubs.length} clubs, ${db.players.length} players, variable secondary positions OK`);

  // 2. Test 13-position adaptability & penalty math
  const versatileCB = { position: 'CB' as const, secondaryPositions: ['CDM', 'LB', 'RB'] as ('CDM' | 'LB' | 'RB')[], adaptability: 90 };
  const rigidCB = { position: 'CB' as const, secondaryPositions: ['CDM'] as ('CDM')[], adaptability: 45 };

  assert.equal(getPositionFit(versatileCB, 'CB').multiplier, 1.0);
  assert.equal(getPositionFit(versatileCB, 'CDM').fit, 'SECONDARY');
  assert.equal(getPositionFit(versatileCB, 'LB').fit, 'SECONDARY');
  assert.equal(getPositionFit(versatileCB, 'RB').fit, 'SECONDARY');
  assert.ok(
    getPositionFit(versatileCB, 'CDM').multiplier > getPositionFit(rigidCB, 'CDM').multiplier,
    'Higher adaptability should yield better secondary-position effectiveness'
  );
  assert.equal(getPositionFit(versatileCB, 'ST').fit, 'OUT_OF_POSITION');
  assert.equal(getPositionFit(versatileCB, 'GK').multiplier, 0.35);
  console.log('[PASS] 13-position adaptability & out-of-position penalty logic OK');

  // 3. Test live step-by-step match with pause, substitution, and tactic change
  const persib = db.clubs.find((c) => c.id === 'persib')!;
  const persija = db.clubs.find((c) => c.id === 'persija')!;
  const persibSquad = playersByClub.get(persib.id)!;
  const persijaSquad = playersByClub.get(persija.id)!;

  const live = createLiveMatch(persib, persija, persibSquad, persijaSquad, { seed: 20250801 });
  while (live.minute < 55) {
    stepMatchMinute(live, { aiAutoSubsAway: true });
  }
  // Simulate user pause at minute 55 -> sub + tactic switch
  const starterOut = live.home.lineup['ST'];
  const benchIn = live.home.bench[0];
  const subOk = applySubstitution(live, 'HOME', starterOut, benchIn);
  assert.equal(subOk, true, 'User substitution should succeed');
  applyTacticChange(live, 'HOME', '4-2-3-1', 'ATT');
  assert.equal(live.home.formation, '4-2-3-1');
  assert.equal(live.home.mentality, 'ATT');

  while (!live.finished) {
    stepMatchMinute(live, { aiAutoSubsAway: true });
  }
  const summary = extractMatchSummary(live);
  assert.equal(live.minute, 90);
  assert.ok(summary.events.some((e) => e.type === 'SUBSTITUTION'));
  assert.ok(summary.events.some((e) => e.type === 'TACTIC_CHANGE'));
  assert.equal(summary.stats.possession[0] + summary.stats.possession[1], 100);
  console.log(
    `[PASS] Live match pause/sub/tactic change OK (Persib ${summary.homeGoals}-${summary.awayGoals} Persija, Shots ${summary.stats.shots[0]}-${summary.stats.shots[1]}, xG ${summary.stats.xg[0]}-${summary.stats.xg[1]})`
  );

  // 4. Statistical realism check (40 matches: Liga 1 top club vs Liga 2 bottom club)
  const persipal = db.clubs.find((c) => c.id === 'persipal')!;
  const persipalSquad = playersByClub.get(persipal.id)!;
  let strongWins = 0;
  let totalGoals = 0;
  const N = 40;
  for (let i = 0; i < N; i++) {
    const res = simulateMatchInstant(persib, persipal, persibSquad, persipalSquad, { seed: 1000 + i });
    if (res.homeGoals > res.awayGoals) strongWins++;
    totalGoals += res.homeGoals + res.awayGoals;
  }
  const avgGoals = totalGoals / N;
  assert.ok(strongWins >= 22, `Expected stronger club to win majority of matches (got ${strongWins}/${N})`);
  assert.ok(avgGoals >= 1.5 && avgGoals <= 4.5, `Expected realistic avg goals/match (got ${avgGoals.toFixed(2)})`);
  console.log(`[PASS] Match Engine realism (${N} matches): Persib won ${strongWins}/${N}, avg goals/match = ${avgGoals.toFixed(2)}`);

  // 5. Full Indonesia Season Simulation (Liga 1 34 MD + Liga 2 Groups + Playoffs)
  const clubMap = new Map<string, Club>(db.clubs.map((c) => [c.id, c]));

  const l1Fixtures = generateLeagueRegularFixtures(liga1, liga1Clubs.map((c) => c.id));
  assert.equal(l1Fixtures.length, 306, 'Liga 1 (18 clubs) must have 306 fixtures');

  const l2Fixtures = generateLeagueRegularFixtures(liga2, liga2Clubs.map((c) => c.id));
  assert.equal(l2Fixtures.length, 180, 'Liga 2 (2 groups of 10) must have 180 group fixtures');

  let seed = 9000;
  for (const f of [...l1Fixtures, ...l2Fixtures]) {
    const hClub = clubMap.get(f.homeClubId)!;
    const aClub = clubMap.get(f.awayClubId)!;
    const res = simulateMatchInstant(
      hClub,
      aClub,
      playersByClub.get(hClub.id)!,
      playersByClub.get(aClub.id)!,
      { seed: seed++ }
    );
    f.played = true;
    f.homeGoals = res.homeGoals;
    f.awayGoals = res.awayGoals;
  }

  const l1Table = computeStandings(liga1Clubs.map((c) => c.id), l1Fixtures);
  assert.equal(l1Table.length, 18);
  assert.equal(l1Table[0].played, 34);

  const westGroup = liga2.groups!.find((g) => g.id === 'idn-liga-2-west')!;
  const eastGroup = liga2.groups!.find((g) => g.id === 'idn-liga-2-east')!;
  const l2WestTable = computeStandings(westGroup.clubIds, l2Fixtures.filter((f) => f.groupId === westGroup.id));
  const l2EastTable = computeStandings(eastGroup.clubIds, l2Fixtures.filter((f) => f.groupId === eastGroup.id));
  assert.equal(l2WestTable[0].played, 18);
  assert.equal(l2EastTable[0].played, 18);

  const playoffs = generateLiga2PlayoffFixtures(liga2.id, l2WestTable, l2EastTable);
  assert.equal(playoffs.length, 3, 'Liga 2 playoffs should have Final, Promotion Playoff, and Relegation Playoff');

  for (const pf of playoffs) {
    const hClub = clubMap.get(pf.homeClubId)!;
    const aClub = clubMap.get(pf.awayClubId)!;
    const res = simulateMatchInstant(
      hClub,
      aClub,
      playersByClub.get(hClub.id)!,
      playersByClub.get(aClub.id)!,
      { seed: seed++, neutralVenue: true, allowPenalties: true }
    );
    pf.played = true;
    pf.homeGoals = res.homeGoals;
    pf.awayGoals = res.awayGoals;
    pf.penalties = res.penalties;
  }

  const resolution = resolveIndonesiaSeason(l1Table, l2WestTable, l2EastTable, playoffs);
  assert.equal(resolution.relegatedFromLiga1.length, 3);
  assert.equal(resolution.promotedToLiga1.length, 3);
  assert.equal(resolution.relegatedFromLiga2.length, 3);

  console.log('[PASS] Full Season Simulation (Liga 1 + Liga 2 Regional Groups + Playoffs):');
  console.log(`       Liga 1 Champion  : ${clubMap.get(resolution.liga1Champion)?.name} (${l1Table[0].points} pts)`);
  console.log(`       Relegated Liga 1 : ${resolution.relegatedFromLiga1.map((id) => clubMap.get(id)?.name).join(', ')}`);
  console.log(`       Liga 2 Champion  : ${clubMap.get(resolution.liga2Champion)?.name}`);
  console.log(`       Promoted -> L1   : ${resolution.promotedToLiga1.map((id) => clubMap.get(id)?.name).join(', ')}`);
  console.log(`       Relegated Liga 2 : ${resolution.relegatedFromLiga2.map((id) => clubMap.get(id)?.name).join(', ')}`);

  // 6. Currency formatter smoke test
  assert.ok(formatMoney(250_000, 'IDR').startsWith('Rp '));
  assert.equal(formatMoney(250_000, 'EUR'), '€250K');
  assert.ok(formatMoney(250_000, 'GBP').startsWith('£'));
  assert.ok(formatMoney(250_000, 'USD').startsWith('$'));
  console.log('[PASS] Multi-currency formatter (EUR/GBP/USD/IDR) OK\n');
  console.log('ALL MILESTONE 1 CHECKS PASSED!');
}

runTests();

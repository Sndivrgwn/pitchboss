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
  applyEndOfSeasonDevelopment,
  buildCountryNamePools,
  maintainAnnualYouthPopulation,
  MIN_SQUAD_SIZE,
  runAIClubManagement,
  type ClubSeasonSpend,
  type PlayerClubHistoryEntry,
} from '../lib/engine/managementEngine';
import {
  applySubstitution,
  applyTacticChange,
  createLiveMatch,
  simulateMatchWeightedFast,
  stepMatchMinute,
} from '../lib/engine/matchEngine';
import { TRANSLATIONS } from '../lib/i18n/translations';
import {
  pruneClubFinishHistory,
  prunePlayerHistoryForActive,
  repairLeagueParticipantCounts,
} from '../lib/store/storeHelpers';
import type { ClubSeasonFinishEntry } from '../lib/db/dexie';
import type { Club, League, Player } from '../lib/types/game';
import {
  compressJsonToGzip,
  decompressSavePayload,
  isGzipPayload,
} from '../lib/utils/saveCompression';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      assert.equal(typeof v, 'string', `Expected string translation at ${full}`);
      assert.ok((v as string).trim().length > 0, `Empty translation string at ${full}`);
      keys.push(full);
    }
  }
  return keys.sort();
}

async function main() {
  console.log('=== PitchBoss Architecture, Save Compression, i18n & 5-Season Soak Suite ===');

  // 1. i18n Key Tree Parity & Non-Empty Check
  const idKeys = collectKeys(TRANSLATIONS.id as unknown as Record<string, unknown>);
  const enKeys = collectKeys(TRANSLATIONS.en as unknown as Record<string, unknown>);
  assert.deepEqual(idKeys, enKeys, 'Indonesian and English translation dictionaries must match 1:1');
  console.log(`[OK] 1. Bilingual i18n parity verified (${idKeys.length} translation keys across ID & EN)`);

  // Load Indonesia pack for realistic match, compression & multi-season soak tests
  const idnPath = path.resolve(process.cwd(), 'public', 'data', 'packs', 'idn.json');
  const idnPack = JSON.parse(fs.readFileSync(idnPath, 'utf-8')) as {
    leagues: League[];
    clubs: Club[];
    players: Player[];
  };

  // 2. GZIP Save Compression & Decompression Roundtrip
  const samplePayload = JSON.stringify({
    clubId: idnPack.clubs[0].id,
    season: '2025/2026',
    leagues: idnPack.leagues,
    clubs: idnPack.clubs,
    players: idnPack.players,
  });
  const rawByteLen = Buffer.byteLength(samplePayload, 'utf-8');
  const compressed = await compressJsonToGzip(samplePayload);
  assert.equal(isGzipPayload(compressed), true, 'Compressed output must carry GZIP magic header');
  const ratioPct = ((1 - compressed.byteLength / rawByteLen) * 100).toFixed(1);
  assert.ok(
    compressed.byteLength < rawByteLen * 0.35,
    `Expected >65% GZIP size reduction, got ${ratioPct}%`
  );
  const restoredFromGz = await decompressSavePayload(compressed);
  assert.equal(restoredFromGz, samplePayload, 'Decompressed GZIP must match original JSON byte-for-byte');
  const plainBytes = new TextEncoder().encode(samplePayload);
  const restoredFromPlainBytes = await decompressSavePayload(plainBytes);
  assert.equal(restoredFromPlainBytes, samplePayload, 'Plain UTF-8 bytes must decode seamlessly');
  console.log(
    `[OK] 2. GZIP save compression roundtrip: ${(rawByteLen / 1024).toFixed(1)} KB -> ${(
      compressed.byteLength / 1024
    ).toFixed(1)} KB (-${ratioPct}%)`
  );

  // 3. Bilingual Live Match Engine Commentary ('id' vs 'en')
  const home = structuredClone(idnPack.clubs[0]);
  const away = structuredClone(idnPack.clubs[1]);
  const homeSquad = structuredClone(idnPack.players.filter((p) => p.clubId === home.id));
  const awaySquad = structuredClone(idnPack.players.filter((p) => p.clubId === away.id));

  const matchEn = createLiveMatch(home, away, homeSquad, awaySquad, { seed: 4242, language: 'en' });
  assert.ok(matchEn.events[0].commentary.includes('host'), 'EN kickoff should use English commentary');
  applyTacticChange(matchEn, 'HOME', '4-4-2', 'ATT');
  assert.ok(
    matchEn.events[matchEn.events.length - 1].commentary.includes('Tactical switch'),
    'EN tactic switch should use English commentary'
  );
  const starterId = Object.values(matchEn.home.lineup)[1];
  const benchId = matchEn.home.bench.find((bid) => matchEn.home.playersById[bid]?.position !== 'GK');
  if (starterId && benchId) {
    applySubstitution(matchEn, 'HOME', starterId, benchId);
    assert.ok(
      matchEn.events[matchEn.events.length - 1].commentary.includes('Substitution'),
      'EN substitution should use English commentary'
    );
  }
  while (!matchEn.finished) {
    stepMatchMinute(matchEn, { language: 'en' });
  }
  const ftEn = matchEn.events[matchEn.events.length - 1];
  assert.ok(ftEn.commentary.includes('Full-time whistle!'), 'EN fulltime should use English commentary');

  const matchId = createLiveMatch(home, away, homeSquad, awaySquad, { seed: 4242, language: 'id' });
  assert.ok(matchId.events[0].commentary.includes('menjamu'), 'ID kickoff should use Indonesian commentary');
  while (!matchId.finished) {
    stepMatchMinute(matchId, { language: 'id' });
  }
  const ftId = matchId.events[matchId.events.length - 1];
  assert.ok(ftId.commentary.includes('Peluit panjang berbunyi!'), 'ID fulltime should use Indonesian commentary');
  console.log('[OK] 3. Live match commentary verified in both Indonesian (ID) and English (EN)');

  // 4. 5-Season Multi-Season Simulation Soak & Domain Invariants
  const leagues = structuredClone(idnPack.leagues);
  const clubs = structuredClone(idnPack.clubs);
  let players = structuredClone(idnPack.players);
  const userClubId = clubs[0].id;
  const baseCounts = { 'idn-liga-1': 18, 'idn-liga-2': 20 };

  buildCountryNamePools(players);
  const activeLeagueIds = new Set(leagues.map((l) => l.id));
  const clubSpendBySeason: Record<string, Record<string, ClubSeasonSpend>> = {};
  let playerHistory: Record<string, PlayerClubHistoryEntry[]> = {};
  let clubFinishHistory: Record<string, ClubSeasonFinishEntry[]> = {};

  for (let sIdx = 0; sIdx < 5; sIdx++) {
    const seasonLabel = `${2025 + sIdx}/${2026 + sIdx}`;
    const fixtures = leagues.flatMap((lg) =>
      generateLeagueRegularFixtures(
        lg,
        clubs.filter((c) => c.leagueId === lg.id).map((c) => c.id)
      )
    );
    const clubMap = new Map(clubs.map((c) => [c.id, c]));
    const maxMd = fixtures.reduce((m, f) => Math.max(m, f.matchday), 0);

    for (let md = 1; md <= maxMd; md++) {
      const squadsByClub = new Map<string, Player[]>();
      for (const p of players) {
        if (!p.clubId) continue;
        const list = squadsByClub.get(p.clubId) ?? [];
        list.push(p);
        squadsByClub.set(p.clubId, list);
      }

      for (const f of fixtures) {
        if (f.played || f.matchday !== md) continue;
        const hc = clubMap.get(f.homeClubId)!;
        const ac = clubMap.get(f.awayClubId)!;
        const res = simulateMatchWeightedFast(
          hc,
          ac,
          squadsByClub.get(hc.id) ?? [],
          squadsByClub.get(ac.id) ?? []
        );
        f.played = true;
        f.homeGoals = res.homeGoals;
        f.awayGoals = res.awayGoals;
      }

      if (md % 4 === 1) {
        runAIClubManagement(
          clubs,
          players,
          userClubId,
          seasonLabel,
          md,
          undefined,
          activeLeagueIds,
          clubSpendBySeason,
          playerHistory
        );
      }
    }

    // End-of-season resolution & Liga 1 / Liga 2 promotion-relegation
    const liga1 = leagues.find((l) => l.id === 'idn-liga-1')!;
    const liga2 = leagues.find((l) => l.id === 'idn-liga-2')!;
    const l1Table = computeStandings(
      clubs.filter((c) => c.leagueId === 'idn-liga-1').map((c) => c.id),
      fixtures.filter((f) => f.leagueId === 'idn-liga-1')
    );
    const westIds = liga2.groups?.[0]?.clubIds ?? [];
    const eastIds = liga2.groups?.[1]?.clubIds ?? [];
    const l2Fixes = fixtures.filter((f) => f.leagueId === 'idn-liga-2');
    const westTable = computeStandings(westIds, l2Fixes);
    const eastTable = computeStandings(eastIds, l2Fixes);
    const playoffs = generateLiga2PlayoffFixtures('idn-liga-2', westTable, eastTable, 19);
    for (const pf of playoffs) {
      const hc = clubMap.get(pf.homeClubId)!;
      const ac = clubMap.get(pf.awayClubId)!;
      const r = simulateMatchWeightedFast(
        hc,
        ac,
        players.filter((p) => p.clubId === hc.id),
        players.filter((p) => p.clubId === ac.id),
        { neutralVenue: true, allowPenalties: true }
      );
      pf.played = true;
      pf.homeGoals = r.homeGoals;
      pf.awayGoals = r.awayGoals;
      pf.penalties = r.penalties;
    }
    assert.ok(liga1 && liga2);
    const res = resolveIndonesiaSeason(l1Table, westTable, eastTable, playoffs);
    for (const cid of res.promotedToLiga1) {
      const c = clubMap.get(cid);
      if (c) c.leagueId = 'idn-liga-1';
    }
    for (const cid of res.relegatedFromLiga1) {
      const c = clubMap.get(cid);
      if (c) c.leagueId = 'idn-liga-2';
    }

    repairLeagueParticipantCounts(clubs, leagues, null, userClubId, baseCounts);

    // Record simulated club finish history to verify pruning
    for (const c of clubs) {
      clubFinishHistory[c.id] = [
        {
          season: seasonLabel,
          leagueId: c.leagueId,
          leagueName: c.leagueId,
          rank: 1,
          totalTeams: 18,
          points: 50,
          avgXiOvr: 70,
          avgSquadOvr: 68,
        },
        ...(clubFinishHistory[c.id] ?? []),
      ];
    }
    clubFinishHistory = pruneClubFinishHistory(clubFinishHistory, userClubId, 3, 10);

    let retiredCount = 0;
    const remainingPlayers: Player[] = [];
    for (const p of players) {
      p.age += 1;
      if (p.age >= 39) {
        retiredCount += 1;
        continue;
      }
      const pClub = p.clubId ? clubMap.get(p.clubId) : undefined;
      applyEndOfSeasonDevelopment(
        p,
        p.seasonStats.appearances,
        p.seasonStats.avgRating,
        p.seasonStats.goals + p.seasonStats.assists,
        {
          leagueId: pClub?.leagueId,
          trainingLevel: pClub?.facilities.training,
          clubReputation: pClub?.reputation,
        }
      );
      p.stamina = 100;
      p.seasonStats = {
        appearances: 0,
        starts: 0,
        subAppearances: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        avgRating: 0,
      };
      remainingPlayers.push(p);
    }
    players = remainingPlayers;
    maintainAnnualYouthPopulation(
      clubs,
      players,
      `${2026 + sIdx}/${2027 + sIdx}`,
      userClubId,
      retiredCount,
      activeLeagueIds
    );
    playerHistory = prunePlayerHistoryForActive(
      playerHistory,
      new Set(players.map((p) => p.id))
    );

    // Domain Invariant Assertions after Season sIdx + 1
    const l1Count = clubs.filter((c) => c.leagueId === 'idn-liga-1').length;
    const l2Count = clubs.filter((c) => c.leagueId === 'idn-liga-2').length;
    assert.equal(l1Count, 18, `Season ${seasonLabel}: Liga 1 must maintain exactly 18 clubs`);
    assert.equal(l2Count, 20, `Season ${seasonLabel}: Liga 2 must maintain exactly 20 clubs`);

    for (const c of clubs) {
      assert.ok(Number.isFinite(c.budget), `Club ${c.id} budget became NaN/Infinity`);
      assert.ok(Number.isFinite(c.wageBudget) && c.wageBudget > 0, `Club ${c.id} invalid wageBudget`);
      assert.ok(
        Number.isFinite(c.reputation) && c.reputation >= 1 && c.reputation <= 100,
        `Club ${c.id} reputation out of range: ${c.reputation}`
      );
      if (activeLeagueIds.has(c.leagueId)) {
        const sqLen = players.filter((p) => p.clubId === c.id).length;
        assert.ok(
          sqLen >= MIN_SQUAD_SIZE,
          `Season ${seasonLabel}: Club ${c.name} fell below MIN_SQUAD_SIZE (${sqLen} < ${MIN_SQUAD_SIZE})`
        );
      }
    }

    for (const p of players) {
      assert.ok(
        Number.isFinite(p.overall) && p.overall >= 30 && p.overall <= 99,
        `Player ${p.id} invalid OVR: ${p.overall}`
      );
      assert.ok(
        Number.isFinite(p.potential) && p.potential >= p.overall && p.potential <= 99,
        `Player ${p.id} invalid Potential: ${p.potential} (OVR ${p.overall})`
      );
      assert.ok(Number.isFinite(p.marketValue) && p.marketValue >= 0, `Player ${p.id} invalid MV`);
      assert.ok(Number.isFinite(p.wage) && p.wage > 0, `Player ${p.id} invalid wage`);
      assert.ok(Number.isFinite(p.stamina), `Player ${p.id} NaN stamina`);
    }
  }

  // Verify clubFinishHistory pruning kept all 5 seasons for userClubId while capping AI clubs at 3
  assert.equal(clubFinishHistory[userClubId].length, 5, 'User club history must retain all 5 seasons');
  const sampleAiClub = clubs.find((c) => c.id !== userClubId)!;
  assert.equal(clubFinishHistory[sampleAiClub.id].length, 3, 'AI club history must prune cleanly to cap');

  console.log(
    `[OK] 4. 5-Season soak test passed: 0 NaN/Infinity, exact league sizes (18/20), all active squads >= ${MIN_SQUAD_SIZE}, pruning verified (${players.length} active players)`
  );
  console.log('\nALL ARCHITECTURE & INVARIANT SOAK CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

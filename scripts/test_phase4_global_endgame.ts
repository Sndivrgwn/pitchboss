import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeGlobalWorldClubRankings,
  generateCrossContinentJobOffers,
  generateFifaIntercontinentalCup,
  resolveFifaIntercontinentalCup,
} from '../lib/competition/globalEndgameEngine';
import { getCountryByLeagueId, getCountryConfederation } from '../lib/constants/countries';
import type { ManagerProfile } from '../lib/engine/managementEngine';
import type { Club, League, Player } from '../lib/types/game';

console.log('=== PitchBoss Phase 4 Global Endgame Verification (102 Nations) ===');

const idxPath = path.resolve(process.cwd(), 'public', 'data', 'packs', 'index.json');
const manifest = JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as {
  packs: { code: string; file: string }[];
};
assert.equal(manifest.packs.length, 102, 'World database must contain all 102 nations');

const allLeagues: League[] = [];
const allClubs: Club[] = [];
const allPlayers: Player[] = [];
for (const pk of manifest.packs) {
  const data = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public' + pk.file), 'utf-8'));
  allLeagues.push(...data.leagues);
  allClubs.push(...data.clubs);
  allPlayers.push(...data.players);
}
const clubMap = new Map(allClubs.map((c) => [c.id, c]));
const leagueNameById = new Map(allLeagues.map((l) => [l.id, l.name]));
console.log(`[OK] 1. Loaded full world DB: 102 nations | ${allLeagues.length} leagues | ${allClubs.length} clubs | ${allPlayers.length} players`);

// 2. FIFA Intercontinental Cup (UCL Champion vs ACLE Champion)
const uclChamp = allClubs.find((c) => c.id === 'real-madrid') ?? allClubs.find((c) => c.leagueId === 'eng-liga-1')!;
const acleChamp = allClubs.find((c) => c.id === 'al-hilal') ?? allClubs.find((c) => c.leagueId === 'sau-liga-1')!;
const icMatch = generateFifaIntercontinentalCup('2025/2026', uclChamp.id, acleChamp.id);
const { match: icResolved, record: icRecord } = resolveFifaIntercontinentalCup(icMatch, clubMap);
assert.equal(icResolved.played, true);
assert.ok(icResolved.winnerId === uclChamp.id || icResolved.winnerId === acleChamp.id);
assert.ok(icRecord.scoreLabel.includes('-'));
console.log(`[OK] 2. FIFA Intercontinental Cup: ${uclChamp.name} vs ${acleChamp.name} -> Winner: ${icRecord.winnerClubName} (${icRecord.scoreLabel})`);

// 3. Cross-Continent Manager Career Job Offers (AFC <-> UEFA)
const persib = allClubs.find((c) => c.id === 'persib') ?? allClubs.find((c) => c.leagueId === 'idn-liga-1')!;
const risingAsianManager: ManagerProfile = {
  name: 'Pelatih Nusantara',
  level: 5,
  xp: 1200,
  reputation: 74,
  matchesManaged: 110,
  wins: 72,
  draws: 20,
  losses: 18,
  trophies: ['Liga 1', 'Piala Indonesia', 'ACL2'],
  clubsManaged: [persib.name],
};
const asiaToEuroOffers = generateCrossContinentJobOffers(
  risingAsianManager,
  persib,
  allClubs,
  leagueNameById
);
assert.ok(asiaToEuroOffers.length >= 3, 'Successful Asian manager must receive multi-club offers');
const euroOffers = asiaToEuroOffers.filter(
  (o) => getCountryConfederation(getCountryByLeagueId(o.leagueId)) === 'UEFA'
);
assert.ok(euroOffers.length >= 1, 'Successful Asian manager (rep 74) must receive cross-continent UEFA offers');
assert.ok(
  asiaToEuroOffers.every((o) => !clubMap.get(o.clubId)?.isReserveTeam),
  'Job offers must never include reserve/Jong/B-team clubs'
);
console.log(`[OK] 3. Cross-Continent Manager Career verified (Asian rep 74 got UEFA offers: ${euroOffers.map((o) => o.clubName).join(', ')})`);

// 4. Unified Global Club Power Rankings across ALL 102 nations (AFC + UEFA)
const worldRankings = computeGlobalWorldClubRankings({
  clubs: allClubs,
  players: allPlayers,
  leagues: allLeagues,
  uefaChampionsHistory: [{ season: '2025/2026', competitionId: 'UCL', clubId: uclChamp.id, clubName: uclChamp.name }],
  afcChampionsHistory: [{ season: '2025/2026', competitionId: 'ACLE', clubId: acleChamp.id, clubName: acleChamp.name }],
  intercontinentalHistory: [icRecord],
});
assert.ok(worldRankings.length >= 1700, `Expected >= 1700 ranked senior clubs (got ${worldRankings.length})`);
assert.equal(worldRankings[0].confederation, 'UEFA', 'World #1 club must be an elite UEFA giant');
assert.ok(worldRankings.every((r) => !Number.isNaN(r.points) && Number.isFinite(r.points)));
const topAfc = worldRankings.find((r) => r.confederation === 'AFC')!;
console.log(`[OK] 4. Global World Club Rankings (${worldRankings.length} clubs):`);
console.log(`   Top 5 World: ${worldRankings.slice(0, 5).map((r) => `#${r.rank} ${r.clubName} (${r.xiOvr})`).join(' | ')}`);
console.log(`   Top AFC Club: #${topAfc.rank} ${topAfc.clubName} (${topAfc.countryName}, XI OVR ${topAfc.xiOvr})`);

console.log('ALL PHASE 4 GLOBAL ENDGAME TESTS PASSED!');

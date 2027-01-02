import assert from 'node:assert/strict';
import { ECONOMY_BALANCE } from '../lib/constants/economyBalance';
import {
  applyConstructionCompleteFanBoost,
  applyPostMatchFanUpdate,
  computeMatchBonusMotivationWeight,
  computeMatchPlayerBonusEur,
  computeStadiumMetrics,
  computeTotalSectorCapacity,
  ensureClubFanState,
  ensureStadiumSectors,
  estimateConstructionDates,
  estimateMatchAttendance,
  getClubFanSummary,
  getFacilityConstructionWeeks,
  getStadiumSectorUpgradeCost,
  getStadiumSectorUpgradeWeeks,
  MAX_STADIUM_CAPACITY,
  runAIClubManagement,
} from '../lib/engine/managementEngine';
import type { Club, ConstructionProject, Player } from '../lib/types/game';

console.log('=== PitchBoss Stadium 2.5D, Fans, Custom Bonus & Calendar Construction Test ===');

const club: Club = {
  id: 'persib-test',
  name: 'Persib Test',
  shortCode: 'PSB',
  leagueId: 'idn-liga-1',
  primaryColor: '#1D4ED8',
  secondaryColor: '#FFFFFF',
  reputation: 72,
  budget: 15_000_000,
  wageBudget: 150_000,
  stadiumName: 'GBLA Arena',
  stadiumCapacity: 38_000,
  facilities: { stadium: 10, training: 6, academy: 6, commercial: 6 },
  tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
};

// 1. 8-Sector Modular Stadium & Closed Capacity During Construction
const sectors = ensureStadiumSectors(club);
club.stadiumSectors = { ...sectors };
const baseMetrics = computeStadiumMetrics(club, []);
assert.ok(baseMetrics.totalCapacity > 30_000, 'Should derive realistic 8-sector capacity');
assert.equal(baseMetrics.closedCapacity, 0);
assert.equal(baseMetrics.activeCapacity, baseMetrics.totalCapacity);
assert.equal(baseMetrics.hasEnclosedBowl, true, 'All 4 corners >= Tier 1 should activate Enclosed Bowl');

// Max all Tier 5 equals exact MAX_STADIUM_CAPACITY (115,000)
const maxCap = computeTotalSectorCapacity({
  NORTH: 5, SOUTH: 5, EAST: 5, WEST: 5, NW: 5, NE: 5, SW: 5, SE: 5,
});
assert.equal(maxCap, MAX_STADIUM_CAPACITY, 'All Tier 5 sectors must sum to exact 115,000');

// Closed capacity during active renovation of WEST stand
const westProject: ConstructionProject = {
  id: 'proj-west',
  targetType: 'STADIUM_SECTOR',
  sectorId: 'WEST',
  label: 'Tribun Barat Tier 4',
  fromLevel: sectors.WEST,
  toLevel: sectors.WEST + 1,
  totalWeeks: 18,
  remainingWeeks: 10,
  startedSeason: '2025/2026',
  startedMatchday: 5,
  startedDateLabel: '6 Sep 2025',
  estimatedCompletionLabel: '10 Jan 2026',
  costEur: getStadiumSectorUpgradeCost('WEST', sectors.WEST) ?? 1_000_000,
};
const renoMetrics = computeStadiumMetrics(club, [westProject]);
assert.ok(renoMetrics.closedCapacity > 0, 'Renovating WEST stand must close its capacity');
assert.equal(
  renoMetrics.activeCapacity,
  renoMetrics.totalCapacity - renoMetrics.closedCapacity,
  'Active capacity must subtract closed renovation capacity'
);
const attOpen = estimateMatchAttendance(club, 8, ['W', 'W', 'W'], 1, 'LEAGUE', []);
const attClosed = estimateMatchAttendance(club, 8, ['W', 'W', 'W'], 1, 'LEAGUE', [westProject]);
assert.ok(attClosed.capacity < attOpen.capacity, 'Attendance capacity must drop while stand is closed');
assert.ok(attClosed.expectedFans < attOpen.expectedFans, 'Expected fans must drop while stand is closed');
console.log('[OK] 1. 8-sector stadium capacity, Enclosed Bowl, and closed renovation seats verified');

// 2. Calendar Construction Duration & Dates
assert.ok(getStadiumSectorUpgradeWeeks('WEST', 4) >= 20, 'Tier 5 main stand should take ~6 months');
assert.ok(getStadiumSectorUpgradeWeeks('NW', 0) >= 4, 'Corner tier 1 should take ~1 month');
assert.ok(getFacilityConstructionWeeks('training', 15) >= 20, 'High-level facility takes 5+ months');
const dates = estimateConstructionDates('2025/2026', 10, 16, 34, 'id');
assert.ok(dates.startedDateLabel.length > 5 && dates.estimatedCompletionLabel.length > 5);
console.log(`[OK] 2. Calendar construction dates verified (${dates.startedDateLabel} -> ${dates.estimatedCompletionLabel})`);

// 3. Custom Match Bonus Risk vs Reward
const lowW = computeMatchBonusMotivationWeight(ECONOMY_BALANCE.matchBonusPresets.LOW);
const normW = computeMatchBonusMotivationWeight(ECONOMY_BALANCE.matchBonusPresets.NORMAL);
const highW = computeMatchBonusMotivationWeight(ECONOMY_BALANCE.matchBonusPresets.HIGH);
assert.ok(lowW < 0 && Math.abs(normW) < 0.05 && highW > 0.7, 'Bonus motivation must scale LOW < NORMAL < HIGH');
const lowPay = computeMatchPlayerBonusEur(100_000, 'W', true, ECONOMY_BALANCE.matchBonusPresets.LOW);
const highPay = computeMatchPlayerBonusEur(100_000, 'W', true, ECONOMY_BALANCE.matchBonusPresets.HIGH);
assert.ok(highPay > lowPay * 4, 'All-In win+clean-sheet bonus must cost significantly more than Frugal');
console.log(`[OK] 3. Custom Match Bonus verified (LOW=${lowW} €${lowPay}, HIGH=${highW} €${highPay})`);

// 4. Fanbase & Fan Mood System
const initFans = ensureClubFanState(club);
assert.ok(initFans.fanbase >= 10_000 && initFans.fanHappiness === 68);
applyPostMatchFanUpdate(club, 'W', true, 3, 0, 1.0);
assert.ok((club.fanHappiness ?? 0) > 68, 'Big home win should boost fan happiness');
const beforeProtest = club.fanHappiness ?? 70;
applyPostMatchFanUpdate(club, 'L', true, 0, 3, 1.5);
assert.ok((club.fanHappiness ?? 0) <= beforeProtest - 10, 'Heavy home loss + overpriced tickets should drop mood sharply');
const beforeBoost = club.fanHappiness ?? 50;
applyConstructionCompleteFanBoost(club, true, 'Tribun Barat Tier 4');
assert.ok((club.fanHappiness ?? 0) > beforeBoost, 'Completing a stadium stand should boost fan mood');
const fanSummary = getClubFanSummary(club);
assert.ok(fanSummary.attendanceMult > 0 && fanSummary.merchMult > 0);
console.log(`[OK] 4. Fanbase & Fan Mood verified (${fanSummary.fanbase} fans, ${fanSummary.fanHappiness}% ${fanSummary.moodLabelId})`);

// 5. AI Clubs ONLY upgrade Academy (never stadium, training, commercial)
const aiClub: Club = {
  ...club,
  id: 'ai-rich',
  budget: 50_000_000,
  facilities: { stadium: 8, training: 8, academy: 8, commercial: 8 },
};
const dummyPlayers: Player[] = Array.from({ length: 30 }, (_, i) => ({
  id: `p-${i}`,
  clubId: 'ai-rich',
  name: `AI Player ${i}`,
  age: 24,
  nationality: 'IDN',
  position: i < 3 ? 'GK' : 'CM',
  secondaryPositions: [],
  adaptability: 70,
  stats: { atk: 65, mid: 65, def: 65, gk: 65 },
  overall: 65,
  potential: 70,
  stamina: 95,
  morale: 75,
  form: 75,
  marketValue: 500_000,
  wage: 3_000,
  contractYears: 3,
  injuryWeeks: 0,
  yellowCards: 0,
  redCards: 0,
  suspendedMatches: 0,
  seasonStats: { appearances: 0, goals: 0, assists: 0, cleanSheets: 0, avgRating: 7.0 },
}));
for (let md = 4; md <= 32; md += 4) {
  runAIClubManagement([aiClub], dummyPlayers, 'other-user', `2025/2026-${md}`, md);
}
assert.equal(aiClub.facilities.stadium, 8, 'AI must NEVER upgrade stadium');
assert.equal(aiClub.facilities.training, 8, 'AI must NEVER upgrade training');
assert.equal(aiClub.facilities.commercial, 8, 'AI must NEVER upgrade commercial');
assert.ok(aiClub.facilities.academy >= 9, 'AI should still upgrade Youth Academy');
console.log(`[OK] 5. AI facility lock verified (stadium=${aiClub.facilities.stadium}, training=${aiClub.facilities.training}, commercial=${aiClub.facilities.commercial}, academy=${aiClub.facilities.academy})`);

console.log('\nALL STADIUM, FANS, BONUS & CONSTRUCTION CHECKS PASSED!');

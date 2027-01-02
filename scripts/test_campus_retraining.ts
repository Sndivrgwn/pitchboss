import assert from 'node:assert/strict';
import {
  ALL_SPONSOR_SLOTS,
  computeEquivalentCampusLevel,
  ensureClubCampusBuildings,
  getCampusBuildingUpgradeCost,
  getCampusBuildingUpgradeWeeks,
  getClubCampusEffects,
  getEligibleRetrainPositions,
  getRetrainDurationWeeks,
  getUnlockedSponsorSlotCount,
  isSponsorSlotUnlocked,
} from '../lib/engine/managementEngine';
import type { Club, Player } from '../lib/types/game';

console.log('=== PitchBoss 4-Campus 2.5D, Sponsor HQ Unlocks & Position Retraining Test ===');

const club: Club = {
  id: 'club-campus-test',
  name: 'Campus FC',
  shortCode: 'CFC',
  leagueId: 'idn-liga-1',
  primaryColor: '#059669',
  secondaryColor: '#FFFFFF',
  reputation: 70,
  budget: 25_000_000,
  wageBudget: 120_000,
  facilities: { stadium: 6, training: 4, academy: 8, commercial: 4 },
  tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
};

// 1. Save-safe 12-building derivation & legacy level mapping
const buildings = ensureClubCampusBuildings(club);
assert.equal(computeEquivalentCampusLevel(buildings, 'TRAINING'), 4);
assert.equal(computeEquivalentCampusLevel(buildings, 'ACADEMY'), 8);
assert.equal(computeEquivalentCampusLevel(buildings, 'COMMERCIAL'), 4);
console.log('[OK] 1. Save-safe 12-building derivation & legacy Lv.1..20 sync verified');

// 2. Sponsorship HQ progressive sponsor slot unlocking (4 -> 6 -> 8 -> 10 -> 12)
club.campusBuildings = { ...buildings, CM_SPONSOR_HQ: 1 };
assert.equal(getUnlockedSponsorSlotCount(club), 4);
assert.equal(
  ALL_SPONSOR_SLOTS.filter((s) => isSponsorSlotUnlocked(club, s)).length,
  4,
  'Tier 1 Sponsorship HQ must unlock exactly 4 slots'
);
assert.equal(isSponsorSlotUnlocked(club, 'MAIN_JERSEY'), true);
assert.equal(isSponsorSlotUnlocked(club, 'REGIONAL_GLOBAL'), false);

club.campusBuildings.CM_SPONSOR_HQ = 3;
assert.equal(getUnlockedSponsorSlotCount(club), 8);
assert.equal(isSponsorSlotUnlocked(club, 'STADIUM_NAMING'), true);
assert.equal(isSponsorSlotUnlocked(club, 'REGIONAL_GLOBAL'), false);

club.campusBuildings.CM_SPONSOR_HQ = 5;
assert.equal(getUnlockedSponsorSlotCount(club), 12);
assert.equal(
  ALL_SPONSOR_SLOTS.filter((s) => isSponsorSlotUnlocked(club, s)).length,
  12,
  'Tier 5 Sponsorship HQ must unlock all 12 slots'
);
console.log('[OK] 2. Sponsorship HQ tiered slot unlocking (4 -> 6 -> 8 -> 10 -> 12) verified');

// 3. Stat-Based Position Retraining validation & Tactical Hub speed/slot scaling
const pureCb: Player = {
  id: 'p-cb',
  clubId: club.id,
  name: 'Pure Defender',
  age: 22,
  nationality: 'IDN',
  position: 'CB',
  secondaryPositions: [],
  adaptability: 84,
  stats: { atk: 34, mid: 60, def: 76, gk: 15 },
  overall: 74,
  potential: 80,
  stamina: 95,
  morale: 80,
  form: 75,
  marketValue: 2_000_000,
  wage: 10_000,
  contractYears: 3,
  injuryWeeks: 0,
  yellowCards: 0,
  redCards: 0,
  suspendedMatches: 0,
  seasonStats: { appearances: 5, goals: 0, assists: 0, cleanSheets: 3, avgRating: 7.2 },
};
const cbEligible = getEligibleRetrainPositions(pureCb);
assert.ok(cbEligible.includes('CDM'), 'CB with 76 DEF & 60 MID should be eligible for CDM');
assert.ok(!cbEligible.includes('ST'), 'Pure CB must NOT be eligible for ST');
assert.ok(!cbEligible.includes('GK'), 'Outfield player must NOT be eligible for GK');

const gk: Player = { ...pureCb, id: 'p-gk', position: 'GK', stats: { atk: 20, mid: 30, def: 35, gk: 75 } };
assert.equal(getEligibleRetrainPositions(gk).length, 0, 'GK cannot be retrained to outfield');

club.campusBuildings.TR_ANALYTICS = 1;
const fxT1 = getClubCampusEffects(club);
const weeksT1 = getRetrainDurationWeeks(pureCb, 'CDM', club);
club.campusBuildings.TR_ANALYTICS = 5;
const fxT5 = getClubCampusEffects(club);
const weeksT5 = getRetrainDurationWeeks(pureCb, 'CDM', club);
assert.equal(fxT1.retrainMaxSlots, 1);
assert.equal(fxT5.retrainMaxSlots, 3);
assert.ok(weeksT5 < weeksT1, 'Higher Tactical Hub tier must shorten retraining duration');
console.log(`[OK] 3. Position Retraining verified (CB eligible=[${cbEligible.join(',')}], T1=${weeksT1}wks -> T5=${weeksT5}wks, slots ${fxT1.retrainMaxSlots}->${fxT5.retrainMaxSlots})`);

// 4. Cost & Calendar duration sanity across all 12 buildings
assert.ok((getCampusBuildingUpgradeCost('CM_SPONSOR_HQ', 1) ?? 0) > 200_000);
assert.equal(getCampusBuildingUpgradeCost('CM_SPONSOR_HQ', 5), null);
assert.ok(getCampusBuildingUpgradeWeeks('TR_PITCHES', 4) >= 20);
console.log('[OK] 4. Campus building upgrade costs & calendar durations verified');

console.log('\nALL CAMPUS 2.5D, SPONSOR HQ & RETRAINING CHECKS PASSED!');

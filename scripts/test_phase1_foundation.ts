import assert from 'node:assert/strict';
import {
  AFC_COUNTRIES,
  ALL_COUNTRIES,
  UEFA_COUNTRIES,
  getCountryByCode,
  getCountryLeagueIds,
  getCountryTiers,
  getLeagueTierNumber,
  isEuNationality,
} from '../lib/constants/countries';
import {
  getSeasonMatchdayCalendar,
  getTransferWindowStatusForLeague,
} from '../lib/utils/calendar';
import {
  applyPlayerReleasePromise,
  computeSellOnPayout,
  evaluateCrossContinentWillingness,
  getLeagueDevelopmentSoftCap,
  getSoftCapGrowthMultiplier,
  handleRejectedBigClubOffer,
  isPlayerOnStrike,
  rollYouthPotentialByNation,
  tickPlayerStrikeWeekly,
} from '../lib/engine/globalProgressionEngine';
import {
  computeEuropeanTvAndMeritEur,
  evaluateFfpPsrStatus,
  getGlobalFacilityUpgradeCost,
  getGlobalIdealTicketPrice,
  validateSquadRegistration,
  validateUefaListA,
} from '../lib/engine/europeanEconomyEngine';
import { computeStandings } from '../lib/competition/competitionEngine';
import type { Club, Fixture, Player } from '../lib/types/game';

function mkClub(overrides: Partial<Club>): Club {
  return {
    id: 'club-a',
    name: 'Test Club',
    shortCode: 'TST',
    leagueId: 'eng-liga-1',
    primaryColor: '#000',
    secondaryColor: '#fff',
    reputation: 75,
    budget: 20_000_000,
    wageBudget: 500_000,
    facilities: { stadium: 10, training: 10, academy: 10 },
    tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
    ...overrides,
  };
}

function mkPlayer(overrides: Partial<Player>): Player {
  return {
    id: 'p-1',
    clubId: 'club-a',
    name: 'Test Player',
    age: 22,
    nationality: 'IDN',
    position: 'ST',
    secondaryPositions: [],
    adaptability: 70,
    stats: { atk: 75, mid: 68, def: 45, gk: 16 },
    overall: 75,
    potential: 84,
    stamina: 95,
    morale: 80,
    form: 75,
    marketValue: 5_000_000,
    wage: 20_000,
    contractYears: 3,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    seasonStats: { appearances: 10, goals: 5, assists: 2, cleanSheets: 0, avgRating: 7.2 },
    ...overrides,
  };
}

console.log('=== PitchBoss Phase 1 Foundation Verification ===');

// 1. Country Registry & N-Tier Architecture
assert.equal(AFC_COUNTRIES.length, 47, 'Must preserve all 47 AFC nations');
assert.equal(UEFA_COUNTRIES.length, 55, 'Must register all 55 UEFA associations');
assert.equal(ALL_COUNTRIES.length, 102, 'Total world associations must be 102');

const eng = getCountryByCode('eng')!;
assert.equal(getCountryTiers(eng).length, 7, 'England must have 7 divisions across 6 tiers (incl. North & South)');
assert.equal(getLeagueTierNumber('eng-liga-6-north'), 6);
assert.equal(getLeagueTierNumber('eng-liga-6-south'), 6);
assert.equal(getCountryLeagueIds(getCountryByCode('esp')!).length, 3, 'Spain must have 3 tiers');
assert.equal(getCountryLeagueIds(getCountryByCode('ita')!).length, 3, 'Italy must have 3 tiers');
assert.equal(getCountryLeagueIds(getCountryByCode('ger')!).length, 3, 'Germany must have 3 tiers');
assert.equal(getCountryLeagueIds(getCountryByCode('fra')!).length, 3, 'France must have 3 tiers');
assert.equal(getCountryLeagueIds(getCountryByCode('ned')!).length, 2, 'Netherlands must have 2 tiers');
assert.ok(getCountryByCode('rus'), 'Russia must be registered in UEFA');
assert.ok(getCountryByCode('lie'), 'Liechtenstein must be registered in UEFA');
assert.equal(isEuNationality('ESP'), true);
assert.equal(isEuNationality('IDN'), false);
console.log('[OK] 1. 102 nations & N-tier pyramid config verified');

// 2. Realistic August-May Calendar & Midweek Matchdays
const plCal = getSeasonMatchdayCalendar('2025/2026', 38);
assert.equal(plCal.length, 38);
assert.equal(plCal.filter((s) => s.isMidweek).length, 0, '38-matchday league needs 0 midweek rounds');

const champCal = getSeasonMatchdayCalendar('2025/2026', 46);
assert.equal(champCal.length, 46);
const midweekCount = champCal.filter((s) => s.isMidweek).length;
assert.equal(midweekCount, 7, '46-matchday EFL/National League must schedule 7 midweek rounds');
assert.equal(champCal[45].date.getMonth(), 4, 'Matchday 46 must finish in May (month index 4)');

const plAugWindow = getTransferWindowStatusForLeague('2025/2026', 1, 38, 'eng-liga-1');
assert.equal(plAugWindow.open, true, 'Summer transfer window must be open in Aug (MD 1)');
assert.equal(plAugWindow.status, 'SUMMER');
const plOctWindow = getTransferWindowStatusForLeague('2025/2026', 10, 38, 'eng-liga-1');
assert.equal(plOctWindow.open, false, 'Transfer window must be closed in Oct');
assert.equal(plOctWindow.status, 'CLOSED');
const plJanWindow = getTransferWindowStatusForLeague('2025/2026', 23, 38, 'eng-liga-1');
assert.equal(plJanWindow.open, true, 'Winter transfer window must be open in Jan (MD 23)');
assert.equal(plJanWindow.status, 'WINTER');
console.log('[OK] 2. Aug-May midweek calendar & calendar transfer windows (Summer/Winter) verified');

// 3. Youth Rating Global Hierarchy (Monte Carlo 2000 rolls)
let eng87Plus = 0;
let jpn85Plus = 0;
let idn85Plus = 0;
for (let i = 0; i < 2000; i++) {
  const rEng = rollYouthPotentialByNation('eng', 20, 90, 1);
  if (rEng.potential >= 87) eng87Plus++;
  const rJpn = rollYouthPotentialByNation('jpn', 20, 75, 1);
  if (rJpn.potential >= 85) jpn85Plus++;
  const rIdn = rollYouthPotentialByNation('idn', 20, 68, 1);
  if (rIdn.potential >= 85) idn85Plus++;
}
assert.ok(eng87Plus > 40, `England Academy Lv.20 should produce 87+ talents (got ${eng87Plus})`);
assert.ok(jpn85Plus < 40, `Japan Academy Lv.20 85+ must remain rare (got ${jpn85Plus})`);
assert.equal(idn85Plus, 0, `Indonesia Academy Lv.20 must never flood 85+ (got ${idn85Plus})`);
console.log(`[OK] 3. Youth Rating Monte Carlo (2000x): ENG 87+=${eng87Plus}, JPN 85+=${jpn85Plus}, IDN 85+=${idn85Plus}`);

// 4. Hybrid League Development Soft-Cap
const idnBaseCap = getLeagueDevelopmentSoftCap('idn-liga-1', 10, false);
const idnDynastyCap = getLeagueDevelopmentSoftCap('idn-liga-1', 16, true);
assert.ok(idnBaseCap <= 72, `IDN base soft-cap should be ~71 (got ${idnBaseCap})`);
assert.ok(idnDynastyCap >= idnBaseCap + 8, `Dynasty override (Training 16 + ACLE) should boost soft-cap (got ${idnDynastyCap})`);
assert.equal(getSoftCapGrowthMultiplier(73, 'idn-liga-1', 10, false), 0.25);
assert.equal(getSoftCapGrowthMultiplier(73, 'idn-liga-1', 16, true), 1.0);
assert.equal(getLeagueDevelopmentSoftCap('eng-liga-1', 10, false), 99);
console.log('[OK] 4. Hybrid League Soft-Cap & Dynasty Override verified');

// 5. Player Ambition, Strike Escalation, Release Promise, Sell-On & Willingness
const persib = mkClub({ id: 'persib', name: 'Persib Bandung', leagueId: 'idn-liga-1', reputation: 68 });
const ajax = mkClub({ id: 'ajax', name: 'Ajax', leagueId: 'ned-liga-1', reputation: 82 });
const wonderkid = mkPlayer({ id: 'wk-1', clubId: 'persib', name: 'Wonderkid IDN', overall: 74, potential: 82, marketValue: 3_000_000 });

const drama1 = handleRejectedBigClubOffer(wonderkid, persib, ajax, 3_200_000, '2025/2026');
assert.equal(drama1.triggered, true);
assert.equal(drama1.escalatedToStrike, false);
assert.equal(drama1.ambition.status, 'TRANSFER_REQUESTED');
wonderkid.ambition = drama1.ambition;

const drama2 = handleRejectedBigClubOffer(wonderkid, persib, ajax, 3_500_000, '2025/2026');
assert.equal(drama2.triggered, true);
assert.equal(drama2.escalatedToStrike, true);
assert.equal(drama2.ambition.status, 'ON_STRIKE');
wonderkid.ambition = drama2.ambition;
assert.equal(isPlayerOnStrike(wonderkid), true);

const initialStrikeWeeks = wonderkid.ambition.strikeWeeksRemaining;
for (let w = 0; w < initialStrikeWeeks; w++) tickPlayerStrikeWeekly(wonderkid);
assert.equal(isPlayerOnStrike(wonderkid), false);
assert.equal(wonderkid.ambition.status, 'TRANSFER_REQUESTED');

applyPlayerReleasePromise(wonderkid, { agreedAskingPriceEur: 4_000_000 });
assert.equal(wonderkid.ambition.status, 'UNSETTLED');

wonderkid.sellOnClause = { beneficiaryClubId: 'persib', beneficiaryClubName: 'Persib Bandung', percentage: 20 };
const payout = computeSellOnPayout(wonderkid, 20_000_000);
assert.equal(payout?.amountEur, 4_000_000);

const euroStar = mkPlayer({ id: 'es-1', clubId: 'ajax', name: 'Euro Star', overall: 83, age: 25, wage: 120_000 });
const alHilal = mkClub({ id: 'al-hilal', name: 'Al-Hilal', leagueId: 'sau-liga-1', reputation: 80 });
const wFail = evaluateCrossContinentWillingness(euroStar, ajax, alHilal, 150_000);
assert.equal(wFail.willing, false, 'OVR 83 European star should refuse Asia on normal wage');
const wPass = evaluateCrossContinentWillingness(euroStar, ajax, alHilal, 350_000);
assert.equal(wPass.willing, true, 'OVR 83 European star should accept 2.8x Saudi wage premium');
console.log('[OK] 5. Ambition, Strike escalation, Sell-On & Cross-Continent Willingness verified');

// 6. European Economy, Facility Curve, Squad Registration & FFP/PSR
const plFirst = computeEuropeanTvAndMeritEur('eng-liga-1', 1, 20);
const plLast = computeEuropeanTvAndMeritEur('eng-liga-1', 20, 20);
const champFirst = computeEuropeanTvAndMeritEur('eng-liga-2', 1, 24);
const nlNorthLast = computeEuropeanTvAndMeritEur('eng-liga-6-north', 24, 24);
assert.ok(plFirst >= 175_000_000, `PL #1 TV/Merit should be >= €175M (got ${plFirst})`);
assert.ok(plLast >= 100_000_000, `PL #20 TV/Merit should be >= €100M (got ${plLast})`);
assert.ok(champFirst >= 18_000_000 && champFirst <= 25_000_000, `Champ #1 should be ~€20M (got ${champFirst})`);
assert.ok(nlNorthLast >= 120_000 && nlNorthLast <= 300_000, `NL North last should be ~€140K (got ${nlNorthLast})`);

const plClub = mkClub({ id: 'ars', leagueId: 'eng-liga-1', reputation: 88 });
const nlClub = mkClub({ id: 'york', leagueId: 'eng-liga-5', reputation: 54 });
assert.ok(getGlobalIdealTicketPrice(plClub, 'LEAGUE') >= 55);
assert.ok(getGlobalIdealTicketPrice(nlClub, 'LEAGUE') <= 20);
assert.equal(getGlobalFacilityUpgradeCost('stadium', 1), 180_000);
assert.equal(getGlobalFacilityUpgradeCost('training', 1), 130_000);
assert.equal(getGlobalFacilityUpgradeCost('commercial', 1), 120_000);
assert.ok((getGlobalFacilityUpgradeCost('stadium', 19) ?? 0) >= 400_000_000);

// Squad Registration: Spain Non-EU limit (3)
const espClub = mkClub({ id: 'rma', leagueId: 'esp-liga-1', reputation: 94 });
const espSquad: Player[] = [
  mkPlayer({ id: '1', nationality: 'ESP', isEu: true }),
  mkPlayer({ id: '2', nationality: 'FRA', isEu: true }),
  mkPlayer({ id: '3', nationality: 'GER', isEu: true }),
  mkPlayer({ id: '4', nationality: 'BRA', isEu: false }),
  mkPlayer({ id: '5', nationality: 'ARG', isEu: false }),
  mkPlayer({ id: '6', nationality: 'JPN', isEu: false }),
  mkPlayer({ id: '7', nationality: 'KOR', isEu: false }),
];
const regEsp = validateSquadRegistration(espClub, espSquad);
assert.equal(regEsp.valid, false, '4 Non-EU players in La Liga must violate Non-EU limit of 3');
assert.equal(regEsp.nonEuCount, 4);
const listA = validateUefaListA(espClub, espSquad);
assert.equal(listA.valid, true);

// FFP/PSR Escalation + Points Deduction in computeStandings
const ffpBreach = evaluateFfpPsrStatus(
  plClub,
  [
    { season: '2025/2026', revenueEur: 200_000_000, expensesEur: 260_000_000, netBalanceEur: -60_000_000, annualWagesEur: 180_000_000 },
    { season: '2026/2027', revenueEur: 200_000_000, expensesEur: 290_000_000, netBalanceEur: -90_000_000, annualWagesEur: 190_000_000 },
  ],
  1
);
assert.equal(ffpBreach.status, 'POINTS_DEDUCTION');
assert.ok(ffpBreach.pointsDeduction >= 4 && ffpBreach.pointsDeduction <= 10);

const testFixtures: Fixture[] = [
  { id: 'f1', leagueId: 'eng-liga-1', stage: 'REGULAR', matchday: 1, homeClubId: 'c1', awayClubId: 'c2', played: true, homeGoals: 2, awayGoals: 0 },
];
const tableWithDeduction = computeStandings(['c1', 'c2'], testFixtures, { c1: 6 });
assert.equal(tableWithDeduction.find((r) => r.clubId === 'c1')?.points, -3, 'FFP -6 points deduction must apply to standings');
console.log('[OK] 6. European economy, facility curve, squad registration & FFP/PSR verified');

console.log('ALL PHASE 1 FOUNDATION TESTS PASSED!');

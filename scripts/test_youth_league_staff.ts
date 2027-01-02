import assert from 'node:assert/strict';
import {
  advanceClubStaffOneSeason,
  ALL_STAFF_ROLES,
  canClubHireStaff,
  computeSellerAskingPriceEur,
  computeStaffWeeklyWageEur,
  computeYouthLeagueStandings,
  generateAvailableStaffPool,
  generateSponsorOffersForSlot,
  generateYouthLeagueForUserLeague,
  generateYouthProspects,
  getClubStaffEffects,
  simulateYouthLeagueMatchday,
} from '../lib/engine/managementEngine';
import type { Club, ClubStaffMember, League, Player, StaffRole } from '../lib/types/game';

console.log('=== PitchBoss U-21 Youth League & 8-Role Staff System Test ===');

// 1. 8-Role Staff Pool, OVR-Scaled Wages & Reputation Gate
const pool = generateAvailableStaffPool('2025/2026');
assert.equal(pool.length, ALL_STAFF_ROLES.length * 3, 'Must generate 24 candidates (3 per 8 roles)');
assert.ok(
  computeStaffWeeklyWageEur(90) > computeStaffWeeklyWageEur(75) &&
    computeStaffWeeklyWageEur(75) > computeStaffWeeklyWageEur(58),
  'Staff wages must scale smoothly with OVR'
);

const smallClub: Club = {
  id: 'club-u',
  name: 'Small United',
  shortCode: 'SMU',
  leagueId: 'idn-liga-1',
  primaryColor: '#059669',
  secondaryColor: '#FFFFFF',
  reputation: 60,
  budget: 10_000_000,
  wageBudget: 100_000,
  facilities: { stadium: 5, training: 5, academy: 5, commercial: 5 },
  tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
};
const eliteCand = pool.find((s) => s.ovr >= 88)!;
assert.equal(
  canClubHireStaff(smallClub, eliteCand).ok,
  false,
  'Low-reputation club must not be able to hire 88+ OVR elite staff'
);
const bigClub: Club = { ...smallClub, reputation: 88, budget: 50_000_000 };
assert.equal(canClubHireStaff(bigClub, eliteCand).ok, true, 'Big club should be able to hire elite staff');
console.log(`[OK] 1. 8-role staff market (${pool.length} candidates), OVR wages & rep gate verified`);

// 2. Staff Gameplay Effects (Commercial Director, DoF, GK Coach, Physio, etc.)
const fullStaff: Partial<Record<StaffRole, ClubStaffMember>> = {};
for (const role of ALL_STAFF_ROLES) {
  fullStaff[role] = pool.filter((c) => c.role === role).sort((a, b) => b.ovr - a.ovr)[0];
}
const fx = getClubStaffEffects(fullStaff);
assert.ok(fx.gkMatchBonus >= 1.5, 'Elite GK Coach must boost match GK rating');
assert.ok(fx.commercialSponsorMult >= 1.1, 'Elite Commercial Director must boost sponsor value');
assert.ok(fx.dofBuyDiscountMult <= 0.92, 'Elite DoF must discount buying price');
assert.ok(fx.dofSellBonusMult >= 1.1, 'Elite DoF must increase selling bids');
assert.ok(fx.totalWeeklyStaffWagesEur > 50_000, 'Full elite staff should carry real weekly payroll');

const baseSpon = generateSponsorOffersForSlot(bigClub, 'MAIN_JERSEY', 0, '2025/2026', 1, 1.0, 'Liga 1', 'Liga 1', false, 1.0)[1];
const boostedSpon = generateSponsorOffersForSlot(bigClub, 'MAIN_JERSEY', 0, '2025/2026', 1, 1.0, 'Liga 1', 'Liga 1', false, fx.commercialSponsorMult)[1];
assert.ok(boostedSpon.weeklyIncomeEur > baseSpon.weeklyIncomeEur, 'Commercial Director must raise sponsor offer');

const samplePlayer: Player = {
  id: 'p-1',
  clubId: 'seller-1',
  name: 'Star Striker',
  age: 23,
  nationality: 'IDN',
  position: 'ST',
  secondaryPositions: [],
  adaptability: 75,
  stats: { atk: 76, mid: 68, def: 42, gk: 15 },
  overall: 75,
  potential: 82,
  stamina: 95,
  morale: 80,
  form: 75,
  marketValue: 4_000_000,
  wage: 15_000,
  contractYears: 3,
  injuryWeeks: 0,
  yellowCards: 0,
  redCards: 0,
  suspendedMatches: 0,
  seasonStats: { appearances: 5, goals: 3, assists: 1, cleanSheets: 0, avgRating: 7.2 },
};
const askNormal = computeSellerAskingPriceEur(samplePlayer, bigClub, 1.0);
const askDof = computeSellerAskingPriceEur(samplePlayer, bigClub, fx.dofBuyDiscountMult);
assert.ok(askDof < askNormal, 'DoF must reduce asking price when buying players');
console.log(`[OK] 2. Staff effects verified (Sponsor €${baseSpon.weeklyIncomeEur}->€${boostedSpon.weeklyIncomeEur}, DoF Ask €${askNormal}->€${askDof}, GK +${fx.gkMatchBonus})`);

// 3. Lightweight U-21 Development League Full-Season Simulation
const league: League = {
  id: 'idn-liga-1',
  name: 'BRI Liga 1',
  country: 'Indonesia',
  tier: 1,
  format: 'ROUND_ROBIN',
  promotionSpots: 0,
  relegationSpots: 3,
};
const clubs: Club[] = Array.from({ length: 10 }, (_, i) => ({
  ...smallClub,
  id: i === 0 ? 'club-u' : `ai-c-${i}`,
  name: i === 0 ? 'User FC' : `Rival ${i}`,
  shortCode: i === 0 ? 'UFC' : `RV${i}`,
  reputation: 60 + i,
}));
const clubsById = new Map(clubs.map((c) => [c.id, c]));
let yl = generateYouthLeagueForUserLeague(league, clubs, '2025/2026', 34);
assert.equal(yl.fixtures.length, (10 * 9) / 2, '10-club single round-robin must have 45 U-21 fixtures');

let prospects = generateYouthProspects(clubs[0], 14, 1);
for (let md = 1; md <= 34; md++) {
  const res = simulateYouthLeagueMatchday(yl, md, clubsById, 'club-u', prospects, [], fx.headOfYouthOvr);
  yl = res.nextYouthLeague;
  prospects = res.nextProspects;
}
assert.ok(yl.fixtures.every((f) => f.played), 'All U-21 league fixtures must complete by end of season');
assert.ok(Boolean(yl.championClubId), 'U-21 league must crown a champion');
const table = computeYouthLeagueStandings(yl);
assert.equal(table[0].played, 9, 'Every team in 10-team single round-robin must play 9 U-21 matches');
const activeProspectsWithStats = prospects.filter((p) => (p.youthStats?.appearances ?? 0) > 0);
assert.ok(activeProspectsWithStats.length >= 10, 'User academy prospects must accumulate U-21 appearances & ratings');
console.log(`[OK] 3. U-21 League full season verified (Champion=${yl.championClubId}, ${activeProspectsWithStats.length} prospects logged U-21 stats)`);

// 4. Staff Aging, Retirement (70+), OVR Growth & Diverse Non-IDN Pool
const turPool = generateAvailableStaffPool('2025/2026', 'TUR');
const lowBandIdnCount = turPool.filter((c) => c.ovr <= 68 && c.nationality === 'IDN').length;
assert.ok(lowBandIdnCount <= 3, `Non-IDN club low OVR band should not be flooded with IDN staff (got ${lowBandIdnCount})`);

const agingStaff: Partial<Record<StaffRole, ClubStaffMember>> = {
  GK_COACH: { ...fullStaff.GK_COACH!, age: 69, ovr: 82 }, // Turns 70 -> guaranteed retire!
  TECHNICAL_COACH: { ...fullStaff.TECHNICAL_COACH!, age: 39, ovr: 72 }, // Young -> grows!
};
const evo = advanceClubStaffOneSeason(agingStaff, { wonTrophy: true, promoted: true, topHalf: true }, () => 0.1);
assert.equal(evo.nextStaff.GK_COACH, undefined, 'Staff turning 70 must retire');
assert.ok((evo.nextStaff.TECHNICAL_COACH?.ovr ?? 0) > 72, 'Young staff after trophy season must grow OVR');
assert.ok(evo.events.some((e) => e.type === 'RETIRED') && evo.events.some((e) => e.type === 'IMPROVED'));
console.log(`[OK] 4. Staff retirement (age 70) & OVR growth (72 -> ${evo.nextStaff.TECHNICAL_COACH?.ovr}) verified`);

console.log('\nALL U-21 YOUTH LEAGUE & 8-ROLE STAFF CHECKS PASSED!');

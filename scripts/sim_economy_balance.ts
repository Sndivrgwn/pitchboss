import {
  ALL_SPONSOR_SLOTS,
  computeDomesticMeritPaymentEur,
  computeEndOfSeasonTaxAndDividend,
  computeGlobalMarketValue,
  computeMatchPlayerBonusEur,
  computeRealisticWeeklyWage,
  estimateMatchAttendance,
  evaluateSponsorTarget,
  generateSponsorOffersForSlot,
  getDefaultTicketPrices,
  getWeeklyBroadcastIncome,
  getWeeklyClubOperationsCost,
  getWeeklyFacilityUpkeep,
  getWeeklyMerchandiseIncome,
} from '../lib/engine/management/economyEngine';
import { computeMatchRewards } from '../lib/engine/matchEngine';
import { getLeagueTierNumber } from '../lib/constants/countries';
import type { Club, Player, Position } from '../lib/types/game';

interface Archetype {
  label: string;
  leagueId: string;
  reputation: number;
  squadAvgOvr: number;
  squadSize: number;
  stadiumCap: number;
  facLevel: number;
  startBudget: number;
  matchdays: number;
  expectedRank: number;
  totalTeams: number;
  winRate: number;
  drawRate: number;
  afcRank: number;
  trophies: number;
}

const ARCHETYPES: Archetype[] = [
  {
    label: 'IDN Liga 2 (Mid)',
    leagueId: 'idn-liga-2',
    reputation: 56,
    squadAvgOvr: 56,
    squadSize: 25,
    stadiumCap: 10_000,
    facLevel: 2,
    startBudget: 250_000,
    matchdays: 28,
    expectedRank: 6,
    totalTeams: 18,
    winRate: 0.42,
    drawRate: 0.26,
    afcRank: 8,
    trophies: 0,
  },
  {
    label: 'IDN Liga 1 (Mid)',
    leagueId: 'idn-liga-1',
    reputation: 65,
    squadAvgOvr: 64,
    squadSize: 26,
    stadiumCap: 22_000,
    facLevel: 4,
    startBudget: 800_000,
    matchdays: 34,
    expectedRank: 8,
    totalTeams: 18,
    winRate: 0.41,
    drawRate: 0.26,
    afcRank: 8,
    trophies: 0,
  },
  {
    label: 'IDN Liga 1 (Top)',
    leagueId: 'idn-liga-1',
    reputation: 72,
    squadAvgOvr: 69,
    squadSize: 27,
    stadiumCap: 35_000,
    facLevel: 6,
    startBudget: 2_000_000,
    matchdays: 34,
    expectedRank: 2,
    totalTeams: 18,
    winRate: 0.62,
    drawRate: 0.22,
    afcRank: 8,
    trophies: 2,
  },
  {
    label: 'JPN J1 (Top)',
    leagueId: 'jpn-liga-1',
    reputation: 76,
    squadAvgOvr: 73,
    squadSize: 27,
    stadiumCap: 32_000,
    facLevel: 8,
    startBudget: 5_000_000,
    matchdays: 38,
    expectedRank: 3,
    totalTeams: 20,
    winRate: 0.58,
    drawRate: 0.22,
    afcRank: 2,
    trophies: 2,
  },
  {
    label: 'ENG L2 (T4 Mid)',
    leagueId: 'eng-liga-4',
    reputation: 60,
    squadAvgOvr: 61,
    squadSize: 25,
    stadiumCap: 9_000,
    facLevel: 4,
    startBudget: 600_000,
    matchdays: 46,
    expectedRank: 10,
    totalTeams: 24,
    winRate: 0.4,
    drawRate: 0.27,
    afcRank: 8,
    trophies: 0,
  },
  {
    label: 'ENG Champ (T2 Mid)',
    leagueId: 'eng-liga-2',
    reputation: 74,
    squadAvgOvr: 72,
    squadSize: 27,
    stadiumCap: 26_000,
    facLevel: 8,
    startBudget: 10_000_000,
    matchdays: 46,
    expectedRank: 10,
    totalTeams: 24,
    winRate: 0.42,
    drawRate: 0.26,
    afcRank: 8,
    trophies: 0,
  },
  {
    label: 'ENG PL (T1 Mid)',
    leagueId: 'eng-liga-1',
    reputation: 80,
    squadAvgOvr: 78,
    squadSize: 27,
    stadiumCap: 38_000,
    facLevel: 11,
    startBudget: 45_000_000,
    matchdays: 38,
    expectedRank: 10,
    totalTeams: 20,
    winRate: 0.42,
    drawRate: 0.25,
    afcRank: 8,
    trophies: 0,
  },
  {
    label: 'ENG PL (T1 Giant)',
    leagueId: 'eng-liga-1',
    reputation: 90,
    squadAvgOvr: 85,
    squadSize: 28,
    stadiumCap: 60_000,
    facLevel: 15,
    startBudget: 120_000_000,
    matchdays: 38,
    expectedRank: 2,
    totalTeams: 20,
    winRate: 0.72,
    drawRate: 0.16,
    afcRank: 8,
    trophies: 5,
  },
];

const POS_ROTATION: Position[] = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];

function buildMockSquad(a: Archetype): Player[] {
  const squad: Player[] = [];
  for (let i = 0; i < a.squadSize; i++) {
    const pos = POS_ROTATION[i % POS_ROTATION.length];
    // Starters slightly above avg, backups slightly below
    const offset = i < 11 ? 2 - Math.floor(i / 4) : -3 - (i % 4);
    const ovr = Math.max(48, Math.min(93, a.squadAvgOvr + offset));
    const mv = computeGlobalMarketValue(ovr, 24, pos, ovr + 2);
    const wage = computeRealisticWeeklyWage(mv, ovr, `sim-${a.label}-${i}`);
    squad.push({
      id: `sim-p-${i}`,
      clubId: 'sim-club',
      name: `Player ${i}`,
      age: 24,
      nationality: a.leagueId.startsWith('eng') ? 'ENG' : a.leagueId.startsWith('jpn') ? 'JPN' : 'IDN',
      position: pos,
      secondaryPositions: [],
      adaptability: 70,
      stats: { atk: ovr, mid: ovr, def: ovr, gk: ovr },
      overall: ovr,
      potential: ovr + 2,
      stamina: 90,
      morale: 75,
      form: 75,
      marketValue: mv,
      wage,
      contractYears: 3,
      injuryWeeks: 0,
      yellowCards: 0,
      redCards: 0,
      suspendedMatches: 0,
      seasonStats: { appearances: 0, goals: 0, assists: 0, cleanSheets: 0, avgRating: 7.0 },
    });
  }
  return squad;
}

function fmt(n: number): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}€${(abs / 1_000).toFixed(0)}K`;
  return `${sign}€${Math.round(abs)}`;
}

console.log('=== PITCHBOSS ECONOMY TELEMETRY (1 SEASON SIMULATION, NO TRANSFERS/FACILITY SPEND) ===\n');
console.log(
  'Club'.padEnd(20),
  'SquadMV'.padStart(9),
  'WkWage'.padStart(9),
  'WkInc'.padStart(9),
  'WkExp'.padStart(9),
  'SsnInc'.padStart(10),
  'SsnExp'.padStart(10),
  'NetProfit'.padStart(10),
  'Wage/Inc'.padStart(9),
  'Margin'.padStart(8)
);
console.log('-'.repeat(112));

for (const a of ARCHETYPES) {
  const club: Club = {
    id: 'sim-club',
    name: a.label,
    shortCode: 'SIM',
    leagueId: a.leagueId,
    primaryColor: '#000',
    secondaryColor: '#fff',
    reputation: a.reputation,
    budget: a.startBudget,
    wageBudget: 100_000,
    stadiumCapacity: a.stadiumCap,
    facilities: {
      stadium: a.facLevel,
      training: a.facLevel,
      academy: a.facLevel,
      commercial: a.facLevel,
    },
    tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
  };
  const squad = buildMockSquad(a);
  const squadMV = squad.reduce((s, p) => s + p.marketValue, 0);
  const weeklyWages = squad.reduce((s, p) => s + p.wage, 0);
  const tier = getLeagueTierNumber(a.leagueId);
  const tickets = getDefaultTicketPrices(a.leagueId);

  // Sign all 12 balanced (middle) sponsor contracts
  const contracts = ALL_SPONSOR_SLOTS.map(
    (slot) => generateSponsorOffersForSlot(club, slot, a.trophies, '2025/2026', 1, 1.0)[1]
  );
  const sponsorWeekly = contracts.reduce((s, c) => s + c.weeklyIncomeEur, 0);
  const broadcastWeekly = getWeeklyBroadcastIncome(club, 1, a.afcRank, a.reputation);
  const merchWeekly = getWeeklyMerchandiseIncome(club, squad, a.trophies);
  const upkeepWeekly = getWeeklyFacilityUpkeep(club);
  const opsWeekly = getWeeklyClubOperationsCost(club, squad.length, 8);

  // Home ticket revenue (half of matchdays are home)
  const homeAtt = estimateMatchAttendance(club, tickets.league, ['W', 'D', 'W', 'L', 'W'], a.trophies, 'LEAGUE');
  const avgTicketPerMd = homeAtt.ticketRevenueEur * 0.5;

  // Match win/draw bonuses (from computeMatchRewards) + player match bonuses
  const winRew = computeMatchRewards(club, false, 2, 0, 0, tier);
  const drawRew = computeMatchRewards(club, false, 1, 1, 0, tier);
  const avgMatchBonusInc = a.winRate * (winRew.winBonusEur + winRew.cleanSheetBonusEur * 0.45) + a.drawRate * drawRew.winBonusEur;
  const avgPlayerBonusExp =
    a.winRate * computeMatchPlayerBonusEur(weeklyWages, 'W') +
    a.drawRate * computeMatchPlayerBonusEur(weeklyWages, 'D');

  const wkInc = sponsorWeekly + broadcastWeekly + merchWeekly + avgTicketPerMd + avgMatchBonusInc;
  const wkExp = weeklyWages + upkeepWeekly + opsWeekly + avgPlayerBonusExp;

  // End-of-season merit & sponsor bonuses
  const meritEur = computeDomesticMeritPaymentEur(a.expectedRank, a.totalTeams, tier === 1, a.afcRank, a.leagueId);
  const outcome = a.expectedRank === 1 ? 'JUARA' : 'BERTAHAN';
  const sponsorSeasonBonus = contracts.reduce(
    (s, c) => s + (evaluateSponsorTarget(c, a.expectedRank, outcome) ? c.seasonBonusEur : 0),
    0
  );

  const ssnInc = wkInc * a.matchdays + meritEur + sponsorSeasonBonus;
  const ssnExp = wkExp * a.matchdays;
  const preTaxBudget = a.startBudget + (ssnInc - ssnExp);
  club.budget = preTaxBudget;
  const taxEur = computeEndOfSeasonTaxAndDividend(club);
  const netProfit = ssnInc - ssnExp - taxEur;
  const wageRatio = ((weeklyWages * a.matchdays) / ssnInc) * 100;
  const marginPct = (netProfit / ssnInc) * 100;

  console.log(
    a.label.padEnd(20),
    fmt(squadMV).padStart(9),
    fmt(weeklyWages).padStart(9),
    fmt(wkInc).padStart(9),
    fmt(wkExp).padStart(9),
    fmt(ssnInc).padStart(10),
    fmt(ssnExp).padStart(10),
    fmt(netProfit).padStart(10),
    `${wageRatio.toFixed(0)}%`.padStart(9),
    `${marginPct.toFixed(0)}%`.padStart(8)
  );
  console.log(
    `   ↳ Breakdown/wk: Spon=${fmt(sponsorWeekly)} | TV=${fmt(broadcastWeekly)} | Merch=${fmt(merchWeekly)} | Tkt/2=${fmt(avgTicketPerMd)} | WinBon=${fmt(avgMatchBonusInc)} || Upkeep+Ops=${fmt(upkeepWeekly + opsWeekly)} | EoS Merit+SpBon=${fmt(meritEur + sponsorSeasonBonus)} | Tax=${fmt(taxEur)}`
  );
}

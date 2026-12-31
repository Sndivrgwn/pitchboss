import { getLeagueTierNumber } from '@/lib/constants/countries';
import type { Club, DomesticCupConfig, Player } from '@/lib/types/game';

export interface EuropeanCupMatch {
  id: string;
  cupId: string;
  cupName: string;
  roundIndex: number;
  roundName: string;
  matchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  twoLegs?: boolean;
  leg?: 1 | 2;
  groupId?: string;
  neutralVenue?: boolean;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penalties?: { home: number; away: number };
  winnerId?: string;
}

/**
 * Returns official Domestic Cup & Super Cup configurations for Top 6 European nations:
 * - England: 5 competitions (FA Cup, Carabao Cup, EFL Trophy w/ 16 PL U21, FA Trophy, Community Shield)
 * - Spain/Italy/Germany/France/Netherlands: Official Domestic Cup + Super Cup
 */
export function getDefaultEuropeanCupConfigs(countryCode: string): DomesticCupConfig[] {
  switch (countryCode) {
    case 'eng':
      return [
        {
          id: 'eng-fa-cup',
          countryCode: 'eng',
          name: 'FA Cup',
          format: 'KNOCKOUT_SINGLE',
          eligibility: 'ALL_TIERS',
          eligibleTiers: [1, 2, 3, 4, 5, 6],
          staggeredEntry: true,
          prizeEur: 4_500_000,
          logoUrl: '/logos/competitions/eng-fa-cup.webp',
        },
        {
          id: 'eng-efl-cup',
          countryCode: 'eng',
          name: 'EFL Cup (Carabao Cup)',
          format: 'KNOCKOUT_SINGLE',
          eligibility: 'ALL_TIERS',
          eligibleTiers: [1, 2, 3, 4],
          staggeredEntry: true,
          prizeEur: 1_500_000,
          logoUrl: '/logos/competitions/eng-efl-cup.webp',
        },
        {
          id: 'eng-efl-trophy',
          countryCode: 'eng',
          name: 'EFL Trophy',
          format: 'GROUP_KNOCKOUT',
          eligibility: 'ALL_TIERS',
          eligibleTiers: [3, 4],
          includePremierU21: true,
          prizeEur: 450_000,
          logoUrl: '/logos/competitions/eng-efl-trophy.webp',
        },
        {
          id: 'eng-fa-trophy',
          countryCode: 'eng',
          name: 'FA Trophy',
          format: 'KNOCKOUT_SINGLE',
          eligibility: 'ALL_TIERS',
          eligibleTiers: [5, 6],
          staggeredEntry: true,
          prizeEur: 250_000,
          logoUrl: '/logos/competitions/eng-fa-trophy.webp',
        },
        {
          id: 'eng-community-shield',
          countryCode: 'eng',
          name: 'FA Community Shield',
          format: 'KNOCKOUT_SINGLE',
          eligibility: 'TIER_1_ONLY',
          eligibleTiers: [1],
          isSuperCup: true,
          prizeEur: 1_000_000,
          logoUrl: '/logos/competitions/eng-community-shield.webp',
        },
      ];
    case 'esp':
      return [
        { id: 'esp-copa-del-rey', countryCode: 'esp', name: 'Copa del Rey', format: 'KNOCKOUT_SINGLE', eligibility: 'ALL_TIERS', eligibleTiers: [1, 2, 3], staggeredEntry: true, prizeEur: 3_000_000, logoUrl: '/logos/competitions/esp-copa-del-rey.webp' },
        { id: 'esp-supercopa', countryCode: 'esp', name: 'Supercopa de España', format: 'KNOCKOUT_SINGLE', eligibility: 'TIER_1_ONLY', eligibleTiers: [1], isSuperCup: true, prizeEur: 2_000_000, logoUrl: '/logos/competitions/esp-supercopa.webp' },
      ];
    case 'ita':
      return [
        { id: 'ita-coppa-italia', countryCode: 'ita', name: 'Coppa Italia', format: 'KNOCKOUT_SINGLE', eligibility: 'ALL_TIERS', eligibleTiers: [1, 2, 3], staggeredEntry: true, prizeEur: 2_800_000, logoUrl: '/logos/competitions/ita-coppa-italia.webp' },
        { id: 'ita-supercoppa', countryCode: 'ita', name: 'Supercoppa Italiana', format: 'KNOCKOUT_SINGLE', eligibility: 'TIER_1_ONLY', eligibleTiers: [1], isSuperCup: true, prizeEur: 1_800_000, logoUrl: '/logos/competitions/ita-supercoppa.webp' },
      ];
    case 'ger':
      return [
        { id: 'ger-dfb-pokal', countryCode: 'ger', name: 'DFB-Pokal', format: 'KNOCKOUT_SINGLE', eligibility: 'ALL_TIERS', eligibleTiers: [1, 2, 3], staggeredEntry: false, prizeEur: 3_500_000, logoUrl: '/logos/competitions/ger-dfb-pokal.webp' },
        { id: 'ger-dfl-supercup', countryCode: 'ger', name: 'DFL-Supercup', format: 'KNOCKOUT_SINGLE', eligibility: 'TIER_1_ONLY', eligibleTiers: [1], isSuperCup: true, prizeEur: 1_500_000, logoUrl: '/logos/competitions/ger-dfl-supercup.webp' },
      ];
    case 'fra':
      return [
        { id: 'fra-coupe-de-france', countryCode: 'fra', name: 'Coupe de France', format: 'KNOCKOUT_SINGLE', eligibility: 'ALL_TIERS', eligibleTiers: [1, 2, 3], staggeredEntry: true, prizeEur: 2_500_000, logoUrl: '/logos/competitions/fra-coupe-de-france.webp' },
        { id: 'fra-trophee-des-champions', countryCode: 'fra', name: 'Trophée des Champions', format: 'KNOCKOUT_SINGLE', eligibility: 'TIER_1_ONLY', eligibleTiers: [1], isSuperCup: true, prizeEur: 1_200_000, logoUrl: '/logos/competitions/fra-trophee-des-champions.webp' },
      ];
    case 'ned':
      return [
        { id: 'ned-knvb-cup', countryCode: 'ned', name: 'KNVB Cup', format: 'KNOCKOUT_SINGLE', eligibility: 'ALL_TIERS', eligibleTiers: [1, 2], staggeredEntry: true, prizeEur: 1_400_000, logoUrl: '/logos/competitions/ned-knvb-cup.webp' },
        { id: 'ned-johan-cruyff-shield', countryCode: 'ned', name: 'Johan Cruyff Shield', format: 'KNOCKOUT_SINGLE', eligibility: 'TIER_1_ONLY', eligibleTiers: [1], isSuperCup: true, prizeEur: 600_000, logoUrl: '/logos/competitions/ned-johan-cruyff-shield.webp' },
      ];
    default:
      return [];
  }
}

function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pairIntoKnockoutMatches(
  cupId: string,
  cupName: string,
  roundIndex: number,
  roundName: string,
  matchdayTrigger: number,
  clubIds: string[],
  options?: { twoLegs?: boolean; neutralVenue?: boolean }
): EuropeanCupMatch[] {
  const matches: EuropeanCupMatch[] = [];
  for (let i = 0; i + 1 < clubIds.length; i += 2) {
    const home = clubIds[i];
    const away = clubIds[i + 1];
    if (options?.twoLegs) {
      matches.push({
        id: `${cupId}-r${roundIndex}-m${i / 2 + 1}-l1`,
        cupId,
        cupName,
        roundIndex,
        roundName: `${roundName} (Leg 1)`,
        matchdayTrigger,
        homeClubId: home,
        awayClubId: away,
        twoLegs: true,
        leg: 1,
        played: false,
      });
      matches.push({
        id: `${cupId}-r${roundIndex}-m${i / 2 + 1}-l2`,
        cupId,
        cupName,
        roundIndex,
        roundName: `${roundName} (Leg 2)`,
        matchdayTrigger: matchdayTrigger + 2,
        homeClubId: away,
        awayClubId: home,
        twoLegs: true,
        leg: 2,
        played: false,
      });
    } else {
      matches.push({
        id: `${cupId}-r${roundIndex}-m${i / 2 + 1}`,
        cupId,
        cupName,
        roundIndex,
        roundName,
        matchdayTrigger,
        homeClubId: home,
        awayClubId: away,
        neutralVenue: options?.neutralVenue,
        played: false,
      });
    }
  }
  return matches;
}

/**
 * Dynamically synthesizes 16 Premier League U21 invited academy squads for the EFL Trophy
 * from the top 16 Premier League clubs without bloating the permanent club database.
 */
export function synthesizePremierLeagueU21Clubs(
  engClubs: Club[],
  allPlayers: Player[]
): { u21Clubs: Club[]; u21SquadsByClubId: Record<string, Player[]> } {
  const plTop16 = engClubs
    .filter((c) => c.leagueId === 'eng-liga-1')
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, 16);

  const u21Clubs: Club[] = [];
  const u21SquadsByClubId: Record<string, Player[]> = {};

  for (const parent of plTop16) {
    const u21Id = `${parent.id}-u21`;
    const u21Club: Club = {
      ...parent,
      id: u21Id,
      name: `${parent.name} U21`,
      shortCode: `${parent.shortCode.slice(0, 2)}U`,
      reputation: Math.max(54, parent.reputation - 18),
      isReserveTeam: true,
      parentClubId: parent.id,
    };
    u21Clubs.push(u21Club);

    const parentSquad = allPlayers.filter((p) => p.clubId === parent.id);
    const young = parentSquad
      .filter((p) => p.age <= 21)
      .sort((a, b) => b.overall - a.overall);
    const fallback = parentSquad
      .filter((p) => p.age > 21)
      .sort((a, b) => a.overall - b.overall)
      .map((p) => ({
        ...p,
        id: `${u21Id}-${p.id}`,
        clubId: u21Id,
        age: Math.min(20, p.age),
        overall: Math.max(54, p.overall - 12),
      }));

    u21SquadsByClubId[u21Id] = [...young, ...fallback].slice(0, 18);
  }

  return { u21Clubs, u21SquadsByClubId };
}

/**
 * Generates the authentic FA Cup staggered-entry schedule plan for England's 6 tiers (164 clubs):
 * - Round 0 (Qualifying): 48 Tier 6 clubs (NL North + South) -> 24 winners (No replays from R1 onward!)
 * - Round 1 (4th Qualifying): 24 Tier 5 (National League) + 24 Q winners = 48 -> 24 winners
 * - Round 2 (First Round Proper): 48 Tier 3 & 4 (L1/L2) + 24 4Q winners = 72 -> 36 winners
 * - Round 3 (Second Round Proper): 36 -> 18 winners (+ 2 best losers/byes -> 20)
 * - Round 4 (Third Round Proper): 44 Tier 1 & 2 (Premier League + Championship) enter! 64 -> 32
 * - Round 5 (R4): 32 -> 16 | Round 6 (R5): 16 -> 8 | QF: 8 -> 4 | SF (Wembley): 4 -> 2 | Final (Wembley)
 */
export function generateFaCupOpeningRound(engClubs: Club[], rand: () => number = Math.random): EuropeanCupMatch[] {
  const tier6 = shuffle(
    engClubs.filter((c) => getLeagueTierNumber(c.leagueId) === 6).map((c) => c.id),
    rand
  );
  return pairIntoKnockoutMatches('eng-fa-cup', 'FA Cup', 0, 'FA Cup Qualifying Round', 4, tier6);
}

/**
 * Generates Carabao Cup (EFL Cup) Round 1 (72 EFL clubs Tiers 2-4; Premier League enters R2/R3):
 * - Round 1: 72 clubs (Championship, League One, League Two) -> 36 winners
 * - Round 2: 36 winners + 12 non-UEFA Premier League clubs = 48 -> 24 winners
 * - Round 3: 24 winners + 8 UEFA Premier League clubs = 32 -> 16
 * - Round 4 -> QF -> 2-leg Semifinals -> Wembley Final
 */
export function generateCarabaoCupOpeningRound(engClubs: Club[], rand: () => number = Math.random): EuropeanCupMatch[] {
  const eflClubs = shuffle(
    engClubs
      .filter((c) => {
        const t = getLeagueTierNumber(c.leagueId);
        return t >= 2 && t <= 4;
      })
      .map((c) => c.id),
    rand
  );
  return pairIntoKnockoutMatches('eng-efl-cup', 'EFL Cup (Carabao Cup)', 1, 'Carabao Cup Round 1', 2, eflClubs);
}

/**
 * Generates EFL Trophy Group Stage: 48 League One & League Two clubs + 16 PL U21 squads = 64 clubs
 * across 16 groups of 4 (3 group matchdays -> top 2 qualify -> 32-team knockout -> Wembley Final).
 */
export function generateEflTrophyGroupStage(
  engClubs: Club[],
  u21Clubs: Club[],
  rand: () => number = Math.random
): EuropeanCupMatch[] {
  const l1l2 = shuffle(
    engClubs
      .filter((c) => {
        const t = getLeagueTierNumber(c.leagueId);
        return t === 3 || t === 4;
      })
      .map((c) => c.id),
    rand
  );
  const u21Ids = shuffle(u21Clubs.map((c) => c.id), rand).slice(0, 16);
  const matches: EuropeanCupMatch[] = [];
  const triggers = [3, 8, 13];

  for (let g = 0; g < 16; g++) {
    const gClubs = [
      l1l2[g * 3],
      l1l2[g * 3 + 1],
      l1l2[g * 3 + 2],
      u21Ids[g],
    ].filter(Boolean);
    if (gClubs.length < 4) continue;
    const groupId = `efl-trophy-g${g + 1}`;
    const rounds: [number, number][][] = [
      [[0, 1], [2, 3]],
      [[0, 2], [1, 3]],
      [[0, 3], [1, 2]],
    ];
    rounds.forEach((pairs, rIdx) => {
      pairs.forEach(([hi, ai], pIdx) => {
        matches.push({
          id: `${groupId}-md${rIdx + 1}-m${pIdx + 1}`,
          cupId: 'eng-efl-trophy',
          cupName: 'EFL Trophy',
          roundIndex: rIdx,
          roundName: `EFL Trophy Group ${g + 1} (MD ${rIdx + 1})`,
          groupId,
          matchdayTrigger: triggers[rIdx],
          homeClubId: gClubs[hi],
          awayClubId: gClubs[ai],
          played: false,
        });
      });
    });
  }
  return matches;
}

/**
 * Generates FA Trophy Opening Round for England Tiers 5-6 (National League + North & South).
 * Tier 6 (48 clubs) enters Round 1; Tier 5 (24 clubs) enters Round 2.
 */
export function generateFaTrophyOpeningRound(engClubs: Club[], rand: () => number = Math.random): EuropeanCupMatch[] {
  const tier6 = shuffle(
    engClubs.filter((c) => getLeagueTierNumber(c.leagueId) === 6).map((c) => c.id),
    rand
  );
  return pairIntoKnockoutMatches('eng-fa-trophy', 'FA Trophy', 1, 'FA Trophy Round 1', 7, tier6);
}

/**
 * Generates Pre-Season Super Cup matches:
 * - 1-match Super Cup: England (Community Shield), Germany (DFL-Supercup), France (Trophée des Champions), Netherlands (Johan Cruyff Shield)
 * - 4-team Super Cup: Spain (Supercopa de España), Italy (Supercoppa Italiana)
 */
export function generateEuropeanSuperCupMatches(
  countryCode: string,
  leagueChampionId: string,
  cupWinnerId: string,
  extraQualifiers?: [string, string]
): EuropeanCupMatch[] {
  const configs = getDefaultEuropeanCupConfigs(countryCode);
  const superCfg = configs.find((c) => c.isSuperCup);
  if (!superCfg) return [];

  if ((countryCode === 'esp' || countryCode === 'ita') && extraQualifiers) {
    const [runnerUpLeague, runnerUpCup] = extraQualifiers;
    return [
      {
        id: `${superCfg.id}-sf1`,
        cupId: superCfg.id,
        cupName: superCfg.name,
        roundIndex: 1,
        roundName: `${superCfg.name} Semifinal 1`,
        matchdayTrigger: 1,
        homeClubId: leagueChampionId,
        awayClubId: runnerUpCup,
        neutralVenue: true,
        played: false,
      },
      {
        id: `${superCfg.id}-sf2`,
        cupId: superCfg.id,
        cupName: superCfg.name,
        roundIndex: 1,
        roundName: `${superCfg.name} Semifinal 2`,
        matchdayTrigger: 1,
        homeClubId: cupWinnerId,
        awayClubId: runnerUpLeague,
        neutralVenue: true,
        played: false,
      },
    ];
  }

  return [
    {
      id: `${superCfg.id}-final`,
      cupId: superCfg.id,
      cupName: superCfg.name,
      roundIndex: 1,
      roundName: superCfg.name,
      matchdayTrigger: 1,
      homeClubId: leagueChampionId,
      awayClubId: cupWinnerId,
      neutralVenue: true,
      played: false,
    },
  ];
}

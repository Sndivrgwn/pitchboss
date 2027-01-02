import {
  getCountryByLeagueId,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import type {
  Club,
  DomesticCupConfig,
  DomesticCupFormat,
} from '@/lib/types/game';
import type {
  CupMatch,
  JobOffer,
} from './economyEngine';
import {
  computeStyleMatchScore,
  inferClubPreferredArchetype,
  type ManagerArchetype,
} from './managerCareerEngine';

export interface FriendlyMatch {
  id: string;
  matchIndex: number; // 1, 2, 3
  roundName: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  attendance?: number;
  ticketIncomeEur?: number;
}

export function generatePreSeasonFriendlies(
  userClub: Club,
  allClubs: Club[],
  season: string
): FriendlyMatch[] {
  const userCountry = getCountryByLeagueId(userClub.leagueId).code;
  const others = allClubs.filter((c) => c.id !== userClub.id);

  // Pick 1 local club & 2 overseas AFC clubs with comparable reputation
  const localPool = others
    .filter((c) => getCountryByLeagueId(c.leagueId).code === userCountry)
    .sort((a, b) => Math.abs(a.reputation - userClub.reputation) - Math.abs(b.reputation - userClub.reputation))
    .slice(0, 12)
    .sort(() => Math.random() - 0.5);

  const abroadPool = others
    .filter((c) => getCountryByLeagueId(c.leagueId).code !== userCountry)
    .sort((a, b) => Math.abs(a.reputation - userClub.reputation) - Math.abs(b.reputation - userClub.reputation))
    .slice(0, 24)
    .sort(() => Math.random() - 0.5);

  const opponents: Club[] = [];
  if (localPool[0]) opponents.push(localPool[0]);
  if (abroadPool[0]) opponents.push(abroadPool[0]);
  if (abroadPool[1]) opponents.push(abroadPool[1]);
  while (opponents.length < 3 && others.length > opponents.length) {
    const pick = others[Math.floor(Math.random() * others.length)];
    if (!opponents.some((o) => o.id === pick.id)) opponents.push(pick);
  }

  return opponents.slice(0, 3).map((opp, idx) => {
    const isHome = idx !== 1; // Match 1 Home, Match 2 Away, Match 3 Home
    return {
      id: `friendly-${season.replace('/', '-')}-${idx + 1}`,
      matchIndex: idx + 1,
      roundName: `Pra-Musim #${idx + 1}`,
      homeClubId: isHome ? userClub.id : opp.id,
      awayClubId: isHome ? opp.id : userClub.id,
      played: false,
    };
  });
}

export function generateDomesticCupsMatches(
  countryClubs: Club[],
  cupConfigs: DomesticCupConfig[],
  userClubId?: string | null
): CupMatch[] {
  const allMatches: CupMatch[] = [];

  // Deduplicate configs by id and normalized name (prevents duplicate FA Cup, etc.)
  const seenCupIds = new Set<string>();
  const seenCupNames = new Set<string>();
  const uniqueConfigs = cupConfigs.filter((cfg) => {
    const idKey = cfg.id.trim().toLowerCase();
    const nameKey = cfg.name.trim().toLowerCase();
    if (seenCupIds.has(idKey) || seenCupNames.has(nameKey)) return false;
    seenCupIds.add(idKey);
    seenCupNames.add(nameKey);
    return true;
  });

  uniqueConfigs.slice(0, 6).forEach((cfg, cupIdx) => {
    // Stagger each cup onto distinct matchdays so a club never gets two cup rounds on the same day
    const mdOffset = cupIdx * 2;
    // Filter eligible clubs (exclude non-league clubs)
    const eligible = countryClubs.filter((c) => {
      if (c.leagueId.endsWith('-non-league')) return false;
      if (cfg.eligibleTiers && cfg.eligibleTiers.length > 0) {
        return cfg.eligibleTiers.includes(getLeagueTierNumber(c.leagueId));
      }
      if (cfg.eligibility === 'TIER_1_ONLY') return c.leagueId.endsWith('-liga-1');
      if (cfg.eligibility === 'TIER_2_ONLY') return c.leagueId.endsWith('-liga-2');
      return true;
    });

    // Dedicated Super Cup handling (2-team Final or 4-team Super Cup for ESP/ITA)
    if (cfg.isSuperCup) {
      if (eligible.length < 2) return;
      const topByRep = [...eligible].sort((a, b) => b.reputation - a.reputation);
      const isFourTeam = (cfg.countryCode === 'esp' || cfg.countryCode === 'ita') && topByRep.length >= 4;
      if (isFourTeam) {
        const picked = topByRep.slice(0, 4);
        allMatches.push(
          {
            id: `${cfg.id}-sf-1`,
            cupId: cfg.id,
            cupName: cfg.name,
            cupFormat: 'KNOCKOUT_SINGLE',
            cupPrizeEur: cfg.prizeEur,
            roundName: 'Semifinal',
            roundIndex: 4,
            matchdayTrigger: 2,
            homeClubId: picked[0].id,
            awayClubId: picked[3].id,
            played: false,
          },
          {
            id: `${cfg.id}-sf-2`,
            cupId: cfg.id,
            cupName: cfg.name,
            cupFormat: 'KNOCKOUT_SINGLE',
            cupPrizeEur: cfg.prizeEur,
            roundName: 'Semifinal',
            roundIndex: 4,
            matchdayTrigger: 2,
            homeClubId: picked[1].id,
            awayClubId: picked[2].id,
            played: false,
          }
        );
      } else {
        allMatches.push({
          id: `${cfg.id}-final-1`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: 'KNOCKOUT_SINGLE',
          cupPrizeEur: cfg.prizeEur,
          roundName: 'Final',
          roundIndex: 5,
          matchdayTrigger: 1,
          homeClubId: topByRep[0].id,
          awayClubId: topByRep[1].id,
          played: false,
        });
      }
      return;
    }

    if (eligible.length < 4) return;

    const userClub = userClubId ? eligible.find((c) => c.id === userClubId) : undefined;
    const others = eligible.filter((c) => c.id !== userClubId).sort(() => Math.random() - 0.5);

    if (cfg.format === 'GROUP_KNOCKOUT') {
      const targetCount = eligible.length >= 16 ? 16 : eligible.length >= 8 ? 8 : 4;
      const picked = userClub
        ? [userClub, ...others.slice(0, targetCount - 1)]
        : others.slice(0, targetCount);
      const shuffled = [...picked].sort(() => Math.random() - 0.5);
      const groupLetters = ['Grup A', 'Grup B', 'Grup C', 'Grup D'];
      const numGroups = Math.floor(shuffled.length / 4);
      const groupMds = [4 + mdOffset, 8 + mdOffset, 12 + mdOffset];

      for (let g = 0; g < numGroups; g++) {
        const gClubs = shuffled.slice(g * 4, g * 4 + 4);
        const gName = groupLetters[g] ?? `Grup ${g + 1}`;
        const rounds: [number, number][][] = [
          [
            [0, 1],
            [2, 3],
          ],
          [
            [0, 2],
            [1, 3],
          ],
          [
            [0, 3],
            [1, 2],
          ],
        ];
        rounds.forEach((pairs, rIdx) => {
          pairs.forEach(([hi, ai], pIdx) => {
            allMatches.push({
              id: `${cfg.id}-g${g}-m${rIdx + 1}-${pIdx + 1}`,
              cupId: cfg.id,
              cupName: cfg.name,
              cupFormat: cfg.format,
              cupPrizeEur: cfg.prizeEur,
              roundName: `Fase Grup (${gName})`,
              roundIndex: 0,
              groupName: gName,
              matchdayTrigger: groupMds[rIdx],
              homeClubId: gClubs[hi].id,
              awayClubId: gClubs[ai].id,
              played: false,
            });
          });
        });
      }
      return;
    }

    const maxSlots = eligible.length >= 32 ? 32 : eligible.length >= 16 ? 16 : eligible.length >= 8 ? 8 : 4;
    const selected = userClub
      ? [userClub, ...others.slice(0, maxSlots - 1)]
      : others.slice(0, maxSlots);
    const shuffled = [...selected].sort(() => Math.random() - 0.5);
    const pairCount = Math.floor(shuffled.length / 2);
    const roundIndex = pairCount >= 16 ? 1 : pairCount >= 8 ? 2 : pairCount >= 4 ? 3 : 4;
    const roundLabel =
      roundIndex === 1
        ? 'Babak 32 Besar'
        : roundIndex === 2
        ? 'Babak 16 Besar'
        : roundIndex === 3
        ? 'Perempat Final'
        : 'Semifinal';

    if (cfg.format === 'KNOCKOUT_TWO_LEGS') {
      const leg1Md = (roundIndex === 1 ? 5 : roundIndex === 2 ? 11 : roundIndex === 3 ? 17 : 23) + mdOffset;
      const leg2Md = leg1Md + 3;
      for (let i = 0; i < pairCount; i++) {
        const h = shuffled[i * 2];
        const a = shuffled[i * 2 + 1];
        if (!h || !a) continue;
        const tieId = `${cfg.id}-r${roundIndex}-t${i + 1}`;
        allMatches.push({
          id: `${tieId}-l1`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: `${roundLabel} (Leg 1)`,
          roundIndex,
          leg: 1,
          tieId,
          matchdayTrigger: leg1Md,
          homeClubId: h.id,
          awayClubId: a.id,
          played: false,
        });
        allMatches.push({
          id: `${tieId}-l2`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: `${roundLabel} (Leg 2)`,
          roundIndex,
          leg: 2,
          tieId,
          matchdayTrigger: leg2Md,
          homeClubId: a.id,
          awayClubId: h.id,
          played: false,
        });
      }
    } else {
      const md = (roundIndex === 1 ? 6 : roundIndex === 2 ? 12 : roundIndex === 3 ? 18 : 24) + mdOffset;
      for (let i = 0; i < pairCount; i++) {
        const h = shuffled[i * 2];
        const a = shuffled[i * 2 + 1];
        if (!h || !a) continue;
        allMatches.push({
          id: `${cfg.id}-r${roundIndex}-${i + 1}`,
          cupId: cfg.id,
          cupName: cfg.name,
          cupFormat: cfg.format,
          cupPrizeEur: cfg.prizeEur,
          roundName: roundLabel,
          roundIndex,
          matchdayTrigger: md,
          homeClubId: h.id,
          awayClubId: a.id,
          played: false,
        });
      }
    }
  });

  return allMatches;
}

/**
 * Generates the next round for a domestic cup once all matches of its current round are played.
 * Handles GROUP_KNOCKOUT (advances top 2 per group), KNOCKOUT_TWO_LEGS (2-leg ties + 1-leg final), and KNOCKOUT_SINGLE.
 */
export function generateNextCupRoundForCup(
  allMatchesForCup: CupMatch[],
  completedRoundIndex: number,
  cupName = 'Piala Domestik',
  cupId?: string,
  cupFormat: DomesticCupFormat = 'KNOCKOUT_SINGLE',
  cupPrizeEur?: number,
  cupIdx = 0
): CupMatch[] {
  const roundMatches = allMatchesForCup.filter((m) => m.roundIndex === completedRoundIndex);
  if (roundMatches.length === 0 || !roundMatches.every((m) => m.played)) return [];

  const mdOffset = cupIdx === 0 ? 0 : 1;
  const idPrefix = cupId ?? 'cup';

  if (completedRoundIndex === 0) {
    const groups = new Map<string, CupMatch[]>();
    for (const m of roundMatches) {
      const g = m.groupName ?? 'Grup A';
      const list = groups.get(g) ?? [];
      list.push(m);
      groups.set(g, list);
    }
    const groupNames = Array.from(groups.keys()).sort();
    const qualifiers: { first: string; second: string }[] = [];
    for (const gName of groupNames) {
      const gms = groups.get(gName) ?? [];
      const table = new Map<string, { id: string; pts: number; gd: number; gf: number }>();
      for (const m of gms) {
        const h = table.get(m.homeClubId) ?? { id: m.homeClubId, pts: 0, gd: 0, gf: 0 };
        const a = table.get(m.awayClubId) ?? { id: m.awayClubId, pts: 0, gd: 0, gf: 0 };
        const hg = m.homeGoals ?? 0;
        const ag = m.awayGoals ?? 0;
        h.gf += hg;
        h.gd += hg - ag;
        a.gf += ag;
        a.gd += ag - hg;
        if (hg > ag) h.pts += 3;
        else if (ag > hg) a.pts += 3;
        else {
          h.pts += 1;
          a.pts += 1;
        }
        table.set(h.id, h);
        table.set(a.id, a);
      }
      const ranked = Array.from(table.values()).sort(
        (x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf
      );
      if (ranked.length >= 2) {
        qualifiers.push({ first: ranked[0].id, second: ranked[1].id });
      }
    }
    if (qualifiers.length === 0) return [];
    const pairs: [string, string][] = [];
    for (let i = 0; i < qualifiers.length; i += 2) {
      if (qualifiers[i + 1]) {
        pairs.push([qualifiers[i].first, qualifiers[i + 1].second]);
        pairs.push([qualifiers[i + 1].first, qualifiers[i].second]);
      } else {
        pairs.push([qualifiers[i].first, qualifiers[i].second]);
      }
    }
    const nextIdx = pairs.length >= 4 ? 3 : pairs.length >= 2 ? 4 : 5;
    if (allMatchesForCup.some((m) => m.roundIndex === nextIdx)) return [];
    const nextName =
      nextIdx === 3 ? 'Perempat Final' : nextIdx === 4 ? 'Semifinal' : `Final ${cupName}`;
    const nextMd = (nextIdx === 3 ? 18 : nextIdx === 4 ? 24 : 30) + mdOffset;
    return pairs.map(([hId, aId], idx) => ({
      id: `${idPrefix}-r${nextIdx}-${idx + 1}`,
      cupId,
      cupName,
      cupFormat,
      cupPrizeEur,
      roundName: nextName,
      roundIndex: nextIdx,
      matchdayTrigger: nextMd,
      homeClubId: hId,
      awayClubId: aId,
      played: false,
    }));
  }

  const nextRoundIdx = completedRoundIndex + 1;
  if (nextRoundIdx > 5) return [];
  if (allMatchesForCup.some((m) => m.roundIndex === nextRoundIdx)) return [];

  const winners: string[] = [];
  if (cupFormat === 'KNOCKOUT_TWO_LEGS' && completedRoundIndex < 5) {
    const leg2Matches = roundMatches.filter((m) => m.leg === 2);
    for (const l2 of leg2Matches) {
      if (l2.winnerId) winners.push(l2.winnerId);
    }
  } else {
    for (const m of roundMatches) {
      if (m.winnerId) winners.push(m.winnerId);
    }
  }
  if (winners.length < 2) return [];

  const roundLabel =
    nextRoundIdx === 2
      ? 'Babak 16 Besar'
      : nextRoundIdx === 3
      ? 'Perempat Final'
      : nextRoundIdx === 4
      ? 'Semifinal'
      : `Final ${cupName}`;

  const next: CupMatch[] = [];
  const pairCount = Math.floor(winners.length / 2);

  if (cupFormat === 'KNOCKOUT_TWO_LEGS' && nextRoundIdx < 5) {
    const leg1Md = (nextRoundIdx === 2 ? 11 : nextRoundIdx === 3 ? 17 : 23) + mdOffset;
    const leg2Md = leg1Md + 3;
    for (let i = 0; i < pairCount; i++) {
      const tieId = `${idPrefix}-r${nextRoundIdx}-t${i + 1}`;
      next.push({
        id: `${tieId}-l1`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: `${roundLabel} (Leg 1)`,
        roundIndex: nextRoundIdx,
        leg: 1,
        tieId,
        matchdayTrigger: leg1Md,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      });
      next.push({
        id: `${tieId}-l2`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: `${roundLabel} (Leg 2)`,
        roundIndex: nextRoundIdx,
        leg: 2,
        tieId,
        matchdayTrigger: leg2Md,
        homeClubId: winners[i * 2 + 1],
        awayClubId: winners[i * 2],
        played: false,
      });
    }
  } else {
    const md =
      (nextRoundIdx === 2 ? 12 : nextRoundIdx === 3 ? 18 : nextRoundIdx === 4 ? 24 : 30) +
      mdOffset;
    for (let i = 0; i < pairCount; i++) {
      next.push({
        id: `${idPrefix}-r${nextRoundIdx}-${i + 1}`,
        cupId,
        cupName,
        cupFormat,
        cupPrizeEur,
        roundName: roundLabel,
        roundIndex: nextRoundIdx,
        matchdayTrigger: md,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      });
    }
  }

  return next;
}

/**
 * Generates initial Round of 32 bracket for Domestic Cup (ONLY clubs from the passed domestic country list).
 * Always guarantees userClubId is included in the bracket!
 */
export function generatePialaIndonesiaBracket(clubs: Club[], userClubId?: string | null): CupMatch[] {
  const userClub = userClubId ? clubs.find((c) => c.id === userClubId) : undefined;
  const others = clubs.filter((c) => c.id !== userClubId).sort(() => Math.random() - 0.5);
  const selected = userClub ? [userClub, ...others.slice(0, 31)] : others.slice(0, 32);
  const shuffled = [...selected].sort(() => Math.random() - 0.5);

  const matches: CupMatch[] = [];
  const pairCount = Math.floor(shuffled.length / 2);
  for (let i = 0; i < pairCount; i++) {
    const h = shuffled[i * 2];
    const a = shuffled[i * 2 + 1];
    if (!h || !a) continue;
    matches.push({
      id: `cup-r1-${i + 1}`,
      roundName: pairCount >= 16 ? 'Babak 32 Besar' : 'Babak 16 Besar',
      roundIndex: pairCount >= 16 ? 1 : 2,
      matchdayTrigger: 6,
      homeClubId: h.id,
      awayClubId: a.id,
      played: false,
    });
  }
  return matches;
}

export function generateNextCupRound(
  prevMatches: CupMatch[],
  cupName = 'Piala Domestik'
): CupMatch[] {
  const winners = prevMatches.map((m) => m.winnerId).filter((id): id is string => Boolean(id));
  if (winners.length < 2) return [];
  const nextRoundIdx = (prevMatches[0]?.roundIndex ?? 1) + 1;
  const roundNames: Record<number, { name: string; md: number }> = {
    2: { name: 'Babak 16 Besar', md: 12 },
    3: { name: 'Perempat Final', md: 18 },
    4: { name: 'Semifinal', md: 24 },
    5: { name: `Final ${cupName}`, md: 30 },
  };
  const meta = roundNames[nextRoundIdx];
  if (!meta) return [];

  const next: CupMatch[] = [];
  for (let i = 0; i < Math.floor(winners.length / 2); i++) {
    next.push({
      id: `cup-r${nextRoundIdx}-${i + 1}`,
      roundName: meta.name,
      roundIndex: nextRoundIdx,
      matchdayTrigger: meta.md,
      homeClubId: winners[i * 2],
      awayClubId: winners[i * 2 + 1],
      played: false,
    });
  }
  return next;
}

export function generateManagerJobOffers(
  clubs: Club[],
  leagues: { id: string; name: string }[],
  currentClubId: string,
  managerRep: number,
  currentLeagueId?: string,
  managerArchetype?: ManagerArchetype
): JobOffer[] {
  const leagueNameMap = new Map(leagues.map((l) => [l.id, l.name]));
  const currentCountry = currentLeagueId ? getCountryByLeagueId(currentLeagueId).code : '';

  const eligible = clubs.filter(
    (c) =>
      c.id !== currentClubId &&
      c.reputation <= managerRep + 15 &&
      c.reputation >= Math.max(52, managerRep - 14)
  );

  // Mix of domestic & overseas AFC clubs so managers can receive international offers across Asia!
  const domestic = eligible
    .filter((c) => getCountryByLeagueId(c.leagueId).code === currentCountry)
    .sort(() => Math.random() - 0.5);
  const abroad = eligible
    .filter((c) => getCountryByLeagueId(c.leagueId).code !== currentCountry)
    .sort(() => Math.random() - 0.5);

  const picked: Club[] = [];
  if (domestic[0]) picked.push(domestic[0]);
  if (abroad[0]) picked.push(abroad[0]);
  if (abroad[1]) picked.push(abroad[1]);
  if (domestic[1] && picked.length < 4) picked.push(domestic[1]);
  for (const c of [...abroad, ...domestic]) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => p.id === c.id)) picked.push(c);
  }

  return picked.map((c) => {
    const isAbroad = currentCountry && getCountryByLeagueId(c.leagueId).code !== currentCountry;
    const isTier1 = c.leagueId.endsWith('-liga-1') || c.leagueId.endsWith('-tier-1');
    const preferredArchetype = inferClubPreferredArchetype(c);
    const styleMatchScore = computeStyleMatchScore(managerArchetype, preferredArchetype);
    return {
      id: `job-${c.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      clubId: c.id,
      clubName: c.name,
      leagueId: c.leagueId,
      leagueName: leagueNameMap.get(c.leagueId) ?? 'Liga AFC',
      budgetEur: c.budget,
      reputation: c.reputation,
      preferredArchetype,
      styleMatchScore,
      reason: isAbroad
        ? `Klub luar negeri (${leagueNameMap.get(c.leagueId) ?? 'AFC'}) tertarik dengan reputasi internasional Anda dan siap merekrut segera.`
        : isTier1
        ? 'Manajemen terkesan dengan reputasi Anda dan menawarkan kursi pelatih di kasta tertinggi.'
        : 'Klub mencari manajer ambisius untuk membawa mereka promosi ke kasta utama.',
    };
  });
}


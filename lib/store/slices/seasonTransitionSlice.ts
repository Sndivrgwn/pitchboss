import type { StateCreator } from 'zustand';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
  rollAfcCoefficientHistory,
} from '@/lib/competition/afcCoefficientEngine';
import {
  generateAfcTournaments,
} from '@/lib/competition/afcContinentalEngine';
import {
  computeCurrentSeasonUefaPoints,
  rollUefaCoefficientHistory,
} from '@/lib/competition/uefaCoefficientEngine';

import {
  generateUefaTournaments,
} from '@/lib/competition/uefaContinentalEngine';

import {
  computeClubPowerRankings,
} from '@/lib/competition/clubRankingEngine';
import {
  computeStandings,
  generateLeagueRegularFixtures,
} from '@/lib/competition/competitionEngine';
import {
  resolveCountryMultiTierSeason,
} from '@/lib/competition/europeanPlayoffEngine';
import {
  AFC_COUNTRIES,
  ALL_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryLeagueIds,
} from '@/lib/constants/countries';

import {
  computeEndOfSeasonClubReputationUpdate,
  type ContinentalStageReached,
} from '@/lib/engine/globalProgressionEngine';

import {
  navigateTo,
} from '@/lib/navigation/routes';

import {
  type ClubSeasonFinishEntry,
} from '@/lib/db/dexie';
import {
  getEffectiveDomesticCups,
  getNonLeagueId,
} from '@/lib/db/customDbPatch';
import {
  addTrophyToManagerProfile,
  advanceAcademyProspectsOneSeason,
  advanceClubStaffOneSeason,
  applyEndOfSeasonDevelopment,
  awardManagerXp,
  buildCountryNamePools,
  computeDomesticMeritPaymentEur,
  computeEndOfSeasonTaxAndDividend,
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
  createInitialBoardState,
  ensureManagerProfileDefaults,
  evaluateSeasonEndBoardOutcome,
  evaluateSponsorTarget,
  EXTERNAL_CLUB_ID,
  generateAvailableStaffPool,
  generateDomesticCupsMatches,
  recordCompetitiveRivalryClash,
  recordManagerStintChange,
  generatePreSeasonFriendlies,
  generateYouthLeagueForUserLeague,
  generateYouthProspects,
  getAiSeasonSponsorBonus,
  getClubStaffEffects,
  isScoutSeasonStillValid,
  maintainAnnualYouthPopulation,
  promoteProspectToPlayer,
  type ClubNewsItem,
  type FinanceLedgerEntry,
  type LeagueChampionRecord,
  type PendingTransfer,
  type PlayerClubHistoryEntry,
  type SeasonHistoryEntry,
  type SponsorContract,
  type SponsorSlotType,
  type TransferNewsItem,
  type YouthProspect,
} from '@/lib/engine/managementEngine';
import {
  buildPureBestLineupForClub,
  pickClubNaturalFormation,
} from '@/lib/engine/matchEngine';
import {
  type Club,
  type Fixture,
  type Player,
} from '@/lib/types/game';

import type { GameState } from '../types';
import {
  incrementSeasonLabel,
  autoRegisterForeignPlayers,
  getSimulatedLeagueIds,
  syncAllAIBestLineups,
  clonePlayerFast,
  cloneClubFast,
  repairLeagueParticipantCounts,
  prunePlayerHistoryForActive,
  appendTransfersToArchive,
  pruneClubSpendBySeason,
  pruneScoutReportsForActive,
  pruneClubFinishHistory,
  yieldToMainThread,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'startNextSeason'>;

export const createSeasonTransitionSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  startNextSeason: async (switchToClubId) => {
    const state = get();
    const res = state.lastSeasonResolution;
    if (!res) return;

    const leagues = structuredClone(state.leagues);
    const clubs = state.clubs.map(cloneClubFast);
    const players = state.players.map(clonePlayerFast);
    const userClubBefore = clubs.find((c) => c.id === state.userClubId);
    const userLeagueBefore = leagues.find((l) => l.id === userClubBefore?.leagueId);

    // Record user's Season History & evaluate Sponsor Season Bonus + Bankruptcy Game Over
    const nextHistory = [...state.seasonHistory];
    let nextDeficitSeasons = state.consecutiveDeficitSeasons;
    let nextGameOver: string | null = state.gameOverReason;
    const seasonLedgerEntries: FinanceLedgerEntry[] = [];

    if (userClubBefore && userLeagueBefore) {
      const table =
        userLeagueBefore.format === 'REGIONAL_GROUPS_PLAYOFF' && userClubBefore.groupId
          ? computeStandings(
              userLeagueBefore.groups?.find((g) => g.id === userClubBefore.groupId)?.clubIds ?? [],
              state.fixtures.filter(
                (f) => f.groupId === userClubBefore.groupId && f.stage === 'GROUP'
              )
            )
          : computeStandings(
              clubs.filter((c) => c.leagueId === userLeagueBefore.id).map((c) => c.id),
              state.fixtures.filter((f) => f.leagueId === userLeagueBefore.id)
            );
      const rank = table.findIndex((r) => r.clubId === userClubBefore.id) + 1;
      const row = table[rank - 1];
      const trophies: string[] = [];
      // 1) Domestic League Champion (works for Indonesia AND every AFC league!)
      if (userLeagueBefore.id === 'idn-liga-1' && res.liga1Champion === userClubBefore.id) {
        trophies.push(`Juara ${userLeagueBefore.name}`);
      } else if (userLeagueBefore.id === 'idn-liga-2' && res.liga2Champion === userClubBefore.id) {
        trophies.push(`Juara ${userLeagueBefore.name}`);
      } else if (
        userLeagueBefore.id !== 'idn-liga-1' &&
        userLeagueBefore.id !== 'idn-liga-2' &&
        rank === 1
      ) {
        trophies.push(`Juara ${userLeagueBefore.name}`);
      }
      // 2) Domestic Cup Champion!
      const cupFinal = state.cupMatches.find((m) => m.roundIndex === 5 && m.played);
      if (cupFinal && cupFinal.winnerId === userClubBefore.id) {
        const ct = getCountryByLeagueId(userClubBefore.leagueId);
        trophies.push(`Juara ${ct.domesticCupName}`);
      }
      // 3) International / AFC & UEFA Continental Champions!
      for (const t of state.afcTournaments) {
        if (t.championId === userClubBefore.id) {
          trophies.push(`Juara ${t.name} (${t.shortName})`);
        }
      }
      for (const t of state.uefaTournaments) {
        if (t.championId === userClubBefore.id) {
          trophies.push(`Juara ${t.name} (${t.shortName})`);
        }
      }

      const userDivSummary = res.userCountryResolution?.divisions?.find(
        (d) => d.leagueId === userLeagueBefore.id
      );
      const promotedList = userDivSummary
        ? userDivSummary.promotedIds
        : (res.userCountryResolution?.promotedToTier1 ?? res.promotedToLiga1);
      const relegatedList = userDivSummary
        ? userDivSummary.relegatedIds
        : [
            ...(res.userCountryResolution?.relegatedFromTier1 ?? res.relegatedFromLiga1),
            ...(res.userCountryResolution?.relegatedFromTier2 ?? res.relegatedFromLiga2),
          ];
      let outcome: SeasonHistoryEntry['outcome'] = 'BERTAHAN';
      if (trophies.length > 0) outcome = 'JUARA';
      else if (promotedList.includes(userClubBefore.id)) outcome = 'PROMOSI';
      else if (relegatedList.includes(userClubBefore.id)) {
        outcome = 'DEGRADASI';
      }

      // Evaluate ALL signed sponsor contracts (pay season bonus if target met & tick remainingSeasons)
      const nextContracts: Partial<Record<SponsorSlotType, SponsorContract>> = {};
      for (const [slotKey, sc] of Object.entries(state.sponsorContracts) as [
        SponsorSlotType,
        SponsorContract | undefined,
      ][]) {
        if (!sc) continue;
        if (evaluateSponsorTarget(sc, rank || 18, outcome)) {
          userClubBefore.budget += sc.seasonBonusEur;
          seasonLedgerEntries.push({
            id: `fin-spbonus-${state.season}-${slotKey}`,
            season: state.season,
            matchday: state.currentMatchday,
            category: 'PRIZE',
            label: `Bonus Target Sponsor (${sc.brandName})`,
            amountEur: sc.seasonBonusEur,
          });
        }
        const rem = sc.remainingSeasons - 1;
        if (rem > 0) {
          nextContracts[slotKey] = { ...sc, remainingSeasons: rem };
        }
      }
      // Temporarily store updated contracts on state before final set
      state.sponsorContracts = nextContracts;

      // Check 2-season consecutive deficit -> Game Over!
      if (userClubBefore.budget < 0) {
        nextDeficitSeasons += 1;
        if (nextDeficitSeasons >= 2) {
          nextGameOver = `Klub ${userClubBefore.name} dinyatakan pailit karena mengalami defisit anggaran selama 2 musim berturut-turut.`;
        }
      } else {
        nextDeficitSeasons = 0;
      }

      nextHistory.unshift({
        season: state.season,
        leagueId: userLeagueBefore.id,
        leagueName: userLeagueBefore.name,
        tier: userLeagueBefore.tier,
        position: rank || 1,
        points: row?.points ?? 0,
        won: row?.won ?? 0,
        drawn: row?.drawn ?? 0,
        lost: row?.lost ?? 0,
        goalsFor: row?.goalsFor ?? 0,
        goalsAgainst: row?.goalsAgainst ?? 0,
        trophies,
        outcome,
        endingBudgetEur: userClubBefore.budget,
      });
    }

    // Capture final Tier 1 league rankings BEFORE promotion/relegation for next season's AFC qualification
    // AND record Club Season Finish History & OVR History for ALL clubs in simulated leagues!
    const simulatedThisSeason = new Set(state.fixtures.map((f) => f.leagueId));
    const nextClubFinishHistory: Record<string, ClubSeasonFinishEntry[]> = {
      ...state.clubFinishHistory,
    };
    const playersByClubBefore = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let arr = playersByClubBefore.get(p.clubId);
      if (!arr) {
        arr = [];
        playersByClubBefore.set(p.clubId, arr);
      }
      arr.push(p);
    }
    for (const lg of leagues) {
      if (!simulatedThisSeason.has(lg.id)) continue;
      const lgFixtures = state.fixtures.filter((f) => f.leagueId === lg.id);
      const recordTableFinishes = (clubIds: string[], tableFixtures: Fixture[]) => {
        if (clubIds.length === 0) return;
        const tb = computeStandings(clubIds, tableFixtures);
        tb.forEach((row, idx) => {
          const sq = playersByClubBefore.get(row.clubId) ?? [];
          const sortedOvr = sq.map((p) => p.overall).sort((a, b) => b - a);
          const top11 = sortedOvr.slice(0, 11);
          const avgXiOvr =
            top11.length > 0
              ? Number((top11.reduce((s, v) => s + v, 0) / top11.length).toFixed(1))
              : 60;
          const avgSquadOvr =
            sortedOvr.length > 0
              ? Number((sortedOvr.reduce((s, v) => s + v, 0) / sortedOvr.length).toFixed(1))
              : 60;
          const entry: ClubSeasonFinishEntry = {
            season: state.season,
            leagueId: lg.id,
            leagueName: lg.name,
            rank: idx + 1,
            totalTeams: tb.length,
            points: row.points,
            avgXiOvr,
            avgSquadOvr,
          };
          const prev = nextClubFinishHistory[row.clubId] ?? [];
          if (!prev.some((e) => e.season === state.season)) {
            nextClubFinishHistory[row.clubId] = [entry, ...prev].slice(0, 12);
          }
        });
      };

      if (lg.format === 'REGIONAL_GROUPS_PLAYOFF' && lg.groups && lg.groups.length > 0) {
        for (const grp of lg.groups) {
          recordTableFinishes(
            grp.clubIds,
            lgFixtures.filter((f) => f.groupId === grp.id && f.stage === 'GROUP')
          );
        }
      } else {
        const lgClubIds = clubs.filter((c) => c.leagueId === lg.id).map((c) => c.id);
        recordTableFinishes(lgClubIds, lgFixtures);
      }
    }

    const afcLeagueRankings: Record<string, string[]> = {};
    const uefaLeagueRankings: Record<string, string[]> = {};
    for (const country of ALL_COUNTRIES) {
      const t1Id = country.tier1LeagueId;
      if (!simulatedThisSeason.has(t1Id)) continue;
      const t1Clubs = clubs.filter((c) => c.leagueId === t1Id);
      if (t1Clubs.length === 0) continue;
      const t1Table = computeStandings(
        t1Clubs.map((c) => c.id),
        state.fixtures.filter((f) => f.leagueId === t1Id)
      );
      if (getCountryConfederation(country) === 'UEFA') {
        uefaLeagueRankings[t1Id] = t1Table.map((r) => r.clubId);
      } else {
        afcLeagueRankings[t1Id] = t1Table.map((r) => r.clubId);
      }
    }

    // Swap promoted & relegated across ALL active countries (AFC + UEFA, ALL Tiers 1..6+)
    // AND pay AI end-of-season sponsor bonuses + champion prizes!
    const seasonNumForAi = state.seasonHistory.length + 1;
    const rankMultById = new Map(state.clubRankings.map((r) => [r.clubId, r.sponsorMultiplier]));
    const champHistoryToAdd: LeagueChampionRecord[] = [];
    const clubMapAll = new Map(clubs.map((c) => [c.id, c]));
    const leagueMapAll = new Map(leagues.map((l) => [l.id, l]));
    const leagueIdBeforeByClub = new Map(clubs.map((c) => [c.id, c.leagueId]));
    const promotedClubIdsAll = new Set<string>();
    const relegatedClubIdsAll = new Set<string>();
    const leagueChampionClubIdsAll = new Set<string>();
    if (res.liga1Champion) leagueChampionClubIdsAll.add(res.liga1Champion);
    if (res.liga2Champion) leagueChampionClubIdsAll.add(res.liga2Champion);

    for (const country of ALL_COUNTRIES) {
      const countryLeagueIds = getCountryLeagueIds(country).filter((lid) =>
        simulatedThisSeason.has(lid)
      );
      if (countryLeagueIds.length === 0) continue;

      if (country.code === 'idn') {
        // Pay AI Liga 1 sponsor bonuses (Indonesia promotion/relegation handled by regional playoff below)
        const idnL1 = leagueMapAll.get('idn-liga-1');
        if (idnL1 && simulatedThisSeason.has('idn-liga-1')) {
          const l1Clubs = clubs.filter((c) => c.leagueId === 'idn-liga-1');
          const l1Table = computeStandings(
            l1Clubs.map((c) => c.id),
            state.fixtures.filter((f) => f.leagueId === 'idn-liga-1')
          );
          l1Table.forEach((row, idx) => {
            const c = clubMapAll.get(row.clubId);
            if (!c || c.id === state.userClubId) return;
            const bonus = getAiSeasonSponsorBonus(
              c,
              idx + 1,
              false,
              seasonNumForAi,
              rankMultById.get(c.id) ?? 1.0
            );
            if (bonus > 0) c.budget += bonus;
          });
        }
        continue;
      }

      // Resolve full multi-tier pyramid (with interactive playoff results & symmetric swaps!)
      const multiRes = resolveCountryMultiTierSeason({
        country,
        leagues,
        clubs,
        fixtures: state.fixtures,
      });

      const promotedSet = new Set(
        multiRes.moves.filter((m) => m.isPromotion).map((m) => m.clubId)
      );

      // Pay AI sponsor bonuses & record champion prizes/history for EVERY simulated tier of this country
      for (const div of multiRes.resolution.divisions ?? []) {
        const lg = leagueMapAll.get(div.leagueId);
        if (!lg) continue;
        const divClubs = clubs.filter((c) => c.leagueId === div.leagueId);
        const divTable = computeStandings(
          divClubs.map((c) => c.id),
          state.fixtures.filter(
            (f) => f.leagueId === div.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
        );
        divTable.forEach((row, idx) => {
          const c = clubMapAll.get(row.clubId);
          if (!c || c.id === state.userClubId) return;
          const bonus = getAiSeasonSponsorBonus(
            c,
            idx + 1,
            promotedSet.has(c.id),
            seasonNumForAi,
            rankMultById.get(c.id) ?? 1.0
          );
          if (bonus > 0) c.budget += bonus;
        });

        if (divTable[0]) {
          const champ = clubMapAll.get(divTable[0].clubId);
          if (champ) {
            leagueChampionClubIdsAll.add(champ.id);
            if (div.tier === 1) {
              champ.budget += lg.championPrizeEur ?? 400_000;
            }
            champHistoryToAdd.push({
              season: state.season,
              leagueId: lg.id,
              clubId: champ.id,
              clubName: champ.name,
              points: divTable[0].points,
            });
          }
        }
      }

      // Apply all multi-tier promotion & relegation moves atomically
      for (const mv of multiRes.moves) {
        const c = clubMapAll.get(mv.clubId);
        if (!c || c.leagueId !== mv.fromLeagueId) continue;
        c.leagueId = mv.toLeagueId;
        delete c.groupId;
        if (mv.isPromotion) {
          promotedClubIdsAll.add(c.id);
          const fromLg = leagueMapAll.get(mv.fromLeagueId);
          c.budget += fromLg?.promotionBonusEur ?? 250_000;
        } else {
          relegatedClubIdsAll.add(c.id);
        }
      }
    }

    // Swap promoted (Liga 2 -> Liga 1) & relegated (Liga 1 -> Liga 2)
    // Strictly validate current league membership & equal swap count so Liga 1 participant count can NEVER drift!
    const validIdnReleg = res.relegatedFromLiga1.filter(
      (id) => clubs.find((c) => c.id === id)?.leagueId === 'idn-liga-1'
    );
    const validIdnPromo = res.promotedToLiga1.filter(
      (id) =>
        clubs.find((c) => c.id === id)?.leagueId === 'idn-liga-2' &&
        !validIdnReleg.includes(id)
    );
    const swapIdnCount = Math.min(validIdnReleg.length, validIdnPromo.length);
    const relegSet = new Set(validIdnReleg.slice(0, swapIdnCount));
    const promoSet = new Set(validIdnPromo.slice(0, swapIdnCount));
    const idnL1 = leagues.find((l) => l.id === 'idn-liga-1');
    const idnL2 = leagues.find((l) => l.id === 'idn-liga-2');

    for (const c of clubs) {
      if (relegSet.has(c.id)) {
        c.leagueId = 'idn-liga-2';
        relegatedClubIdsAll.add(c.id);
      } else if (promoSet.has(c.id)) {
        c.leagueId = 'idn-liga-1';
        delete c.groupId;
        promotedClubIdsAll.add(c.id);
        c.budget += idnL2?.promotionBonusEur ?? 250_000;
      }
      if (c.id === res.liga1Champion) {
        c.budget += idnL1?.championPrizeEur ?? 400_000;
      }
    }

    // Non-League Pool Promotion/Relegation Swap:
    // For EVERY country (AFC + UEFA) that has clubs waiting in {country}-non-league, swap the bottom relegated clubs
    // from that country's lowest active tier into Non-League and promote the Non-League clubs up!
    for (const country of ALL_COUNTRIES) {
      const nlId = getNonLeagueId(country.code);
      const nonLeagueClubs = clubs
        .filter((c) => c.leagueId === nlId)
        .sort((a, b) => b.reputation - a.reputation);
      if (nonLeagueClubs.length === 0) continue;

      const lowestLeagueId =
        country.hasTier2 && simulatedThisSeason.has(country.tier2LeagueId)
          ? country.tier2LeagueId
          : simulatedThisSeason.has(country.tier1LeagueId)
          ? country.tier1LeagueId
          : null;
      if (!lowestLeagueId) continue;

      let relegCandidates: string[] = [];
      if (lowestLeagueId === 'idn-liga-2' && res.relegatedFromLiga2.length > 0) {
        relegCandidates = res.relegatedFromLiga2.filter(
          (id) =>
            id !== state.userClubId &&
            clubs.find((c) => c.id === id)?.leagueId === lowestLeagueId
        );
      } else {
        const lowestClubs = clubs.filter((c) => c.leagueId === lowestLeagueId);
        const lowestTable = computeStandings(
          lowestClubs.map((c) => c.id),
          state.fixtures.filter((f) => f.leagueId === lowestLeagueId)
        );
        const lowestLeagueObj = leagues.find((l) => l.id === lowestLeagueId);
        const dropSpots = Math.max(1, lowestLeagueObj?.relegationSpots ?? 1);
        relegCandidates = lowestTable
          .slice(-dropSpots)
          .map((r) => r.clubId)
          .filter((id) => id !== state.userClubId);
      }

      const swapCount = Math.min(nonLeagueClubs.length, relegCandidates.length);
      for (let i = 0; i < swapCount; i++) {
        const downClub = clubs.find((c) => c.id === relegCandidates[i]);
        const upClub = nonLeagueClubs[i];
        if (downClub && upClub) {
          downClub.leagueId = nlId;
          delete downClub.groupId;
          upClub.leagueId = lowestLeagueId;
        }
      }
    }

    // Dynamic End-of-Season Club Reputation Progression (User + AI parity!)
    // Collect domestic cup winner + continental performance per club
    const cupWinnerClubIds = new Set<string>();
    for (const cm of state.cupMatches) {
      if (cm.roundIndex === 5 && cm.played && cm.winnerId) {
        cupWinnerClubIds.add(cm.winnerId);
      }
    }
    const contPerfByClub = new Map<
      string,
      { tier: 1 | 2 | 3; stage: ContinentalStageReached }
    >();
    const stageOrder: Record<ContinentalStageReached, number> = {
      GROUP: 1,
      KO: 2,
      SF: 3,
      FINAL: 4,
      CHAMPION: 5,
    };
    const recordContPerf = (cid: string, tier: 1 | 2 | 3, stage: ContinentalStageReached) => {
      const prev = contPerfByClub.get(cid);
      if (!prev || tier < prev.tier || (tier === prev.tier && stageOrder[stage] > stageOrder[prev.stage])) {
        contPerfByClub.set(cid, { tier, stage });
      }
    };
    for (const t of state.uefaTournaments) {
      if (t.id === 'UEFA_SUPER_CUP') continue;
      for (const cid of t.leaguePhaseClubIds) recordContPerf(cid, t.tier, 'GROUP');
      for (const m of t.matches) {
        if (!m.played) continue;
        if (m.stage === 'R16' || m.stage === 'QF') {
          recordContPerf(m.homeClubId, t.tier, 'KO');
          recordContPerf(m.awayClubId, t.tier, 'KO');
        } else if (m.stage === 'SF') {
          recordContPerf(m.homeClubId, t.tier, 'SF');
          recordContPerf(m.awayClubId, t.tier, 'SF');
        } else if (m.stage === 'FINAL') {
          recordContPerf(m.homeClubId, t.tier, 'FINAL');
          recordContPerf(m.awayClubId, t.tier, 'FINAL');
        }
      }
      if (t.championId) recordContPerf(t.championId, t.tier, 'CHAMPION');
    }
    for (const t of state.afcTournaments) {
      for (const grp of t.groups) {
        for (const cid of grp.clubIds) recordContPerf(cid, t.tier, 'GROUP');
      }
      for (const m of t.matches) {
        if (!m.played) continue;
        if (m.stage === 'R16' || m.stage === 'QF') {
          recordContPerf(m.homeClubId, t.tier, 'KO');
          recordContPerf(m.awayClubId, t.tier, 'KO');
        } else if (m.stage === 'SF') {
          recordContPerf(m.homeClubId, t.tier, 'SF');
          recordContPerf(m.awayClubId, t.tier, 'SF');
        } else if (m.stage === 'FINAL') {
          recordContPerf(m.homeClubId, t.tier, 'FINAL');
          recordContPerf(m.awayClubId, t.tier, 'FINAL');
        }
      }
      if (t.championId) recordContPerf(t.championId, t.tier, 'CHAMPION');
    }

    const clubReputationNews: ClubNewsItem[] = [];
    for (const c of clubs) {
      const prevLeagueId = leagueIdBeforeByClub.get(c.id) ?? c.leagueId;
      if (!simulatedThisSeason.has(prevLeagueId) && !contPerfByClub.has(c.id)) continue;
      const finishEntry = nextClubFinishHistory[c.id]?.find((e) => e.season === state.season);
      const cont = contPerfByClub.get(c.id);
      const repUpdate = computeEndOfSeasonClubReputationUpdate({
        club: c,
        leagueIdBefore: prevLeagueId,
        leagueRank: finishEntry?.rank,
        totalTeams: finishEntry?.totalTeams,
        promoted: promotedClubIdsAll.has(c.id),
        relegated: relegatedClubIdsAll.has(c.id),
        wonLeague: leagueChampionClubIdsAll.has(c.id),
        wonDomesticCup: cupWinnerClubIds.has(c.id),
        continentalTier: cont?.tier,
        continentalStageReached: cont?.stage,
      });
      if (repUpdate.delta !== 0) {
        c.reputation = repUpdate.newReputation;
        if (c.id === state.userClubId) {
          const isRise = repUpdate.delta > 0;
          clubReputationNews.push({
            id: `news-club-rep-${state.season}-${c.id}`,
            season: state.season,
            matchday: 1,
            category: 'CLUB',
            title: isRise
              ? `Reputasi Klub Naik! ${c.name} Kini Bereputasi ${repUpdate.newReputation} (+${repUpdate.delta})`
              : `Reputasi Klub Turun: ${c.name} Kini Bereputasi ${repUpdate.newReputation} (${repUpdate.delta})`,
            body: `Evaluasi akhir musim ${state.season}: ${repUpdate.reasons.join(', ')}. Reputasi klub memengaruhi daya tarik transfer, kualitas akademi/regen, serta nilai komersial klub.`,
            isBreaking: Math.abs(repUpdate.delta) >= 3,
            read: false,
            relatedClubId: c.id,
          });
        }
      }
    }

    // Enforce League Size Invariant across all countries AND always rebuild Liga 2 groups (even when baseDb is null!)
    repairLeagueParticipantCounts(
      clubs,
      leagues,
      state.baseDb,
      state.userClubId,
      state.expectedLeagueCounts
    );
    await yieldToMainThread();

    // Refresh nationality-authentic name pools before generating new regens / academy intake
    buildCountryNamePools(players);

    // Snapshot player season stats & OVR into playerHistory (compact: only players who played, user's squad, or elite >= 74)
    const clubNameMap = new Map(clubs.map((c) => [c.id, c.name]));
    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...state.playerHistory };
    for (const p of players) {
      if (p.clubId === EXTERNAL_CLUB_ID) continue;
      const isPriority = p.clubId === state.userClubId || p.overall >= 74;
      if (p.seasonStats.appearances > 0 || isPriority) {
        const entry: PlayerClubHistoryEntry = {
          season: state.season,
          clubName: p.clubId ? clubNameMap.get(p.clubId) ?? 'Klub' : 'Free Agent',
          overall: p.overall,
          appearances: p.seasonStats.appearances,
          goals: p.seasonStats.goals,
          assists: p.seasonStats.assists,
          avgRating: p.seasonStats.avgRating,
          marketValueEur: p.marketValue,
          wageEur: p.wage,
        };
        const cap = isPriority ? 10 : 5;
        nextPlayerHistory[p.id] = [entry, ...(nextPlayerHistory[p.id] ?? [])].slice(0, cap);
      }
    }

    // Record League Champions History for ALL simulated leagues (Indonesia + all active AFC countries)
    const l1ChampClub = clubs.find((c) => c.id === res.liga1Champion);
    const l2ChampClub = clubs.find((c) => c.id === res.liga2Champion);
    const nextLeagueChamps: LeagueChampionRecord[] = [
      ...champHistoryToAdd,
      ...(l1ChampClub
        ? [
            {
              season: state.season,
              leagueId: 'idn-liga-1',
              clubId: l1ChampClub.id,
              clubName: l1ChampClub.name,
            },
          ]
        : []),
      ...(l2ChampClub
        ? [
            {
              season: state.season,
              leagueId: 'idn-liga-2',
              clubId: l2ChampClub.id,
              clubName: l2ChampClub.name,
            },
          ]
        : []),
      ...state.leagueChampionsHistory,
    ];

    // Age players by 1 year, tick contracts, permanently retire veterans (never reused!), apply dynamic potential & growth
    const remainingPlayers: Player[] = [];
    const contractExpiredNews: ClubNewsItem[] = [];
    const nextSeasonLabelForExpiry = incrementSeasonLabel(state.season);
    let retiredCount = 0;
    for (const p of players) {
      p.age += 1;
      const isGk = p.position === 'GK';
      const retireAge = isGk ? p.age - 1 : p.age;
      // Unattached aging Free Agents also retire naturally so the global pool stays fresh & balanced with ~1,000 annual regens
      const isUnattached = p.clubId === null;
      const retireChance =
        retireAge >= 40
          ? 1.0
          : retireAge === 39
          ? 0.92
          : retireAge === 38
          ? 0.78
          : retireAge === 37
          ? 0.58
          : retireAge === 36
          ? 0.38
          : isUnattached && retireAge >= 35
          ? 0.65
          : isUnattached && retireAge === 34
          ? 0.38
          : 0;
      if (retireChance > 0 && Math.random() < retireChance) {
        retiredCount += 1;
        continue; // Permanently retired — never reused
      }
      // Return players loaned out for this season back to their parent club
      // Guard: only return if still at the loan destination club (never steal permanently transferred players!)
      if (p.loanInfo && p.loanInfo.endSeason === state.season) {
        if (p.loanInfo.toClubId === p.clubId) {
          const parentExists = clubs.some((c) => c.id === p.loanInfo!.fromClubId);
          if (parentExists) {
            p.clubId = p.loanInfo.fromClubId;
          }
        }
        p.loanInfo = undefined;
      }
      let aiRenewedContract = false;
      if (p.clubId && p.clubId !== EXTERNAL_CLUB_ID) {
        p.contractYears = Math.max(0, p.contractYears - 1);
        if (p.contractYears === 0) {
          // AI clubs auto-renew most players (new contract -> wage updated below); user's expired players become Free Agents
          if (p.clubId !== state.userClubId && p.overall >= 55) {
            p.contractYears = 2;
            aiRenewedContract = true;
          } else {
            if (p.clubId === state.userClubId) {
              contractExpiredNews.push({
                id: `news-exp-${p.id}-${nextSeasonLabelForExpiry}`,
                season: nextSeasonLabelForExpiry,
                matchday: 1,
                category: 'TRANSFER',
                title: `Kontrak Berakhir: ${p.name} Meninggalkan Klub`,
                body: `Kontrak ${p.name} (${p.position}, OVR ${p.overall}) telah habis di akhir musim ${state.season} dan tidak diperpanjang. Ia kini berstatus Free Agent.`,
                read: false,
                relatedPlayerId: p.id,
                relatedClubId: state.userClubId,
              });
            }
            p.clubId = null;
          }
        }
      }
      const prevApps = p.seasonStats.appearances;
      const prevAvgRtg = prevApps >= 5 ? p.seasonStats.avgRating : 0;
      const prevGA = p.seasonStats.goals + p.seasonStats.assists;
      p.stamina = 95;
      p.yellowCards = 0;
      p.redCards = 0;
      p.suspendedMatches = 0;
      p.injuryWeeks = 0;
      p.seasonStats = {
        appearances: 0,
        starts: 0,
        subAppearances: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        avgRating: 0,
      };

      const ownerClub = p.clubId ? clubMapAll.get(p.clubId) : undefined;
      const isClubInEliteContinental = ownerClub
        ? state.afcTournaments.some(
            (t) => t.id === 'ACLE' && t.groups.some((g) => g.clubIds.includes(ownerClub.id))
          ) ||
          state.uefaTournaments.some(
            (t) => t.id === 'UCL' && t.leaguePhaseClubIds.includes(ownerClub.id)
          )
        : false;

      applyEndOfSeasonDevelopment(p, prevApps, prevAvgRtg, prevGA, {
        leagueId: ownerClub?.leagueId,
        trainingLevel: ownerClub?.facilities.training ?? 5,
        clubReputation: ownerClub?.reputation ?? 60,
        isInEliteContinental: isClubInEliteContinental,
        isUserClub: Boolean(ownerClub && ownerClub.id === state.userClubId),
      });

      // Dynamic Market Value re-valuation based on new OVR, age curve, potential & last season's form
      p.marketValue = computeGlobalMarketValue(
        p.overall,
        p.age,
        p.position,
        p.potential,
        prevAvgRtg,
        prevGA
      );
      // Wages remain locked for the duration of an active contract; only recompute on new/renewed contract!
      if (aiRenewedContract || p.clubId === null) {
        p.wage = computeRealisticWeeklyWage(p.marketValue, p.overall);
      }
      remainingPlayers.push(p);
    }

    const targetClubId = switchToClubId ?? state.userClubId;
    const userClubNext = clubs.find((c) => c.id === targetClubId);
    const nextSeasonLabel = incrementSeasonLabel(state.season);

    // Advance Club Staff: +1 age, realistic retirement (64+), and OVR growth based on season success!
    const lastHistEntry = nextHistory[0];
    const staffSeasonRes = advanceClubStaffOneSeason(state.clubStaff, {
      wonTrophy: Boolean(lastHistEntry && lastHistEntry.trophies.length > 0),
      promoted: lastHistEntry?.outcome === 'PROMOSI',
      topHalf: Boolean(lastHistEntry && lastHistEntry.position <= 9),
    });
    const staffEvolutionNews: ClubNewsItem[] = staffSeasonRes.events.map((ev, idx) => ({
      id: `news-staff-evo-${nextSeasonLabel}-${idx}`,
      season: nextSeasonLabel,
      matchday: 1,
      category: 'CLUB',
      title: ev.title,
      body: ev.body,
      isBreaking: ev.type === 'RETIRED',
      read: false,
      relatedClubId: userClubNext?.id,
    }));

    const userNextCountryFifa = userClubNext
      ? getCountryByLeagueId(userClubNext.leagueId).fifaCode
      : undefined;

    // Persistent Youth Academy (max 20, +4/season, existing prospects age & develop, age >= 22 auto-promotes!)
    const academyPromoNews: ClubNewsItem[] = [];
    const academyPromoTransfers: TransferNewsItem[] = [];
    let nextSeasonProspects: YouthProspect[] = [];
    if (userClubNext) {
      if (switchToClubId) {
        nextSeasonProspects = generateYouthProspects(userClubNext, 4, 100);
      } else {
        const hoyBonus = getClubStaffEffects(state.clubStaff).youthGrowthBonus;
        const acadRes = advanceAcademyProspectsOneSeason(state.youthProspects, userClubNext, hoyBonus);
        nextSeasonProspects = acadRes.nextProspects;
        for (const grad of acadRes.autoPromoted) {
          const promotedPlayer = promoteProspectToPlayer(grad, userClubNext.id);
          remainingPlayers.push(promotedPlayer);
          academyPromoTransfers.push({
            id: `youth-auto-promo-${grad.id}-${nextSeasonLabel}`,
            season: nextSeasonLabel,
            matchday: 1,
            playerName: promotedPlayer.name,
            position: promotedPlayer.position,
            fromClubName: `Akademi ${userClubNext.shortCode}`,
            toClubName: userClubNext.name,
            feeEur: 0,
            type: 'PROMOTED_YOUTH',
          });
          academyPromoNews.push({
            id: `news-youth-auto-${grad.id}-${nextSeasonLabel}`,
            season: nextSeasonLabel,
            matchday: 1,
            category: 'CLUB',
            title: `Lulus Akademi: ${promotedPlayer.name} Otomatis Promosi (22 th)`,
            body: `${promotedPlayer.name} (${promotedPlayer.position}, OVR ${promotedPlayer.overall}, POT ${promotedPlayer.potential}) telah mencapai usia 22 tahun dan otomatis dipromosikan ke tim utama ${userClubNext.name}.`,
            read: false,
            relatedPlayerId: promotedPlayer.id,
            relatedClubId: userClubNext.id,
          });
        }
      }
    }

    syncAllAIBestLineups(clubs, remainingPlayers, targetClubId);
    const nextCountry = userClubNext
      ? getCountryByLeagueId(userClubNext.leagueId)
      : AFC_COUNTRIES[0];
    const nextCountryLeagueSet = new Set(getCountryLeagueIds(nextCountry));
    const nextCountryClubs = clubs.filter((c) => nextCountryLeagueSet.has(c.leagueId));
    const nextCupConfigs = getEffectiveDomesticCups(
      nextCountry.code,
      state.customDbPatch,
      state.domesticCupConfigs
    );
    const nextCup = generateDomesticCupsMatches(nextCountryClubs, nextCupConfigs, targetClubId);
    const nextRegForeign = userClubNext
      ? autoRegisterForeignPlayers(remainingPlayers, userClubNext.id, userClubNext.leagueId)
      : state.registeredForeignIds;

    let nextMgr = ensureManagerProfileDefaults(
      structuredClone(state.managerProfile),
      userClubBefore,
      userLeagueBefore,
      state.season
    );
    let nextDynamicRivalries = { ...state.dynamicRivalries };
    if (userLeagueBefore && userClubBefore) {
      const wonUserLeague =
        (userLeagueBefore.id === 'idn-liga-1' && res.liga1Champion === userClubBefore.id) ||
        (userLeagueBefore.id === 'idn-liga-2' && res.liga2Champion === userClubBefore.id) ||
        (userLeagueBefore.id !== 'idn-liga-1' &&
          userLeagueBefore.id !== 'idn-liga-2' &&
          nextHistory[0]?.position === 1);
      if (wonUserLeague) {
        nextMgr = addTrophyToManagerProfile(nextMgr, {
          season: state.season,
          clubId: userClubBefore.id,
          clubName: userClubBefore.name,
          competitionName: userLeagueBefore.name,
          type: 'LEAGUE',
        });
        nextMgr = awardManagerXp(nextMgr, userLeagueBefore.tier === 1 ? 600 : 400, 3);
      }

      // Dynamic Competitive Rivalry: tight title/top-3 race (<= 4 pts apart)
      const userLgClubs = state.clubs.filter((c) => c.leagueId === userLeagueBefore.id);
      const finalTbl = computeStandings(
        userLgClubs.map((c) => c.id),
        state.fixtures.filter((f) => f.leagueId === userLeagueBefore.id)
      );
      const userRowIdx = finalTbl.findIndex((r) => r.clubId === userClubBefore.id);
      if (userRowIdx >= 0 && userRowIdx <= 2) {
        const userPts = finalTbl[userRowIdx].points;
        for (let i = 0; i < Math.min(3, finalTbl.length); i++) {
          if (i === userRowIdx) continue;
          if (Math.abs(finalTbl[i].points - userPts) <= 4) {
            nextDynamicRivalries = recordCompetitiveRivalryClash(
              nextDynamicRivalries,
              userClubBefore.id,
              finalTbl[i].clubId,
              state.season,
              1
            );
          }
        }
      }

      // Evaluate End-of-Season Board Target
      if (state.boardState && !switchToClubId) {
        const finalRank = userRowIdx >= 0 ? userRowIdx + 1 : nextHistory[0]?.position ?? Math.ceil(userLgClubs.length / 2);
        const endEval = evaluateSeasonEndBoardOutcome(
          state.boardState,
          finalRank,
          userLgClubs.length,
          userLeagueBefore
        );
        nextMgr = awardManagerXp(nextMgr, endEval.xpBonus, endEval.repDelta);
      }
    }
    // Also ensure Domestic Cup & AFC/UEFA trophies are in trophyCabinet + record Cup Final rivalries
    const cupFinalCheck = state.cupMatches.find((m) => m.roundIndex === 5 && m.played);
    if (cupFinalCheck && userClubBefore) {
      if (cupFinalCheck.homeClubId === userClubBefore.id || cupFinalCheck.awayClubId === userClubBefore.id) {
        const finalOpp =
          cupFinalCheck.homeClubId === userClubBefore.id
            ? cupFinalCheck.awayClubId
            : cupFinalCheck.homeClubId;
        nextDynamicRivalries = recordCompetitiveRivalryClash(
          nextDynamicRivalries,
          userClubBefore.id,
          finalOpp,
          state.season,
          1
        );
      }
      if (cupFinalCheck.winnerId === state.userClubId) {
        const ct = getCountryByLeagueId(userClubBefore.leagueId);
        nextMgr = addTrophyToManagerProfile(nextMgr, {
          season: state.season,
          clubId: userClubBefore.id,
          clubName: userClubBefore.name,
          competitionName: cupFinalCheck.cupName ?? ct.domesticCupName,
          type: 'CUP',
        });
        nextMgr = awardManagerXp(nextMgr, 500, 2);
      }
    }
    for (const t of state.afcTournaments) {
      if (t.championId === state.userClubId && userClubBefore) {
        nextMgr = addTrophyToManagerProfile(nextMgr, {
          season: state.season,
          clubId: userClubBefore.id,
          clubName: userClubBefore.name,
          competitionName: t.shortName,
          type: 'CONTINENTAL',
        });
        nextMgr = awardManagerXp(nextMgr, 800, 4);
      }
    }
    for (const t of state.uefaTournaments) {
      if (t.championId === state.userClubId && userClubBefore) {
        nextMgr = addTrophyToManagerProfile(nextMgr, {
          season: state.season,
          clubId: userClubBefore.id,
          clubName: userClubBefore.name,
          competitionName: t.shortName,
          type: 'CONTINENTAL',
        });
        nextMgr = awardManagerXp(nextMgr, 850, 4);
      }
    }
    if (switchToClubId && userClubNext) {
      const nextLg = leagues.find((l) => l.id === userClubNext.leagueId);
      nextMgr = recordManagerStintChange(
        nextMgr,
        userClubNext,
        nextLg?.name ?? '',
        nextSeasonLabel,
        'HIRED_AWAY'
      );
    }
    const nextSeasonBoardState = userClubNext
      ? createInitialBoardState(
          userClubNext,
          leagues.find((l) => l.id === userClubNext.leagueId),
          clubs.filter((c) => c.leagueId === userClubNext.leagueId),
          nextSeasonLabel,
          { graceMatches: 6, decided: false }
        )
      : null;

    // Execute any Pending Pre-Agreement Transfers scheduled for start of nextSeasonLabel!
    const remainingPendingNextSeason: PendingTransfer[] = [];
    const nextSeasonArrivalNews: ClubNewsItem[] = [];
    const nextSeasonSignedMap: Record<string, { season: string; matchday: number }> = {};
    for (const pt of state.pendingTransfers) {
      if (pt.effectiveSeason === nextSeasonLabel && pt.effectiveMatchday <= 1) {
        const pl = remainingPlayers.find((p) => p.id === pt.playerId);
        if (pl) {
          pl.clubId = pt.toClubId;
          pl.loanInfo = undefined;
          pl.wage = pt.wageEur;
          pl.contractYears = pt.contractYears;
          pl.morale = Math.min(100, pl.morale + 8);
          nextSeasonSignedMap[pl.id] = { season: nextSeasonLabel, matchday: 1 };
          nextSeasonArrivalNews.push({
            id: `news-pt-ns-${pt.id}`,
            season: nextSeasonLabel,
            matchday: 1,
            category: 'TRANSFER',
            title: `RESMI TIBA: ${pt.playerName} Bergabung ke ${pt.toClubName}`,
            body: `Selamat datang di musim ${nextSeasonLabel}! ${pt.playerName} (${pt.position}) resmi bergabung dari ${pt.fromClubName}.`,
            isBreaking: true,
            read: false,
            relatedPlayerId: pt.playerId,
            relatedClubId: pt.toClubId,
          });
        }
      } else {
        remainingPendingNextSeason.push(pt);
      }
    }

    // Official End-of-Season Domestic League Merit Payment (Uang Peringkat Akhir) for EVERY club in every league!
    const afcRankRowsEnd = computeAfcCoefficientRankings(
      state.afcCoefficients,
      state.afcTournaments,
      clubs
    );
    const afcRankByCountry = new Map(afcRankRowsEnd.map((r) => [r.countryCode, r.overallRank]));
    for (const lg of leagues) {
      const lgFixtures = state.fixtures.filter((f) => f.leagueId === lg.id);
      if (lgFixtures.length === 0) continue;
      const lgCountry = getCountryByLeagueId(lg.id);
      const lgAfcRank = afcRankByCountry.get(lgCountry.code) ?? 8;
      const lgClubs = clubs.filter((c) => c.leagueId === lg.id);
      const lgTable = computeStandings(
        lgClubs.map((c) => c.id),
        lgFixtures
      );
      lgTable.forEach((row, idx) => {
        const c = clubs.find((x) => x.id === row.clubId);
        if (!c) return;
        const meritEur = computeDomesticMeritPaymentEur(
          idx + 1,
          lgTable.length,
          lg.tier === 1,
          lgAfcRank
        );
        c.budget += meritEur;
        if (c.id === state.userClubId) {
          seasonLedgerEntries.push({
            id: `fin-merit-${state.season}-${c.id}`,
            season: state.season,
            matchday: state.currentMatchday,
            category: 'PRIZE',
            label: `Hadiah Peringkat #${idx + 1} ${lg.name} (Merit Payment)`,
            amountEur: meritEur,
          });
        }
      });
    }

    // Recalculate official End-of-Season Club Power Rankings (with rankDelta vs previous season!)
    await yieldToMainThread();
    const nextClubRankings = computeClubPowerRankings({
      clubs,
      players: remainingPlayers,
      leagues,
      fixtures: state.fixtures,
      afcTournaments: state.afcTournaments,
      afcChampionsHistory: state.afcChampionsHistory,
      leagueChampionsHistory: nextLeagueChamps,
      afcCoefficients: state.afcCoefficients,
      prevRankings: state.clubRankings,
    });

    const nextConf = getCountryConfederation(nextCountry);
    const nextAfcChampionsHistorySeason = [...state.afcChampionsHistory];
    const nextUefaChampionsHistorySeason = [...state.uefaChampionsHistory];

    // Lightweight instant season-end champion resolution for the non-active confederation
    const pickWeightedClub = (pool: Club[]): Club | undefined => {
      if (pool.length === 0) return undefined;
      const weights = pool.map((c) => Math.max(1, (c.reputation - 55) ** 2));
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
      }
      return pool[0];
    };

    if (state.afcTournaments.length === 0) {
      const afcTopClubs = clubs
        .filter((c) => getCountryConfederation(getCountryByLeagueId(c.leagueId)) === 'AFC' && c.leagueId.endsWith('-liga-1'))
        .sort((a, b) => b.reputation - a.reputation);
      const acleChamp = pickWeightedClub(afcTopClubs.slice(0, 12));
      const acl2Champ = pickWeightedClub(afcTopClubs.slice(8, 28));
      const acglChamp = pickWeightedClub(afcTopClubs.slice(24, 50));
      if (acleChamp) {
        nextAfcChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'ACLE',
          clubId: acleChamp.id,
          clubName: acleChamp.name,
        });
      }
      if (acl2Champ) {
        nextAfcChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'ACL2',
          clubId: acl2Champ.id,
          clubName: acl2Champ.name,
        });
      }
      if (acglChamp) {
        nextAfcChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'ACGL',
          clubId: acglChamp.id,
          clubName: acglChamp.name,
        });
      }
    }

    if (state.uefaTournaments.length === 0) {
      const uefaTopClubs = clubs
        .filter((c) => getCountryConfederation(getCountryByLeagueId(c.leagueId)) === 'UEFA' && c.leagueId.endsWith('-liga-1'))
        .sort((a, b) => b.reputation - a.reputation);
      const uclChamp = pickWeightedClub(uefaTopClubs.slice(0, 16));
      const uelChamp = pickWeightedClub(uefaTopClubs.slice(12, 36));
      const ueclChamp = pickWeightedClub(uefaTopClubs.slice(28, 60));
      if (uclChamp) {
        nextUefaChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'UCL',
          clubId: uclChamp.id,
          clubName: uclChamp.name,
        });
      }
      if (uelChamp) {
        nextUefaChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'UEL',
          clubId: uelChamp.id,
          clubName: uelChamp.name,
        });
      }
      if (ueclChamp) {
        nextUefaChampionsHistorySeason.unshift({
          season: state.season,
          competitionId: 'UECL',
          clubId: ueclChamp.id,
          clubName: ueclChamp.name,
        });
      }
    }

    const nextAfcCoeff = rollAfcCoefficientHistory(
      state.afcCoefficients,
      state.afcTournaments,
      clubs
    );
    const nextDynamicSlots = buildDynamicSlotsByLeague(
      computeAfcCoefficientRankings(nextAfcCoeff, [], clubs)
    );
    const nextAfc =
      nextConf === 'AFC'
        ? generateAfcTournaments(
            nextSeasonLabel,
            clubs,
            afcLeagueRankings,
            nextDynamicSlots,
            state.continentalConfigs
          )
        : [];
    // Roll UEFA 5-year coefficient history forward (with real match results when UEFA is active)
    const nextUefaCoeff = (() => {
      if (state.uefaTournaments.length > 0) {
        const computed = computeCurrentSeasonUefaPoints(state.uefaTournaments, clubs);
        const ptsMap: Record<string, number> = {};
        for (const [code, entry] of Object.entries(computed)) {
          ptsMap[code] = entry.averagePoints;
        }
        return rollUefaCoefficientHistory(state.uefaCoefficients, ptsMap);
      }
      // Lightweight fallback when playing in AFC: slight organic variation around last season's points
      const simPts: Record<string, number> = {};
      for (const [code, lastPts] of Object.entries(state.uefaCoefficients.lastSeasonPoints)) {
        const factor = 0.85 + Math.random() * 0.3;
        simPts[code] = Math.round(lastPts * factor * 100) / 100;
      }
      return rollUefaCoefficientHistory(state.uefaCoefficients, simPts);
    })();

    const nextUefa =
      nextConf === 'UEFA'
        ? (() => {
            const prevUclWinner = state.uefaTournaments.find((t) => t.id === 'UCL')?.championId;
            const prevUelWinner = state.uefaTournaments.find((t) => t.id === 'UEL')?.championId;
            const bundle = generateUefaTournaments(
              nextSeasonLabel,
              clubs,
              nextUefaCoeff,
              { uclWinnerId: prevUclWinner, uelWinnerId: prevUelWinner },
              Math.random,
              uefaLeagueRankings,
              false
            );
            return [bundle.ucl, bundle.uel, bundle.uecl, bundle.superCup];
          })()
        : [];

    // Lightweight simulation: only generate fixtures for user's country + leagues with clubs in active confederation
    const nextSimLeagueIds = getSimulatedLeagueIds(
      leagues,
      clubs,
      targetClubId,
      nextAfc,
      nextUefa
    );
    const fixtures: Fixture[] = [];
    for (const league of leagues) {
      if (!nextSimLeagueIds.has(league.id)) continue;
      const leagueClubIds = clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
      fixtures.push(...generateLeagueRegularFixtures(league, leagueClubIds));
    }

    // Replenish AI squads to >= MIN_SQUAD_SIZE (23) & maintain U23 youth population proportional to retirements
    await yieldToMainThread();
    maintainAnnualYouthPopulation(
      clubs,
      remainingPlayers,
      nextSeasonLabel,
      targetClubId,
      retiredCount,
      nextSimLeagueIds
    );

    // Evolve AI club natural formations between seasons so opponents don't stay locked to one formation forever
    const nextSeasonSalt = parseInt(nextSeasonLabel.slice(0, 4), 10) || 2026;
    const nextSquadsByClub = new Map<string, Player[]>();
    for (const p of remainingPlayers) {
      if (!p.clubId) continue;
      let arr = nextSquadsByClub.get(p.clubId);
      if (!arr) {
        arr = [];
        nextSquadsByClub.set(p.clubId, arr);
      }
      arr.push(p);
    }
    for (const c of clubs) {
      if (c.id === targetClubId) continue;
      const newNatural = pickClubNaturalFormation(c, nextSeasonSalt);
      const sq = nextSquadsByClub.get(c.id) ?? [];
      if (sq.length > 0) {
        const { lineup, bench } = buildPureBestLineupForClub(newNatural, sq, c.leagueId);
        c.tactics = {
          ...c.tactics,
          formation: newNatural,
          lineup,
          bench,
        };
      }
    }

    // Pay official 2024/25+ AFC Participation Fees ($800K ACLE, $300K ACL2, $100K ACGL) to all qualified clubs!
    for (const tourn of nextAfc) {
      const partFee = tourn.prizeParticipationEur ?? 0;
      if (partFee <= 0) continue;
      const participantSet = new Set<string>();
      for (const grp of tourn.groups) {
        for (const cid of grp.clubIds) participantSet.add(cid);
      }
      for (const cid of participantSet) {
        const c = clubs.find((x) => x.id === cid);
        if (!c) continue;
        c.budget += partFee;
        if (c.id === targetClubId) {
          seasonLedgerEntries.push({
            id: `fin-afc-part-${tourn.id}-${nextSeasonLabel}`,
            season: nextSeasonLabel,
            matchday: 1,
            category: 'PRIZE',
            label: `Uang Partisipasi ${tourn.name} (${tourn.shortName})`,
            amountEur: partFee,
          });
        }
      }
    }

    // Apply End-of-Season Corporate Tax & Owner Dividend on large excess cash reserves (User + AI parity!)
    for (const c of clubs) {
      const taxAndDiv = computeEndOfSeasonTaxAndDividend(c);
      if (taxAndDiv > 0) {
        c.budget -= taxAndDiv;
        if (c.id === state.userClubId) {
          seasonLedgerEntries.push({
            id: `fin-tax-div-${state.season}-${c.id}`,
            season: state.season,
            matchday: state.currentMatchday,
            category: 'TAX',
            label: `Pajak Klub & Dividen Akhir Musim ${state.season}`,
            amountEur: -taxAndDiv,
          });
        }
      }
    }

    // Prune retired players from playerHistory & old seasons from clubSpendBySeason so RAM & IndexedDB stay fast across 50+ seasons!
    const remainingPlayerIdSet = new Set(remainingPlayers.map((p) => p.id));
    const priorityHistoryIds = new Set(
      remainingPlayers
        .filter((p) => p.clubId === targetClubId || p.overall >= 74)
        .map((p) => p.id)
    );
    const prunedPlayerHistory = prunePlayerHistoryForActive(
      nextPlayerHistory,
      remainingPlayerIdSet,
      priorityHistoryIds
    );
    const prunedClubSpend = pruneClubSpendBySeason(state.clubSpendBySeason, 6);
    const prunedScoutReports = pruneScoutReportsForActive(
      state.scoutReports,
      remainingPlayerIdSet,
      nextSeasonLabel
    );

    set({
      season: nextSeasonLabel,
      currentMatchday: 1,
      userClubId: targetClubId,
      leagues,
      clubs,
      players: remainingPlayers,
      fixtures,
      lastSeasonResolution: null,
      youthProspects: nextSeasonProspects,
      clubStaff: staffSeasonRes.nextStaff,
      availableStaff: generateAvailableStaffPool(nextSeasonLabel, userNextCountryFifa),
      youthLeague: (() => {
        const ul = leagues.find((l) => l.id === userClubNext?.leagueId);
        return ul
          ? generateYouthLeagueForUserLeague(
              ul,
              clubs.filter((c) => c.leagueId === ul.id),
              nextSeasonLabel
            )
          : null;
      })(),
      sponsorContracts: switchToClubId ? {} : state.sponsorContracts,
      registeredForeignIds: nextRegForeign,
      pendingTransfers: remainingPendingNextSeason,
      recentlySignedPlayers: nextSeasonSignedMap,
      clubSpendBySeason: prunedClubSpend,
      transferNews: [...academyPromoTransfers, ...state.transferNews].slice(0, 350),
      newsItems: [...clubReputationNews, ...contractExpiredNews, ...academyPromoNews, ...nextSeasonArrivalNews, ...state.newsItems].slice(0, 80),
      seasonHistory: nextHistory,
      clubFinishHistory: pruneClubFinishHistory(nextClubFinishHistory, targetClubId),
      clubTransferArchive: appendTransfersToArchive(
        state.clubTransferArchive,
        academyPromoTransfers,
        new Map(clubs.map((c) => [c.name, c.id]))
      ),
      leagueChampionsHistory: nextLeagueChamps,
      playerHistory: prunedPlayerHistory,
      scoutReports: prunedScoutReports,
      scoutHistory: state.scoutHistory
        .filter((m) => isScoutSeasonStillValid(m.season, nextSeasonLabel))
        .slice(0, 50),
      managerProfile: nextMgr,
      jobOffers: [],
      jobVacancies: [],
      appliedJobClubIds: [],
      boardState: nextSeasonBoardState,
      dynamicRivalries: nextDynamicRivalries,
      cupMatches: nextCup,
      afcTournaments: nextAfc,
      afcChampionsHistory: nextAfcChampionsHistorySeason,
      afcCoefficients: nextAfcCoeff,
      uefaTournaments: nextUefa,
      uefaChampionsHistory: nextUefaChampionsHistorySeason,
      uefaCoefficients: nextUefaCoeff,
      activeConfederation: nextConf,
      clubRankings: nextClubRankings,
      friendlyMatches: (() => {
        const nextUserClub = clubs.find((c) => c.id === targetClubId);
        return nextUserClub ? generatePreSeasonFriendlies(nextUserClub, clubs, nextSeasonLabel) : [];
      })(),
      consecutiveDeficitSeasons: switchToClubId ? 0 : nextDeficitSeasons,
      gameOverReason: switchToClubId ? null : nextGameOver,
      financeLedger: [...seasonLedgerEntries, ...state.financeLedger].slice(0, 120),
      activeTab: 'dashboard',
    });

    await get().persistCurrentCareer();
    navigateTo('/dashboard');
  },
});

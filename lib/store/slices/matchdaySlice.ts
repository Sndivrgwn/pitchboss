import type { StateCreator } from 'zustand';

import {
  progressAfcTournamentKnockout,
} from '@/lib/competition/afcContinentalEngine';

import {
  progressUefaBundleStages,
} from '@/lib/competition/uefaContinentalEngine';

import {
  computeStandings,
  generateLiga2PlayoffFixtures,
  resolveIndonesiaSeason,
  type CountrySeasonResolution,
  type SeasonResolution,
} from '@/lib/competition/competitionEngine';
import {
  generateNextInteractivePlayoffFixtures,
  resolveCountryMultiTierSeason,
} from '@/lib/competition/europeanPlayoffEngine';
import {
  getCountryByLeagueId,
  getCountryConfederation,
} from '@/lib/constants/countries';

import { simulateFixturesOffThread } from '@/lib/workers/runMatchdayWorker';

import {
  INSTANT_BANKRUPTCY_THRESHOLD_EUR,
} from '@/lib/db/customDbPatch';
import {
  ALL_SPONSOR_SLOTS,
  analyzeSquadNeeds,
  applyConstructionCompleteFanBoost,
  applyPostMatchFanUpdate,
  applyWeeklyTraining,
  awardManagerXp,
  CAMPUS_BUILDING_META,
  computeDynamicWageBudget,
  computeEquivalentCampusLevel,
  computeEquivalentStadiumLevel,
  computeManagerModifiers,
  computeMatchPlayerBonusEur,
  computeNextStadiumCapacity,
  computeSellerAskingPriceEur,
  computeTotalSectorCapacity,
  detectMatchDerby,
  ensureBoardState,
  ensureClubCampusBuildings,
  ensureManagerProfileDefaults,
  ensureStadiumSectors,
  estimateMatchAttendance,
  evaluateScoutReportForPlayer,
  evaluateWeeklyBoardConfidence,
  generateIncomingOffersForUserClub,
  generateJobMarketVacancies,
  generateManagerJobOffers,
  generateNextCupRoundForCup,
  generateSponsorOffersForSlot,
  getAiWeeklySponsorIncome,
  getClubStaffEffects,
  getDerbyMatchModifiers,
  getForeignPlayerLimit,
  getIdealTicketPrice,
  getScoutExpirySeason,
  getWeeklyBroadcastIncome,
  getWeeklyClubOperationsCost,
  getWeeklyFacilityUpkeep,
  getWeeklyMerchandiseIncome,
  isForeignPlayer,
  isSponsorSlotUnlocked,
  isTransferWindowOpen,
  recordMidSeasonClubStint,
  resolveScoutSearchMission,
  runAIClubManagement,
  simulateYouthLeagueMatchday,
  type BankLoan,
  type ClubNewsItem,
  type FinanceLedgerEntry,
  type IncomingTransferOffer,
  type PendingTransfer,
  type PlayerClubHistoryEntry,
  type Scout,
  type ScoutAssignment,
  type SponsorContract,
  type TransferNewsItem,
} from '@/lib/engine/managementEngine';
import {
  computeFirstLegAggregate,
  computeMatchRewards,
  simulateMatchInstant,
  simulateMatchWeightedFast,
  type PlayerMatchDelta,
} from '@/lib/engine/matchEngine';
import {
  type Club,
  type Fixture,
  type Player,
} from '@/lib/types/game';

import type { GameState } from '../types';
import {
  getCachedAfcCoefficientRankings,
  syncAllAIBestLineups,
  schedulePersist,
  clonePlayerFast,
  cloneClubFast,
  cloneFixtureFast,
  cloneClubSpendShallow,
  appendTransfersToArchive,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'completeFriendlyMatch' | 'skipAllFriendlies' | 'advanceMatchday'>;

export const createMatchdaySlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  completeFriendlyMatch: async (friendlyId, userResult) => {
    const s = get();
    const fm = s.friendlyMatches.find((m) => m.id === friendlyId);
    if (!fm || fm.played || !s.userClubId) return;

    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const friendlyMatches = s.friendlyMatches.map((m) => ({ ...m }));
    const targetFm = friendlyMatches.find((m) => m.id === friendlyId)!;
    const hClub = clubs.find((c) => c.id === targetFm.homeClubId);
    const aClub = clubs.find((c) => c.id === targetFm.awayClubId);
    if (!hClub || !aClub) return;

    const hSquad = players.filter((p) => p.clubId === hClub.id);
    const aSquad = players.filter((p) => p.clubId === aClub.id);
    const res =
      userResult ??
      simulateMatchInstant(hClub, aClub, hSquad, aSquad, {
        unlimitedForeign: true,
        userClubId: s.userClubId,
      });

    targetFm.played = true;
    targetFm.homeGoals = res.homeGoals;
    targetFm.awayGoals = res.awayGoals;

    const isUserHome = targetFm.homeClubId === s.userClubId;
    const userClub = isUserHome ? hClub : aClub;
    const userSquad = isUserHome ? hSquad : aSquad;
    const trophyCount = s.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
    const friendlyPrice = Math.max(3.0, Number((s.ticketPrices.league * 0.55).toFixed(2)));
    const att = estimateMatchAttendance(hClub, friendlyPrice, [], trophyCount, 'FRIENDLY');
    targetFm.attendance = att.expectedFans;

    const newLedgerEntries: FinanceLedgerEntry[] = [];
    if (isUserHome) {
      targetFm.ticketIncomeEur = att.ticketRevenueEur;
      userClub.budget += att.ticketRevenueEur;
      newLedgerEntries.push({
        id: `fin-friendly-${friendlyId}`,
        season: s.season,
        matchday: 0,
        category: 'TICKET',
        label: `Tiket Uji Coba ${targetFm.roundName} (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
        amountEur: att.ticketRevenueEur,
      });
    }

    // Pre-season friendlies boost squad form & match sharpness without causing league suspensions
    const gf = isUserHome ? res.homeGoals : res.awayGoals;
    const ga = isUserHome ? res.awayGoals : res.homeGoals;
    const moraleDelta = gf > ga ? 3 : gf === ga ? 1 : -1;
    for (const p of userSquad) {
      p.form = Math.max(50, Math.min(95, p.form + (gf >= ga ? 3 : 1)));
      p.morale = Math.max(40, Math.min(100, p.morale + moraleDelta));
      p.stamina = Math.min(100, Math.max(82, p.stamina));
    }

    // Active Pre-Season Transfer Market: AI clubs make transfers & send incoming offers during friendlies!
    const nextRecentlySigned = { ...s.recentlySignedPlayers };
    const nextClubSpend = structuredClone(s.clubSpendBySeason);
    const nextPlayerHistoryPre: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    const lockedPendingIdsPre = new Set(s.pendingTransfers.map((pt) => pt.playerId));
    const activeLeagueIds = new Set(s.fixtures.map((f) => f.leagueId));
    const aiPreSeasonNews = runAIClubManagement(
      clubs,
      players,
      s.userClubId,
      s.season,
      0, // matchday 0 = Pra-Musim (window is open!)
      nextRecentlySigned,
      activeLeagueIds,
      nextClubSpend,
      nextPlayerHistoryPre,
      lockedPendingIdsPre
    );
    const { offers: newPreOffers, news: preOfferNews } = generateIncomingOffersForUserClub(
      userClub,
      userSquad,
      clubs,
      s.leagues,
      s.incomingOffers,
      s.season,
      0,
      s.transferListedIds
    );
    const aiTransferNewsItems: ClubNewsItem[] = aiPreSeasonNews
      .filter((tr) => tr.feeEur >= 450_000)
      .slice(0, 2)
      .map((tr) => ({
        id: `news-ai-pre-${tr.id}`,
        season: s.season,
        matchday: 0,
        category: 'TRANSFER',
        title: `Transfer Pra-Musim: ${tr.toClubName} Rekrut ${tr.playerName}`,
        body: `${tr.toClubName} resmi mendatangkan ${tr.playerName} (${tr.position}) dari ${tr.fromClubName} di bursa pra-musim.`,
        isBreaking: tr.feeEur >= 2_500_000,
        read: false,
      }));

    set({
      clubs,
      players,
      friendlyMatches,
      playerHistory: nextPlayerHistoryPre,
      recentlySignedPlayers: nextRecentlySigned,
      clubSpendBySeason: nextClubSpend,
      transferNews: [...aiPreSeasonNews, ...s.transferNews].slice(0, 200),
      incomingOffers: [...newPreOffers, ...s.incomingOffers].slice(0, 30),
      newsItems: [...preOfferNews, ...aiTransferNewsItems, ...s.newsItems].slice(0, 80),
      financeLedger: [...newLedgerEntries, ...s.financeLedger].slice(0, 120),
    });
    // Non-blocking background persistence so match completion responds immediately
    schedulePersist(() => get().persistCurrentCareer(), 300);
  },

  skipAllFriendlies: () => {
    const s = get();
    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const friendlyMatches = s.friendlyMatches.map((m) => {
      if (m.played) return m;
      const hClub = clubs.find((c) => c.id === m.homeClubId);
      const aClub = clubs.find((c) => c.id === m.awayClubId);
      if (!hClub || !aClub) return { ...m, played: true, homeGoals: 1, awayGoals: 1 };
      const res = simulateMatchInstant(
        hClub,
        aClub,
        players.filter((p) => p.clubId === hClub.id),
        players.filter((p) => p.clubId === aClub.id),
        { unlimitedForeign: true, userClubId: s.userClubId }
      );
      return {
        ...m,
        played: true,
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
      };
    });

    // Run 1 round of pre-season AI transfer market activity when skipping friendlies
    const nextRecentlySigned = { ...s.recentlySignedPlayers };
    const nextClubSpend = structuredClone(s.clubSpendBySeason);
    const nextPlayerHistorySkip: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    const lockedPendingIdsSkip = new Set(s.pendingTransfers.map((pt) => pt.playerId));
    const activeLeagueIds = new Set(s.fixtures.map((f) => f.leagueId));
    const aiPreSeasonNews = s.userClubId
      ? runAIClubManagement(
          clubs,
          players,
          s.userClubId,
          s.season,
          0,
          nextRecentlySigned,
          activeLeagueIds,
          nextClubSpend,
          nextPlayerHistorySkip,
          lockedPendingIdsSkip
        )
      : [];

    set({
      clubs,
      players,
      friendlyMatches,
      playerHistory: nextPlayerHistorySkip,
      recentlySignedPlayers: nextRecentlySigned,
      clubSpendBySeason: nextClubSpend,
      transferNews: [...aiPreSeasonNews, ...s.transferNews].slice(0, 200),
    });
    schedulePersist(() => get().persistCurrentCareer(), 300);
  },

  advanceMatchday: async (userFixtureId, userResult) => {
    const state = get();
    const md = state.currentMatchday;

    // Identify active leagues & user's domestic leagues (Tier 1 & Tier 2) up front
    const activeLeagueIds = new Set<string>();
    const dueFixtureIndices: number[] = [];
    for (let i = 0; i < state.fixtures.length; i++) {
      const f = state.fixtures[i];
      activeLeagueIds.add(f.leagueId);
      if (f.matchday === md && !f.played) {
        dueFixtureIndices.push(i);
      }
    }

    const rawUserClub = state.userClubId
      ? state.clubs.find((c) => c.id === state.userClubId)
      : undefined;
    const userCountryLeagueIds = new Set<string>();
    if (rawUserClub) {
      const uct = getCountryByLeagueId(rawUserClub.leagueId);
      userCountryLeagueIds.add(uct.tier1LeagueId);
      if (uct.hasTier2) userCountryLeagueIds.add(uct.tier2LeagueId);
      userCountryLeagueIds.add(rawUserClub.leagueId);
    }

    const userClubForWindow = state.userClubId
      ? state.clubs.find((c) => c.id === state.userClubId)
      : undefined;
    const userTotalMds = userClubForWindow
      ? state.fixtures
          .filter(
            (f) =>
              f.leagueId === userClubForWindow.leagueId &&
              (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    // Run full AI Club Management during open transfer windows, and lightweight every 4 matchdays when closed
    const windowOpen = isTransferWindowOpen(md, state.season, userTotalMds, userClubForWindow?.leagueId);
    const shouldRunAiMgmt = Boolean(state.userClubId) && (windowOpen || md % 4 === 0);

    // Collect extra club/player IDs touched by due cup, AFC, or imminent pending transfers
    const extraMutableClubIds = new Set<string>();
    if (state.userClubId) extraMutableClubIds.add(state.userClubId);
    const extraMutablePlayerIds = new Set<string>();
    for (const cm of state.cupMatches) {
      if (!cm.played && cm.matchdayTrigger === md) {
        extraMutableClubIds.add(cm.homeClubId);
        extraMutableClubIds.add(cm.awayClubId);
      }
    }
    for (const t of state.afcTournaments) {
      for (const am of t.matches) {
        if (!am.played && am.matchdayTrigger === md) {
          extraMutableClubIds.add(am.homeClubId);
          extraMutableClubIds.add(am.awayClubId);
        }
      }
    }
    for (const pt of state.pendingTransfers) {
      if (pt.effectiveSeason === state.season && pt.effectiveMatchday <= md + 1) {
        extraMutableClubIds.add(pt.fromClubId);
        extraMutableClubIds.add(pt.toClubId);
        extraMutablePlayerIds.add(pt.playerId);
      }
    }
    if (userResult) {
      for (const pid of Object.keys(userResult.playerDeltas)) {
        extraMutablePlayerIds.add(pid);
      }
    }

    // Selective cloning: only clone clubs in active leagues (or cup/AFC/pending transfers)
    const clubsById = new Map<string, Club>();
    const activeClubIds = new Set<string>();
    const userCountryClubIds = new Set<string>();
    for (let i = 0; i < state.clubs.length; i++) {
      const orig = state.clubs[i];
      const isActive = activeLeagueIds.has(orig.leagueId);
      const isUserCountry = userCountryLeagueIds.has(orig.leagueId);
      if (isActive) activeClubIds.add(orig.id);
      if (isUserCountry) userCountryClubIds.add(orig.id);
      const shouldClone =
        windowOpen || isActive || isUserCountry || extraMutableClubIds.has(orig.id);
      const c = shouldClone ? cloneClubFast(orig) : orig;
      clubsById.set(c.id, c);
    }

    // Selective player cloning:
    // - On AI management weeks (open window or md % 4 === 0): clone active-league players + free agents
    // - On normal weeks (~20+ of 34): ONLY clone user's domestic country players (~900 instead of 15,294!)
    const playersById = new Map<string, Player>();
    const mutablePlayers: Player[] = [];
    const squadsByClubId = new Map<string, Player[]>();
    for (let i = 0; i < state.players.length; i++) {
      const orig = state.players[i];
      const cid = orig.clubId;
      const isUserCountryPlayer = Boolean(cid && userCountryClubIds.has(cid));
      const isActivePlayer = Boolean(cid && activeClubIds.has(cid));
      const shouldClone =
        windowOpen ||
        isUserCountryPlayer ||
        extraMutablePlayerIds.has(orig.id) ||
        (shouldRunAiMgmt && (isActivePlayer || cid === null));
      const p = shouldClone ? clonePlayerFast(orig) : orig;
      playersById.set(p.id, p);
      if (shouldClone) mutablePlayers.push(p);
      if (p.clubId) {
        let list = squadsByClubId.get(p.clubId);
        if (!list) {
          list = [];
          squadsByClubId.set(p.clubId, list);
        }
        list.push(p);
      }
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    // Shallow-copy fixtures array and ONLY clone the ~150-200 due fixtures for this matchday (skip cloning 6,000+ others!)
    const fixtures = state.fixtures.slice();
    const dueFixtures: Fixture[] = [];
    for (let i = 0; i < dueFixtureIndices.length; i++) {
      const idx = dueFixtureIndices[i];
      const cloned = cloneFixtureFast(fixtures[idx]);
      fixtures[idx] = cloned;
      dueFixtures.push(cloned);
    }

    const allDeltas: Record<string, PlayerMatchDelta> = {};

    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const trophyCount = state.seasonHistory.reduce((s, h) => s + h.trophies.length, 0);

    // Compute user recent form before this matchday for dynamic attendance
    const userClubObjForForm = state.userClubId ? clubsById.get(state.userClubId) : undefined;
    const userRecentForm = (() => {
      if (!userClubObjForForm) return [] as ('W' | 'D' | 'L')[];
      const played = fixtures
        .filter(
          (fx) =>
            fx.played &&
            (fx.homeClubId === userClubObjForForm.id || fx.awayClubId === userClubObjForForm.id)
        )
        .slice(-5);
      return played.map((fx) => {
        const isH = fx.homeClubId === userClubObjForForm.id;
        const gf = isH ? fx.homeGoals ?? 0 : fx.awayGoals ?? 0;
        const ga = isH ? fx.awayGoals ?? 0 : fx.homeGoals ?? 0;
        return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      });
    })();

    // Offload ALL AI fixtures across active AFC countries to our Web Worker!
    // User's domestic country leagues get full playerDeltas; foreign leagues run ultra-fast score-only mode.
    const aiFixturesToSim = dueFixtures.filter(
      (f) => !(f.id === userFixtureId && userResult)
    );
    const firstLegAggregateByFixtureId: Record<string, { home: number; away: number }> = {};
    for (const f of aiFixturesToSim) {
      if (f.leg === 2) {
        const leg1 = fixtures.find(
          (x) =>
            x.played &&
            x.leg === 1 &&
            x.leagueId === f.leagueId &&
            (f.tieId
              ? x.tieId === f.tieId
              : x.stage === f.stage &&
                ((x.homeClubId === f.awayClubId && x.awayClubId === f.homeClubId) ||
                  (x.homeClubId === f.homeClubId && x.awayClubId === f.awayClubId)))
        );
        const agg = computeFirstLegAggregate(leg1, f.homeClubId, f.awayClubId);
        if (agg) firstLegAggregateByFixtureId[f.id] = agg;
      }
    }
    const workerOutcomes = await simulateFixturesOffThread(
      aiFixturesToSim,
      clubsById,
      squadsByClubId,
      userCountryLeagueIds,
      firstLegAggregateByFixtureId
    );
    const outcomeMap = new Map(workerOutcomes.map((o) => [o.fixtureId, o]));

    for (const f of dueFixtures) {
      let matchDeltas: Record<string, PlayerMatchDelta>;
      if (f.id === userFixtureId && userResult) {
        f.played = true;
        f.homeGoals = userResult.homeGoals;
        f.awayGoals = userResult.awayGoals;
        f.penalties = userResult.penalties;
        matchDeltas = userResult.playerDeltas;
        Object.assign(allDeltas, matchDeltas);
      } else {
        const wo = outcomeMap.get(f.id);
        if (!wo) continue;
        f.played = true;
        f.homeGoals = wo.homeGoals;
        f.awayGoals = wo.awayGoals;
        f.penalties = wo.penalties;
        matchDeltas = wo.playerDeltas;
        Object.assign(allDeltas, matchDeltas);
      }

      // Apply transparent match rewards (win/draw bonus, clean sheet, dynamic ticket income, red card fine, morale)
      const hClub = clubsById.get(f.homeClubId);
      const aClub = clubsById.get(f.awayClubId);
      const leagueTier = f.leagueId.endsWith('-liga-1') ? 1 : 2;
      const hGoals = f.homeGoals ?? 0;
      const aGoals = f.awayGoals ?? 0;

      // Count red cards from THIS fixture's deltas only (O(28) instead of O(N^2) over allDeltas!)
      let hReds = 0;
      let aReds = 0;
      for (const d of Object.values(matchDeltas)) {
        if (d.redCards <= 0) continue;
        const cid = playersById.get(d.playerId)?.clubId;
        if (hClub && cid === hClub.id) hReds += 1;
        else if (aClub && cid === aClub.id) aReds += 1;
      }

      if (hClub) {
        const hReward = computeMatchRewards(hClub, true, hGoals, aGoals, hReds, leagueTier);
        // For user club at home, use dynamic attendance based on ticket price, form & history
        let ticketEur = hReward.ticketIncomeEur;
        if (hClub.id === state.userClubId) {
          const att = estimateMatchAttendance(
            hClub,
            state.ticketPrices.league,
            userRecentForm,
            trophyCount,
            'LEAGUE',
            state.constructionProjects
          );
          ticketEur = att.ticketRevenueEur;
          if (ticketEur > 0) {
            newLedgerEntries.push({
              id: `fin-tkt-${md}`,
              season: state.season,
              matchday: md,
              category: 'TICKET',
              label: `Tiket Liga (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
              amountEur: ticketEur,
            });
          }
          if (hReward.winBonusEur + hReward.cleanSheetBonusEur > 0) {
            newLedgerEntries.push({
              id: `fin-bon-${md}`,
              season: state.season,
              matchday: md,
              category: 'MATCH_BONUS',
              label: `Bonus Laga Pekan ${md}`,
              amountEur: hReward.winBonusEur + hReward.cleanSheetBonusEur,
            });
          }
          if (hReward.redCardFineEur > 0) {
            newLedgerEntries.push({
              id: `fin-fine-${md}`,
              season: state.season,
              matchday: md,
              category: 'FINE',
              label: `Denda Kartu Merah Pekan ${md}`,
              amountEur: -hReward.redCardFineEur,
            });
          }
        }
        hClub.budget +=
          hReward.winBonusEur + hReward.cleanSheetBonusEur + ticketEur - hReward.redCardFineEur;
        if (userCountryLeagueIds.has(f.leagueId)) {
          for (const p of getSquad(hClub.id)) {
            p.morale = Math.max(20, Math.min(100, p.morale + hReward.moraleDelta));
            if (p.position === 'GK' && allDeltas[p.id]?.played && aGoals === 0) {
              p.seasonStats.cleanSheets += 1;
            }
          }
        }
      }

      if (aClub) {
        const aReward = computeMatchRewards(aClub, false, aGoals, hGoals, aReds, leagueTier);
        if (aClub.id === state.userClubId) {
          if (aReward.winBonusEur + aReward.cleanSheetBonusEur > 0) {
            newLedgerEntries.push({
              id: `fin-bon-${md}`,
              season: state.season,
              matchday: md,
              category: 'MATCH_BONUS',
              label: `Bonus Laga Tandang Pekan ${md}`,
              amountEur: aReward.winBonusEur + aReward.cleanSheetBonusEur,
            });
          }
          if (aReward.redCardFineEur > 0) {
            newLedgerEntries.push({
              id: `fin-fine-${md}`,
              season: state.season,
              matchday: md,
              category: 'FINE',
              label: `Denda Kartu Merah Pekan ${md}`,
              amountEur: -aReward.redCardFineEur,
            });
          }
        }
        aClub.budget += aReward.netCashEur;
        if (userCountryLeagueIds.has(f.leagueId)) {
          for (const p of getSquad(aClub.id)) {
            p.morale = Math.max(20, Math.min(100, p.morale + aReward.moraleDelta));
            if (p.position === 'GK' && allDeltas[p.id]?.played && hGoals === 0) {
              p.seasonStats.cleanSheets += 1;
            }
          }
        }
      }
    }

    // Apply weekly sponsor + TV broadcast + merchandise income & weekly wage deduction (full parity for User & AI in active leagues!)
    let updatedLoans = state.bankLoans.length > 0 ? structuredClone(state.bankLoans) : state.bankLoans;
    const seasonNumber = state.seasonHistory.length + 1;
    const allClubsArr = Array.from(clubsById.values());
    const afcRankings = getCachedAfcCoefficientRankings(
      state.afcCoefficients,
      state.afcTournaments,
      allClubsArr
    );
    const afcRankByCountry = new Map(afcRankings.map((r) => [r.countryCode, r.overallRank]));
    const avgRepByLeague = new Map<string, number>();
    const leagueRepAcc = new Map<string, { sum: number; count: number }>();
    for (const c of allClubsArr) {
      const acc = leagueRepAcc.get(c.leagueId) ?? { sum: 0, count: 0 };
      acc.sum += c.reputation;
      acc.count += 1;
      leagueRepAcc.set(c.leagueId, acc);
    }
    for (const [lid, acc] of leagueRepAcc.entries()) {
      avgRepByLeague.set(lid, acc.count > 0 ? acc.sum / acc.count : 65);
    }
    const clubRankMultById = new Map(
      state.clubRankings.map((r) => [r.clubId, r.sponsorMultiplier])
    );
    const clubTrophyCountById = new Map<string, number>();
    for (const lc of state.leagueChampionsHistory) {
      clubTrophyCountById.set(lc.clubId, (clubTrophyCountById.get(lc.clubId) ?? 0) + 1);
    }
    for (const ac of state.afcChampionsHistory) {
      clubTrophyCountById.set(ac.clubId, (clubTrophyCountById.get(ac.clubId) ?? 0) + 1);
    }

    for (const club of clubsById.values()) {
      // Skip weekly economy processing for clubs in non-simulated leagues
      if (!activeClubIds.has(club.id) && club.id !== state.userClubId) continue;
      const squad = getSquad(club.id);
      const totalWages = squad.reduce((sum, p) => sum + p.wage, 0);
      club.budget -= totalWages;

      const clubCountry = getCountryByLeagueId(club.leagueId);
      const afcRank = afcRankByCountry.get(clubCountry.code) ?? 8;
      const avgLeagueRep = avgRepByLeague.get(club.leagueId) ?? club.reputation;

      if (club.id === state.userClubId) {
        const activeSponsors = Object.values(state.sponsorContracts).filter(
          (sc): sc is SponsorContract => Boolean(sc)
        );
        const sponsorWeekly = activeSponsors.reduce((s, sc) => s + sc.weeklyIncomeEur, 0);

        const mgrMods = computeManagerModifiers(state.managerProfile);
        const broadcastEur = getWeeklyBroadcastIncome(club, seasonNumber, afcRank, avgLeagueRep);
        const merchEur = Math.round(
          getWeeklyMerchandiseIncome(club, squad, trophyCount) * mgrMods.merchandiseValueMult
        );
        const facilityUpkeep = getWeeklyFacilityUpkeep(club);
        const opsCost = getWeeklyClubOperationsCost(club, squad.length, state.youthProspects.length);
        const sponsorTotal = sponsorWeekly + broadcastEur;
        const scoutWagesWeekly = state.hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0);
        const clubStaffWagesWeekly = getClubStaffEffects(state.clubStaff).totalWeeklyStaffWagesEur;

        // Match player win/draw bonus if user played a league match this week
        const userMdFx = fixtures.find(
          (fx) => fx.matchday === md && (fx.homeClubId === club.id || fx.awayClubId === club.id)
        );
        let matchPlayerBonus = 0;
        if (userMdFx && userMdFx.played) {
          const isH = userMdFx.homeClubId === club.id;
          const gf = isH ? (userMdFx.homeGoals ?? 0) : (userMdFx.awayGoals ?? 0);
          const ga = isH ? (userMdFx.awayGoals ?? 0) : (userMdFx.homeGoals ?? 0);
          const outcome: 'W' | 'D' | 'L' = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
          matchPlayerBonus = computeMatchPlayerBonusEur(
            totalWages,
            outcome,
            ga === 0,
            state.matchBonusConfig
          );
          // Detect Derby for 2x Fan Mood impact + attendance surge bonus
          const oppClub = state.clubs.find((c) => c.id === (isH ? userMdFx.awayClubId : userMdFx.homeClubId));
          const derbyInfo = detectMatchDerby(club, oppClub, state.dynamicRivalries);
          const derbyMods = getDerbyMatchModifiers(derbyInfo);
          // Update Fanbase & Fan Happiness after league match
          const idealLeagueTkt = getIdealTicketPrice(club, 'LEAGUE');
          const tktRatio = isH ? state.ticketPrices.league / Math.max(1, idealLeagueTkt) : 1.0;
          applyPostMatchFanUpdate(club, outcome, isH, gf, ga, tktRatio, {
            derbyMult: derbyMods?.fanMoodMult,
            fanMoodWinBonus: mgrMods.fanMoodWinBonus,
            fanMoodLossBuffer: mgrMods.fanMoodLossBuffer,
          });
        }

        club.budget +=
          sponsorTotal +
          merchEur -
          facilityUpkeep -
          opsCost -
          scoutWagesWeekly -
          clubStaffWagesWeekly -
          matchPlayerBonus;

        const isUefaClub = getCountryConfederation(clubCountry) === 'UEFA';
        newLedgerEntries.push({
          id: `fin-spon-${md}`,
          season: state.season,
          matchday: md,
          category: 'SPONSOR',
          label: isUefaClub
            ? `Sponsor (${activeSponsors.length} slot) & Hak Siar (UEFA) P${md}`
            : `Sponsor (${activeSponsors.length} slot) & Hak Siar (Rank #${afcRank} AFC) P${md}`,
          amountEur: sponsorTotal,
        });
        newLedgerEntries.push({
          id: `fin-merch-${md}`,
          season: state.season,
          matchday: md,
          category: 'MERCHANDISE',
          label: `Merchandise & Penjualan Jersey Pekan ${md}`,
          amountEur: merchEur,
        });
        newLedgerEntries.push({
          id: `fin-wage-${md}`,
          season: state.season,
          matchday: md,
          category: 'WAGES',
          label:
            matchPlayerBonus > 0
              ? `Gaji Skuad & Bonus Laga Pekan ${md}`
              : `Gaji Skuad Pekan ${md}`,
          amountEur: -(totalWages + matchPlayerBonus),
        });
        newLedgerEntries.push({
          id: `fin-ops-${md}`,
          season: state.season,
          matchday: md,
          category: 'OPERATIONS',
          label:
            scoutWagesWeekly + clubStaffWagesWeekly > 0
              ? `Pemeliharaan Fasilitas, Staf, Akademi & Scout P${md}`
              : `Pemeliharaan Fasilitas, Staf & Operasional Klub P${md}`,
          amountEur: -(facilityUpkeep + opsCost + scoutWagesWeekly + clubStaffWagesWeekly),
        });

        // Weekly bank loan installments
        const remainingLoans: BankLoan[] = [];
        for (const loan of updatedLoans) {
          const payment = Math.min(loan.remainingEur, loan.weeklyInstallmentEur);
          club.budget -= payment;
          loan.remainingEur -= payment;
          loan.weeksLeft -= 1;
          newLedgerEntries.push({
            id: `fin-loanpay-${md}-${loan.id}`,
            season: state.season,
            matchday: md,
            category: 'LOAN_REPAY',
            label: `Cicilan Pinjaman Bank (sisa ${loan.weeksLeft} mgg)`,
            amountEur: -payment,
          });
          if (loan.remainingEur > 0 && loan.weeksLeft > 0) {
            remainingLoans.push(loan);
          }
        }
        updatedLoans = remainingLoans;
      } else {
        // AI clubs receive the same 12-slot sponsor + TV broadcast + merchandise revenue model
        // AND pay the exact same progressive facility upkeep + staff/operations costs as the player!
        const aiRankMult = clubRankMultById.get(club.id) ?? 1.0;
        const aiTrophies = clubTrophyCountById.get(club.id) ?? 0;
        const aiSponsorWeekly = getAiWeeklySponsorIncome(club, seasonNumber, aiRankMult, aiTrophies);
        const aiBroadcastEur = getWeeklyBroadcastIncome(club, seasonNumber, afcRank, avgLeagueRep);
        const aiMerchEur = getWeeklyMerchandiseIncome(club, squad, aiTrophies);
        const aiFacilityUpkeep = getWeeklyFacilityUpkeep(club);
        const aiOpsCost = getWeeklyClubOperationsCost(club, squad.length, 6);
        const aiNetCommercial =
          aiSponsorWeekly + aiBroadcastEur + aiMerchEur - aiFacilityUpkeep - aiOpsCost;
        // Only apply safety cushion when an AI club is near insolvency (< €250K) so rich clubs don't get free profit floors
        const aiCommercial =
          club.budget < 250_000
            ? Math.max(aiNetCommercial, Math.round(totalWages * 0.96))
            : aiNetCommercial;
        club.budget += aiCommercial;
      }
    }

    // Only process weekly stats/stamina/injury recovery for cloned/active players (skips ~14,000 idle players!)
    for (let i = 0; i < mutablePlayers.length; i++) {
      const p = mutablePlayers[i];
      const delta = allDeltas[p.id];
      if (!delta && (!p.clubId || !userCountryClubIds.has(p.clubId))) continue;
      const club = p.clubId ? clubsById.get(p.clubId) : undefined;
      const trainingLvl = club?.facilities.training ?? 1;

      if (delta && delta.played) {
        p.seasonStats.appearances += 1;
        if (delta.started === false) {
          p.seasonStats.subAppearances = (p.seasonStats.subAppearances ?? 0) + 1;
        } else {
          p.seasonStats.starts = (p.seasonStats.starts ?? 0) + 1;
        }
        p.seasonStats.goals += delta.goals;
        p.seasonStats.assists += delta.assists;
        const prevApps = p.seasonStats.appearances - 1;
        p.seasonStats.avgRating = Number(
          ((p.seasonStats.avgRating * prevApps + delta.rating) / p.seasonStats.appearances).toFixed(2)
        );
        p.yellowCards += delta.yellowCards;
        p.redCards += delta.redCards;
        if (delta.redCards > 0) {
          p.suspendedMatches += 1;
        } else if (delta.yellowCards > 0 && p.yellowCards % 5 === 0) {
          p.suspendedMatches += 1;
        }
        if (delta.injuryWeeksAdded > 0) {
          p.injuryWeeks = Math.max(p.injuryWeeks, delta.injuryWeeksAdded);
        }
        // Balanced weekly recovery: starters last ~4-6 consecutive weeks before needing 1 week rest
        const ageRecPenalty = p.age >= 34 ? -3 : p.age >= 31 ? -1 : p.age <= 22 ? 2 : 0;
        const recovery = Math.max(14, 19 + Math.round(trainingLvl * 0.65) + ageRecPenalty);
        p.stamina = Math.min(100, Math.max(30, delta.staminaAfter + recovery));
        p.form = Math.max(40, Math.min(99, Math.round(p.form * 0.7 + delta.rating * 10 * 0.3)));
      } else {
        // Did not play: tick down suspension & injury, recover stamina strongly (1 week rest = fresh)
        if (p.suspendedMatches > 0) p.suspendedMatches -= 1;
        if (p.injuryWeeks > 0) p.injuryWeeks -= 1;
        const ageRecPenalty = p.age >= 34 ? -3 : p.age >= 31 ? -1 : p.age <= 22 ? 2 : 0;
        const recovery = Math.max(28, 34 + Math.round(trainingLvl * 0.85) + ageRecPenalty);
        p.stamina = Math.min(100, p.stamina + recovery);
      }
    }

    // Check if Liga 2 Group Stage (18 matchdays) just finished -> generate Liga 2 Playoffs on MD 19!
    const liga2 = state.leagues.find((l) => l.id === 'idn-liga-2');
    const hasLiga2Playoffs = fixtures.some(
      (f) => f.leagueId === 'idn-liga-2' && f.stage === 'FINAL'
    );
    if (liga2 && liga2.groups && !hasLiga2Playoffs) {
      const l2GroupFixtures = fixtures.filter(
        (f) => f.leagueId === 'idn-liga-2' && f.stage === 'GROUP'
      );
      if (l2GroupFixtures.length > 0 && l2GroupFixtures.every((f) => f.played)) {
        const westGroup = liga2.groups.find((g) => g.id === 'idn-liga-2-west')!;
        const eastGroup = liga2.groups.find((g) => g.id === 'idn-liga-2-east')!;
        const westTable = computeStandings(
          westGroup.clubIds,
          l2GroupFixtures.filter((f) => f.groupId === westGroup.id)
        );
        const eastTable = computeStandings(
          eastGroup.clubIds,
          l2GroupFixtures.filter((f) => f.groupId === eastGroup.id)
        );
        const playoffFixtures = generateLiga2PlayoffFixtures(
          liga2.id,
          westTable,
          eastTable,
          md + 1
        );
        fixtures.push(...playoffFixtures);
      }
    }

    // Generate next round of interactive playoffs for ALL multi-tier leagues in user's active country
    // (EFL 4-team, National League 6-team, Serie B/C, Bundesliga/Ligue 1 Relegation Playoff, Eredivisie Playoff)
    const activeUserClubForPo = state.userClubId ? clubsById.get(state.userClubId) : undefined;
    if (activeUserClubForPo) {
      const poCountry = getCountryByLeagueId(activeUserClubForPo.leagueId);
      if (poCountry.code !== 'idn') {
        const nextPoFixtures = generateNextInteractivePlayoffFixtures({
          country: poCountry,
          leagues: state.leagues,
          clubs: Array.from(clubsById.values()),
          fixtures,
          nextMatchday: md + 1,
        });
        if (nextPoFixtures.length > 0) {
          fixtures.push(...nextPoFixtures);
        }
      }
    }

    // Check if ALL fixtures across active leagues are played -> resolve Season!
    let lastSeasonResolution = state.lastSeasonResolution;
    const allPlayed = fixtures.length > 0 && fixtures.every((f) => f.played);
    if (allPlayed) {
      let idnRes: SeasonResolution = {
        liga1Champion: '',
        relegatedFromLiga1: [],
        liga2Champion: '',
        promotedToLiga1: [],
        relegatedFromLiga2: [],
      };
      const hasIdnPlayed = fixtures.some((f) => f.leagueId === 'idn-liga-1');
      const hasIdnLiga2Played = fixtures.some((f) => f.leagueId === 'idn-liga-2');
      if (hasIdnPlayed && hasIdnLiga2Played && liga2 && liga2.groups) {
        const liga1Clubs = Array.from(clubsById.values()).filter((c) => c.leagueId === 'idn-liga-1');
        const l1Table = computeStandings(
          liga1Clubs.map((c) => c.id),
          fixtures.filter((f) => f.leagueId === 'idn-liga-1')
        );
        const westGroup = liga2.groups.find((g) => g.id === 'idn-liga-2-west')!;
        const eastGroup = liga2.groups.find((g) => g.id === 'idn-liga-2-east')!;
        const actualLiga2Ids = new Set(
          Array.from(clubsById.values())
            .filter((c) => c.leagueId === 'idn-liga-2')
            .map((c) => c.id)
        );
        const validWestIds = westGroup.clubIds.filter((id) => actualLiga2Ids.has(id));
        const validEastIds = eastGroup.clubIds.filter((id) => actualLiga2Ids.has(id));
        const l2WestTable = computeStandings(
          validWestIds.length > 0 ? validWestIds : westGroup.clubIds,
          fixtures.filter((f) => f.groupId === westGroup.id)
        );
        const l2EastTable = computeStandings(
          validEastIds.length > 0 ? validEastIds : eastGroup.clubIds,
          fixtures.filter((f) => f.groupId === eastGroup.id)
        );
        const l2Playoffs = fixtures.filter(
          (f) =>
            f.leagueId === 'idn-liga-2' &&
            (f.stage === 'FINAL' ||
              f.stage === 'PROMOTION_PLAYOFF' ||
              f.stage === 'RELEGATION_PLAYOFF')
        );
        idnRes = resolveIndonesiaSeason(l1Table, l2WestTable, l2EastTable, l2Playoffs);
        // Guarantee 1-to-1 symmetric promotion/relegation count so Liga 1 never loses teams
        const syncCount = Math.min(idnRes.promotedToLiga1.length, idnRes.relegatedFromLiga1.length);
        idnRes = {
          ...idnRes,
          promotedToLiga1: idnRes.promotedToLiga1.slice(0, syncCount),
          relegatedFromLiga1: idnRes.relegatedFromLiga1.slice(0, syncCount),
        };
      } else if (hasIdnPlayed) {
        const liga1Clubs = Array.from(clubsById.values()).filter((c) => c.leagueId === 'idn-liga-1');
        const l1Table = computeStandings(
          liga1Clubs.map((c) => c.id),
          fixtures.filter((f) => f.leagueId === 'idn-liga-1')
        );
        idnRes = {
          ...idnRes,
          liga1Champion: l1Table[0]?.clubId ?? '',
        };
      }

      // Always resolve the user's active country dynamically (works for ALL 47 AFC nations!)
      const activeUserClub = state.userClubId ? clubsById.get(state.userClubId) : undefined;
      let userCountryResolution: CountrySeasonResolution | undefined;
      if (activeUserClub) {
        const ct = getCountryByLeagueId(activeUserClub.leagueId);
        const t1League = state.leagues.find((l) => l.id === ct.tier1LeagueId);
        const t2League = state.leagues.find((l) => l.id === ct.tier2LeagueId);

        if (ct.code === 'idn' && hasIdnPlayed) {
          userCountryResolution = {
            countryCode: 'idn',
            tier1LeagueId: ct.tier1LeagueId,
            tier1LeagueName: t1League?.name ?? 'Liga 1',
            tier2LeagueId: ct.tier2LeagueId,
            tier2LeagueName: t2League?.name ?? 'Liga 2',
            tier1Champion: idnRes.liga1Champion,
            tier2Champion: idnRes.liga2Champion,
            promotedToTier1: idnRes.promotedToLiga1,
            relegatedFromTier1: idnRes.relegatedFromLiga1,
            relegatedFromTier2: idnRes.relegatedFromLiga2,
            divisions: [
              {
                leagueId: ct.tier1LeagueId,
                leagueName: t1League?.name ?? 'Liga 1',
                tier: 1,
                championId: idnRes.liga1Champion,
                promotedIds: [],
                relegatedIds: idnRes.relegatedFromLiga1,
              },
              ...(hasIdnLiga2Played
                ? [
                    {
                      leagueId: ct.tier2LeagueId,
                      leagueName: t2League?.name ?? 'Liga 2',
                      tier: 2,
                      championId: idnRes.liga2Champion,
                      promotedIds: idnRes.promotedToLiga1,
                      relegatedIds: idnRes.relegatedFromLiga2,
                    },
                  ]
                : []),
            ],
          };
        } else {
          const multiRes = resolveCountryMultiTierSeason({
            country: ct,
            leagues: state.leagues,
            clubs: Array.from(clubsById.values()),
            fixtures,
          });
          userCountryResolution = multiRes.resolution;
        }
      }

      lastSeasonResolution = {
        ...idnRes,
        userCountryResolution,
      };
    }

    // Apply user's weekly training focus (with Hybrid League Soft-Cap + Elite Continental override)
    const userClubRef = state.userClubId ? clubsById.get(state.userClubId) : undefined;
    if (userClubRef) {
      const isInEliteContinental =
        state.afcTournaments.some(
          (t) => t.id === 'ACLE' && t.groups.some((g) => g.clubIds.includes(userClubRef.id))
        ) ||
        state.uefaTournaments.some(
          (t) => t.id === 'UCL' && t.leaguePhaseClubIds.includes(userClubRef.id)
        );
      applyWeeklyTraining(
        getSquad(userClubRef.id),
        state.trainingFocus,
        userClubRef.facilities.training,
        userClubRef.leagueId,
        isInEliteContinental
      );
    }

    // Smart AI Club Management (transfers, financial balancing, facility upgrades, training)
    // Runs every week during open transfer windows, and every 4 matchdays when closed
    const aiClubsList = Array.from(clubsById.values());
    const allPlayersList = Array.from(playersById.values());
    const nextRecentlySigned = { ...state.recentlySignedPlayers };
    const nextClubSpend = cloneClubSpendShallow(state.clubSpendBySeason);
    const nextPlayerHistoryMd: Record<string, PlayerClubHistoryEntry[]> = { ...state.playerHistory };
    const lockedPendingIdsMd = new Set(state.pendingTransfers.map((pt) => pt.playerId));
    const aiNews =
      shouldRunAiMgmt && state.userClubId
        ? runAIClubManagement(
            aiClubsList,
            allPlayersList,
            state.userClubId,
            state.season,
            md,
            nextRecentlySigned,
            activeLeagueIds,
            nextClubSpend,
            nextPlayerHistoryMd,
            lockedPendingIdsMd
          )
        : [];
    // Only re-sync Best XI for AI clubs whose squad actually changed this matchday (or have incomplete lineups)
    const dirtyAiClubIds = new Set<string>();
    if (aiNews.length > 0) {
      const clubIdByNameSync = new Map(aiClubsList.map((c) => [c.name, c.id]));
      for (const tr of aiNews) {
        const fromId = clubIdByNameSync.get(tr.fromClubName);
        const toId = clubIdByNameSync.get(tr.toClubName);
        if (fromId) dirtyAiClubIds.add(fromId);
        if (toId) dirtyAiClubIds.add(toId);
      }
    }
    for (const c of aiClubsList) {
      if (c.id === state.userClubId) continue;
      if (Object.keys(c.tactics.lineup).length < 11) {
        dirtyAiClubIds.add(c.id);
      }
    }
    if (dirtyAiClubIds.size > 0) {
      syncAllAIBestLineups(aiClubsList, allPlayersList, state.userClubId, dirtyAiClubIds);
    }
    // Dynamically sync user club's wageBudget with cash & wageAllocationPct
    if (userClubRef) {
      const userSq = getSquad(userClubRef.id);
      const userWages = userSq.reduce((sum, p) => sum + p.wage, 0);
      const activeSp = Object.values(state.sponsorContracts).filter(
        (sc): sc is SponsorContract => Boolean(sc)
      );
      const wkSp = activeSp.reduce((sum, sc) => sum + sc.weeklyIncomeEur, 0);
      const wkMerch = getWeeklyMerchandiseIncome(userClubRef, userSq, trophyCount);
      userClubRef.wageBudget = computeDynamicWageBudget(
        userClubRef.budget,
        state.wageAllocationPct,
        wkSp + wkMerch + 25_000
      );
      if (!nextClubSpend[userClubRef.id]) nextClubSpend[userClubRef.id] = {};
      if (!nextClubSpend[userClubRef.id][state.season]) {
        nextClubSpend[userClubRef.id][state.season] = {
          transferSpentEur: 0,
          transferReceivedEur: 0,
          facilitySpentEur: 0,
          wageSpentEur: 0,
        };
      }
      nextClubSpend[userClubRef.id][state.season].wageSpentEur += userWages;
    }
    const championNews: ClubNewsItem[] = [];

    // Record weekly snapshot (rank & budget) for Recharts analytics
    const nextSnapshots = [...state.weeklySnapshots];
    if (userClubRef) {
      const userLg = state.leagues.find((l) => l.id === userClubRef.leagueId);
      let rank = 1;
      if (userLg) {
        if (userLg.format === 'REGIONAL_GROUPS_PLAYOFF' && userClubRef.groupId) {
          const grp = userLg.groups?.find((g) => g.id === userClubRef.groupId);
          if (grp) {
            const tb = computeStandings(
              grp.clubIds,
              fixtures.filter((f) => f.groupId === grp.id && f.stage === 'GROUP')
            );
            rank = Math.max(1, tb.findIndex((r) => r.clubId === userClubRef.id) + 1);
          }
        } else {
          const ids = aiClubsList.filter((c) => c.leagueId === userLg.id).map((c) => c.id);
          const tb = computeStandings(
            ids,
            fixtures.filter((f) => f.leagueId === userLg.id)
          );
          rank = Math.max(1, tb.findIndex((r) => r.clubId === userClubRef.id) + 1);
        }
      }
      nextSnapshots.push({
        season: state.season,
        matchday: md,
        rank,
        budgetEur: userClubRef.budget,
      });
    }

    // Simulate Domestic Cup Round(s) if triggered on this matchday (supports 1 or 2 cups, 1-leg, 2-leg, and group+knockout!)
    const hasDueCup = state.cupMatches.some((m) => !m.played && m.matchdayTrigger === md);
    const nextCupMatches = hasDueCup ? structuredClone(state.cupMatches) : state.cupMatches;
    const dueCupMatches = hasDueCup
      ? nextCupMatches.filter((m) => !m.played && m.matchdayTrigger === md)
      : [];
    const nextManager = structuredClone(state.managerProfile);
    if (dueCupMatches.length > 0) {
      for (const cm of dueCupMatches) {
        const hClub = clubsById.get(cm.homeClubId);
        const aClub = clubsById.get(cm.awayClubId);
        if (!hClub || !aClub) continue;
        const isGroupMatch = Boolean(cm.groupName || cm.groupId) || /grup|group/i.test(cm.roundName);
        const isLeg1 = cm.leg === 1;
        const isLeg2 = cm.leg === 2;
        const leg1Cup = isLeg2
          ? nextCupMatches.find(
              (m) =>
                m.played &&
                m.leg === 1 &&
                (cm.tieId
                  ? m.tieId === cm.tieId
                  : m.cupId === cm.cupId &&
                    m.roundIndex === cm.roundIndex &&
                    ((m.homeClubId === cm.awayClubId && m.awayClubId === cm.homeClubId) ||
                      (m.homeClubId === cm.homeClubId && m.awayClubId === cm.awayClubId)))
            )
          : undefined;
        const firstLegAgg = isLeg2
          ? computeFirstLegAggregate(leg1Cup, cm.homeClubId, cm.awayClubId)
          : undefined;
        const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
          neutralVenue: cm.roundIndex === 5 || Boolean(cm.neutralVenue),
          allowPenalties: !isGroupMatch && !isLeg1,
          firstLegAggregate: firstLegAgg,
        });
        cm.played = true;
        cm.homeGoals = res.homeGoals;
        cm.awayGoals = res.awayGoals;
        cm.penalties = res.penalties;

        if (isLeg2) {
          const homeAgg = (cm.homeGoals ?? 0) + (firstLegAgg?.home ?? 0);
          const awayAgg = (cm.awayGoals ?? 0) + (firstLegAgg?.away ?? 0);
          if (homeAgg > awayAgg) {
            cm.winnerId = cm.homeClubId;
          } else if (awayAgg > homeAgg) {
            cm.winnerId = cm.awayClubId;
          } else if (res.penalties) {
            cm.winnerId = res.penalties.home >= res.penalties.away ? cm.homeClubId : cm.awayClubId;
          } else {
            const hPen = 3 + Math.floor(Math.random() * 4);
            let aPen = 3 + Math.floor(Math.random() * 4);
            if (aPen === hPen) aPen += Math.random() < 0.5 ? 1 : -1;
            cm.penalties = { home: Math.max(0, hPen), away: Math.max(0, aPen) };
            cm.winnerId = cm.penalties.home > cm.penalties.away ? cm.homeClubId : cm.awayClubId;
          }
        } else if (!isGroupMatch && !isLeg1) {
          if (res.homeGoals > res.awayGoals) cm.winnerId = cm.homeClubId;
          else if (res.awayGoals > res.homeGoals) cm.winnerId = cm.awayClubId;
          else if (res.penalties) {
            cm.winnerId = res.penalties.home > res.penalties.away ? cm.homeClubId : cm.awayClubId;
          } else {
            cm.winnerId = cm.homeClubId;
          }
        }

        // Prize money & champion news for Domestic Cup Champion!
        if (cm.roundIndex === 5 && cm.winnerId) {
          const champClub = clubsById.get(cm.winnerId);
          const runnerClub = clubsById.get(
            cm.winnerId === cm.homeClubId ? cm.awayClubId : cm.homeClubId
          );
          if (champClub) {
            const ct = getCountryByLeagueId(champClub.leagueId);
            const displayCupName = cm.cupName ?? ct.domesticCupName;
            const cupPrize = cm.cupPrizeEur ?? ct.cupPrizeEur;
            champClub.budget += cupPrize;
            championNews.push({
              id: `news-champ-cup-${state.season}-${cm.cupId ?? 'cup'}-${champClub.id}`,
              season: state.season,
              matchday: md,
              category: 'MATCH',
              title: `JUARA ${displayCupName.toUpperCase()}! ${champClub.name} Angkat Trofi`,
              body: `${champClub.name} resmi menjuarai ${displayCupName} ${state.season}${runnerClub ? ` usai menaklukkan ${runnerClub.name} di partai puncak` : ''}!`,
              isBreaking: true,
              read: false,
              relatedClubId: champClub.id,
            });
            if (champClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-cup-${state.season}-${cm.cupId ?? 'cup'}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Juara ${displayCupName}`,
                amountEur: cupPrize,
              });
              nextManager.trophies.push(`${displayCupName} ${state.season}`);
              nextManager.xp += 500;
            }
          }
        }
      }

      const touchedKeys = new Set<string>();
      for (const cm of dueCupMatches) {
        touchedKeys.add(`${cm.cupId ?? 'default'}::${cm.roundIndex}`);
      }
      const cupUserClub = state.userClubId ? clubsById.get(state.userClubId) : undefined;
      const defaultCupName = cupUserClub
        ? getCountryByLeagueId(cupUserClub.leagueId).domesticCupName
        : 'Piala Domestik';
      const distinctCupIds = Array.from(new Set(nextCupMatches.map((m) => m.cupId ?? 'default')));

      for (const key of touchedKeys) {
        const [cidKey, rIdxStr] = key.split('::');
        const rIdx = Number(rIdxStr);
        const matchesOfThisCup = nextCupMatches.filter((m) => (m.cupId ?? 'default') === cidKey);
        const sample = matchesOfThisCup[0];
        const cupIdx = Math.max(0, distinctCupIds.indexOf(cidKey));
        const nextRound = generateNextCupRoundForCup(
          matchesOfThisCup,
          rIdx,
          sample?.cupName ?? defaultCupName,
          sample?.cupId,
          sample?.cupFormat ?? 'KNOCKOUT_SINGLE',
          sample?.cupPrizeEur,
          cupIdx
        );
        if (nextRound.length > 0) {
          nextCupMatches.push(...nextRound);
        }
      }
    }

    // Simulate AFC Continental Competitions (ACLE, ACL2, ACGL) triggered on this matchday
    const hasDueAfc = state.afcTournaments.some((t) =>
      t.matches.some((m) => !m.played && m.matchdayTrigger === md)
    );
    const nextAfcTournaments = hasDueAfc
      ? structuredClone(state.afcTournaments)
      : state.afcTournaments;
    const nextAfcChampionsHistory = [...state.afcChampionsHistory];
    for (const tourn of hasDueAfc ? nextAfcTournaments : []) {
      const dueAfc = tourn.matches.filter((m) => !m.played && m.matchdayTrigger === md);
      if (dueAfc.length === 0) continue;

      for (const am of dueAfc) {
        const hClub = clubsById.get(am.homeClubId);
        const aClub = clubsById.get(am.awayClubId);
        if (!hClub || !aClub) continue;
        const isGroupOrLeague = am.stage === 'GROUP' || am.stage === 'LEAGUE' || Boolean(am.groupId);
        const isSingleLegKnockout = !isGroupOrLeague && !am.leg;
        const leg1Afc =
          am.leg === 2
            ? tourn.matches.find(
                (x) =>
                  x.played &&
                  x.leg === 1 &&
                  (am.tieId
                    ? x.tieId === am.tieId
                    : x.stage === am.stage &&
                      ((x.homeClubId === am.awayClubId && x.awayClubId === am.homeClubId) ||
                        (x.homeClubId === am.homeClubId && x.awayClubId === am.awayClubId)))
              )
            : undefined;
        const firstLegAgg =
          am.leg === 2 ? computeFirstLegAggregate(leg1Afc, am.homeClubId, am.awayClubId) : undefined;
        const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
          neutralVenue: Boolean(am.neutralVenue),
          allowPenalties: !isGroupOrLeague && am.leg !== 1,
          firstLegAggregate: firstLegAgg,
        });
        am.played = true;
        am.homeGoals = res.homeGoals;
        am.awayGoals = res.awayGoals;
        am.penalties = res.penalties;

        // Official AFC Away Travel Subsidy ($40K-$55K per away match)
        const travelSub = tourn.travelSubsidyEur ?? 0;
        if (travelSub > 0 && !am.neutralVenue) {
          aClub.budget += travelSub;
          if (aClub.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-afc-trv-${tourn.id}-${am.id}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Subsidi Perjalanan Tandang ${tourn.shortName}`,
              amountEur: travelSub,
            });
          }
        }

        if (isSingleLegKnockout) {
          if (res.homeGoals > res.awayGoals) am.winnerId = am.homeClubId;
          else if (res.awayGoals > res.homeGoals) am.winnerId = am.awayClubId;
          else if (res.penalties) {
            am.winnerId = res.penalties.home > res.penalties.away ? am.homeClubId : am.awayClubId;
          } else {
            am.winnerId = am.homeClubId;
          }
        } else if (am.leg === 2 && am.tieId) {
          // Resolve two-legged tie by aggregate score (+ penalty shootout if tied)
          const leg1 = tourn.matches.find((x) => x.tieId === am.tieId && x.leg === 1);
          const homeAgg = (am.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const awayAgg = (am.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          if (homeAgg > awayAgg) {
            am.winnerId = am.homeClubId;
          } else if (awayAgg > homeAgg) {
            am.winnerId = am.awayClubId;
          } else {
            let pH = 3 + Math.floor(Math.random() * 3);
            let pA = 3 + Math.floor(Math.random() * 3);
            if (pH === pA) {
              if (Math.random() < 0.5) pH += 1;
              else pA += 1;
            }
            am.penalties = { home: pH, away: pA };
            am.winnerId = pH > pA ? am.homeClubId : am.awayClubId;
          }
        } else if (isGroupOrLeague) {
          // Group / League Stage win bonus
          const groupWinnerId =
            res.homeGoals > res.awayGoals
              ? am.homeClubId
              : res.awayGoals > res.homeGoals
              ? am.awayClubId
              : undefined;
          if (groupWinnerId) {
            const winClub = clubsById.get(groupWinnerId);
            if (winClub) {
              winClub.budget += tourn.prizeGroupWinEur;
              if (winClub.id === state.userClubId) {
                newLedgerEntries.push({
                  id: `fin-afc-gw-${tourn.id}-${am.id}`,
                  season: state.season,
                  matchday: md,
                  category: 'PRIZE',
                  label: `Bonus Menang ${tourn.shortName}`,
                  amountEur: tourn.prizeGroupWinEur,
                });
                nextManager.xp += 100;
              }
            }
          }
        }

        // Final resolution: champion & runner-up prizes + trophies
        if (am.stage === 'FINAL' && am.winnerId) {
          const runnerUpId = am.winnerId === am.homeClubId ? am.awayClubId : am.homeClubId;
          tourn.championId = am.winnerId;
          tourn.runnerUpId = runnerUpId;
          const champClub = clubsById.get(am.winnerId);
          const runnerClub = clubsById.get(runnerUpId);

          if (champClub) {
            champClub.budget += tourn.prizeChampionEur;
            nextAfcChampionsHistory.unshift({
              season: state.season,
              competitionId: tourn.id,
              clubId: champClub.id,
              clubName: champClub.name,
            });
            championNews.push({
              id: `news-champ-afc-${tourn.id}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'MATCH',
              title: `RAJA ASIA! ${champClub.name} Juara ${tourn.name} (${tourn.shortName})`,
              body: `${champClub.name} resmi keluar sebagai juara ${tourn.name} musim ${state.season}${runnerClub ? ` setelah mengalahkan ${runnerClub.name} di final` : ''}!`,
              isBreaking: true,
              read: false,
              relatedClubId: champClub.id,
            });
            if (champClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-afc-champ-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Juara ${tourn.name}`,
                amountEur: tourn.prizeChampionEur,
              });
              nextManager.trophies.push(`${tourn.shortName} ${state.season}`);
              nextManager.xp += tourn.tier === 1 ? 1200 : tourn.tier === 2 ? 800 : 500;
              nextManager.reputation = Math.min(99, nextManager.reputation + 4);
            }
          }
          if (runnerClub) {
            runnerClub.budget += tourn.prizeRunnerUpEur;
            if (runnerClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-afc-ru-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Runner-Up ${tourn.shortName}`,
                amountEur: tourn.prizeRunnerUpEur,
              });
              nextManager.xp += 350;
            }
          }
        }
      }

      // Progress Group -> QF -> SF -> FINAL
      const { qualifiedKnockoutClubIds } = progressAfcTournamentKnockout(tourn);
      for (const qId of qualifiedKnockoutClubIds) {
        const qClub = clubsById.get(qId);
        if (!qClub) continue;
        qClub.budget += tourn.prizeKnockoutEur;
        if (qClub.id === state.userClubId) {
          newLedgerEntries.push({
            id: `fin-afc-ko-${tourn.id}-${state.season}`,
            season: state.season,
            matchday: md,
            category: 'PRIZE',
            label: `Bonus Lolos Fase Gugur ${tourn.shortName}`,
            amountEur: tourn.prizeKnockoutEur,
          });
          nextManager.xp += 220;
        }
      }
    }

    // Simulate due UEFA Continental matches (UCL, UEL, UECL, UEFA Super Cup) when active in UEFA
    // Always simulate Leg 1 before Leg 2 when both legs share the same matchdayTrigger (e.g. July-Aug Qualifying)
    const hasDueUefa = state.uefaTournaments.some((t) =>
      t.matches.some((m) => !m.played && m.matchdayTrigger === md)
    );
    let nextUefaTournaments = hasDueUefa
      ? structuredClone(state.uefaTournaments)
      : state.uefaTournaments;
    const nextUefaChampionsHistory = [...state.uefaChampionsHistory];
    const prevChampByUefaId = new Map(nextUefaTournaments.map((t) => [t.id, t.championId]));

    if (hasDueUefa) {
      for (let tIdx = 0; tIdx < nextUefaTournaments.length; tIdx++) {
        const tourn = nextUefaTournaments[tIdx];
        const dueUefa = tourn.matches
          .filter((m) => !m.played && m.matchdayTrigger === md)
          .sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
        if (dueUefa.length === 0) continue;

        for (const um of dueUefa) {
          const hClub = clubsById.get(um.homeClubId);
          const aClub = clubsById.get(um.awayClubId);
          if (!hClub || !aClub) continue;
          const isLeaguePhase = um.stage === 'LEAGUE_PHASE';
          const isSingleLegKo = !isLeaguePhase && !um.leg;
          const leg1Uefa =
            um.leg === 2
              ? tourn.matches.find(
                  (x) =>
                    x.played &&
                    x.leg === 1 &&
                    (um.tieId
                      ? x.tieId === um.tieId
                      : x.stage === um.stage &&
                        ((x.homeClubId === um.awayClubId && x.awayClubId === um.homeClubId) ||
                          (x.homeClubId === um.homeClubId && x.awayClubId === um.awayClubId)))
                )
              : undefined;
          const firstLegAgg =
            um.leg === 2
              ? computeFirstLegAggregate(leg1Uefa, um.homeClubId, um.awayClubId)
              : undefined;
          const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
            neutralVenue: Boolean(um.neutralVenue),
            allowPenalties: !isLeaguePhase && um.leg !== 1,
            firstLegAggregate: firstLegAgg,
          });
          um.played = true;
          um.homeGoals = res.homeGoals;
          um.awayGoals = res.awayGoals;
          if (res.penalties) um.penalties = res.penalties;

          if (isLeaguePhase) {
            if (res.homeGoals > res.awayGoals) {
              hClub.budget += tourn.prizeWinEur;
            } else if (res.awayGoals > res.homeGoals) {
              aClub.budget += tourn.prizeWinEur;
            } else {
              hClub.budget += tourn.prizeDrawEur;
              aClub.budget += tourn.prizeDrawEur;
            }
          } else if (um.leg === 2 && um.tieId) {
            const leg1 = tourn.matches.find((m) => m.tieId === um.tieId && m.leg === 1);
            const aggHome = (um.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
            const aggAway = (um.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
            if (aggHome > aggAway) {
              um.winnerId = um.homeClubId;
            } else if (aggAway > aggHome) {
              um.winnerId = um.awayClubId;
            } else {
              const p1 = 4 + Math.floor(Math.random() * 2);
              const p2 = p1 === 5 ? 4 : 3;
              const homeWinsPen = Math.random() < 0.5;
              um.penalties = homeWinsPen ? { home: p1, away: p2 } : { home: p2, away: p1 };
              um.winnerId = homeWinsPen ? um.homeClubId : um.awayClubId;
            }
          } else if (isSingleLegKo) {
            if (res.homeGoals > res.awayGoals) um.winnerId = um.homeClubId;
            else if (res.awayGoals > res.homeGoals) um.winnerId = um.awayClubId;
            else if (res.penalties) {
              um.winnerId = res.penalties.home >= res.penalties.away ? um.homeClubId : um.awayClubId;
            } else {
              um.winnerId = um.homeClubId;
            }
          }
        }
      }

      const progressed = progressUefaBundleStages(nextUefaTournaments, Array.from(clubsById.values()));
      nextUefaTournaments = progressed.tournaments;

      if (progressed.drawJustHappened) {
        for (const tourn of nextUefaTournaments) {
          if (tourn.id === 'UEFA_SUPER_CUP') continue;
          const partFee = tourn.prizeParticipationEur ?? 0;
          if (partFee <= 0) continue;
          for (const cid of tourn.leaguePhaseClubIds) {
            const c = clubsById.get(cid);
            if (!c) continue;
            c.budget += partFee;
            if (c.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-uefa-part-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Uang Partisipasi Fase Liga ${tourn.name} (${tourn.shortName})`,
                amountEur: partFee,
              });
            }
          }
        }
        championNews.push({
          id: `news-uefa-draw-${state.season}-${md}`,
          season: state.season,
          matchday: md,
          category: 'MATCH',
          title: `Undian Fase Liga UEFA ${state.season} Resmi Digelar!`,
          body: 'Seluruh ronde kualifikasi Juli–Agustus telah rampung. 36 peserta UCL, UEL, dan UECL telah diundi untuk Fase Liga yang dimulai pertengahan September!',
          isBreaking: true,
          read: false,
        });
      }

      for (const tourn of nextUefaTournaments) {
        const prevChamp = prevChampByUefaId.get(tourn.id);
        if (!prevChamp && tourn.championId) {
          const champClub = clubsById.get(tourn.championId);
          const runnerClub = tourn.runnerUpId ? clubsById.get(tourn.runnerUpId) : undefined;
          if (champClub) {
            champClub.budget += tourn.prizeChampionEur;
            nextUefaChampionsHistory.unshift({
              season: state.season,
              competitionId: tourn.id,
              clubId: champClub.id,
              clubName: champClub.name,
            });
            if (champClub.id === state.userClubId) {
              newLedgerEntries.push({
                id: `fin-uefa-champ-${tourn.id}-${state.season}`,
                season: state.season,
                matchday: md,
                category: 'PRIZE',
                label: `Hadiah Juara ${tourn.name} (${tourn.shortName})`,
                amountEur: tourn.prizeChampionEur,
              });
              nextManager.xp += 1000;
            }
          }
          if (runnerClub) {
            runnerClub.budget += tourn.prizeRunnerUpEur;
          }
        }
      }
    }

    // Update Manager RPG XP / Level / Record from user's league match on this matchday
    const userLeagueFix = fixtures.find(
      (f) =>
        f.matchday === md &&
        f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    );
    if (userLeagueFix && state.userClubId) {
      const isH = userLeagueFix.homeClubId === state.userClubId;
      const gf = isH ? userLeagueFix.homeGoals ?? 0 : userLeagueFix.awayGoals ?? 0;
      const ga = isH ? userLeagueFix.awayGoals ?? 0 : userLeagueFix.homeGoals ?? 0;
      nextManager.matchesManaged += 1;
      if (gf > ga) {
        nextManager.wins += 1;
        nextManager.xp += 120;
        nextManager.reputation = Math.min(99, nextManager.reputation + 1);
      } else if (gf === ga) {
        nextManager.draws += 1;
        nextManager.xp += 45;
      } else {
        nextManager.losses += 1;
        nextManager.xp += 15;
      }
      nextManager.level = 1 + Math.floor(nextManager.xp / 600);
    }

    // Generate Manager Job Offers at Mid-Season Window (MD 17) AND at Season End!
    let nextJobOffers = state.jobOffers;
    let midSeasonJobNews: ClubNewsItem | null = null;
    if (md === 17 && state.userClubId) {
      nextJobOffers = generateManagerJobOffers(
        aiClubsList,
        state.leagues,
        state.userClubId,
        nextManager.reputation,
        userClubRef?.leagueId
      );
      if (nextJobOffers.length > 0) {
        midSeasonJobNews = {
          id: `news-job-midseason-${state.season}`,
          season: state.season,
          matchday: md,
          category: 'OFFER',
          title: `Tawaran Melatih Paruh Musim (${nextJobOffers.length} Klub Berminat!)`,
          body: `${nextJobOffers.map((j) => j.clubName).join(', ')} tertarik merekrut Anda di bursa paruh musim. Buka menu Berita & Info → Job Offer untuk melihat detail dan menerima tawaran.`,
          isBreaking: true,
          read: false,
        };
      }
    } else if (allPlayed && state.userClubId) {
      nextJobOffers = generateManagerJobOffers(
        aiClubsList,
        state.leagues,
        state.userClubId,
        nextManager.reputation,
        userClubRef?.leagueId,
        nextManager.archetype
      );
    }

    // Generate Berita & Info + Incoming Transfer Offers for this matchday
    const nextMatchdayNum = allPlayed ? md : md + 1;
    const generatedNews: ClubNewsItem[] = [...championNews];
    if (midSeasonJobNews) generatedNews.unshift(midSeasonJobNews);

    // Point 4: Weekly Board Confidence, Ultimatum, Sacking, Derby XP/News & Job Market Vacancies
    const userLeagueObj = userClubRef
      ? state.leagues.find((l) => l.id === userClubRef.leagueId)
      : undefined;
    let normalizedMgr = ensureManagerProfileDefaults(
      nextManager,
      userClubRef,
      userLeagueObj,
      state.season
    );
    let nextBoardState = ensureBoardState(
      state.boardState,
      userClubRef,
      userLeagueObj,
      userClubRef ? aiClubsList.filter((c) => c.leagueId === userClubRef.leagueId) : [],
      state.season,
      md
    );
    let nextJobVacancies = state.jobVacancies ?? [];

    if (userClubRef && userLeagueObj && nextBoardState) {
      const userLeagueClubs = aiClubsList.filter((c) => c.leagueId === userLeagueObj.id);
      const userLeagueTable = computeStandings(
        userLeagueClubs.map((c) => c.id),
        fixtures.filter((f) => f.leagueId === userLeagueObj.id)
      );
      const userRankIdx = userLeagueTable.findIndex((r) => r.clubId === userClubRef.id);
      const userRank = userRankIdx >= 0 ? userRankIdx + 1 : Math.ceil(userLeagueClubs.length / 2);

      const userLeagueFx = fixtures.find(
        (fx) => fx.matchday === md && (fx.homeClubId === userClubRef.id || fx.awayClubId === userClubRef.id)
      );
      let userOutcome: 'W' | 'D' | 'L' | undefined;
      let isDerbyMatch = false;
      let derbyBoardMult = 1.6;
      if (userLeagueFx && userLeagueFx.played) {
        const isH = userLeagueFx.homeClubId === userClubRef.id;
        const gf = isH ? (userLeagueFx.homeGoals ?? 0) : (userLeagueFx.awayGoals ?? 0);
        const ga = isH ? (userLeagueFx.awayGoals ?? 0) : (userLeagueFx.homeGoals ?? 0);
        userOutcome = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
        const opp = aiClubsList.find(
          (c) => c.id === (isH ? userLeagueFx.awayClubId : userLeagueFx.homeClubId)
        );
        const derbyInfo = detectMatchDerby(userClubRef, opp, state.dynamicRivalries);
        const derbyMods = getDerbyMatchModifiers(derbyInfo);
        if (derbyInfo.isDerby && derbyMods) {
          isDerbyMatch = true;
          derbyBoardMult = derbyMods.boardConfidenceMult;
          if (userOutcome === 'W') {
            normalizedMgr = awardManagerXp(normalizedMgr, derbyMods.winXpBonus, 1);
            generatedNews.unshift({
              id: `news-derby-win-${md}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'CLUB',
              title: `🔥 JUARA ${derbyInfo.nameId?.toUpperCase() ?? 'DERBI'}! ${userClubRef.name} Taklukkan ${opp?.name ?? 'Rival'} ${gf}-${ga}`,
              body: `Kemenangan emosional di laga ${derbyInfo.nameId ?? 'Derbi'} membuat suporter berpesta, kepercayaan direksi melambung, dan memberi bonus +${derbyMods.winXpBonus} Manager XP!`,
              isBreaking: true,
              read: false,
              relatedClubId: userClubRef.id,
            });
          } else if (userOutcome === 'L') {
            generatedNews.unshift({
              id: `news-derby-loss-${md}-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'CLUB',
              title: `Tumbang di ${derbyInfo.nameId ?? 'Derbi'}: ${userClubRef.name} Kalah ${gf}-${ga} dari ${opp?.name ?? 'Rival'}`,
              body: `Kekalahan pahit dari rival memicu kekecewaan berat suporter (efek Fan Mood 2x) dan sorotan tajam dari Dewan Direksi.`,
              isBreaking: true,
              read: false,
              relatedClubId: userClubRef.id,
            });
          }
        }
        // Update active career stint W/D/L
        if (normalizedMgr.careerHistory && normalizedMgr.careerHistory.length > 0) {
          normalizedMgr = {
            ...normalizedMgr,
            careerHistory: normalizedMgr.careerHistory.map((stint) =>
              stint.exitReason === 'ACTIVE' && stint.clubId === userClubRef.id
                ? {
                    ...stint,
                    matches: stint.matches + 1,
                    wins: stint.wins + (userOutcome === 'W' ? 1 : 0),
                    draws: stint.draws + (userOutcome === 'D' ? 1 : 0),
                    losses: stint.losses + (userOutcome === 'L' ? 1 : 0),
                    bestRank: stint.bestRank ? Math.min(stint.bestRank, userRank) : userRank,
                  }
                : stint
            ),
          };
        }
      }

      // Sync skillPoints if level rose during this matchday
      const prevLevel = state.managerProfile.level ?? 1;
      if (normalizedMgr.level > prevLevel) {
        normalizedMgr = {
          ...normalizedMgr,
          skillPoints: (normalizedMgr.skillPoints ?? 0) + (normalizedMgr.level - prevLevel),
        };
      }

      const boardEval = evaluateWeeklyBoardConfidence({
        board: nextBoardState,
        club: userClubRef,
        league: userLeagueObj,
        allClubs: aiClubsList,
        allLeagues: state.leagues,
        managerProfile: normalizedMgr,
        matchday: md,
        rank: userRank,
        totalTeams: userLeagueClubs.length,
        matchOutcome: userOutcome,
        isDerby: isDerbyMatch,
        derbyBoardMult,
        ffpBreachCount: state.ffpBreachCount,
        consecutiveDeficitSeasons: state.consecutiveDeficitSeasons,
      });
      nextBoardState = boardEval.nextBoard;

      if (boardEval.ultimatumJustIssued && nextBoardState.ultimatum) {
        generatedNews.unshift({
          id: `news-board-ultimatum-${md}-${state.season}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: `⚠️ ULTIMATUM DIREKSI: Raih ${nextBoardState.ultimatum.pointsRequired} Poin dalam 3 Laga!`,
          body: `Kepercayaan direksi ${userClubRef.name} jatuh ke titik kritis (${nextBoardState.confidence}/100). Anda diberi kesempatan terakhir 3 pertandingan liga atau kontrak akan diputus.`,
          isBreaking: true,
          read: false,
          relatedClubId: userClubRef.id,
        });
      } else if (boardEval.ultimatumSurvived) {
        generatedNews.unshift({
          id: `news-board-survived-${md}-${state.season}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: `Direksi Puas: Anda Selamat dari Ultimatum!`,
          body: `Performa kebangkitan tim meyakinkan direksi ${userClubRef.name} untuk mempertahankan Anda di kursi pelatih.`,
          isBreaking: true,
          read: false,
          relatedClubId: userClubRef.id,
        });
      } else if (boardEval.justSacked) {
        normalizedMgr = awardManagerXp(normalizedMgr, 0, -6);
        generatedNews.unshift({
          id: `news-board-sacked-${md}-${state.season}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: `BREAKING: ${userClubRef.name} Resmi Memecat ${normalizedMgr.name}!`,
          body: `Setelah gagal memenuhi target ultimatum, direksi ${userClubRef.name} memutus kontrak Anda. Beberapa klub telah menyiapkan tawaran darurat untuk melanjutkan karier Anda.`,
          isBreaking: true,
          read: false,
          relatedClubId: userClubRef.id,
        });
      }

      // Refresh Job Market vacancies every 4 matchdays (or when empty)
      if (md >= 4 && (md % 4 === 0 || nextJobVacancies.length === 0)) {
        const standingsByLg: Record<string, { clubId: string; rank: number }[]> = {};
        for (const lg of state.leagues) {
          const lgFixtures = fixtures.filter((f) => f.leagueId === lg.id && f.played);
          if (lgFixtures.length === 0) continue;
          const lgClubs = aiClubsList.filter((c) => c.leagueId === lg.id);
          const tbl = computeStandings(
            lgClubs.map((c) => c.id),
            fixtures.filter((f) => f.leagueId === lg.id)
          );
          standingsByLg[lg.id] = tbl.map((r, i) => ({ clubId: r.clubId, rank: i + 1 }));
        }
        nextJobVacancies = generateJobMarketVacancies(
          aiClubsList,
          state.leagues,
          standingsByLg,
          userClubRef.id,
          normalizedMgr
        );
      }

      // Point 3: AI Triggering User Player's Release Clause (real Risk vs Reward!)
      const userLgTotalMds =
        fixtures
          .filter((f) => f.leagueId === userLeagueObj.id && (f.stage === 'REGULAR' || f.stage === 'GROUP'))
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38;
      if (isTransferWindowOpen(md, state.season, userLgTotalMds, userLeagueObj.id) && Math.random() < 0.14) {
        const userSquadCount = allPlayersList.filter((p) => p.clubId === userClubRef.id && !p.loanInfo).length;
        if (userSquadCount > 16) {
          const rcCandidates = allPlayersList.filter(
            (p) =>
              p.clubId === userClubRef.id &&
              !p.loanInfo &&
              typeof p.releaseClauseEur === 'number' &&
              p.releaseClauseEur > 0 &&
              p.overall >= 72
          );
          if (rcCandidates.length > 0) {
            const target = rcCandidates[Math.floor(Math.random() * rcCandidates.length)];
            const rcFee = target.releaseClauseEur!;
            const richBuyer = aiClubsList.find(
              (c) =>
                c.id !== userClubRef.id &&
                !c.isReserveTeam &&
                c.reputation >= userClubRef.reputation + 2 &&
                c.budget >= rcFee
            );
            if (richBuyer) {
              richBuyer.budget -= rcFee;
              userClubRef.budget += rcFee;
              target.clubId = richBuyer.id;
              target.releaseClauseEur = undefined;
              target.contractYears = 4;
              // Remove from user's lineup/bench cleanly
              for (const slot of Object.keys(userClubRef.tactics.lineup)) {
                if (userClubRef.tactics.lineup[slot] === target.id) {
                  delete userClubRef.tactics.lineup[slot];
                }
              }
              userClubRef.tactics.bench = userClubRef.tactics.bench.filter((id) => id !== target.id);
              newLedgerEntries.push({
                id: `fin-rc-trigger-${md}-${target.id}`,
                season: state.season,
                matchday: md,
                category: 'TRANSFER_IN',
                label: `Release Clause Ditebus: ${target.name} → ${richBuyer.name}`,
                amountEur: rcFee,
              });
              generatedNews.unshift({
                id: `news-rc-trigger-${md}-${target.id}`,
                season: state.season,
                matchday: md,
                category: 'TRANSFER',
                title: `🚨 RELEASE CLAUSE DITEBUS! ${richBuyer.name} Bajak ${target.name}`,
                body: `${richBuyer.name} membayar penuh Release Clause ${target.name} sehingga klub tidak dapat menolak kepindahannya. Dana tebusan telah masuk langsung ke kas klub.`,
                isBreaking: true,
                read: false,
                relatedPlayerId: target.id,
                relatedClubId: richBuyer.id,
              });
            }
          }
        }
      }
    }
    Object.assign(nextManager, normalizedMgr);

    // 0) Local league champion news (ONLY for the domestic league the user plays in!)
    if (userClubRef) {
      const userLg = state.leagues.find((l) => l.id === userClubRef.leagueId);
      if (userLg) {
        const leagueChampNewsId = `news-champ-league-${userLg.id}-${state.season}`;
        const alreadyAnnounced = state.newsItems.some((n) => n.id === leagueChampNewsId);
        const userLeagueFixtures = fixtures.filter((f) => f.leagueId === userLg.id);
        const userLeagueFinished =
          userLeagueFixtures.length > 0 &&
          userLeagueFixtures.every((f) => f.played) &&
          (userLg.id !== 'idn-liga-2' || Boolean(lastSeasonResolution?.liga2Champion));

        if (!alreadyAnnounced && userLeagueFinished) {
          let champClubId: string | undefined;
          let runnerUpClubId: string | undefined;
          let champPoints: number | undefined;
          if (userLg.id === 'idn-liga-1' && lastSeasonResolution?.liga1Champion) {
            champClubId = lastSeasonResolution.liga1Champion;
          } else if (userLg.id === 'idn-liga-2' && lastSeasonResolution?.liga2Champion) {
            champClubId = lastSeasonResolution.liga2Champion;
          } else {
            const lgClubIds = aiClubsList
              .filter((c) => c.leagueId === userLg.id)
              .map((c) => c.id);
            const lgTable = computeStandings(lgClubIds, userLeagueFixtures);
            champClubId = lgTable[0]?.clubId;
            runnerUpClubId = lgTable[1]?.clubId;
            champPoints = lgTable[0]?.points;
          }
          const champClub = champClubId ? clubsById.get(champClubId) : undefined;
          const runnerClub = runnerUpClubId ? clubsById.get(runnerUpClubId) : undefined;
          if (champClub) {
            generatedNews.push({
              id: leagueChampNewsId,
              season: state.season,
              matchday: md,
              category: 'MATCH',
              title: `JUARA ${userLg.name.toUpperCase()}! ${champClub.name} Kunci Gelar Musim ${state.season}`,
              body: `${champClub.name} resmi dinobatkan sebagai juara ${userLg.name} musim ${state.season}${champPoints !== undefined ? ` dengan koleksi ${champPoints} poin` : ''}${runnerClub ? `, mengungguli ${runnerClub.name} di posisi kedua` : ''}!`,
              isBreaking: true,
              read: false,
              relatedClubId: champClub.id,
            });
          }
        }
      }
    }

    // 1) Shocking / notable AI transfer news (deduplicated & max 3 per matchday)
    const seenTransferIds = new Set<string>();
    const notableAiTransfers = aiNews
      .filter((tr) => tr.feeEur >= 200_000 || tr.type === 'FREE_AGENT')
      .sort((a, b) => b.feeEur - a.feeEur);
    for (const tr of notableAiTransfers) {
      if (seenTransferIds.size >= 3) break;
      if (seenTransferIds.has(tr.id)) continue;
      seenTransferIds.add(tr.id);
      generatedNews.push({
        id: `news-ai-tr-${tr.id}`,
        season: state.season,
        matchday: md,
        category: 'TRANSFER',
        title:
          tr.feeEur >= 500_000
            ? `BURSA MENGEJUTKAN! ${tr.playerName} Pindah ke ${tr.toClubName}`
            : `Bursa Transfer: ${tr.playerName} Menuju ${tr.toClubName}`,
        body: `${tr.playerName} (${tr.position}) resmi hengkang dari ${tr.fromClubName} menuju ${tr.toClubName}${tr.feeEur > 0 ? ' dalam kesepakatan transfer bernilai besar.' : ' secara bebas transfer.'}`,
        isBreaking: tr.feeEur >= 500_000,
        read: false,
      });
    }

    // 2) User matchday headline (big win or tough loss)
    if (userLeagueFix && userClubRef) {
      const isH = userLeagueFix.homeClubId === userClubRef.id;
      const opp = clubsById.get(isH ? userLeagueFix.awayClubId : userLeagueFix.homeClubId);
      const gf = isH ? userLeagueFix.homeGoals ?? 0 : userLeagueFix.awayGoals ?? 0;
      const ga = isH ? userLeagueFix.awayGoals ?? 0 : userLeagueFix.homeGoals ?? 0;
      if (opp && Math.abs(gf - ga) >= 3) {
        generatedNews.push({
          id: `news-match-user-${state.season}-${md}`,
          season: state.season,
          matchday: md,
          category: 'MATCH',
          title:
            gf > ga
              ? `Pesta Gol! ${userClubRef.name} Bantai ${opp.name} ${gf}–${ga}`
              : `Malam Berat: ${userClubRef.name} Takluk ${gf}–${ga} dari ${opp.name}`,
          body:
            gf > ga
              ? `Penampilan dominan ${userClubRef.name} di Pekan ${md} membuat suporter bersorak puas dan mendongkrak moral skuad.`
              : `Kekalahan telak di Pekan ${md} menjadi bahan evaluasi serius bagi staf pelatih ${userClubRef.name}.`,
          isBreaking: gf - ga >= 4,
          read: false,
          relatedClubId: userClubRef.id,
        });
      }
    }

    // 3) User squad new injury alert
    if (userClubRef) {
      const newlyInjured = getSquad(userClubRef.id).filter(
        (p) => allDeltas[p.id]?.injuryWeeksAdded && allDeltas[p.id].injuryWeeksAdded > 0
      );
      for (const inj of newlyInjured) {
        generatedNews.push({
          id: `news-inj-${state.season}-${md}-${inj.id}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: `Laporan Medis: ${inj.name} Cedera (${inj.injuryWeeks} Pekan)`,
          body: `${inj.name} (${inj.position}, OVR ${inj.overall}) mengalami cedera pada laga Pekan ${md} dan diperkirakan absen selama ${inj.injuryWeeks} pekan.`,
          read: false,
          relatedPlayerId: inj.id,
        });
      }
    }

    // 4) Expire outdated incoming offers & generate new incoming transfer offers during open window
    const nextWindowOpen = isTransferWindowOpen(
      nextMatchdayNum,
      state.season,
      userTotalMds,
      userClubRef?.leagueId
    );
    let nextIncomingOffers: IncomingTransferOffer[] = state.incomingOffers.map((o) =>
      o.status === 'PENDING' &&
      (nextMatchdayNum > o.expiresMatchday || !nextWindowOpen)
        ? { ...o, status: 'EXPIRED' as const }
        : o
    );

    if (userClubRef && !allPlayed && nextWindowOpen) {
      const sellableSquad = getSquad(userClubRef.id).filter((p) => {
        const s = state.recentlySignedPlayers[p.id];
        return !(s && s.season === state.season && nextMatchdayNum - s.matchday < 12);
      });
      const { offers: newOffers, news: offerNews } = generateIncomingOffersForUserClub(
        userClubRef,
        sellableSquad,
        aiClubsList,
        state.leagues,
        nextIncomingOffers,
        state.season,
        nextMatchdayNum,
        state.transferListedIds
      );
      if (newOffers.length > 0) {
        nextIncomingOffers = [...newOffers, ...nextIncomingOffers].slice(0, 30);
        generatedNews.push(...offerNews);
      }
    }

    // 5) Resolve completed Scouting Missions & generate Scout Reports + News
    const nextHiredScouts = state.hiredScouts.map((s) => ({ ...s }));
    const nextScoutReports = { ...state.scoutReports };
    const nextScoutHistory = [...state.scoutHistory];
    const remainingAssignments: ScoutAssignment[] = [];

    for (const sa of state.scoutAssignments) {
      if (sa.completesMatchday <= nextMatchdayNum) {
        const scout = nextHiredScouts.find((s) => s.id === sa.scoutId);
        if (scout) {
          scout.status = 'IDLE';
          if (sa.type === 'PLAYER' && sa.targetPlayerId) {
            const target = playersById.get(sa.targetPlayerId);
            if (target) {
              const rep = evaluateScoutReportForPlayer(scout, target, state.season, nextMatchdayNum);
              nextScoutReports[target.id] = rep;
              nextScoutHistory.unshift({
                id: `mission-${sa.id}-${Date.now()}`,
                type: 'PLAYER',
                scoutName: scout.name,
                scoutStars: scout.stars,
                season: state.season,
                matchday: nextMatchdayNum,
                expiresAfterSeason: getScoutExpirySeason(state.season),
                criteriaLabel: `Pantau Individu: ${target.name} (${target.position})`,
                reports: [rep],
              });
              generatedNews.push({
                id: `news-scout-p-${Date.now()}-${target.id}`,
                season: state.season,
                matchday: nextMatchdayNum,
                category: 'CLUB',
                title: `Laporan Scout (${scout.stars}★): ${target.name} (Grade ${rep.grade})`,
                body: `${scout.name} menyelesaikan pemantauan ${target.name} (${target.position}, OVR ${target.overall}). ${rep.summary}`,
                isBreaking: rep.grade === 'S',
                read: false,
                relatedPlayerId: target.id,
              });
            }
          } else if (sa.type === 'SEARCH' && state.userClubId) {
            const reports = resolveScoutSearchMission(
              scout,
              sa,
              allPlayersList,
              state.userClubId,
              state.season,
              nextMatchdayNum
            );
            for (const rep of reports) {
              nextScoutReports[rep.playerId] = rep;
            }
            const zoneTxt = sa.searchZone && sa.searchZone !== 'ALL' ? sa.searchZone : 'Semua Posisi';
            const ageTxt =
              sa.minAge || sa.maxAge
                ? `${sa.minAge ?? 16}–${sa.maxAge ?? 35}th`
                : 'Semua Usia';
            const ovrTxt =
              sa.minOvr || sa.maxOvr
                ? `OVR ${sa.minOvr ?? 45}–${sa.maxOvr ?? 99}`
                : 'Semua OVR';
            const natTxt = sa.nationality && sa.nationality !== 'ALL' ? ` • ${sa.nationality}` : '';
            nextScoutHistory.unshift({
              id: `mission-${sa.id}-${Date.now()}`,
              type: 'SEARCH',
              scoutName: scout.name,
              scoutStars: scout.stars,
              season: state.season,
              matchday: nextMatchdayNum,
              expiresAfterSeason: getScoutExpirySeason(state.season),
              criteriaLabel: `Pencarian: ${zoneTxt} • ${ageTxt} • ${ovrTxt}${natTxt}`,
              reports,
            });
            generatedNews.push({
              id: `news-scout-s-${Date.now()}-${sa.id}`,
              season: state.season,
              matchday: nextMatchdayNum,
              category: 'CLUB',
              title: `Laporan Pencarian Bakat: ${reports.length} Pemain Ditemukan`,
              body:
                reports.length > 0
                  ? `${scout.name} (${scout.stars}★) kembali dari misi pencarian dengan ${reports.length} laporan pemain baru. Buka tab Transfer → Pencari Bakat untuk melihat detail potensinya.`
                  : `${scout.name} tidak menemukan pemain yang cocok dengan kriteria pencarian kali ini.`,
              read: false,
            });
          }
        }
      } else {
        remainingAssignments.push(sa);
      }
    }

    // 6) Execute any Pending Pre-Agreement Transfers that take effect on nextMatchdayNum (e.g. MD 17)
    const remainingPendingTransfers: PendingTransfer[] = [];
    const executedPendingNews: TransferNewsItem[] = [];
    const nextRegForeignForPending = [...state.registeredForeignIds];

    for (const pt of state.pendingTransfers) {
      if (pt.effectiveSeason === state.season && pt.effectiveMatchday <= nextMatchdayNum) {
        const pl = playersById.get(pt.playerId);
        const toClub = clubsById.get(pt.toClubId);
        const fromClub = clubsById.get(pt.fromClubId);
        if (pl && toClub) {
          if (fromClub) {
            recordMidSeasonClubStint(
              pl,
              fromClub.name,
              state.season,
              nextMatchdayNum,
              nextPlayerHistoryMd
            );
            for (const [k, v] of Object.entries(fromClub.tactics.lineup)) {
              if (v === pl.id) delete fromClub.tactics.lineup[k];
            }
            fromClub.tactics.bench = fromClub.tactics.bench.filter((id) => id !== pl.id);
          }
          pl.clubId = toClub.id;
          pl.loanInfo = undefined;
          pl.wage = pt.wageEur;
          pl.contractYears = pt.contractYears;
          pl.morale = Math.min(100, pl.morale + 8);
          nextRecentlySigned[pl.id] = { season: state.season, matchday: nextMatchdayNum };

          if (
            toClub.id === state.userClubId &&
            isForeignPlayer(pl.nationality, toClub.leagueId) &&
            nextRegForeignForPending.length < getForeignPlayerLimit(toClub.leagueId) &&
            !nextRegForeignForPending.includes(pl.id)
          ) {
            nextRegForeignForPending.push(pl.id);
          }

          executedPendingNews.push({
            id: `tr-pt-${pt.id}`,
            season: state.season,
            matchday: nextMatchdayNum,
            playerName: pt.playerName,
            position: pt.position,
            fromClubName: pt.fromClubName,
            toClubName: pt.toClubName,
            feeEur: pt.feeEur,
            type: 'TRANSFER',
          });
          generatedNews.push({
            id: `news-pt-arr-${pt.id}`,
            season: state.season,
            matchday: nextMatchdayNum,
            category: 'TRANSFER',
            title: `RESMI TIBA: ${pt.playerName} Bergabung ke ${pt.toClubName}`,
            body: `Bursa transfer telah dibuka! ${pt.playerName} (${pt.position}) resmi menyelesaikan kepindahannya dari ${pt.fromClubName} ke ${pt.toClubName}.`,
            isBreaking: true,
            read: false,
            relatedPlayerId: pt.playerId,
            relatedClubId: pt.toClubId,
          });
        }
      } else {
        remainingPendingTransfers.push(pt);
      }
    }

    // Anti-Cheat Instant Bankruptcy Guard (flat -€20M, active at start of career / early season md <= 3)
    let nextInstantGameOver = state.gameOverReason;
    if (
      !nextInstantGameOver &&
      md <= 3 &&
      userClubRef &&
      userClubRef.budget <= INSTANT_BANKRUPTCY_THRESHOLD_EUR
    ) {
      nextInstantGameOver = `PAILIT INSTAN! Kas klub ${userClubRef.name} jatuh melewati batas kritis (-€20M) di awal musim karena beban gaji skuad yang tidak wajar.`;
    }

    // Update each club's recentForm (last 5 league match results) for Match Engine form weight
    for (const f of fixtures) {
      if (f.matchday !== md || !f.played || f.homeGoals === undefined || f.awayGoals === undefined) continue;
      const hc = clubsById.get(f.homeClubId);
      const ac = clubsById.get(f.awayClubId);
      const hRes: 'W' | 'D' | 'L' =
        f.homeGoals > f.awayGoals ? 'W' : f.homeGoals < f.awayGoals ? 'L' : 'D';
      const aRes: 'W' | 'D' | 'L' =
        f.awayGoals > f.homeGoals ? 'W' : f.awayGoals < f.homeGoals ? 'L' : 'D';
      if (hc) hc.recentForm = [...(hc.recentForm ?? []), hRes].slice(-5);
      if (ac) ac.recentForm = [...(ac.recentForm ?? []), aRes].slice(-5);
    }

    // Tick calendar-based facility & stadium sector construction projects
    const remainingConstructionProjects: typeof state.constructionProjects = [];
    for (const rawProj of state.constructionProjects) {
      const nextRem = rawProj.remainingWeeks - 1;
      if (nextRem <= 0 && userClubRef) {
        if (rawProj.targetType === 'STADIUM_SECTOR' && rawProj.sectorId) {
          const sectors = { ...ensureStadiumSectors(userClubRef) };
          sectors[rawProj.sectorId] = rawProj.toLevel;
          userClubRef.stadiumSectors = sectors;
          userClubRef.stadiumCapacity = computeTotalSectorCapacity(sectors);
          userClubRef.facilities = {
            ...userClubRef.facilities,
            stadium: computeEquivalentStadiumLevel(sectors),
          };
          applyConstructionCompleteFanBoost(userClubRef, true, rawProj.label);
        } else if (rawProj.targetType === 'PITCH') {
          userClubRef.pitchQuality = rawProj.toLevel;
          applyConstructionCompleteFanBoost(userClubRef, false, rawProj.label);
        } else if (rawProj.targetType === 'CAMPUS_BUILDING' && rawProj.buildingId) {
          const buildings = { ...ensureClubCampusBuildings(userClubRef) };
          buildings[rawProj.buildingId] = rawProj.toLevel;
          userClubRef.campusBuildings = buildings;
          const campus = CAMPUS_BUILDING_META[rawProj.buildingId].campus;
          const eqLv = computeEquivalentCampusLevel(buildings, campus);
          const facField =
            campus === 'TRAINING' ? 'training' : campus === 'ACADEMY' ? 'academy' : 'commercial';
          userClubRef.facilities = {
            ...userClubRef.facilities,
            [facField]: eqLv,
          };
          applyConstructionCompleteFanBoost(userClubRef, false, rawProj.label);
        } else if (rawProj.targetType === 'FACILITY' && rawProj.facilityKey) {
          const fk = rawProj.facilityKey;
          if (fk === 'stadium') {
            userClubRef.stadiumCapacity = computeNextStadiumCapacity(
              userClubRef.stadiumCapacity ?? 15_000,
              rawProj.fromLevel
            );
          }
          userClubRef.facilities = {
            ...userClubRef.facilities,
            [fk]: rawProj.toLevel,
          };
          applyConstructionCompleteFanBoost(userClubRef, false, rawProj.label);
        }
        generatedNews.push({
          id: `news-proj-done-${rawProj.id}`,
          season: state.season,
          matchday: nextMatchdayNum,
          category: 'CLUB',
          title: `PROYEK RAMPUNG: ${rawProj.label} Resmi Dibuka!`,
          body: `Pembangunan ${rawProj.label} telah selesai sesuai jadwal kalender (${rawProj.totalWeeks} pekan). Fasilitas kini aktif penuh dan disambut antusias oleh suporter!`,
          isBreaking: true,
          read: false,
          relatedClubId: userClubRef.id,
        });
      } else {
        remainingConstructionProjects.push({ ...rawProj, remainingWeeks: Math.max(1, nextRem) });
      }
    }

    // Tick Position Retraining Programs (powered by Tactical & Video Analysis Hub)
    const remainingPositionPrograms: typeof state.positionTrainingPrograms = [];
    for (const prog of state.positionTrainingPrograms) {
      const targetPlayer = allPlayersList.find(
        (p) => p.id === prog.playerId && p.clubId === state.userClubId
      );
      if (!targetPlayer) continue;
      const nextRem = prog.remainingWeeks - 1;
      if (nextRem <= 0) {
        if (
          targetPlayer.position !== prog.targetPosition &&
          !targetPlayer.secondaryPositions.includes(prog.targetPosition)
        ) {
          targetPlayer.secondaryPositions = [
            ...targetPlayer.secondaryPositions,
            prog.targetPosition,
          ];
        }
        targetPlayer.adaptability = Math.min(98, targetPlayer.adaptability + 2);
        generatedNews.push({
          id: `news-retrain-done-${prog.id}`,
          season: state.season,
          matchday: nextMatchdayNum,
          category: 'CLUB',
          title: `LATIHAN POSISI SELESAI: ${targetPlayer.name} Fasih di ${prog.targetPosition}!`,
          body: `${targetPlayer.name} telah menyelesaikan program latihan posisi alternatif (${prog.totalWeeks} pekan) dan kini memiliki posisi sekunder ${prog.targetPosition} (Adaptability +2).`,
          isBreaking: false,
          read: false,
          relatedPlayerId: targetPlayer.id,
          relatedClubId: state.userClubId ?? undefined,
        });
      } else {
        remainingPositionPrograms.push({ ...prog, remainingWeeks: Math.max(1, nextRem) });
      }
    }

    // Simulate lightweight U-21 Development League for user's current domestic league
    const staffEffectsMd = getClubStaffEffects(state.clubStaff);
    let nextYouthLeague = state.youthLeague;
    let nextYouthProspectsMd = state.youthProspects;
    if (nextYouthLeague && userClubRef) {
      const u21AssignedSet = new Set(state.u21AssignedPlayerIds);
      const u21Seniors = allPlayersList.filter(
        (p) => p.clubId === userClubRef.id && p.age <= 21 && u21AssignedSet.has(p.id)
      );
      const ylRes = simulateYouthLeagueMatchday(
        nextYouthLeague,
        md,
        clubsById,
        userClubRef.id,
        nextYouthProspectsMd,
        u21Seniors,
        staffEffectsMd.headOfYouthOvr
      );
      nextYouthLeague = ylRes.nextYouthLeague;
      nextYouthProspectsMd = ylRes.nextProspects;
      for (const hl of ylRes.highlights) {
        generatedNews.push({
          id: `news-u21-${md}-${Math.random().toString(36).slice(2, 7)}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: hl.title,
          body: hl.body,
          isBreaking: ylRes.userWonTitle,
          read: false,
          relatedClubId: userClubRef.id,
        });
      }
      if (ylRes.userWonTitle) {
        userClubRef.fanHappiness = Math.min(100, (userClubRef.fanHappiness ?? 68) + 6);
      }
    }

    // Commercial Director Auto-Accept Sponsors delegation (if enabled & Commercial Director hired)
    let nextSponsorContractsMd = state.sponsorContracts;
    if (
      userClubRef &&
      state.clubStaff.COMMERCIAL_DIRECTOR &&
      state.staffAutomation.commercialAutoAcceptSponsors
    ) {
      const strat = state.staffAutomation.commercialSponsorStrategy;
      const stratIdx = strat === 'SAFE' ? 0 : strat === 'BALANCED' ? 1 : 2;
      const userLeagueRef = state.leagues.find((l) => l.id === userClubRef.leagueId);
      const userCountryRef = getCountryByLeagueId(userClubRef.leagueId);
      const tier1LeagueRef = state.leagues.find((l) => l.id === userCountryRef.tier1LeagueId);
      const updatedContracts = { ...nextSponsorContractsMd };
      let autoSignedSponsors = 0;
      for (const slot of ALL_SPONSOR_SLOTS) {
        if (updatedContracts[slot]) continue;
        if (!isSponsorSlotUnlocked(userClubRef, slot)) continue;
        const offers = generateSponsorOffersForSlot(
          userClubRef,
          slot,
          trophyCount,
          state.season,
          seasonNumber,
          clubRankMultById.get(userClubRef.id) ?? 1.0,
          userLeagueRef?.name,
          tier1LeagueRef?.name,
          undefined,
          staffEffectsMd.commercialSponsorMult
        );
        const pick = offers[stratIdx] ?? offers[0];
        if (pick) {
          updatedContracts[slot] = { ...pick, signedSeason: state.season };
          autoSignedSponsors += 1;
        }
      }
      if (autoSignedSponsors > 0) {
        nextSponsorContractsMd = updatedContracts;
        generatedNews.push({
          id: `news-comm-auto-${md}`,
          season: state.season,
          matchday: md,
          category: 'CLUB',
          title: `Direktur Komersial Menandatangani ${autoSignedSponsors} Kontrak Sponsor`,
          body: `${state.clubStaff.COMMERCIAL_DIRECTOR.name} (OVR ${state.clubStaff.COMMERCIAL_DIRECTOR.ovr}) otomatis mengamankan ${autoSignedSponsors} slot sponsor kosong dengan strategi ${strat}.`,
          isBreaking: false,
          read: false,
          relatedClubId: userClubRef.id,
        });
      }
    }

    // Director of Football Auto-Handle Transfer delegation (during open windows, when enabled & DoF hired)
    if (
      userClubRef &&
      state.clubStaff.DIRECTOR_OF_FOOTBALL &&
      state.staffAutomation.dofAutoTransfer &&
      isTransferWindowOpen(md, state.season) &&
      !state.ffpEmbargoActive
    ) {
      const dof = state.clubStaff.DIRECTOR_OF_FOOTBALL;
      const userSquadNow = allPlayersList.filter((p) => p.clubId === userClubRef.id);
      const maxSpend = Math.floor(
        userClubRef.budget * (state.staffAutomation.dofMaxBudgetSharePct / 100)
      );
      // 1) Auto-accept strong incoming offers for transfer-listed players
      if (state.staffAutomation.dofAutoSellListed && userSquadNow.length > 22) {
        const listedSet = new Set(state.transferListedIds);
        for (const off of nextIncomingOffers) {
          if (
            off.status === 'PENDING' &&
            off.offerType !== 'LOAN' &&
            listedSet.has(off.playerId) &&
            off.offerFeeEur >= off.marketValueEur * 0.92
          ) {
            const pl = allPlayersList.find((p) => p.id === off.playerId && p.clubId === userClubRef.id);
            if (!pl) continue;
            off.status = 'ACCEPTED';
            userClubRef.budget += off.offerFeeEur;
            pl.clubId = off.fromClubId === 'external-abroad' ? null : off.fromClubId;
            newLedgerEntries.push({
              id: `fin-dof-sell-${md}-${pl.id}`,
              season: state.season,
              matchday: md,
              category: 'TRANSFER_OUT',
              label: `Jual Pemain: ${pl.name} (DoF)`,
              amountEur: off.offerFeeEur,
            });
            generatedNews.push({
              id: `news-dof-sell-${md}-${pl.id}`,
              season: state.season,
              matchday: md,
              category: 'TRANSFER',
              title: `DoF Menjual ${pl.name} ke ${off.fromClubName}`,
              body: `${dof.name} (OVR ${dof.ovr}) menerima tawaran bagus untuk pemain daftar jual ${pl.name}.`,
              isBreaking: false,
              read: false,
              relatedPlayerId: pl.id,
            });
            break;
          }
        }
      }
      // 2) Auto-buy 1 urgent-need player per open window week if budget allows
      if (maxSpend >= 150_000 && userSquadNow.length < 30 && md % 2 === 1) {
        const needs = analyzeSquadNeeds(userSquadNow);
        const foreignLimit = getForeignPlayerLimit(userClubRef.leagueId);
        const curForeign = userSquadNow.filter((p) =>
          isForeignPlayer(p.nationality, userClubRef.leagueId)
        ).length;
        const avgTop11 =
          userSquadNow.length > 0
            ? [...userSquadNow]
                .sort((a, b) => b.overall - a.overall)
                .slice(0, 11)
                .reduce((s, p) => s + p.overall, 0) / Math.min(11, userSquadNow.length)
            : userClubRef.reputation;
        const target = allPlayersList
          .filter((p) => {
            if (!p.clubId || p.clubId === userClubRef.id || p.loanInfo) return false;
            if (p.overall < Math.round(avgTop11) - 1 || p.overall > userClubRef.reputation + 9) return false;
            if (isForeignPlayer(p.nationality, userClubRef.leagueId) && curForeign >= foreignLimit) {
              return false;
            }
            const seller = clubsById.get(p.clubId);
            if (!seller) return false;
            const ask = computeSellerAskingPriceEur(p, seller, staffEffectsMd.dofBuyDiscountMult);
            return ask <= maxSpend && p.wage <= userClubRef.wageBudget * 0.18;
          })
          .sort((a, b) => {
            const aUrg = needs.urgentPositions.has(a.position) ? 10 : needs.neededPositions.has(a.position) ? 5 : 0;
            const bUrg = needs.urgentPositions.has(b.position) ? 10 : needs.neededPositions.has(b.position) ? 5 : 0;
            return b.overall + bUrg - (a.overall + aUrg);
          })[0];

        if (target && target.clubId) {
          const seller = clubsById.get(target.clubId);
          if (seller) {
            const fee = computeSellerAskingPriceEur(target, seller, staffEffectsMd.dofBuyDiscountMult);
            if (userClubRef.budget >= fee) {
              userClubRef.budget -= fee;
              seller.budget += fee;
              target.clubId = userClubRef.id;
              target.contractYears = 3;
              newLedgerEntries.push({
                id: `fin-dof-buy-${md}-${target.id}`,
                season: state.season,
                matchday: md,
                category: 'TRANSFER_IN',
                label: `Beli Pemain: ${target.name} (DoF)`,
                amountEur: -fee,
              });
              generatedNews.push({
                id: `news-dof-buy-${md}-${target.id}`,
                season: state.season,
                matchday: md,
                category: 'TRANSFER',
                title: `REKRUTAN DoF: ${target.name} (${target.position}, OVR ${target.overall})`,
                body: `Direktur Sepak Bola ${dof.name} mendatangkan ${target.name} dari ${seller.name} untuk menambal kebutuhan skuad.`,
                isBreaking: true,
                read: false,
                relatedPlayerId: target.id,
              });
            }
          }
        }
      }
    }

    const clubIdByNameMd = new Map(aiClubsList.map((c) => [c.name, c.id]));
    const nextClubTransferArchive = appendTransfersToArchive(
      state.clubTransferArchive,
      [...executedPendingNews, ...aiNews],
      clubIdByNameMd
    );

    set({
      clubs: aiClubsList,
      players: allPlayersList,
      playerHistory: nextPlayerHistoryMd,
      fixtures,
      currentMatchday: nextMatchdayNum,
      lastSeasonResolution,
      bankLoans: updatedLoans,
      weeklySnapshots: nextSnapshots.slice(-100),
      managerProfile: nextManager,
      jobOffers: nextJobOffers,
      jobVacancies: nextJobVacancies,
      boardState: nextBoardState,
      clubSpendBySeason: nextClubSpend,
      clubTransferArchive: nextClubTransferArchive,
      cupMatches: nextCupMatches,
      afcTournaments: nextAfcTournaments,
      afcChampionsHistory: nextAfcChampionsHistory,
      uefaTournaments: nextUefaTournaments,
      uefaChampionsHistory: nextUefaChampionsHistory,
      hiredScouts: nextHiredScouts,
      scoutAssignments: remainingAssignments,
      scoutReports: nextScoutReports,
      gameOverReason: nextInstantGameOver,
      scoutHistory: nextScoutHistory.slice(0, 40),
      pendingTransfers: remainingPendingTransfers,
      registeredForeignIds: nextRegForeignForPending,
      recentlySignedPlayers: nextRecentlySigned,
      constructionProjects: remainingConstructionProjects,
      positionTrainingPrograms: remainingPositionPrograms,
      youthLeague: nextYouthLeague,
      youthProspects: nextYouthProspectsMd,
      sponsorContracts: nextSponsorContractsMd,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      transferNews: [...executedPendingNews, ...aiNews, ...state.transferNews].slice(0, 350),
      newsItems: [...generatedNews, ...state.newsItems].slice(0, 80),
      incomingOffers: nextIncomingOffers,
    });

    // Non-blocking debounced background save so matchday progression stays instant even after 50+ seasons
    schedulePersist(() => get().persistCurrentCareer(), 1000);
  },
});

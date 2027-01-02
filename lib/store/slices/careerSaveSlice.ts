import type { StateCreator } from 'zustand';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
  createInitialAfcCoefficients,
} from '@/lib/competition/afcCoefficientEngine';
import {
  generateAfcTournaments,
} from '@/lib/competition/afcContinentalEngine';
import {
  createInitialUefaCoefficients,
} from '@/lib/competition/uefaCoefficientEngine';
import {
  buildInitialAfcChampionsHistory,
  buildInitialUefaChampionsHistory,
  mergeChampionsHistory,
} from '@/lib/competition/continentalHistorySeed';
import {
  generateUefaTournaments,
} from '@/lib/competition/uefaContinentalEngine';

import {
  computeClubPowerRankings,
} from '@/lib/competition/clubRankingEngine';
import {
  generateLeagueRegularFixtures,
} from '@/lib/competition/competitionEngine';

import {
  AFC_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryLeagueIds,
} from '@/lib/constants/countries';

import {
  navigateTo,
  setLastActiveSaveId,
} from '@/lib/navigation/routes';

import {
  clearCustomDbPatch,
  deleteCareerFromDexie,
  extractSaveSlotSummary,
  listSaveSlots,
  loadCareerFromDexie,
  loadCustomDbPatch,
  saveCareerToDexie,
  saveCustomDbPatch,
  type SaveSlotRecord,
  type SaveSlotSummary,
} from '@/lib/db/dexie';
import {
  applyCustomDbPatch,
  applySafeDbPatchToActiveCareer,
  createEmptyCustomDbPatch,
  getEffectiveDomesticCups,
  isPatchNonEmpty,
  type CustomDbPatch,
} from '@/lib/db/customDbPatch';
import {
  buildCountryNamePools,
  createInitialBoardState,
  DEFAULT_AUTO_RENEW_CONFIG,
  DEFAULT_AUTO_TRANSFER_LIST_CONFIG,
  DEFAULT_MATCH_BONUS_CONFIG,
  DEFAULT_STAFF_AUTOMATION,
  ensureBoardState,
  ensureManagerProfileDefaults,
  ensureMinimumSquadSizes,
  generateAvailableStaffPool,
  generateBalancedYouthSquad,
  generateDomesticCupsMatches,
  generatePreSeasonFriendlies,
  generateYouthLeagueForUserLeague,
  generateYouthProspects,
  getDefaultTicketPrices,
  isForeignPlayer,
  maintainAnnualYouthPopulation,
  repairMismatchedAngloFillerNames,
} from '@/lib/engine/managementEngine';

import {
  type Club,
  type Fixture,
  type PitchBossDatabase,
} from '@/lib/types/game';

import type { GameState } from '../types';
import {
  loadStoredSettings,
  applyThemeToDom,
  cleanPlayerName,
  autoRegisterForeignPlayers,
  getSimulatedLeagueIds,
  normalizeBalancedWages,
  SAVE_SCHEMA_VERSION,
  storeRuntime,
  cancelPendingPersist,
  flushPendingPersist,
  computeExpectedLeagueCounts,
  repairLeagueParticipantCounts,
  prunePlayerHistoryForActive,
  pruneClubSpendBySeason,
  pruneScoutReportsForActive,
  pruneRecentlySigned,
  pruneClubFinishHistory,
  buildSaveSlotRecord,
  DEFAULT_MANAGER,
  INITIAL_LEAGUE_CHAMPIONS,
} from '../storeHelpers';
import {
  compressJsonToGzip,
  decompressSavePayload,
} from '@/lib/utils/saveCompression';

export type SlicePick = Pick<GameState, 'initApp' | 'ensureBaseDbLoaded' | 'saveGlobalDbPatch' | 'resetGlobalDbPatch' | 'applyDbPatchToActiveCareer' | 'startNewCareer' | 'createCustomClubCareer' | 'loadCareer' | 'deleteCareer' | 'exitToClubPicker' | 'persistCurrentCareer' | 'exportActiveSaveJson' | 'exportActiveSaveCompressed' | 'importSaveJson'>;

export const createCareerSaveSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  initApp: async () => {
    if (get().appInitialized) return;
    if (storeRuntime.initAppPromise) return storeRuntime.initAppPromise;
    const stored = loadStoredSettings();
    applyThemeToDom(stored.theme);
    set({ ...stored, baseDbError: null });

    storeRuntime.initAppPromise = (async () => {
      try {
        const [saves, storedPatch] = await Promise.all([
          listSaveSlots().catch(() => [] as SaveSlotSummary[]),
          loadCustomDbPatch().catch(() => null),
        ]);
        const activePatch = storedPatch ?? createEmptyCustomDbPatch();
        set({
          customDbPatch: activePatch,
          saveSlots: saves,
          appInitialized: true,
        });
      } catch (err) {
        set({
          appInitialized: true,
          baseDbError: err instanceof Error ? err.message : 'Gagal inisialisasi aplikasi',
        });
      } finally {
        storeRuntime.initAppPromise = null;
      }
    })();

    return storeRuntime.initAppPromise;
  },

  ensureBaseDbLoaded: async () => {
    if (get().baseDb && get().rawBaseDb) return;
    if (storeRuntime.baseDbLoadPromise) return storeRuntime.baseDbLoadPromise;

    // Ensure settings, saveSlots, and customDbPatch are loaded first
    if (!get().appInitialized) {
      await get().initApp();
    }

    set({ loadingBaseDb: true, baseDbError: null });

    storeRuntime.baseDbLoadPromise = (async () => {
      try {
        const activePatch = get().customDbPatch ?? createEmptyCustomDbPatch();
        // Query param bypasses legacy v4 SW cache-first entry for /data/packs/index.json
        const manifestResp = await fetch('/data/packs/index.json?v=2.0.0', {
          cache: 'no-cache',
        });

        if (manifestResp.ok) {
          const manifest = (await manifestResp.json()) as {
            version: string;
            season: string;
            generatedAt: string;
            packs: { code: string; file: string }[];
          };
          const packVersion = encodeURIComponent(manifest.generatedAt || manifest.version);
          const packResponses = await Promise.all(
            manifest.packs.map((pk) =>
              fetch(`${pk.file}?v=${packVersion}`).then((r) => {
                if (!r.ok) throw new Error(`Gagal memuat pack ${pk.code} (HTTP ${r.status})`);
                return r.json();
              })
            )
          );
          const combined: PitchBossDatabase = {
            version: manifest.version,
            season: manifest.season,
            generatedAt: manifest.generatedAt,
            leagues: packResponses.flatMap((p) => p.leagues),
            clubs: packResponses.flatMap((p) => p.clubs),
            players: packResponses.flatMap((p) => p.players),
          };
          set({
            rawBaseDb: combined,
            baseDb: applyCustomDbPatch(combined, activePatch),
            loadingBaseDb: false,
          });
          return;
        }

        // Fallback to single Indonesia database.json
        const resp = await fetch('/data/database.json');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = await resp.json();
        const { DatabaseSchema } = await import('@/lib/types/gameSchemas');
        const parsed = DatabaseSchema.parse(json);
        set({
          rawBaseDb: parsed,
          baseDb: applyCustomDbPatch(parsed, activePatch),
          loadingBaseDb: false,
        });
      } catch (err) {
        set({
          loadingBaseDb: false,
          baseDbError: err instanceof Error ? err.message : 'Gagal memuat database liga',
        });
      } finally {
        storeRuntime.baseDbLoadPromise = null;
      }
    })();

    return storeRuntime.baseDbLoadPromise;
  },

  saveGlobalDbPatch: async (patch) => {
    const stamped: CustomDbPatch = {
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await saveCustomDbPatch(stamped);
    const raw = get().rawBaseDb;
    set({
      customDbPatch: stamped,
      baseDb: raw ? applyCustomDbPatch(raw, stamped) : get().baseDb,
    });
  },

  resetGlobalDbPatch: async () => {
    await clearCustomDbPatch();
    const empty = createEmptyCustomDbPatch();
    const raw = get().rawBaseDb;
    set({
      customDbPatch: empty,
      baseDb: raw ? structuredClone(raw) : get().baseDb,
    });
  },

  applyDbPatchToActiveCareer: async (patchOverride) => {
    const s = get();
    const isEn = s.language === 'en';
    if (!s.userClubId) {
      return {
        ok: false,
        message: isEn
          ? 'No active career is currently running.'
          : 'Tidak ada karier aktif yang sedang berjalan.',
      };
    }
    const patch = patchOverride ?? s.customDbPatch;
    const res = applySafeDbPatchToActiveCareer(
      {
        leagues: s.leagues,
        clubs: s.clubs,
        players: s.players,
        domesticCupConfigs: s.domesticCupConfigs,
        continentalConfigs: s.continentalConfigs,
        afcTournaments: s.afcTournaments,
      },
      patch
    );
    set({
      leagues: res.leagues,
      clubs: res.clubs,
      players: res.players,
      domesticCupConfigs: res.domesticCupConfigs,
      continentalConfigs: res.continentalConfigs,
      afcTournaments: res.afcTournaments,
      isCustomDb: true,
    });
    await get().persistCurrentCareer();
    const { leagues, cups, continental, clubs, players, addedPlayers } = res.counts;
    const total = leagues + cups + continental + clubs + players + addedPlayers;
    if (total === 0) {
      return {
        ok: true,
        message: isEn
          ? 'No league/cup/continental/club/player changes to save.'
          : 'Belum ada perubahan liga/piala/kontinental/klub/pemain yang disimpan.',
      };
    }
    const parts: string[] = [];
    if (leagues > 0) parts.push(isEn ? `${leagues} league(s)` : `${leagues} liga`);
    if (cups > 0) parts.push(isEn ? `${cups} cup(s)` : `${cups} piala`);
    if (continental > 0) parts.push(isEn ? `${continental} continental` : `${continental} kontinental`);
    if (clubs > 0) parts.push(isEn ? `${clubs} club(s)` : `${clubs} klub`);
    if (players > 0) parts.push(isEn ? `${players} edited player(s)` : `${players} pemain diedit`);
    if (addedPlayers > 0) parts.push(isEn ? `${addedPlayers} new player(s)` : `${addedPlayers} pemain baru`);
    return {
      ok: true,
      message: isEn
        ? `Saved to active career (${parts.join(', ')}).`
        : `Berhasil disimpan ke karier aktif (${parts.join(', ')}).`,
    };
  },

  startNewCareer: async (clubId, managerName) => {
    const baseDb = get().baseDb;
    if (!baseDb) return;

    const leagues = structuredClone(baseDb.leagues);
    const clubs = structuredClone(baseDb.clubs);
    const players = structuredClone(baseDb.players);
    // Build nationality-authentic name pools FIRST before generating any squad-filler regens!
    buildCountryNamePools(players);
    ensureMinimumSquadSizes(clubs, players, baseDb.season, clubId, false);
    normalizeBalancedWages(clubs, players, clubId, true);

    const userClubObj = clubs.find((c) => c.id === clubId);
    const userCountry = userClubObj ? getCountryByLeagueId(userClubObj.leagueId) : AFC_COUNTRIES[0];
    const userCountryLeagueSet = new Set(getCountryLeagueIds(userCountry));
    const countryClubs = clubs.filter((c) => userCountryLeagueSet.has(c.leagueId));
    const initialProspects = userClubObj ? generateBalancedYouthSquad(userClubObj, 12) : [];
    const defaultTicket = userClubObj?.leagueId.endsWith('-liga-1') ? 7.0 : 5.75;
    const initialRegForeign = userClubObj
      ? autoRegisterForeignPlayers(players, clubId, userClubObj.leagueId)
      : [];
    const activePatch = get().customDbPatch;
    const initialCupConfigs = getEffectiveDomesticCups(userCountry.code, activePatch);
    const initialCup = generateDomesticCupsMatches(countryClubs, initialCupConfigs, clubId);
    const activeConf = getCountryConfederation(userCountry);
    const initialCoeff = createInitialAfcCoefficients();
    const initialUefaCoeff = createInitialUefaCoefficients();
    const initialSlots = buildDynamicSlotsByLeague(
      computeAfcCoefficientRankings(initialCoeff, [], clubs)
    );
    const initialAfc =
      activeConf === 'AFC'
        ? generateAfcTournaments(
            baseDb.season,
            clubs,
            undefined,
            initialSlots,
            activePatch.continentalConfigs
          )
        : [];
    const initialUefa =
      activeConf === 'UEFA'
        ? (() => {
            const bundle = generateUefaTournaments(baseDb.season, clubs, initialUefaCoeff);
            return [bundle.ucl, bundle.uel, bundle.uecl, bundle.superCup];
          })()
        : [];

    // Lightweight simulation: only generate fixtures for user's country + leagues with clubs in active confederation's main stage
    const simLeagueIds = getSimulatedLeagueIds(leagues, clubs, clubId, initialAfc, initialUefa);
    const fixtures: Fixture[] = [];
    for (const league of leagues) {
      if (!simLeagueIds.has(league.id)) continue;
      const leagueClubIds = clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
      fixtures.push(...generateLeagueRegularFixtures(league, leagueClubIds));
    }

    const saveId = `save-${clubId}-${Date.now()}`;
    set({
      saveId,
      isCustomDb: isPatchNonEmpty(activePatch),
      domesticCupConfigs: structuredClone(activePatch.cupConfigs ?? {}),
      continentalConfigs: structuredClone(activePatch.continentalConfigs ?? {}),
      season: baseDb.season,
      currentMatchday: 1,
      userClubId: clubId,
      leagues,
      clubs,
      players,
      fixtures,
      lastSeasonResolution: null,
      trainingFocus: 'BALANCED',
      autoPickMode: 'OVR',
      youthProspects: initialProspects,
      transferNews: [],
      newsItems: userClubObj
        ? [
            {
              id: `news-welcome-${Date.now()}`,
              season: baseDb.season,
              matchday: 1,
              category: 'CLUB',
              title: `Selamat Datang di ${userClubObj.name}!`,
              body: `Manajemen ${userClubObj.name} resmi menunjuk ${managerName?.trim() || 'Pelatih Kepala'} untuk memimpin klub di musim ${baseDb.season}. Bursa transfer Pekan 1–4 telah dibuka!`,
              isBreaking: true,
              read: false,
              relatedClubId: userClubObj.id,
            },
          ]
        : [],
      incomingOffers: [],
      ticketPriceEur: defaultTicket,
      ticketPrices: userClubObj
        ? getDefaultTicketPrices(userClubObj.leagueId)
        : { league: 7.0, cup: 8.0, international: 14.0 },
      wageAllocationPct: 40,
      autoRenewConfig: { ...DEFAULT_AUTO_RENEW_CONFIG },
      matchBonusConfig: { ...DEFAULT_MATCH_BONUS_CONFIG },
      constructionProjects: [],
      positionTrainingPrograms: [],
      clubStaff: {},
      availableStaff: generateAvailableStaffPool(
        baseDb.season,
        userClubObj ? getCountryByLeagueId(userClubObj.leagueId).fifaCode : undefined
      ),
      staffAutomation: { ...DEFAULT_STAFF_AUTOMATION },
      youthLeague: (() => {
        const ul = leagues.find((l) => l.id === userClubObj?.leagueId);
        return ul
          ? generateYouthLeagueForUserLeague(
              ul,
              clubs.filter((c) => c.leagueId === ul.id),
              baseDb.season
            )
          : null;
      })(),
      u21AssignedPlayerIds: [],
  autoTransferListConfig: { ...DEFAULT_AUTO_TRANSFER_LIST_CONFIG },
      friendlyMatches: userClubObj ? generatePreSeasonFriendlies(userClubObj, clubs, baseDb.season) : [],
      clubSpendBySeason: {},
      sponsorTier: 'BALANCED',
      sponsorContracts: {},
      bankLoans: [],
      financeLedger: [],
      seasonHistory: [],
      clubFinishHistory: {},
      clubTransferArchive: {},
      leagueChampionsHistory: [...INITIAL_LEAGUE_CHAMPIONS],
      playerHistory: {},
      registeredForeignIds: initialRegForeign,
      weeklySnapshots: userClubObj
        ? [{ season: baseDb.season, matchday: 0, rank: 1, budgetEur: userClubObj.budget }]
        : [],
      managerProfile: ensureManagerProfileDefaults(
        {
          ...DEFAULT_MANAGER,
          name: managerName?.trim() || 'Pelatih Kepala',
          reputation: userClubObj ? Math.max(55, userClubObj.reputation - 8) : 60,
          clubsManaged: userClubObj ? [userClubObj.name] : [],
        },
        userClubObj,
        leagues.find((l) => l.id === userClubObj?.leagueId),
        baseDb.season
      ),
      jobOffers: [],
      jobVacancies: [],
      appliedJobClubIds: [],
      boardState: userClubObj
        ? createInitialBoardState(
            userClubObj,
            leagues.find((l) => l.id === userClubObj.leagueId),
            clubs.filter((c) => c.leagueId === userClubObj.leagueId),
            baseDb.season
          )
        : null,
      dynamicRivalries: {},
      deadlineDayCompletedKeys: [],
      activeDeadlineDay: null,
      activeBiddingWar: null,
      cupMatches: initialCup,
      afcTournaments: initialAfc,
      afcChampionsHistory: buildInitialAfcChampionsHistory(clubs),
      afcCoefficients: initialCoeff,
      uefaTournaments: initialUefa,
      uefaChampionsHistory: buildInitialUefaChampionsHistory(clubs),
      uefaCoefficients: initialUefaCoeff,
      activeConfederation: activeConf,
      clubRankings: computeClubPowerRankings({
        clubs,
        players,
        leagues,
        fixtures,
        afcTournaments: initialAfc,
        afcChampionsHistory: [],
        leagueChampionsHistory: [...INITIAL_LEAGUE_CHAMPIONS],
        afcCoefficients: initialCoeff,
      }),
      consecutiveDeficitSeasons: 0,
      gameOverReason: null,
      activeTab: 'dashboard',
      expectedLeagueCounts: computeExpectedLeagueCounts(baseDb.clubs),
      // Free heavy baseDb copies from RAM while playing an active career
      rawBaseDb: null,
      baseDb: null,
    });

    await get().persistCurrentCareer();
    setLastActiveSaveId(get().saveId);
    navigateTo('/dashboard');
  },

  createCustomClubCareer: async (input) => {
    const baseDb = get().baseDb;
    if (!baseDb) return;

    const leagues = structuredClone(baseDb.leagues);
    const clubs = structuredClone(baseDb.clubs);
    const players = structuredClone(baseDb.players);
    // Replace the lowest-reputation Liga 2 East club so league stays exactly 20 clubs (10 West, 10 East)
    const liga2 = leagues.find((l) => l.id === 'idn-liga-2');
    const replacedClub = clubs.find((c) => c.id === 'persipal') ?? clubs[clubs.length - 1];
    buildCountryNamePools(players);
    normalizeBalancedWages(clubs, players, replacedClub?.id, true);
    const customId = `custom-${Date.now()}`;

    const customClub: Club = {
      ...structuredClone(replacedClub),
      id: customId,
      name: input.name.trim(),
      shortCode: input.shortCode.trim().toUpperCase().slice(0, 4) || 'CST',
      city: input.city.trim() || 'Jakarta',
      stadiumName: input.stadiumName.trim() || `Stadion ${input.name.trim()}`,
      stadiumCapacity: 15000,
      logoUrl: undefined, // Uses SVG Crest Generator automatically!
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      reputation: 60,
      budget: 280_000,
      facilities: { stadium: 1, training: 1, academy: 1 },
    };

    const nextClubs = clubs.map((c) => (c.id === replacedClub.id ? customClub : c));
    const nextPlayers = players.map((p) =>
      p.clubId === replacedClub.id ? { ...p, clubId: customId } : p
    );
    ensureMinimumSquadSizes(nextClubs, nextPlayers, baseDb.season, customId, false);

    if (liga2?.groups) {
      for (const g of liga2.groups) {
        g.clubIds = g.clubIds.map((id) => (id === replacedClub.id ? customId : id));
      }
    }

    const initialProspects = generateBalancedYouthSquad(customClub, 12);
    const initialRegForeign = autoRegisterForeignPlayers(nextPlayers, customId, customClub.leagueId);
    const customCountry = getCountryByLeagueId(customClub.leagueId);
    const customLeagueSet = new Set(getCountryLeagueIds(customCountry));
    const customCountryClubs = nextClubs.filter((c) => customLeagueSet.has(c.leagueId));
    const initialCupConfigs = getEffectiveDomesticCups(customCountry.code, get().customDbPatch);
    const initialCup = generateDomesticCupsMatches(customCountryClubs, initialCupConfigs, customId);
    const initialCoeff = createInitialAfcCoefficients();
    const initialSlots = buildDynamicSlotsByLeague(
      computeAfcCoefficientRankings(initialCoeff, [], nextClubs)
    );
    const activePatch = get().customDbPatch;
    const initialAfc = generateAfcTournaments(
      baseDb.season,
      nextClubs,
      undefined,
      initialSlots,
      activePatch.continentalConfigs
    );

    const simLeagueIds = getSimulatedLeagueIds(leagues, nextClubs, customId, initialAfc);
    const fixtures: Fixture[] = [];
    for (const league of leagues) {
      if (!simLeagueIds.has(league.id)) continue;
      const leagueClubIds = nextClubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
      fixtures.push(...generateLeagueRegularFixtures(league, leagueClubIds));
    }
    const saveId = `save-${customId}`;

    set({
      saveId,
      isCustomDb: isPatchNonEmpty(activePatch),
      domesticCupConfigs: structuredClone(activePatch.cupConfigs ?? {}),
      continentalConfigs: structuredClone(activePatch.continentalConfigs ?? {}),
      season: baseDb.season,
      currentMatchday: 1,
      userClubId: customId,
      leagues,
      clubs: nextClubs,
      players: nextPlayers,
      fixtures,
      lastSeasonResolution: null,
      trainingFocus: 'BALANCED',
      autoPickMode: 'OVR',
      youthProspects: initialProspects,
      transferNews: [],
      newsItems: [
        {
          id: `news-welcome-${Date.now()}`,
          season: baseDb.season,
          matchday: 1,
          category: 'CLUB',
          title: `Klub Baru ${customClub.name} Resmi Berdiri!`,
          body: `${input.managerName?.trim() || 'Pelatih Kepala'} siap memimpin ${customClub.name} memulai perjalanan bersejarah di musim ${baseDb.season}. Bursa transfer Pekan 1–4 telah dibuka!`,
          isBreaking: true,
          read: false,
          relatedClubId: customClub.id,
        },
      ],
      incomingOffers: [],
      ticketPriceEur: 5.75,
      ticketPrices: getDefaultTicketPrices(customClub.leagueId),
      wageAllocationPct: 40,
      autoRenewConfig: { ...DEFAULT_AUTO_RENEW_CONFIG },
      matchBonusConfig: { ...DEFAULT_MATCH_BONUS_CONFIG },
      constructionProjects: [],
      positionTrainingPrograms: [],
      clubStaff: {},
      availableStaff: generateAvailableStaffPool(
        baseDb.season,
        getCountryByLeagueId(customClub.leagueId).fifaCode
      ),
      staffAutomation: { ...DEFAULT_STAFF_AUTOMATION },
      youthLeague: (() => {
        const ul = leagues.find((l) => l.id === customClub.leagueId);
        return ul
          ? generateYouthLeagueForUserLeague(
              ul,
              clubs.filter((c) => c.leagueId === ul.id),
              baseDb.season
            )
          : null;
      })(),
      u21AssignedPlayerIds: [],
  autoTransferListConfig: { ...DEFAULT_AUTO_TRANSFER_LIST_CONFIG },
      friendlyMatches: generatePreSeasonFriendlies(customClub, clubs, baseDb.season),
      clubSpendBySeason: {},
      sponsorTier: 'BALANCED',
      sponsorContracts: {},
      bankLoans: [],
      financeLedger: [],
      seasonHistory: [],
      clubFinishHistory: {},
      clubTransferArchive: {},
      leagueChampionsHistory: [...INITIAL_LEAGUE_CHAMPIONS],
      playerHistory: {},
      registeredForeignIds: initialRegForeign,
      weeklySnapshots: [{ season: baseDb.season, matchday: 0, rank: 1, budgetEur: customClub.budget }],
      managerProfile: ensureManagerProfileDefaults(
        {
          ...DEFAULT_MANAGER,
          name: input.managerName?.trim() || 'Pelatih Kepala',
          reputation: 58,
          clubsManaged: [customClub.name],
        },
        customClub,
        leagues.find((l) => l.id === customClub.leagueId),
        baseDb.season
      ),
      jobOffers: [],
      jobVacancies: [],
      appliedJobClubIds: [],
      boardState: createInitialBoardState(
        customClub,
        leagues.find((l) => l.id === customClub.leagueId),
        nextClubs.filter((c) => c.leagueId === customClub.leagueId),
        baseDb.season
      ),
      dynamicRivalries: {},
      deadlineDayCompletedKeys: [],
      activeDeadlineDay: null,
      activeBiddingWar: null,
      cupMatches: initialCup,
      afcTournaments: initialAfc,
      afcChampionsHistory: buildInitialAfcChampionsHistory(nextClubs),
      afcCoefficients: initialCoeff,
      uefaTournaments: [],
      uefaChampionsHistory: buildInitialUefaChampionsHistory(nextClubs),
      uefaCoefficients: createInitialUefaCoefficients(),
      activeConfederation: 'AFC',
      clubRankings: computeClubPowerRankings({
        clubs,
        players,
        leagues,
        fixtures,
        afcTournaments: initialAfc,
        afcChampionsHistory: [],
        leagueChampionsHistory: [...INITIAL_LEAGUE_CHAMPIONS],
        afcCoefficients: initialCoeff,
      }),
      consecutiveDeficitSeasons: 0,
      gameOverReason: null,
      activeTab: 'dashboard',
      expectedLeagueCounts: computeExpectedLeagueCounts(baseDb.clubs),
      // Free heavy baseDb copies from RAM while playing an active career
      rawBaseDb: null,
      baseDb: null,
    });

    await get().persistCurrentCareer();
    setLastActiveSaveId(get().saveId);
    navigateTo('/dashboard');
  },

  loadCareer: async (saveId, options) => {
    const rec = await loadCareerFromDexie(saveId);
    if (!rec) return;
    const baseDb = get().baseDb;
    const baseAgeById = new Map<string, number>(
      (baseDb?.players ?? []).map((bp) => [bp.id, bp.age])
    );
    const baseClubById = new Map(
      (baseDb?.clubs ?? []).map((bc) => [bc.id, bc])
    );
    const baseLeagueLogoById = new Map<string, string>(
      (baseDb?.leagues ?? [])
        .filter((bl) => Boolean(bl.logoUrl))
        .map((bl) => [bl.id, bl.logoUrl!])
    );
    // Sync latest verified club & league logos from baseDb into existing career saves
    // and migrate legacy .png/.jpg/.jpeg/.gif local logo paths to .webp
    const toWebpLogo = (u?: string) =>
      u && u.startsWith('/logos/') ? u.replace(/\.(png|jpe?g|gif)$/i, '.webp') : u;
    for (const c of rec.clubs) {
      const baseC = baseClubById.get(c.id);
      if (baseC) {
        c.logoUrl = toWebpLogo(baseC.logoUrl);
      } else if (c.logoUrl) {
        c.logoUrl = toWebpLogo(c.logoUrl);
      }
    }
    for (const l of rec.leagues) {
      if (baseLeagueLogoById.has(l.id)) {
        l.logoUrl = toWebpLogo(baseLeagueLogoById.get(l.id));
      } else if (l.logoUrl) {
        l.logoUrl = toWebpLogo(l.logoUrl);
      }
    }
    const isInitialSeason = rec.season === (baseDb?.season ?? '2025/2026');
    // Sanitize any legacy player names, sync real Wikidata ages for initial season saves,
    // and clear any stale loanInfo left over from legacy saves where a loaned player was bought permanently
    const cleanedPlayers = rec.players.map((p) => ({
      ...p,
      name: cleanPlayerName(p.name),
      age: isInitialSeason && baseAgeById.has(p.id) ? baseAgeById.get(p.id)! : p.age,
      loanInfo: p.loanInfo && p.loanInfo.toClubId === p.clubId ? p.loanInfo : undefined,
    }));
    const loadedExpectedCounts = baseDb ? computeExpectedLeagueCounts(baseDb.clubs) : {};
    // Repair any legacy league participant shrinkage (e.g., Indonesia Liga 1 < 18 clubs) & sync Liga 2 groups
    repairLeagueParticipantCounts(rec.clubs, rec.leagues, baseDb, rec.clubId, loadedExpectedCounts);
    // Build nationality-authentic name pools from existing database players
    buildCountryNamePools(cleanedPlayers);
    // Save-safe heal: replace any legacy synthetic Anglo filler names on non-Anglo players
    repairMismatchedAngloFillerNames(cleanedPlayers);
    // Repair any AI clubs below MIN_SQUAD_SIZE (23) & replenish U23 youth pool on legacy saves
    ensureMinimumSquadSizes(rec.clubs, cleanedPlayers, rec.season, rec.clubId, true);
    const u23FreeCount = cleanedPlayers.filter((p) => p.clubId === null && p.age <= 22).length;
    if (u23FreeCount < 25) {
      maintainAnnualYouthPopulation(rec.clubs, cleanedPlayers, rec.season, rec.clubId, 120);
    }
    // Never overwrite saved formations or active contract wages on load!
    normalizeBalancedWages(rec.clubs, cleanedPlayers, rec.clubId, false, false);
    const userClubObj = rec.clubs.find((c) => c.id === rec.clubId);
    const storedProspects = Array.isArray(rec.youthProspects) ? rec.youthProspects : [];
    const existingProspects = !userClubObj
      ? storedProspects
      : storedProspects.length < 11
      ? generateBalancedYouthSquad(userClubObj, 12, storedProspects)
      : storedProspects;
    set({
      saveId: rec.id,
      season: rec.season,
      currentMatchday: rec.matchday,
      userClubId: rec.clubId,
      leagues: rec.leagues,
      clubs: rec.clubs,
      players: cleanedPlayers,
      fixtures: rec.fixtures,
      lastSeasonResolution: rec.lastSeasonResolution,
      trainingFocus: rec.trainingFocus ?? 'BALANCED',
      autoPickMode: rec.autoPickMode ?? 'OVR',
      youthProspects: existingProspects,
      transferNews: rec.transferNews ?? [],
      newsItems: (rec.newsItems ?? []).slice(0, 80),
      incomingOffers: rec.incomingOffers ?? [],
      transferListedIds: rec.transferListedIds ?? [],
      recentlySignedPlayers: pruneRecentlySigned(rec.recentlySignedPlayers ?? {}, rec.season),
      pendingTransfers: rec.pendingTransfers ?? [],
      hiredScouts: rec.hiredScouts ?? [],
      scoutAssignments: rec.scoutAssignments ?? [],
      scoutReports: pruneScoutReportsForActive(
        rec.scoutReports ?? {},
        new Set(cleanedPlayers.map((p) => p.id)),
        rec.season
      ),
      scoutHistory: (rec.scoutHistory ?? []).slice(0, 50),
      ticketPriceEur: Math.max(
        5.0,
        rec.ticketPrices?.league ??
          rec.ticketPriceEur ??
          (userClubObj?.leagueId.endsWith('-liga-1') ? 7.0 : 5.75)
      ),
      ticketPrices:
        rec.ticketPrices ??
        (userClubObj
          ? {
              ...getDefaultTicketPrices(userClubObj.leagueId),
              league: rec.ticketPriceEur ?? (userClubObj.leagueId.endsWith('-liga-1') ? 7.0 : 5.75),
            }
          : { league: 7.0, cup: 8.0, international: 14.0 }),
      wageAllocationPct: rec.wageAllocationPct ?? 40,
      autoRenewConfig: rec.autoRenewConfig ?? { ...DEFAULT_AUTO_RENEW_CONFIG },
      matchBonusConfig: rec.matchBonusConfig ?? { ...DEFAULT_MATCH_BONUS_CONFIG },
      constructionProjects: Array.isArray(rec.constructionProjects) ? rec.constructionProjects : [],
      positionTrainingPrograms: Array.isArray(rec.positionTrainingPrograms)
        ? rec.positionTrainingPrograms
        : [],
      clubStaff: rec.clubStaff ?? {},
      availableStaff:
        Array.isArray(rec.availableStaff) && rec.availableStaff.length > 0
          ? rec.availableStaff
          : generateAvailableStaffPool(
              rec.season,
              userClubObj ? getCountryByLeagueId(userClubObj.leagueId).fifaCode : undefined
            ),
      staffAutomation: rec.staffAutomation ?? { ...DEFAULT_STAFF_AUTOMATION },
      youthLeague: (() => {
        if (rec.youthLeague && rec.youthLeague.season === rec.season) return rec.youthLeague;
        const recClubs = rec.clubs ?? [];
        const recLeagues = rec.leagues ?? [];
        const uc = recClubs.find((c) => c.id === rec.clubId);
        const ul = recLeagues.find((l) => l.id === uc?.leagueId);
        return ul
          ? generateYouthLeagueForUserLeague(
              ul,
              recClubs.filter((c) => c.leagueId === ul.id),
              rec.season
            )
          : null;
      })(),
      u21AssignedPlayerIds: Array.isArray(rec.u21AssignedPlayerIds) ? rec.u21AssignedPlayerIds : [],
      friendlyMatches: rec.friendlyMatches ?? [],
      clubSpendBySeason: pruneClubSpendBySeason(rec.clubSpendBySeason ?? {}, 6),
      sponsorTier: rec.sponsorTier ?? 'BALANCED',
      sponsorContracts: rec.sponsorContracts ?? {},
      bankLoans: rec.bankLoans ?? [],
      financeLedger: (rec.financeLedger ?? []).slice(0, 120),
      seasonHistory: rec.seasonHistory ?? [],
      clubFinishHistory: pruneClubFinishHistory(rec.clubFinishHistory ?? {}, rec.clubId),
      clubTransferArchive: rec.clubTransferArchive ?? {},
      leagueChampionsHistory:
        rec.leagueChampionsHistory && rec.leagueChampionsHistory.length > 0
          ? rec.leagueChampionsHistory
          : [...INITIAL_LEAGUE_CHAMPIONS],
      playerHistory: prunePlayerHistoryForActive(
        rec.playerHistory ?? {},
        new Set(cleanedPlayers.map((p) => p.id)),
        new Set(
          cleanedPlayers
            .filter((p) => p.clubId === rec.clubId || p.overall >= 74)
            .map((p) => p.id)
        )
      ),
      registeredForeignIds: userClubObj
        ? (rec.registeredForeignIds ?? []).filter((pid) => {
            const pl = cleanedPlayers.find((x) => x.id === pid && x.clubId === rec.clubId);
            return pl ? isForeignPlayer(pl.nationality, userClubObj.leagueId) : false;
          })
        : [],
      weeklySnapshots: (rec.weeklySnapshots ?? []).slice(-160),
      managerProfile: ensureManagerProfileDefaults(
        rec.managerProfile ?? {
          ...DEFAULT_MANAGER,
          clubsManaged: userClubObj ? [userClubObj.name] : [],
        },
        userClubObj,
        rec.leagues.find((l) => l.id === userClubObj?.leagueId),
        rec.season
      ),
      jobOffers: rec.jobOffers ?? [],
      jobVacancies: rec.jobVacancies ?? [],
      appliedJobClubIds: rec.appliedJobClubIds ?? [],
      boardState: ensureBoardState(
        rec.boardState,
        userClubObj,
        rec.leagues.find((l) => l.id === userClubObj?.leagueId),
        userClubObj ? rec.clubs.filter((c) => c.leagueId === userClubObj.leagueId) : [],
        rec.season,
        rec.matchday
      ),
      dynamicRivalries: rec.dynamicRivalries ?? {},
      deadlineDayCompletedKeys: rec.deadlineDayCompletedKeys ?? [],
      activeDeadlineDay: rec.activeDeadlineDay ?? null,
      activeBiddingWar: null,
      cupMatches: (() => {
        const ct = userClubObj ? getCountryByLeagueId(userClubObj.leagueId) : AFC_COUNTRIES[0];
        const ctLeagueSet = new Set(getCountryLeagueIds(ct));
        const domClubs = rec.clubs.filter((c) => ctLeagueSet.has(c.leagueId));
        const expectedConfigs = getEffectiveDomesticCups(
          ct.code,
          get().customDbPatch,
          rec.domesticCupConfigs
        );
        const savedMatches = rec.cupMatches ?? [];
        const hasWrongCountryFallback =
          ct.code !== 'idn' &&
          savedMatches.length > 0 &&
          savedMatches.every((m) => (m.cupId ?? '').startsWith('idn-')) &&
          savedMatches.every((m) => !m.played);

        if (savedMatches.length === 0 || hasWrongCountryFallback) {
          return generateDomesticCupsMatches(domClubs, expectedConfigs, rec.clubId);
        }

        // Save-safe heal: deduplicate cups that share the same normalized name (e.g. legacy 'eng-cup-1' + 'eng-fa-cup' both named 'FA Cup')
        const canonicalCupIdByName = new Map<string, string>();
        for (const cfg of expectedConfigs) {
          canonicalCupIdByName.set(cfg.name.trim().toLowerCase(), cfg.id);
        }
        const seenCupNameToKeptId = new Map<string, string>();
        const healedMatches = savedMatches.filter((m) => {
          const cid = m.cupId ?? 'default';
          const cname = (m.cupName ?? '').trim().toLowerCase();
          if (!cname) return true;
          const preferredId = canonicalCupIdByName.get(cname);
          const hasPreferred = preferredId
            ? savedMatches.some((x) => (x.cupId ?? 'default') === preferredId)
            : false;
          if (preferredId && hasPreferred && cid !== preferredId) {
            return false;
          }
          const kept = seenCupNameToKeptId.get(cname);
          if (!kept) {
            seenCupNameToKeptId.set(cname, cid);
            return true;
          }
          return kept === cid;
        });

        // Save-safe upgrade: append any missing default domestic cups (match by BOTH id AND normalized name!)
        const existingCupIds = new Set(healedMatches.map((m) => (m.cupId ?? 'default').toLowerCase()));
        const existingCupNames = new Set(
          healedMatches.map((m) => (m.cupName ?? '').trim().toLowerCase()).filter(Boolean)
        );
        const missingConfigs = expectedConfigs.filter(
          (cfg) =>
            !existingCupIds.has(cfg.id.toLowerCase()) &&
            !existingCupNames.has(cfg.name.trim().toLowerCase())
        );
        if (missingConfigs.length > 0 && (rec.matchday ?? 1) <= 5) {
          const added = generateDomesticCupsMatches(domClubs, missingConfigs, rec.clubId);
          return [...healedMatches, ...added];
        }
        return healedMatches;
      })(),
      afcTournaments: (() => {
        const resolvedConf =
          rec.activeConfederation ??
          getCountryConfederation(
            getCountryByLeagueId(userClubObj?.leagueId ?? 'idn-liga-1')
          );
        if (resolvedConf === 'UEFA') return [];
        return rec.afcTournaments && rec.afcTournaments.length === 3
          ? rec.afcTournaments
          : generateAfcTournaments(
              rec.season,
              rec.clubs,
              undefined,
              buildDynamicSlotsByLeague(
                computeAfcCoefficientRankings(
                  rec.afcCoefficients ?? createInitialAfcCoefficients(),
                  [],
                  rec.clubs
                )
              )
            );
      })(),
      afcChampionsHistory: mergeChampionsHistory(
        rec.afcChampionsHistory,
        buildInitialAfcChampionsHistory(rec.clubs)
      ),
      afcCoefficients: rec.afcCoefficients ?? createInitialAfcCoefficients(),
      uefaTournaments: (() => {
        const resolvedConf =
          rec.activeConfederation ??
          getCountryConfederation(
            getCountryByLeagueId(userClubObj?.leagueId ?? 'idn-liga-1')
          );
        if (resolvedConf !== 'UEFA') return [];
        if (rec.uefaTournaments && rec.uefaTournaments.length > 0) return rec.uefaTournaments;
        const bundle = generateUefaTournaments(
          rec.season,
          rec.clubs,
          rec.uefaCoefficients ?? createInitialUefaCoefficients()
        );
        return [bundle.ucl, bundle.uel, bundle.uecl, bundle.superCup];
      })(),
      uefaChampionsHistory: mergeChampionsHistory(
        rec.uefaChampionsHistory,
        buildInitialUefaChampionsHistory(rec.clubs)
      ),
      uefaCoefficients: rec.uefaCoefficients ?? createInitialUefaCoefficients(),
      intercontinentalHistory: rec.intercontinentalHistory ?? [],
      clubRankings:
        rec.clubRankings && rec.clubRankings.length > 0
          ? rec.clubRankings
          : computeClubPowerRankings({
              clubs: rec.clubs,
              players: cleanedPlayers,
              leagues: rec.leagues,
              fixtures: rec.fixtures,
              afcTournaments: rec.afcTournaments ?? [],
              afcChampionsHistory: rec.afcChampionsHistory ?? [],
              leagueChampionsHistory: rec.leagueChampionsHistory ?? [...INITIAL_LEAGUE_CHAMPIONS],
              afcCoefficients: rec.afcCoefficients ?? createInitialAfcCoefficients(),
            }),
      consecutiveDeficitSeasons: rec.consecutiveDeficitSeasons ?? 0,
      ffpHistory: rec.ffpHistory ?? [],
      ffpBreachCount: rec.ffpBreachCount ?? 0,
      ffpEmbargoActive: rec.ffpEmbargoActive ?? false,
      activeConfederation:
        rec.activeConfederation ??
        getCountryConfederation(
          getCountryByLeagueId(
            rec.clubs.find((c) => c.id === rec.clubId)?.leagueId ?? 'idn-liga-1'
          )
        ),
      gameOverReason: rec.gameOverReason ?? null,
      isCustomDb: rec.isCustomDb ?? false,
      domesticCupConfigs: rec.domesticCupConfigs ?? {},
      continentalConfigs: rec.continentalConfigs ?? {},
      lastSavedAt: rec.updatedAt,
      activeTab: 'dashboard',
      expectedLeagueCounts: loadedExpectedCounts,
      // Free heavy baseDb copies from RAM while playing an active career
      rawBaseDb: null,
      baseDb: null,
    });
    setLastActiveSaveId(rec.id);
    if (!options?.skipNavigation) {
      navigateTo('/dashboard');
    }
  },

  deleteCareer: async (saveId) => {
    await deleteCareerFromDexie(saveId);
    const saves = await listSaveSlots();
    if (get().saveId === saveId) {
      setLastActiveSaveId(null);
      set({ saveSlots: saves, userClubId: null, saveId: null });
      navigateTo('/');
    } else {
      set({ saveSlots: saves });
    }
  },

  exitToClubPicker: () => {
    flushPendingPersist();
    setLastActiveSaveId(null);
    set({ userClubId: null, saveId: null, activeTab: 'dashboard' });
    navigateTo('/');
  },

  persistCurrentCareer: async () => {
    cancelPendingPersist();
    const s = get();
    const record = buildSaveSlotRecord(s);
    if (!record) return;
    const summary = extractSaveSlotSummary(record);

    // Serialize Dexie writes so rapid mutations never race/overwrite newer state.
    // Update saveSlots in-memory from lightweight summary instead of reading full blobs from IndexedDB!
    storeRuntime.persistQueue = storeRuntime.persistQueue.then(async () => {
      await saveCareerToDexie(record);
      const prevSlots = get().saveSlots;
      const nextSlots = [
        summary,
        ...prevSlots.filter((slot) => slot.id !== summary.id),
      ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      set({ saveSlots: nextSlots, lastSavedAt: record.updatedAt });
    });
    await storeRuntime.persistQueue;
  },

  exportActiveSaveJson: () => {
    const record = buildSaveSlotRecord(get());
    if (!record) return null;
    return JSON.stringify(record, null, 2);
  },

  exportActiveSaveCompressed: async () => {
    const record = buildSaveSlotRecord(get());
    if (!record) return null;
    return compressJsonToGzip(JSON.stringify(record));
  },

  importSaveJson: async (rawInput) => {
    const isEn = get().language === 'en';
    try {
      const rawJson = await decompressSavePayload(rawInput);
      const raw = JSON.parse(rawJson);
      const [{ z }, { ClubSchema, LeagueSchema, PlayerSchema }] = await Promise.all([
        import('zod'),
        import('@/lib/types/gameSchemas'),
      ]);
      const SaveImportSchema = z
        .object({
          clubId: z.string().min(1),
          clubName: z.string().optional(),
          leagueName: z.string().optional(),
          season: z.string().min(4),
          matchday: z.number().int().min(1).optional(),
          leagues: z.array(LeagueSchema).min(1),
          clubs: z.array(ClubSchema).min(1),
          players: z.array(PlayerSchema).min(1),
          fixtures: z.array(z.any()),
        })
        .passthrough();

      const check = SaveImportSchema.safeParse(raw);
      if (!check.success) {
        const errPath = check.error.issues[0]?.path.join('.') || 'schema';
        return {
          ok: false,
          message: isEn
            ? `Invalid save file format (${errPath}).`
            : `Format file save tidak valid (${errPath}).`,
        };
      }
      const parsed = check.data as unknown as Partial<SaveSlotRecord>;
      const importedId = `save-import-${Date.now()}`;
      const record: SaveSlotRecord = {
        ...(parsed as SaveSlotRecord),
        id: importedId,
        schemaVersion: SAVE_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      };
      await saveCareerToDexie(record);
      const saves = await listSaveSlots();
      set({ saveSlots: saves });
      await get().loadCareer(importedId);
      return {
        ok: true,
        message: isEn
          ? `Career "${record.clubName}" (${record.season}) imported successfully!`
          : `Save "${record.clubName}" (${record.season}) berhasil diimpor!`,
      };
    } catch {
      return {
        ok: false,
        message: isEn
          ? 'Corrupted or unreadable save file (.json / .json.gz).'
          : 'File save (.json / .json.gz) rusak atau tidak dapat dibaca.',
      };
    }
  },
});

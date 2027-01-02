'use client';

import { create } from 'zustand';
import { createInitialAfcCoefficients } from '@/lib/competition/afcCoefficientEngine';
import { createInitialUefaCoefficients } from '@/lib/competition/uefaCoefficientEngine';
import { createEmptyCustomDbPatch } from '@/lib/db/customDbPatch';
import {
  DEFAULT_AUTO_RENEW_CONFIG,
  DEFAULT_AUTO_TRANSFER_LIST_CONFIG,
  DEFAULT_MATCH_BONUS_CONFIG,
  DEFAULT_STAFF_AUTOMATION,
} from '@/lib/engine/managementEngine';
import {
  DEFAULT_MANAGER,
  INITIAL_LEAGUE_CHAMPIONS,
  repairLeagueParticipantCounts,
} from './storeHelpers';
import type {
  CustomClubInput,
  GameSettings,
  GameState,
  NavTab,
  ThemeMode,
} from './types';
import { createCareerSaveSlice } from './slices/careerSaveSlice';
import { createContinentalCupSlice } from './slices/continentalCupSlice';
import { createMatchdaySlice } from './slices/matchdaySlice';
import { createSeasonTransitionSlice } from './slices/seasonTransitionSlice';
import { createTacticsClubSlice } from './slices/tacticsClubSlice';
import { createTransferScoutSlice } from './slices/transferScoutSlice';
import { createUiNavigationSlice } from './slices/uiNavigationSlice';

export type { CustomClubInput, GameSettings, GameState, NavTab, ThemeMode };
export { repairLeagueParticipantCounts };

export const useGameStore = create<GameState>((...a) => ({
  language: 'id',
  currency: 'IDR',
  theme: 'light',
  activeTab: 'dashboard',
  appInitialized: false,

  rawBaseDb: null,
  baseDb: null,
  customDbPatch: createEmptyCustomDbPatch(),
  loadingBaseDb: false,
  baseDbError: null,
  saveSlots: [],

  saveId: null,
  isCustomDb: false,
  expectedLeagueCounts: {},
  domesticCupConfigs: {},
  continentalConfigs: {},
  season: '2025/2026',
  currentMatchday: 1,
  userClubId: null,
  leagues: [],
  clubs: [],
  players: [],
  fixtures: [],
  lastSeasonResolution: null,
  lastSavedAt: null,
  trainingFocus: 'BALANCED',
  autoPickMode: 'OVR',
  youthProspects: [],
  transferNews: [],
  newsItems: [],
  incomingOffers: [],
  transferListedIds: [],
  recentlySignedPlayers: {},
  pendingTransfers: [],
  hiredScouts: [],
  scoutAssignments: [],
  scoutReports: {},
  scoutHistory: [],
  ticketPriceEur: 7.0,
  ticketPrices: { league: 7.0, cup: 8.0, international: 14.0 },
  wageAllocationPct: 40,
  matchBonusConfig: { ...DEFAULT_MATCH_BONUS_CONFIG },
  constructionProjects: [],
  positionTrainingPrograms: [],
  clubStaff: {},
  availableStaff: [],
  staffAutomation: { ...DEFAULT_STAFF_AUTOMATION },
  youthLeague: null,
  u21AssignedPlayerIds: [],
  autoRenewConfig: { ...DEFAULT_AUTO_RENEW_CONFIG },
  autoTransferListConfig: { ...DEFAULT_AUTO_TRANSFER_LIST_CONFIG },
  friendlyMatches: [],
  clubSpendBySeason: {},
  sponsorTier: 'BALANCED',
  sponsorContracts: {},
  bankLoans: [],
  financeLedger: [],
  seasonHistory: [],
  clubFinishHistory: {},
  clubTransferArchive: {},
  leagueChampionsHistory: INITIAL_LEAGUE_CHAMPIONS,
  playerHistory: {},
  registeredForeignIds: [],
  weeklySnapshots: [],
  managerProfile: { ...DEFAULT_MANAGER },
  jobOffers: [],
  jobVacancies: [],
  appliedJobClubIds: [],
  boardState: null,
  dynamicRivalries: {},
  deadlineDayCompletedKeys: [],
  activeDeadlineDay: null,
  activeBiddingWar: null,
  cupMatches: [],
  afcTournaments: [],
  afcChampionsHistory: [],
  afcCoefficients: createInitialAfcCoefficients(),
  uefaTournaments: [],
  uefaChampionsHistory: [],
  uefaCoefficients: createInitialUefaCoefficients(),
  intercontinentalHistory: [],
  clubRankings: [],
  consecutiveDeficitSeasons: 0,
  ffpHistory: [],
  ffpBreachCount: 0,
  ffpEmbargoActive: false,
  activeConfederation: 'AFC',
  gameOverReason: null,
  inspectedPlayerId: null,
  inspectedPlayerInitialMode: 'none',
  inspectedClubId: null,
  navHistory: [],

  ...createUiNavigationSlice(...a),
  ...createCareerSaveSlice(...a),
  ...createTacticsClubSlice(...a),
  ...createTransferScoutSlice(...a),
  ...createMatchdaySlice(...a),
  ...createContinentalCupSlice(...a),
  ...createSeasonTransitionSlice(...a),
}));

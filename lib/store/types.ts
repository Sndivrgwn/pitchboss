import {
  type AfcCoefficientHistory,
} from '@/lib/competition/afcCoefficientEngine';
import {
  type AfcChampionRecord,
  type AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import {
  type UefaCoefficientHistory,
} from '@/lib/competition/uefaCoefficientEngine';

import {
  type UefaChampionRecord,
  type UefaCompetitionId,
  type UefaTournament,
} from '@/lib/competition/uefaContinentalEngine';
import {
  type IntercontinentalChampionRecord,
} from '@/lib/competition/globalEndgameEngine';
import {
  type ClubRankingRow,
} from '@/lib/competition/clubRankingEngine';
import {
  type SeasonResolution,
} from '@/lib/competition/competitionEngine';

import { type FfpSeasonRecord } from '@/lib/engine/europeanEconomyEngine';

import {
  type ClubSeasonFinishEntry,
  type SaveSlotSummary,
  type WeeklySnapshot,
} from '@/lib/db/dexie';
import {
  type CustomDbPatch,
} from '@/lib/db/customDbPatch';
import {
  type ActiveBiddingWar,
  type AutoPickMode,
  type AutoRenewConfig,
  type AutoTransferListConfig,
  type BankLoan,
  type BoardNegotiationChoice,
  type BoardState,
  type ClubNewsItem,
  type ClubSeasonSpend,
  type CupMatch,
  type DeadlineDaySession,
  type DynamicRivalryRecord,
  type FacilityKey,
  type FinanceLedgerEntry,
  type FriendlyMatch,
  type IncomingTransferOffer,
  type JobMarketVacancy,
  type JobOffer,
  type LeagueChampionRecord,
  type ManagerArchetype,
  type ManagerPerkId,
  type ManagerProfile,
  type PendingTransfer,
  type PlayerClubHistoryEntry,
  type Scout,
  type ScoutAssignment,
  type ScoutMissionRecord,
  type ScoutReport,
  type SeasonHistoryEntry,
  type SponsorContract,
  type SponsorSlotType,
  type SponsorTierId,
  type SquadRole,
  type TicketPrices,
  type TrainingFocus,
  type TransferNegotiationResult,
  type TransferNewsItem,
  type YouthProspect,
} from '@/lib/engine/managementEngine';
import {
  type MatchResultSummary,
} from '@/lib/engine/matchEngine';
import {
  type AfcCompetitionId,
  type CampusBuildingId,
  type Club,
  type ClubStaffMember,
  type ConstructionProject,
  type ContinentalTournamentConfig,
  type CurrencyCode,
  type DomesticCupConfig,
  type Fixture,
  type FormationId,
  type LanguageCode,
  type League,
  type MatchBonusConfig,
  type Mentality,
  type PitchBossDatabase,
  type Player,
  type Position,
  type PositionTrainingProgram,
  type SetPieceTakers,
  type StadiumSectorId,
  type StaffAutomationConfig,
  type StaffRole,
  type TacticalInstruction,
  type YouthLeagueState,
} from '@/lib/types/game';

export type NavTab =
  | 'dashboard'
  | 'squad'
  | 'calendar'
  | 'transfers'
  | 'inbox'
  | 'club'
  | 'competitions'
  | 'matchday'
  | 'settings'
  | 'player_profile'
  | 'club_profile';
export type ThemeMode = 'light' | 'dark';

export interface GameSettings {
  language: LanguageCode;
  currency: CurrencyCode;
  theme: ThemeMode;
}

export interface CustomClubInput {
  name: string;
  shortCode: string;
  city: string;
  stadiumName: string;
  primaryColor: string;
  secondaryColor: string;
  managerName?: string;
}

export interface GameState extends GameSettings {
  activeTab: NavTab;
  appInitialized: boolean;
  rawBaseDb: PitchBossDatabase | null;
  baseDb: PitchBossDatabase | null;
  customDbPatch: CustomDbPatch;
  loadingBaseDb: boolean;
  baseDbError: string | null;

  // Save slots
  saveSlots: SaveSlotSummary[];

  // Active Career
  saveId: string | null;
  isCustomDb: boolean;
  expectedLeagueCounts: Record<string, number>;
  domesticCupConfigs: Record<string, DomesticCupConfig[]>;
  continentalConfigs: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>>;
  season: string;
  currentMatchday: number;
  userClubId: string | null;
  leagues: League[];
  clubs: Club[];
  players: Player[];
  fixtures: Fixture[];
  lastSeasonResolution: SeasonResolution | null;
  lastSavedAt: string | null;
  trainingFocus: TrainingFocus;
  autoPickMode: AutoPickMode;
  youthProspects: YouthProspect[];
  transferNews: TransferNewsItem[];
  newsItems: ClubNewsItem[];
  incomingOffers: IncomingTransferOffer[];
  transferListedIds: string[];
  recentlySignedPlayers: Record<string, { season: string; matchday: number }>;
  pendingTransfers: PendingTransfer[];
  hiredScouts: Scout[];
  scoutAssignments: ScoutAssignment[];
  scoutReports: Record<string, ScoutReport>;
  scoutHistory: ScoutMissionRecord[];
  ticketPriceEur: number;
  ticketPrices: TicketPrices;
  wageAllocationPct: number;
  matchBonusConfig: MatchBonusConfig;
  constructionProjects: ConstructionProject[];
  positionTrainingPrograms: PositionTrainingProgram[];
  clubStaff: Partial<Record<StaffRole, ClubStaffMember>>;
  availableStaff: ClubStaffMember[];
  staffAutomation: StaffAutomationConfig;
  youthLeague: YouthLeagueState | null;
  u21AssignedPlayerIds: string[];
  autoRenewConfig: AutoRenewConfig;
  autoTransferListConfig: AutoTransferListConfig;
  friendlyMatches: FriendlyMatch[];
  clubSpendBySeason: Record<string, Record<string, ClubSeasonSpend>>;
  sponsorTier: SponsorTierId;
  sponsorContracts: Partial<Record<SponsorSlotType, SponsorContract>>;
  bankLoans: BankLoan[];
  financeLedger: FinanceLedgerEntry[];
  seasonHistory: SeasonHistoryEntry[];
  clubFinishHistory: Record<string, ClubSeasonFinishEntry[]>;
  clubTransferArchive: Record<string, Record<string, TransferNewsItem[]>>;
  leagueChampionsHistory: LeagueChampionRecord[];
  playerHistory: Record<string, PlayerClubHistoryEntry[]>;
  registeredForeignIds: string[];
  weeklySnapshots: WeeklySnapshot[];
  managerProfile: ManagerProfile;
  jobOffers: JobOffer[];
  jobVacancies: JobMarketVacancy[];
  appliedJobClubIds: string[];
  boardState: BoardState | null;
  dynamicRivalries: Record<string, DynamicRivalryRecord>;
  deadlineDayCompletedKeys: string[];
  activeDeadlineDay: DeadlineDaySession | null;
  activeBiddingWar: ActiveBiddingWar | null;
  cupMatches: CupMatch[];
  afcTournaments: AfcTournament[];
  afcChampionsHistory: AfcChampionRecord[];
  afcCoefficients: AfcCoefficientHistory;
  uefaTournaments: UefaTournament[];
  uefaChampionsHistory: UefaChampionRecord[];
  uefaCoefficients: UefaCoefficientHistory;
  intercontinentalHistory: IntercontinentalChampionRecord[];
  clubRankings: ClubRankingRow[];
  consecutiveDeficitSeasons: number;
  ffpHistory: FfpSeasonRecord[];
  ffpBreachCount: number;
  ffpEmbargoActive: boolean;
  activeConfederation: import('@/lib/types/game').Confederation;
  gameOverReason: string | null;

  // Profile page inspection & navigation history stack
  inspectedPlayerId: string | null;
  inspectedPlayerInitialMode: 'none' | 'renew' | 'buy';
  inspectedClubId: string | null;
  navHistory: { tab: NavTab; playerId?: string | null; clubId?: string | null }[];

  // Actions
  initApp: () => Promise<void>;
  ensureBaseDbLoaded: () => Promise<void>;
  saveGlobalDbPatch: (patch: CustomDbPatch) => Promise<void>;
  resetGlobalDbPatch: () => Promise<void>;
  applyDbPatchToActiveCareer: (patchOverride?: CustomDbPatch) => Promise<{ ok: boolean; message: string }>;
  setActiveTab: (tab: NavTab) => void;
  openPlayerProfile: (playerId: string, initialMode?: 'none' | 'renew' | 'buy') => void;
  openClubProfile: (clubId: string) => void;
  goBack: () => void;
  setLanguage: (lang: LanguageCode) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setTheme: (theme: ThemeMode) => void;

  startNewCareer: (clubId: string, managerName?: string) => Promise<void>;
  createCustomClubCareer: (input: CustomClubInput) => Promise<void>;
  loadCareer: (saveId: string, options?: { skipNavigation?: boolean }) => Promise<void>;
  deleteCareer: (saveId: string) => Promise<void>;
  exitToClubPicker: () => void;
  persistCurrentCareer: () => Promise<void>;
  exportActiveSaveJson: () => string | null;
  exportActiveSaveCompressed: () => Promise<Uint8Array | null>;
  importSaveJson: (rawInput: string | ArrayBuffer | Uint8Array) => Promise<{ ok: boolean; message: string }>;

  // Tactics & Squad
  setUserFormation: (formation: FormationId) => void;
  setUserMentality: (mentality: Mentality) => void;
  setUserTacticalInstruction: (instruction: TacticalInstruction) => void;
  setUserSetPieceTakers: (takers: SetPieceTakers) => void;
  autoPickUserSetPieceTakers: () => void;
  assignPlayerToSlot: (slotKey: string, playerId: string) => void;
  setAutoPickMode: (mode: AutoPickMode) => void;
  autoPickUserLineup: (modeOverride?: AutoPickMode) => void;

  // Milestone 3: Management, Transfers, Training, Facilities, Academy
  setTrainingFocus: (focus: TrainingFocus) => void;
  upgradeFacility: (key: FacilityKey) => { ok: boolean; message: string };
  upgradeStadiumSector: (sectorId: StadiumSectorId) => { ok: boolean; message: string };
  upgradeCampusBuilding: (buildingId: CampusBuildingId) => { ok: boolean; message: string };
  upgradePitch: () => { ok: boolean; message: string };
  startPositionTraining: (playerId: string, targetPosition: Position) => { ok: boolean; message: string };
  cancelPositionTraining: (programId: string) => void;
  hireStaff: (staffId: string) => { ok: boolean; message: string };
  fireStaff: (role: StaffRole) => void;
  setStaffAutomation: (patch: Partial<StaffAutomationConfig>) => void;
  togglePlayerU21Assignment: (playerId: string) => void;
  setMatchBonusConfig: (config: MatchBonusConfig) => void;
  promoteYouthProspect: (prospectId: string) => void;
  releaseYouthProspect: (prospectId: string) => void;
  attemptTransfer: (
    playerId: string,
    offerFeeEur: number,
    offerWageEur: number,
    years?: number,
    squadRole?: SquadRole,
    releaseClauseEur?: number,
    bypassBiddingWar?: boolean,
    agreedClubFee?: boolean
  ) => TransferNegotiationResult;
  sellUserPlayer: (playerId: string) => { ok: boolean; message: string; feeEur?: number };
  loanInPlayer: (
    playerId: string,
    wageSharePct?: number,
    optionToBuyEur?: number,
    offeredFeeEur?: number
  ) => { ok: boolean; message: string; feeEur?: number; counterFeeEur?: number };
  loanOutPlayer: (playerId: string, targetClubId?: string) => { ok: boolean; message: string };
  recallLoanedPlayer: (playerId: string) => { ok: boolean; message: string };
  exerciseLoanBuyOption: (playerId: string) => { ok: boolean; message: string };
  toggleTransferList: (playerId: string) => { ok: boolean; message: string };
  renewPlayerContract: (
    playerId: string,
    years: number,
    offeredWageEur: number,
    squadRole?: SquadRole,
    releaseClauseEur?: number
  ) => TransferNegotiationResult;
  markNewsRead: (newsId: string) => void;
  markAllNewsRead: () => void;
  acceptIncomingOffer: (offerId: string) => { ok: boolean; message: string };
  rejectIncomingOffer: (offerId: string) => void;
  setPlayerReleasePromise: (
    playerId: string,
    options: { agreedAskingPriceEur?: number; releasePromiseSeason?: string }
  ) => void;
  counterIncomingOffer: (
    offerId: string,
    counterFeeEur: number,
    sellOnPct?: number
  ) => { outcome: 'ACCEPTED' | 'COUNTERED' | 'REJECTED'; message: string; revisedFeeEur?: number };
  sparkOfferBiddingWar: (
    offerId: string
  ) => { outcome: 'RAISED' | 'COLLAPSED'; message: string; newFeeEur?: number };
  resolveActiveBiddingWar: (
    newFeeEur: number,
    newWageEur: number,
    newSquadRole: SquadRole
  ) => { outcome: 'WON' | 'RIVAL_RAISED' | 'LOST'; message: string };
  cancelActiveBiddingWar: () => void;
  injectDeadlineDayOffers: (offers: IncomingTransferOffer[]) => void;
  advanceDeadlineDayHour: (windowKey: string) => void;
  claimDeadlineDayBargain: (bargainId: string) => void;
  markDeadlineDayCompleted: (windowKey: string) => void;
  hireScout: (scout: Scout) => { ok: boolean; message: string };
  fireScout: (scoutId: string) => void;
  assignScoutToPlayer: (scoutId: string, playerId: string) => { ok: boolean; message: string };
  assignScoutToSearch: (
    scoutId: string,
    criteria: {
      searchZone: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK';
      minAge?: number;
      maxAge?: number;
      minOvr?: number;
      maxOvr?: number;
      nationality?: string;
      maxMarketValueEur?: number;
    }
  ) => { ok: boolean; message: string };
  setAutoTransferListConfig: (patch: Partial<AutoTransferListConfig>) => void;
  applyAutoTransferListNow: () => { added: number; totalListed: number; message: string };
  setTicketPriceEur: (price: number) => void;
  setTicketPriceForComp: (comp: 'league' | 'cup' | 'international', price: number) => void;
  setWageAllocationPct: (pct: number) => void;
  setAutoRenewConfig: (patch: Partial<AutoRenewConfig>) => void;
  runAutoRenewExpiringContracts: () => {
    renewed: number;
    skipped: number;
    failedBudget: number;
    message: string;
  };
  setSponsorTier: (tier: SponsorTierId) => void;
  signSponsorContract: (offer: SponsorContract) => { ok: boolean; message: string };
  autoFillEmptySponsors: (strategy: 'SAFE' | 'BALANCED' | 'AMBITIOUS') => {
    signedCount: number;
    message: string;
  };
  acceptMidSeasonJobOffer: (offerId: string) => Promise<{ ok: boolean; message: string }>;
  chooseManagerArchetype: (archetype: ManagerArchetype) => void;
  upgradeManagerPerk: (perkId: ManagerPerkId) => { ok: boolean; message: string };
  setSeasonBoardExpectation: (choice: BoardNegotiationChoice) => { ok: boolean; message: string };
  applyForClubJob: (vacancyId: string) => { ok: boolean; accepted: boolean; message: string };
  acceptRescueOffer: (offerId: string) => Promise<{ ok: boolean; message: string }>;
  completeFriendlyMatch: (friendlyId: string, userResult?: MatchResultSummary) => Promise<void>;
  skipAllFriendlies: () => void;
  toggleForeignRegistration: (playerId: string) => { ok: boolean; message: string };
  takeBankLoan: (principalEur: number, weeks: number) => { ok: boolean; message: string };
  repayLoanEarly: (loanId: string) => { ok: boolean; message: string };

  // Matchday & Season Progression
  advanceMatchday: (userFixtureId?: string, userResult?: MatchResultSummary) => Promise<void>;
  completeUserAfcMatch: (
    tournamentId: 'ACLE' | 'ACL2' | 'ACGL',
    matchId: string,
    userResult: MatchResultSummary
  ) => Promise<void>;
  completeUserUefaMatch: (
    tournamentId: UefaCompetitionId,
    matchId: string,
    userResult: MatchResultSummary
  ) => Promise<void>;
  completeUserCupMatch: (
    cupMatchId: string,
    userResult: MatchResultSummary
  ) => Promise<void>;
  startNextSeason: (switchToClubId?: string) => Promise<void>;
}

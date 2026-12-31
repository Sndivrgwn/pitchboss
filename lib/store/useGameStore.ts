'use client';

import { create } from 'zustand';
import {
  buildDynamicSlotsByLeague,
  computeAfcCoefficientRankings,
  createInitialAfcCoefficients,
  rollAfcCoefficientHistory,
  type AfcCoefficientHistory,
} from '@/lib/competition/afcCoefficientEngine';
import {
  generateAfcTournaments,
  progressAfcTournamentKnockout,
  type AfcChampionRecord,
  type AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import {
  computeCurrentSeasonUefaPoints,
  createInitialUefaCoefficients,
  rollUefaCoefficientHistory,
  type UefaCoefficientHistory,
} from '@/lib/competition/uefaCoefficientEngine';
import {
  buildInitialAfcChampionsHistory,
  buildInitialUefaChampionsHistory,
  mergeChampionsHistory,
} from '@/lib/competition/continentalHistorySeed';
import {
  generateUefaTournaments,
  progressUefaBundleStages,
  type UefaChampionRecord,
  type UefaCompetitionId,
  type UefaTournament,
} from '@/lib/competition/uefaContinentalEngine';
import {
  type IntercontinentalChampionRecord,
} from '@/lib/competition/globalEndgameEngine';
import {
  computeClubPowerRankings,
  type ClubRankingRow,
} from '@/lib/competition/clubRankingEngine';
import {
  computeStandings,
  generateLeagueRegularFixtures,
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
  AFC_COUNTRIES,
  ALL_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryLeagueIds,
} from '@/lib/constants/countries';
import { getClubCommercialLevel, type FfpSeasonRecord } from '@/lib/engine/europeanEconomyEngine';
import {
  applyPlayerReleasePromise,
  computeEndOfSeasonClubReputationUpdate,
  handleRejectedBigClubOffer,
  type ContinentalStageReached,
} from '@/lib/engine/globalProgressionEngine';
import { FORMATIONS } from '@/lib/constants/formations';
import {
  getClubRoute,
  getPlayerRoute,
  getRouteForTab,
  navigateBack,
  navigateTo,
  setLastActiveSaveId,
} from '@/lib/navigation/routes';
import { simulateFixturesOffThread } from '@/lib/workers/runMatchdayWorker';
import {
  clearCustomDbPatch,
  deleteCareerFromDexie,
  extractSaveSlotSummary,
  listSaveSlots,
  loadCareerFromDexie,
  loadCustomDbPatch,
  saveCareerToDexie,
  saveCustomDbPatch,
  type ClubSeasonFinishEntry,
  type SaveSlotRecord,
  type SaveSlotSummary,
  type WeeklySnapshot,
} from '@/lib/db/dexie';
import {
  applyCustomDbPatch,
  applySafeDbPatchToActiveCareer,
  createEmptyCustomDbPatch,
  getEffectiveDomesticCups,
  getNonLeagueId,
  INSTANT_BANKRUPTCY_THRESHOLD_EUR,
  isPatchNonEmpty,
  type CustomDbPatch,
} from '@/lib/db/customDbPatch';
import {
  advanceAcademyProspectsOneSeason,
  ALL_SPONSOR_SLOTS,
  applyEndOfSeasonDevelopment,
  applyWeeklyTraining,
  buildCountryNamePools,
  computeDomesticMeritPaymentEur,
  computeDynamicWageBudget,
  computeEndOfSeasonTaxAndDividend,
  computeGlobalMarketValue,
  computeMatchPlayerBonusEur,
  computeNextStadiumCapacity,
  computeRealisticWeeklyWage,
  countForeignPlayers,
  DEFAULT_AUTO_RENEW_CONFIG,
  DEFAULT_AUTO_TRANSFER_LIST_CONFIG,
  ensureMinimumSquadSizes,
  ensurePlayerPotentialMetadata,
  estimateMatchAttendance,
  evaluateAutoTransferListIds,
  evaluateClubTransferBid,
  evaluateContractRenewal,
  evaluateIncomingOfferCounter,
  evaluateLoanInOffer,
  evaluatePlayerContractOffer,
  evaluateScoutReportForPlayer,
  evaluateSponsorTarget,
  evaluateTransferOffer,
  EXTERNAL_CLUB_ID,
  generateDomesticCupsMatches,
  generateIncomingOffersForUserClub,
  generateManagerJobOffers,
  generateNextCupRound,
  generateNextCupRoundForCup,
  generatePialaIndonesiaBracket,
  generatePreSeasonFriendlies,
  generateSponsorOffersForSlot,
  generateYouthProspects,
  getAiSeasonSponsorBonus,
  getAiWeeklySponsorIncome,
  getDefaultTicketPrices,
  getExpectedRenewalWage,
  getFacilityUpgradeCost,
  getForeignPlayerLimit,
  getForeignQuotaRules,
  getFreeAgentSigningBonusEur,
  getLoanFeeEur,
  getScoutExpirySeason,
  getWeeklyBroadcastIncome,
  getWeeklyClubOperationsCost,
  getWeeklyFacilityUpkeep,
  getWeeklyMerchandiseIncome,
  hasReachedSeasonClubLimit,
  isForeignPlayer,
  isScoutSeasonStillValid,
  isTransferWindowOpen,
  maintainAnnualYouthPopulation,
  MAX_FACILITY_LEVEL,
  MIN_SQUAD_SIZE,
  pickLoanDestinationClub,
  promoteProspectToPlayer,
  recordMidSeasonClubStint,
  resolveScoutSearchMission,
  runAIClubManagement,
  type AutoPickMode,
  type AutoRenewConfig,
  type AutoTransferListConfig,
  type BankLoan,
  type ClubNewsItem,
  type ClubSeasonSpend,
  type CupMatch,
  type FacilityKey,
  type FinanceLedgerEntry,
  type FriendlyMatch,
  type IncomingTransferOffer,
  type JobOffer,
  type LeagueChampionRecord,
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
  buildPureBestLineupForClub,
  computeAdaptiveAITactics,
  computeMatchRewards,
  pickClubNaturalFormation,
  simulateMatchInstant,
  simulateMatchWeightedFast,
  type MatchResultSummary,
  type PlayerMatchDelta,
} from '@/lib/engine/matchEngine';
import {
  type AfcCompetitionId,
  type Club,
  type ContinentalTournamentConfig,
  type CurrencyCode,
  type DomesticCupConfig,
  type Fixture,
  type FormationId,
  type LanguageCode,
  type League,
  type Mentality,
  type PitchBossDatabase,
  type Player,
} from '@/lib/types/game';
import { getEffectiveSlotRating, getPositionFit } from '@/lib/utils/positions';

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

interface GameSettings {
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

interface GameState extends GameSettings {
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
  activeConfederation: 'AFC' | 'UEFA';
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
  importSaveJson: (rawJson: string) => Promise<{ ok: boolean; message: string }>;

  // Tactics & Squad
  setUserFormation: (formation: FormationId) => void;
  setUserMentality: (mentality: Mentality) => void;
  assignPlayerToSlot: (slotKey: string, playerId: string) => void;
  setAutoPickMode: (mode: AutoPickMode) => void;
  autoPickUserLineup: (modeOverride?: AutoPickMode) => void;

  // Milestone 3: Management, Transfers, Training, Facilities, Academy
  setTrainingFocus: (focus: TrainingFocus) => void;
  upgradeFacility: (key: FacilityKey) => { ok: boolean; message: string };
  promoteYouthProspect: (prospectId: string) => void;
  releaseYouthProspect: (prospectId: string) => void;
  attemptTransfer: (
    playerId: string,
    offerFeeEur: number,
    offerWageEur: number,
    years?: number,
    squadRole?: SquadRole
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
    squadRole?: SquadRole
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
    counterFeeEur: number
  ) => { outcome: 'ACCEPTED' | 'COUNTERED' | 'REJECTED'; message: string; revisedFeeEur?: number };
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

const SETTINGS_KEY = 'pitchboss_settings_v1';

function loadStoredSettings(): GameSettings {
  if (typeof window === 'undefined') {
    return { language: 'id', currency: 'IDR', theme: 'light' };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { language: 'id', currency: 'IDR', theme: 'light' };
    const parsed = JSON.parse(raw);
    return {
      language: parsed.language === 'en' ? 'en' : 'id',
      currency: ['EUR', 'GBP', 'USD', 'IDR'].includes(parsed.currency) ? parsed.currency : 'IDR',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return { language: 'id', currency: 'IDR', theme: 'light' };
  }
}

function saveStoredSettings(s: GameSettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function hasPendingUserAfcMatch(
  afcTournaments: AfcTournament[],
  currentMatchday: number,
  userClubId: string | null
): boolean {
  if (!userClubId) return false;
  return afcTournaments.some((t) =>
    t.matches.some(
      (m) =>
        !m.played &&
        m.matchdayTrigger === currentMatchday &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    )
  );
}

function buildBestLineupForClub(
  formation: FormationId,
  squad: Player[],
  leagueId: string,
  registeredForeignSet?: Set<string>,
  unlimitedForeign = false,
  mode: AutoPickMode = 'OVR'
): { lineup: Record<string, string>; bench: string[] } {
  const slots = FORMATIONS[formation].slots;
  const rules = getForeignQuotaRules(leagueId);
  const eligible = squad.filter((p) => {
    if (p.injuryWeeks > 0 || p.suspendedMatches > 0) return false;
    if (
      !unlimitedForeign &&
      registeredForeignSet &&
      isForeignPlayer(p.nationality, leagueId) &&
      !registeredForeignSet.has(p.id)
    ) {
      return false;
    }
    return true;
  });
  const pool = eligible.length >= 11 ? eligible : squad;
  const used = new Set<string>();
  const lineup: Record<string, string> = {};
  let foreignInXI = 0;

  const scoreForMode = (p: Player, slotPos: Player['position']): number => {
    const eff = getEffectiveSlotRating(p, slotPos);
    switch (mode) {
      case 'FRESHNESS':
        // Strongly prioritize fresh players while still respecting position fit
        return eff * 0.58 + p.stamina * 0.62;
      case 'YOUTH':
        // Strongly prioritize young players & wonderkids while keeping position sanity
        return eff * 0.58 + Math.max(0, 34 - p.age) * 2.4 + Math.max(0, p.potential - p.overall) * 0.6;
      case 'FORM': {
        const ratingBonus = p.seasonStats.avgRating > 0 ? (p.seasonStats.avgRating - 6.0) * 10 : 0;
        return eff * 0.58 + p.form * 0.35 + p.morale * 0.12 + ratingBonus;
      }
      case 'BALANCED': {
        // Rotate tired players automatically so starters rest before hitting extreme fatigue
        const tiredPenalty = p.stamina < 55 ? -22 : p.stamina < 65 ? -12 : p.stamina < 72 ? -5 : 0;
        return eff * 0.72 + p.stamina * 0.24 + p.form * 0.14 + tiredPenalty;
      }
      case 'LEAST_PLAYED': {
        // Strictly respect formation fit: only pick NATURAL (green), SECONDARY (blue), or ADEQUATE (orange).
        // Never pick OUT_OF_POSITION / EMERGENCY_GK (red) unless no valid fit exists.
        const fit = getPositionFit(p, slotPos).fit;
        if (fit === 'OUT_OF_POSITION' || fit === 'EMERGENCY_GK') {
          return -10_000 + eff;
        }
        const fitBonus = fit === 'NATURAL' ? 12 : fit === 'SECONDARY' ? 6 : 0;
        const apps = p.seasonStats.appearances;
        const starts = p.seasonStats.starts ?? apps;
        return 1_000 + fitBonus + eff * 0.4 - apps * 14 - starts * 4;
      }
      case 'OVR':
      default:
        return eff;
    }
  };

  for (const slot of slots) {
    let best: Player | undefined;
    let bestScore = -Infinity;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (!unlimitedForeign && isForeignPlayer(p.nationality, leagueId) && foreignInXI >= rules.maxOnPitch) continue;
      const score = scoreForMode(p, slot.position);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) {
      // Fallback if club genuinely has too few local players
      best = pool.find((p) => !used.has(p.id));
    }
    if (best) {
      lineup[slot.slotKey] = best.id;
      used.add(best.id);
      if (isForeignPlayer(best.nationality, leagueId)) foreignInXI += 1;
    }
  }

  let foreignInMatchday = foreignInXI;
  const bench: string[] = [];
  const benchSort = (a: Player, b: Player) => {
    if (mode === 'YOUTH') return a.age - b.age || b.potential - a.potential;
    if (mode === 'FRESHNESS') return b.stamina - a.stamina || b.overall - a.overall;
    if (mode === 'FORM') return b.form - a.form || b.overall - a.overall;
    if (mode === 'LEAST_PLAYED') {
      return a.seasonStats.appearances - b.seasonStats.appearances || b.overall - a.overall;
    }
    return b.overall - a.overall;
  };
  for (const p of pool.filter((x) => !used.has(x.id)).sort(benchSort)) {
    if (bench.length >= 9) break;
    if (!unlimitedForeign && isForeignPlayer(p.nationality, leagueId) && foreignInMatchday >= rules.maxMatchdaySquad) continue;
    bench.push(p.id);
    if (isForeignPlayer(p.nationality, leagueId)) foreignInMatchday += 1;
  }

  return { lineup, bench };
}

function incrementSeasonLabel(season: string): string {
  const parts = season.split('/');
  if (parts.length === 2) {
    const y1 = parseInt(parts[0], 10);
    const y2 = parseInt(parts[1], 10);
    if (!Number.isNaN(y1) && !Number.isNaN(y2)) {
      return `${y1 + 1}/${y2 + 1}`;
    }
  }
  return '2026/2027';
}

function cleanPlayerName(raw: string): string {
  return raw
    .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s*\([^)]*(?:football|soccer|born|pemain|lahir|\d{4})[^)]*\)/gi, '')
    .replace(/[\[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function autoRegisterForeignPlayers(players: Player[], clubId: string, leagueId: string): string[] {
  const limit = getForeignPlayerLimit(leagueId);
  return players
    .filter((p) => p.clubId === clubId && isForeignPlayer(p.nationality, leagueId))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, limit)
    .map((p) => p.id);
}

/**
 * Returns the set of league IDs that should be simulated this season:
 * 1) User's own domestic country leagues (Tier 1 + Tier 2 if any)
 * 2) Any league that has at least one club competing in the current season's AFC main tournaments (ACLE, ACL2, ACGL)
 * Non-simulated leagues remain in the DB and can still qualify via AFC coefficient;
 * once a country enters AFC main stage, its league is automatically simulated that season.
 */
function getSimulatedLeagueIds(
  leagues: League[],
  clubs: Club[],
  userClubId: string | null,
  afcTournaments: AfcTournament[],
  uefaTournaments: UefaTournament[] = []
): Set<string> {
  const active = new Set<string>();
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  // Always simulate ALL tiers (1..6+) of the user's domestic country
  const userClub = userClubId ? clubMap.get(userClubId) : undefined;
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : AFC_COUNTRIES[0];
  const activeConfederation = getCountryConfederation(userCountry);
  for (const lid of getCountryLeagueIds(userCountry)) {
    active.add(lid);
  }
  if (userClub) active.add(userClub.leagueId);

  // Full World Mode tiered sim: only full-simulate continental participant leagues in the active confederation;
  // non-active continent runs super-lightweight seasonal resolution to keep CPU & RAM fast.
  if (activeConfederation === 'AFC') {
    for (const tourn of afcTournaments) {
      for (const grp of tourn.groups) {
        for (const cid of grp.clubIds) {
          const c = clubMap.get(cid);
          if (c) active.add(c.leagueId);
        }
      }
    }
  } else {
    for (const tourn of uefaTournaments) {
      for (const cid of tourn.leaguePhaseClubIds) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
      for (const cid of tourn.directClubIds ?? []) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
      for (const cid of tourn.qualifyingPoolClubIds ?? []) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
    }
  }

  // Filter to leagues that actually exist
  const existing = new Set(leagues.map((l) => l.id));
  for (const id of Array.from(active)) {
    if (!existing.has(id)) active.delete(id);
  }
  return active;
}

/**
 * Keeps every AI club's stored `tactics.lineup` and `bench` synced to their
 * PURE Best XI (ranked by OVR & position fit, ignoring temporary fatigue) so
 * Club Profile views always display the opponent's genuine Best Starting XI.
 */
// Cached AFC coefficient rankings keyed by object reference (only recomputed when AFC tournaments/coefficients change)
type AfcCoeffArg = Parameters<typeof computeAfcCoefficientRankings>[0];
let cachedAfcCoeffRef: AfcCoeffArg | null = null;
let cachedAfcTournRef: AfcTournament[] | null = null;
let cachedAfcRankings: ReturnType<typeof computeAfcCoefficientRankings> | null = null;

function getCachedAfcCoefficientRankings(
  afcCoefficients: AfcCoeffArg,
  afcTournaments: AfcTournament[],
  clubs: Club[]
): ReturnType<typeof computeAfcCoefficientRankings> {
  if (
    cachedAfcRankings &&
    cachedAfcCoeffRef === afcCoefficients &&
    cachedAfcTournRef === afcTournaments
  ) {
    return cachedAfcRankings;
  }
  cachedAfcCoeffRef = afcCoefficients;
  cachedAfcTournRef = afcTournaments;
  cachedAfcRankings = computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs);
  return cachedAfcRankings;
}

function syncAllAIBestLineups(
  clubs: Club[],
  players: Player[],
  userClubId?: string | null,
  onlyClubIds?: Set<string>
): void {
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    if (onlyClubIds && !onlyClubIds.has(p.clubId)) continue;
    let arr = byClub.get(p.clubId);
    if (!arr) {
      arr = [];
      byClub.set(p.clubId, arr);
    }
    arr.push(p);
  }
  for (const c of clubs) {
    if (c.id === userClubId) continue;
    if (onlyClubIds && !onlyClubIds.has(c.id)) continue;
    const sq = byClub.get(c.id) ?? [];
    if (sq.length === 0) continue;
    const { lineup, bench } = buildPureBestLineupForClub(c.tactics.formation, sq, c.leagueId);
    c.tactics = {
      ...c.tactics,
      lineup,
      bench,
    };
  }
}

function normalizeBalancedWages(
  clubs: Club[],
  players: Player[],
  userClubId?: string | null,
  assignAiFormations = false,
  recomputeWages = true
): void {
  // Normalize Market Value (no €256M bloat), Dynamic Potential metadata & OVR-scaled Weekly Wages
  // NOTE: recomputeWages is ONLY true on fresh career initialization so active contracts keep their locked wages!
  for (const p of players) {
    ensurePlayerPotentialMetadata(p);
    p.marketValue = computeGlobalMarketValue(
      p.overall,
      p.age,
      p.position,
      p.potential,
      p.seasonStats.avgRating,
      p.seasonStats.goals + p.seasonStats.assists
    );
    if (recomputeWages || !Number.isFinite(p.wage) || p.wage <= 0) {
      p.wage = computeRealisticWeeklyWage(p.marketValue, p.overall);
    }
  }
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    let arr = byClub.get(p.clubId);
    if (!arr) {
      arr = [];
      byClub.set(p.clubId, arr);
    }
    arr.push(p);
  }
  for (const c of clubs) {
    const clubPlayers = byClub.get(c.id) ?? [];
    const totalWages = clubPlayers.reduce((s, p) => s + p.wage, 0);
    c.wageBudget = Math.max(8000, Math.round((totalWages * 1.35) / 500) * 500);
    if (c.id !== userClubId) {
      const targetForm =
        assignAiFormations && c.tactics.formation === '4-3-3'
          ? pickClubNaturalFormation(c)
          : c.tactics.formation;
      const { lineup, bench } = buildPureBestLineupForClub(
        targetForm,
        clubPlayers,
        c.leagueId
      );
      c.tactics = {
        ...c.tactics,
        formation: targetForm,
        lineup,
        bench,
      };
    }
  }
}

const SAVE_SCHEMA_VERSION = 2;
let persistQueue: Promise<void> = Promise.resolve();
let initAppPromise: Promise<void> | null = null;
let baseDbLoadPromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPersistFn: (() => Promise<void>) | null = null;
let pagehideHooked = false;

function cancelPendingPersist(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  pendingPersistFn = null;
}

function flushPendingPersist(): void {
  if (!pendingPersistFn) return;
  const fn = pendingPersistFn;
  cancelPendingPersist();
  void fn();
}

function schedulePersist(fn: () => Promise<void>, delayMs = 450): void {
  if (typeof window !== 'undefined' && !pagehideHooked) {
    pagehideHooked = true;
    window.addEventListener('pagehide', flushPendingPersist);
  }
  if (persistTimer) clearTimeout(persistTimer);
  pendingPersistFn = fn;
  persistTimer = setTimeout(() => {
    const run = pendingPersistFn;
    persistTimer = null;
    pendingPersistFn = null;
    if (run) void run();
  }, delayMs);
}

// Fast shallow-clone helpers (15-25x faster than structuredClone for 15,000+ players every matchday)
function clonePlayerFast(p: Player): Player {
  return {
    ...p,
    stats: { ...p.stats },
    seasonStats: { ...p.seasonStats },
    loanInfo: p.loanInfo ? { ...p.loanInfo } : undefined,
  };
}

function cloneClubFast(c: Club): Club {
  return {
    ...c,
    facilities: { ...c.facilities },
    facilityUpgradedSeason: c.facilityUpgradedSeason ? { ...c.facilityUpgradedSeason } : undefined,
    tactics: {
      ...c.tactics,
      lineup: { ...c.tactics.lineup },
      bench: [...c.tactics.bench],
    },
  };
}

function cloneFixtureFast(f: Fixture): Fixture {
  return f.penalties ? { ...f, penalties: { ...f.penalties } } : { ...f };
}

function cloneClubSpendShallow(
  spend: Record<string, Record<string, ClubSeasonSpend>>
): Record<string, Record<string, ClubSeasonSpend>> {
  const out: Record<string, Record<string, ClubSeasonSpend>> = {};
  for (const [cid, bySeason] of Object.entries(spend)) {
    const inner: Record<string, ClubSeasonSpend> = {};
    for (const [sn, val] of Object.entries(bySeason)) {
      inner[sn] = { ...val };
    }
    out[cid] = inner;
  }
  return out;
}

const DEFAULT_EXPECTED_LEAGUE_COUNTS: Record<string, number> = {
  'idn-liga-1': 18,
  'idn-liga-2': 20,
};

function computeExpectedLeagueCounts(clubs: Club[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of clubs) {
    counts[c.leagueId] = (counts[c.leagueId] ?? 0) + 1;
  }
  return counts;
}

/**
 * League Size Invariant Guard:
 * Ensures no country's Tier 1 league ever loses participants across seasons
 * (and automatically heals legacy saves where e.g. Indonesia Liga 1 shrunk below 18 clubs).
 * Always rebalances Indonesia Liga 2 groups even when baseDb has been freed from RAM!
 */
export function repairLeagueParticipantCounts(
  clubs: Club[],
  leagues: League[],
  baseDb: { clubs: Club[] } | null,
  userClubId?: string | null,
  expectedCountsOverride?: Record<string, number>
): void {
  const expectedByLeague = new Map<string, number>();
  if (baseDb && baseDb.clubs.length > 0) {
    for (const bc of baseDb.clubs) {
      expectedByLeague.set(bc.leagueId, (expectedByLeague.get(bc.leagueId) ?? 0) + 1);
    }
  } else if (expectedCountsOverride && Object.keys(expectedCountsOverride).length > 0) {
    for (const [lid, cnt] of Object.entries(expectedCountsOverride)) {
      if (cnt > 0) expectedByLeague.set(lid, cnt);
    }
  }
  // Built-in safety fallback for Indonesia so Liga 1 (18) & Liga 2 (20) are ALWAYS protected
  for (const [lid, cnt] of Object.entries(DEFAULT_EXPECTED_LEAGUE_COUNTS)) {
    if (!expectedByLeague.has(lid) && leagues.some((l) => l.id === lid)) {
      expectedByLeague.set(lid, cnt);
    }
  }

  for (const country of AFC_COUNTRIES) {
    const t1Id = country.tier1LeagueId;
    const expectedT1 = expectedByLeague.get(t1Id) ?? 0;
    if (expectedT1 <= 0) continue;

    const currentT1 = clubs.filter((c) => c.leagueId === t1Id);
    if (currentT1.length < expectedT1) {
      let needed = expectedT1 - currentT1.length;
      const pools: string[] = [];
      if (country.hasTier2 && country.tier2LeagueId) pools.push(country.tier2LeagueId);
      pools.push(getNonLeagueId(country.code));

      for (const poolId of pools) {
        if (needed <= 0) break;
        const candidates = clubs
          .filter((c) => c.leagueId === poolId && c.id !== userClubId)
          .sort((a, b) => b.reputation - a.reputation);
        for (const cand of candidates) {
          if (needed <= 0) break;
          cand.leagueId = t1Id;
          delete cand.groupId;
          needed -= 1;
        }
      }
    } else if (currentT1.length > expectedT1 && country.hasTier2 && country.tier2LeagueId) {
      const excess = currentT1.length - expectedT1;
      const candidates = currentT1
        .filter((c) => c.id !== userClubId)
        .sort((a, b) => a.reputation - b.reputation)
        .slice(0, excess);
      for (const cand of candidates) {
        cand.leagueId = country.tier2LeagueId;
      }
    }

    // Also guard Tier 2 participant count against Non-League pool if expectedT2 is known
    if (country.hasTier2 && country.tier2LeagueId) {
      const t2Id = country.tier2LeagueId;
      const expectedT2 = expectedByLeague.get(t2Id) ?? 0;
      const nlId = getNonLeagueId(country.code);
      if (expectedT2 > 0) {
        const currentT2 = clubs.filter((c) => c.leagueId === t2Id);
        if (currentT2.length < expectedT2) {
          const neededT2 = expectedT2 - currentT2.length;
          const nlCands = clubs
            .filter((c) => c.leagueId === nlId && c.id !== userClubId)
            .sort((a, b) => b.reputation - a.reputation)
            .slice(0, neededT2);
          for (const cand of nlCands) {
            cand.leagueId = t2Id;
          }
        }
      }
    }
  }

  // Always clear stale groupId from clubs not in Indonesia Liga 2
  for (const c of clubs) {
    if (c.leagueId !== 'idn-liga-2' && c.groupId) {
      delete c.groupId;
    }
  }

  // ALWAYS rebalance Liga 2 groups to match current idn-liga-2 clubs (even when baseDb is null!)
  const liga2 = leagues.find((l) => l.id === 'idn-liga-2');
  if (liga2 && liga2.groups && liga2.groups.length === 2) {
    const liga2Clubs = clubs.filter((c) => c.leagueId === 'idn-liga-2');
    const half = Math.ceil(liga2Clubs.length / 2);
    const westIds = liga2Clubs.slice(0, half).map((c) => c.id);
    const eastIds = liga2Clubs.slice(half).map((c) => c.id);
    const westSet = new Set(westIds);
    liga2.groups[0].clubIds = westIds;
    liga2.groups[1].clubIds = eastIds;
    for (const c of liga2Clubs) {
      c.groupId = westSet.has(c.id) ? liga2.groups[0].id : liga2.groups[1].id;
    }
  }
}

/** Keeps only active players in playerHistory & caps entries per player so multi-decade saves never bloat */
function prunePlayerHistoryForActive(
  history: Record<string, PlayerClubHistoryEntry[]>,
  activePlayerIds: Set<string>,
  priorityPlayerIds?: Set<string>,
  maxEntriesPerPlayer = 5,
  maxPriorityEntries = 10
): Record<string, PlayerClubHistoryEntry[]> {
  const out: Record<string, PlayerClubHistoryEntry[]> = {};
  for (const [pid, entries] of Object.entries(history)) {
    if (!activePlayerIds.has(pid)) continue;
    const cap = priorityPlayerIds?.has(pid) ? maxPriorityEntries : maxEntriesPerPlayer;
    out[pid] = entries.length > cap ? entries.slice(0, cap) : entries;
  }
  return out;
}

/** Appends transfer items into per-club, per-season archive (max 6 seasons & 30 items/season/club) */
function appendTransfersToArchive(
  existing: Record<string, Record<string, TransferNewsItem[]>>,
  items: TransferNewsItem[],
  clubIdByName: Map<string, string>
): Record<string, Record<string, TransferNewsItem[]>> {
  if (items.length === 0) return existing;
  const next: Record<string, Record<string, TransferNewsItem[]>> = { ...existing };

  const pushForClub = (clubId: string, item: TransferNewsItem) => {
    const bySeason = next[clubId] ? { ...next[clubId] } : {};
    const cur = bySeason[item.season] ? [...bySeason[item.season]] : [];
    if (!cur.some((x) => x.id === item.id)) {
      cur.unshift(item);
      if (cur.length > 30) cur.length = 30;
    }
    bySeason[item.season] = cur;
    const seasonKeys = Object.keys(bySeason).sort();
    if (seasonKeys.length > 6) {
      for (const oldKey of seasonKeys.slice(0, seasonKeys.length - 6)) {
        delete bySeason[oldKey];
      }
    }
    next[clubId] = bySeason;
  };

  for (const item of items) {
    const toId = clubIdByName.get(item.toClubName);
    const fromId = clubIdByName.get(item.fromClubName);
    if (toId) pushForClub(toId, item);
    if (fromId && fromId !== toId) pushForClub(fromId, item);
  }
  return next;
}

/** Keeps only the last N seasons per club in clubSpendBySeason */
function pruneClubSpendBySeason(
  spend: Record<string, Record<string, ClubSeasonSpend>>,
  maxSeasonsPerClub = 6
): Record<string, Record<string, ClubSeasonSpend>> {
  const out: Record<string, Record<string, ClubSeasonSpend>> = {};
  for (const [cid, bySeason] of Object.entries(spend)) {
    const keys = Object.keys(bySeason).sort().slice(-maxSeasonsPerClub);
    if (keys.length === 0) continue;
    const trimmed: Record<string, ClubSeasonSpend> = {};
    for (const k of keys) trimmed[k] = bySeason[k];
    out[cid] = trimmed;
  }
  return out;
}

/** Removes retired/expired scout reports */
function pruneScoutReportsForActive(
  reports: Record<string, ScoutReport>,
  activePlayerIds: Set<string>,
  currentSeason: string
): Record<string, ScoutReport> {
  const out: Record<string, ScoutReport> = {};
  for (const [pid, rep] of Object.entries(reports)) {
    if (!activePlayerIds.has(pid)) continue;
    if (!isScoutSeasonStillValid(rep.season, currentSeason)) continue;
    out[pid] = rep;
  }
  return out;
}

/** Keeps only current-season cooldown entries */
function pruneRecentlySigned(
  signed: Record<string, { season: string; matchday: number }>,
  currentSeason: string
): Record<string, { season: string; matchday: number }> {
  const out: Record<string, { season: string; matchday: number }> = {};
  for (const [pid, info] of Object.entries(signed)) {
    if (info.season === currentSeason) out[pid] = info;
  }
  return out;
}

function buildSaveSlotRecord(s: GameState): SaveSlotRecord | null {
  if (!s.saveId || !s.userClubId) return null;
  const club = s.clubs.find((c) => c.id === s.userClubId);
  const league = s.leagues.find((l) => l.id === club?.leagueId);
  return {
    id: s.saveId,
    schemaVersion: SAVE_SCHEMA_VERSION,
    name: `${club?.name ?? 'Klub'} (${s.season})`,
    clubId: s.userClubId,
    clubName: club?.name ?? 'Klub',
    leagueName: league?.name ?? 'Liga',
    season: s.season,
    matchday: s.currentMatchday,
    updatedAt: new Date().toISOString(),
    leagues: s.leagues,
    clubs: s.clubs,
    players: s.players,
    fixtures: s.fixtures,
    lastSeasonResolution: s.lastSeasonResolution,
    trainingFocus: s.trainingFocus,
    autoPickMode: s.autoPickMode,
    youthProspects: s.youthProspects,
    transferNews: s.transferNews,
    newsItems: s.newsItems,
    incomingOffers: s.incomingOffers,
    transferListedIds: s.transferListedIds,
    recentlySignedPlayers: s.recentlySignedPlayers,
    pendingTransfers: s.pendingTransfers,
    hiredScouts: s.hiredScouts,
    scoutAssignments: s.scoutAssignments,
    scoutReports: s.scoutReports,
    scoutHistory: s.scoutHistory,
    ticketPriceEur: s.ticketPriceEur,
    ticketPrices: s.ticketPrices,
    wageAllocationPct: s.wageAllocationPct,
    autoRenewConfig: s.autoRenewConfig,
    friendlyMatches: s.friendlyMatches,
    clubSpendBySeason: s.clubSpendBySeason,
    sponsorTier: s.sponsorTier,
    sponsorContracts: s.sponsorContracts,
    bankLoans: s.bankLoans,
    financeLedger: s.financeLedger,
    seasonHistory: s.seasonHistory,
    clubFinishHistory: s.clubFinishHistory,
    clubTransferArchive: s.clubTransferArchive,
    leagueChampionsHistory: s.leagueChampionsHistory,
    playerHistory: s.playerHistory,
    registeredForeignIds: s.registeredForeignIds,
    weeklySnapshots: s.weeklySnapshots,
    managerProfile: s.managerProfile,
    jobOffers: s.jobOffers,
    cupMatches: s.cupMatches,
    afcTournaments: s.afcTournaments,
    afcChampionsHistory: s.afcChampionsHistory,
    afcCoefficients: s.afcCoefficients,
    uefaTournaments: s.uefaTournaments,
    uefaChampionsHistory: s.uefaChampionsHistory,
    uefaCoefficients: s.uefaCoefficients,
    intercontinentalHistory: s.intercontinentalHistory,
    clubRankings: s.clubRankings,
    consecutiveDeficitSeasons: s.consecutiveDeficitSeasons,
    ffpHistory: s.ffpHistory,
    ffpBreachCount: s.ffpBreachCount,
    ffpEmbargoActive: s.ffpEmbargoActive,
    activeConfederation: s.activeConfederation,
    gameOverReason: s.gameOverReason,
    isCustomDb: s.isCustomDb,
    domesticCupConfigs: s.domesticCupConfigs,
    continentalConfigs: s.continentalConfigs,
  };
}

const DEFAULT_MANAGER: ManagerProfile = {
  name: 'Pelatih Kepala',
  level: 1,
  xp: 0,
  reputation: 60,
  matchesManaged: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  trophies: [],
  clubsManaged: [],
};

const INITIAL_LEAGUE_CHAMPIONS: LeagueChampionRecord[] = [
  { season: '2024/2025', leagueId: 'idn-liga-1', clubId: 'persib', clubName: 'Persib Bandung', points: 69 },
  { season: '2023/2024', leagueId: 'idn-liga-1', clubId: 'persib', clubName: 'Persib Bandung' },
  { season: '2022/2023', leagueId: 'idn-liga-1', clubId: 'psm', clubName: 'PSM Makassar', points: 75 },
  { season: '2024/2025', leagueId: 'idn-liga-2', clubId: 'psim', clubName: 'PSIM Yogyakarta' },
  { season: '2023/2024', leagueId: 'idn-liga-2', clubId: 'psbs-biak', clubName: 'PSBS Biak' },
];

export const useGameStore = create<GameState>((set, get) => ({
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

  initApp: async () => {
    if (get().appInitialized) return;
    if (initAppPromise) return initAppPromise;
    const stored = loadStoredSettings();
    applyThemeToDom(stored.theme);
    set({ ...stored, baseDbError: null });

    initAppPromise = (async () => {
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
        initAppPromise = null;
      }
    })();

    return initAppPromise;
  },

  ensureBaseDbLoaded: async () => {
    if (get().baseDb && get().rawBaseDb) return;
    if (baseDbLoadPromise) return baseDbLoadPromise;

    // Ensure settings, saveSlots, and customDbPatch are loaded first
    if (!get().appInitialized) {
      await get().initApp();
    }

    set({ loadingBaseDb: true, baseDbError: null });

    baseDbLoadPromise = (async () => {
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
        baseDbLoadPromise = null;
      }
    })();

    return baseDbLoadPromise;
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
    if (!s.userClubId) {
      return { ok: false, message: 'Tidak ada karier aktif yang sedang berjalan.' };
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
        message: 'Belum ada perubahan liga/piala/kontinental/klub/pemain yang disimpan.',
      };
    }
    const parts: string[] = [];
    if (leagues > 0) parts.push(`${leagues} liga`);
    if (cups > 0) parts.push(`${cups} piala`);
    if (continental > 0) parts.push(`${continental} kontinental`);
    if (clubs > 0) parts.push(`${clubs} klub`);
    if (players > 0) parts.push(`${players} pemain diedit`);
    if (addedPlayers > 0) parts.push(`${addedPlayers} pemain baru`);
    return {
      ok: true,
      message: `Berhasil disimpan ke karier aktif (${parts.join(', ')}).`,
    };
  },

  setActiveTab: (tab) => {
    set({
      activeTab: tab,
      navHistory: [],
      inspectedPlayerInitialMode: 'none',
    });
    navigateTo(getRouteForTab(tab));
  },

  openPlayerProfile: (playerId, initialMode = 'none') => {
    const s = get();
    const nextHist = [
      ...s.navHistory.slice(-8),
      {
        tab: s.activeTab,
        playerId: s.inspectedPlayerId,
        clubId: s.inspectedClubId,
      },
    ];
    set({
      activeTab: 'player_profile',
      inspectedPlayerId: playerId,
      inspectedPlayerInitialMode: initialMode,
      navHistory: nextHist,
    });
    navigateTo(getPlayerRoute(playerId, initialMode));
  },

  openClubProfile: (clubId) => {
    const s = get();
    const nextHist = [
      ...s.navHistory.slice(-8),
      {
        tab: s.activeTab,
        playerId: s.inspectedPlayerId,
        clubId: s.inspectedClubId,
      },
    ];
    set({
      activeTab: 'club_profile',
      inspectedClubId: clubId,
      navHistory: nextHist,
    });
    navigateTo(getClubRoute(clubId));
  },

  goBack: () => {
    const s = get();
    if (s.navHistory.length > 0) {
      const prev = s.navHistory[s.navHistory.length - 1];
      set({
        activeTab: prev.tab,
        inspectedPlayerId: prev.playerId ?? null,
        inspectedClubId: prev.clubId ?? null,
        inspectedPlayerInitialMode: 'none',
        navHistory: s.navHistory.slice(0, -1),
      });
    } else {
      set({ activeTab: 'dashboard', inspectedPlayerId: null, inspectedClubId: null });
    }
    navigateBack('/dashboard');
  },

  setLanguage: (language) => {
    set({ language });
    const { currency, theme } = get();
    saveStoredSettings({ language, currency, theme });
  },

  setCurrency: (currency) => {
    set({ currency });
    const { language, theme } = get();
    saveStoredSettings({ language, currency, theme });
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
    const { language, currency } = get();
    saveStoredSettings({ language, currency, theme });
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
    const initialProspects = userClubObj ? generateYouthProspects(userClubObj, 4, 0) : [];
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
      managerProfile: {
        ...DEFAULT_MANAGER,
        name: managerName?.trim() || 'Pelatih Kepala',
        reputation: userClubObj ? Math.max(55, userClubObj.reputation - 8) : 60,
        clubsManaged: userClubObj ? [userClubObj.name] : [],
      },
      jobOffers: [],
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

    const initialProspects = generateYouthProspects(customClub, 4, 0);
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
      managerProfile: {
        ...DEFAULT_MANAGER,
        name: input.managerName?.trim() || 'Pelatih Kepala',
        reputation: 58,
        clubsManaged: [customClub.name],
      },
      jobOffers: [],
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
    // Repair any AI clubs below MIN_SQUAD_SIZE (23) & replenish U23 youth pool on legacy saves
    ensureMinimumSquadSizes(rec.clubs, cleanedPlayers, rec.season, rec.clubId, true);
    const u23FreeCount = cleanedPlayers.filter((p) => p.clubId === null && p.age <= 22).length;
    if (u23FreeCount < 25) {
      maintainAnnualYouthPopulation(rec.clubs, cleanedPlayers, rec.season, rec.clubId, 120);
    }
    // Never overwrite saved formations or active contract wages on load!
    normalizeBalancedWages(rec.clubs, cleanedPlayers, rec.clubId, false, false);
    const userClubObj = rec.clubs.find((c) => c.id === rec.clubId);
    const existingProspects =
      rec.youthProspects && rec.youthProspects.length > 0
        ? rec.youthProspects
        : userClubObj
        ? generateYouthProspects(userClubObj, 4, 0)
        : [];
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
      friendlyMatches: rec.friendlyMatches ?? [],
      clubSpendBySeason: pruneClubSpendBySeason(rec.clubSpendBySeason ?? {}, 6),
      sponsorTier: rec.sponsorTier ?? 'BALANCED',
      sponsorContracts: rec.sponsorContracts ?? {},
      bankLoans: rec.bankLoans ?? [],
      financeLedger: (rec.financeLedger ?? []).slice(0, 120),
      seasonHistory: rec.seasonHistory ?? [],
      clubFinishHistory: rec.clubFinishHistory ?? {},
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
      weeklySnapshots: rec.weeklySnapshots ?? [],
      managerProfile: rec.managerProfile ?? {
        ...DEFAULT_MANAGER,
        clubsManaged: userClubObj ? [userClubObj.name] : [],
      },
      jobOffers: rec.jobOffers ?? [],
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

        // Save-safe upgrade: append any missing default domestic cups (e.g. ENG EFL Cup / Trophy / FA Trophy / Shield)
        const existingCupIds = new Set(savedMatches.map((m) => m.cupId ?? 'default'));
        const missingConfigs = expectedConfigs.filter((cfg) => !existingCupIds.has(cfg.id));
        if (missingConfigs.length > 0 && (rec.matchday ?? 1) <= 5) {
          const added = generateDomesticCupsMatches(domClubs, missingConfigs, rec.clubId);
          return [...savedMatches, ...added];
        }
        return savedMatches;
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
    persistQueue = persistQueue.then(async () => {
      await saveCareerToDexie(record);
      const prevSlots = get().saveSlots;
      const nextSlots = [
        summary,
        ...prevSlots.filter((slot) => slot.id !== summary.id),
      ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      set({ saveSlots: nextSlots, lastSavedAt: record.updatedAt });
    });
    await persistQueue;
  },

  exportActiveSaveJson: () => {
    const record = buildSaveSlotRecord(get());
    if (!record) return null;
    return JSON.stringify(record, null, 2);
  },

  importSaveJson: async (rawJson) => {
    try {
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
        return {
          ok: false,
          message: `Format file save JSON tidak valid (${check.error.issues[0]?.path.join('.') || 'schema'}).`,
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
      return { ok: true, message: `Save "${record.clubName}" (${record.season}) berhasil diimpor!` };
    } catch {
      return { ok: false, message: 'File JSON rusak atau tidak dapat dibaca.' };
    }
  },

  setUserFormation: (formation) => {
    const { userClubId, clubs, players, registeredForeignIds, afcTournaments, currentMatchday } = get();
    if (!userClubId) return;
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return;
    const squad = players.filter((p) => p.clubId === userClubId);
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);
    const { lineup, bench } = buildBestLineupForClub(
      formation,
      squad,
      club.leagueId,
      new Set(registeredForeignIds),
      isAfcNext
    );

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, formation, lineup, bench } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setUserMentality: (mentality) => {
    const { userClubId, clubs } = get();
    if (!userClubId) return;
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, mentality } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  assignPlayerToSlot: (slotKey, playerId) => {
    const { userClubId, clubs, players, registeredForeignIds, afcTournaments, currentMatchday } = get();
    if (!userClubId) return;
    const userClub = clubs.find((c) => c.id === userClubId);
    const targetP = players.find((p) => p.id === playerId);
    if (!userClub || !targetP) return;
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);

    // Domestic league foreign rules apply only when NOT preparing for an AFC international match
    if (!isAfcNext) {
      if (
        isForeignPlayer(targetP.nationality, userClub.leagueId) &&
        !registeredForeignIds.includes(targetP.id)
      ) {
        return; // Unregistered foreign player cannot be placed in Starting XI
      }

      // Enforce max foreign players on pitch simultaneously
      const rules = getForeignQuotaRules(userClub.leagueId);
      const prevId = userClub.tactics.lineup[slotKey];
      const prevP = prevId ? players.find((p) => p.id === prevId) : undefined;
      const alreadyInXI = Object.values(userClub.tactics.lineup).includes(playerId);
      if (
        !alreadyInXI &&
        isForeignPlayer(targetP.nationality, userClub.leagueId) &&
        (!prevP || !isForeignPlayer(prevP.nationality, userClub.leagueId))
      ) {
        const currentForeignInXI = Object.values(userClub.tactics.lineup).filter((pid) => {
          const pl = players.find((x) => x.id === pid);
          return pl && isForeignPlayer(pl.nationality, userClub.leagueId);
        }).length;
        if (currentForeignInXI >= rules.maxOnPitch) {
          return; // Cannot exceed max foreign players on pitch
        }
      }
    }

    set({
      clubs: clubs.map((c) => {
        if (c.id !== userClubId) return c;
        const lineup = { ...c.tactics.lineup };
        const bench = [...c.tactics.bench];
        const prevPlayerInSlot = lineup[slotKey];

        // If playerId is already in another starting slot, swap them!
        const existingSlotEntry = Object.entries(lineup).find(([, pid]) => pid === playerId);
        if (existingSlotEntry) {
          const [otherSlotKey] = existingSlotEntry;
          lineup[slotKey] = playerId;
          if (prevPlayerInSlot) {
            lineup[otherSlotKey] = prevPlayerInSlot;
          }
        } else {
          lineup[slotKey] = playerId;
          const bIdx = bench.indexOf(playerId);
          if (bIdx !== -1) {
            if (prevPlayerInSlot) {
              bench[bIdx] = prevPlayerInSlot;
            } else {
              bench.splice(bIdx, 1);
            }
          } else if (prevPlayerInSlot && !bench.includes(prevPlayerInSlot)) {
            bench.unshift(prevPlayerInSlot);
          }
        }

        return {
          ...c,
          tactics: { ...c.tactics, lineup, bench: bench.slice(0, 9) },
        };
      }),
    });
  },

  setAutoPickMode: (autoPickMode) => {
    set({ autoPickMode });
    schedulePersist(() => get().persistCurrentCareer());
  },

  autoPickUserLineup: (modeOverride) => {
    const {
      userClubId,
      clubs,
      players,
      registeredForeignIds,
      afcTournaments,
      currentMatchday,
      autoPickMode,
    } = get();
    if (!userClubId) return;
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return;
    const squad = players.filter((p) => p.clubId === userClubId);
    const isAfcNext = hasPendingUserAfcMatch(afcTournaments, currentMatchday, userClubId);
    const chosenMode = modeOverride ?? autoPickMode;
    const { lineup, bench } = buildBestLineupForClub(
      club.tactics.formation,
      squad,
      club.leagueId,
      new Set(registeredForeignIds),
      isAfcNext,
      chosenMode
    );

    set({
      autoPickMode: chosenMode,
      clubs: clubs.map((c) =>
        c.id === userClubId
          ? { ...c, tactics: { ...c.tactics, lineup, bench } }
          : c
      ),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setTrainingFocus: (trainingFocus) => {
    set({ trainingFocus });
    schedulePersist(() => get().persistCurrentCareer());
  },

  upgradeFacility: (key) => {
    const { userClubId, clubs, season } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (club.facilityUpgradedSeason?.[key] === season) {
      return {
        ok: false,
        message: 'Fasilitas ini sudah di-upgrade musim ini. Maksimal 1× upgrade per tahun/musim untuk setiap fasilitas.',
      };
    }
    const currentLevel =
      key === 'commercial' ? getClubCommercialLevel(club) : club.facilities[key];
    const cost = getFacilityUpgradeCost(key, currentLevel);
    if (cost === null) {
      return { ok: false, message: `Fasilitas sudah mencapai Level maksimal (${MAX_FACILITY_LEVEL}).` };
    }
    if (club.budget < cost) return { ok: false, message: 'Anggaran klub tidak mencukupi.' };

    const updatedClubs = clubs.map((c) => {
      if (c.id !== userClubId) return c;
      const nextFacilities = { ...c.facilities, [key]: currentLevel + 1 };
      return {
        ...c,
        budget: c.budget - cost,
        stadiumCapacity:
          key === 'stadium'
            ? computeNextStadiumCapacity(c.stadiumCapacity ?? 15000, currentLevel)
            : c.stadiumCapacity,
        facilities: nextFacilities,
        facilityUpgradedSeason: {
          ...(c.facilityUpgradedSeason ?? {}),
          [key]: season,
        },
      };
    });

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-fac-${Date.now()}`,
      season: get().season,
      matchday: get().currentMatchday,
      category: 'FACILITY',
      label: `Upgrade ${key === 'stadium' ? 'Stadion' : key === 'training' ? 'Training Ground' : 'Youth Academy'} Lv.${currentLevel + 1}`,
      amountEur: -cost,
    };

    set({
      clubs: updatedClubs,
      financeLedger: [ledgerEntry, ...get().financeLedger].slice(0, 120),
    });
    void get().persistCurrentCareer();
    return { ok: true, message: `Berhasil upgrade ke Level ${currentLevel + 1}!` };
  },

  promoteYouthProspect: (prospectId) => {
    const { userClubId, youthProspects, players, clubs, season, currentMatchday, transferNews } =
      get();
    if (!userClubId) return;
    const prospect = youthProspects.find((y) => y.id === prospectId);
    const club = clubs.find((c) => c.id === userClubId);
    if (!prospect || !club) return;

    const newPlayer = promoteProspectToPlayer(prospect, userClubId);
    const newsItem: TransferNewsItem = {
      id: `youth-promo-${prospect.id}`,
      season,
      matchday: currentMatchday,
      playerName: newPlayer.name,
      position: newPlayer.position,
      fromClubName: `Akademi ${club.shortCode}`,
      toClubName: club.name,
      feeEur: 0,
      type: 'PROMOTED_YOUTH',
    };

    set({
      players: [...players, newPlayer],
      youthProspects: youthProspects.filter((y) => y.id !== prospectId),
      transferNews: [newsItem, ...transferNews].slice(0, 60),
    });
    void get().persistCurrentCareer();
  },

  releaseYouthProspect: (prospectId) => {
    set({
      youthProspects: get().youthProspects.filter((y) => y.id !== prospectId),
    });
    void get().persistCurrentCareer();
  },

  attemptTransfer: (playerId, offerFeeEur, offerWageEur, years = 3, squadRole = 'FIRST_TEAM') => {
    const {
      userClubId,
      clubs,
      players,
      currentMatchday,
      season,
      transferNews,
      newsItems,
      pendingTransfers,
    } = get();
    const buyer = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId);
    if (!buyer || !player) return { accepted: false, reason: 'Data pemain tidak ditemukan.' };
    if (player.clubId === buyer.id) return { accepted: false, reason: 'Pemain sudah di klub Anda.' };
    if (player.loanInfo) {
      return {
        accepted: false,
        reason: `${player.name} sedang menjalani masa pinjaman di ${player.loanInfo.toClubName} dan tidak bisa dibeli langsung saat ini.`,
      };
    }
    if (pendingTransfers.some((pt) => pt.playerId === player.id)) {
      return {
        accepted: false,
        reason: `${player.name} sudah terikat pra-kontrak transfer dan sedang menunggu bursa dibuka.`,
      };
    }

    const userLeagueTotalMds =
      get().fixtures
        .filter((f) => f.leagueId === buyer.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP'))
        .reduce((m, f) => Math.max(m, f.matchday), 0) || 38;
    const isFreeAgent = player.clubId === null;
    const windowOpen = isTransferWindowOpen(currentMatchday, season, userLeagueTotalMds, buyer.leagueId);
    // FIFA RSTP Art. 5.3: max 2 clubs per season for immediate transfers (pre-agreements for next season are allowed!)
    const isNextSeasonPreAgreement = !isFreeAgent && !windowOpen && currentMatchday >= 17;
    if (
      !isNextSeasonPreAgreement &&
      hasReachedSeasonClubLimit(player.id, player.clubId, season, get().playerHistory)
    ) {
      return {
        accepted: false,
        reason: `${player.name} sudah membela 2 klub di musim ${season} (batas maksimal FIFA: 2 klub per musim). Rekrut kembali di musim depan.`,
      };
    }
    const seller = player.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
    if (!isFreeAgent) {
      const clubCheck = evaluateClubTransferBid(player, seller, buyer, offerFeeEur);
      if (!clubCheck.accepted) return clubCheck;
    }
    const playerCheck = evaluatePlayerContractOffer(
      player,
      buyer,
      offerWageEur,
      years,
      squadRole,
      false
    );
    if (!playerCheck.accepted) return playerCheck;

    const signingCostEur = isFreeAgent ? getFreeAgentSigningBonusEur(player) : offerFeeEur;

    // PRE-AGREEMENT TRANSFER: buying a contracted player outside the open window -> stays at seller until next window!
    if (!isFreeAgent && !windowOpen && seller) {
      const effectiveSeason = currentMatchday < 17 ? season : incrementSeasonLabel(season);
      const effectiveMatchday = currentMatchday < 17 ? 17 : 1;
      const arrivalLabel =
        effectiveSeason === season
          ? `Pekan ${effectiveMatchday}`
          : `awal musim ${effectiveSeason}`;

      const pt: PendingTransfer = {
        id: `pt-${Date.now()}-${player.id}`,
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        fromClubId: seller.id,
        fromClubName: seller.name,
        toClubId: buyer.id,
        toClubName: buyer.name,
        feeEur: offerFeeEur,
        wageEur: offerWageEur,
        contractYears: years,
        effectiveSeason,
        effectiveMatchday,
      };

      const updatedClubs = clubs.map((c) => {
        if (c.id === buyer.id) return { ...c, budget: c.budget - offerFeeEur };
        if (c.id === seller.id) return { ...c, budget: c.budget + offerFeeEur };
        return c;
      });

      const preNews: ClubNewsItem = {
        id: `news-pre-${Date.now()}-${player.id}`,
        season,
        matchday: currentMatchday,
        category: 'TRANSFER',
        title: `PRA-KONTRAK: ${player.name} Akan Gabung ${buyer.name}`,
        body: `${buyer.name} mencapai kesepakatan dengan ${seller.name} untuk ${player.name} (${player.position}, OVR ${player.overall}). Ia akan tetap membela ${seller.name} hingga bursa transfer dibuka (${arrivalLabel}).`,
        isBreaking: player.overall >= 72 || offerFeeEur >= 400_000,
        read: true,
        relatedPlayerId: player.id,
        relatedClubId: buyer.id,
      };

      const preLedger = [
        {
          id: `fin-prebuy-${Date.now()}`,
          season,
          matchday: currentMatchday,
          category: 'TRANSFER_OUT' as const,
          label: `Pra-kontrak transfer: ${player.name} (gabung ${arrivalLabel})`,
          amountEur: -offerFeeEur,
        },
        ...get().financeLedger,
      ].slice(0, 120);

      set({
        clubs: updatedClubs,
        pendingTransfers: [pt, ...pendingTransfers],
        newsItems: [preNews, ...newsItems].slice(0, 80),
        financeLedger: preLedger,
      });
      void get().persistCurrentCareer();
      return {
        accepted: true,
        reason: `Pra-kontrak disepakati! ${player.name} tetap bermain di ${seller.name} dan resmi bergabung ke ${buyer.name} pada ${arrivalLabel}.`,
      };
    }

    const result: TransferNegotiationResult = {
      accepted: true,
      reason: isFreeAgent
        ? `${player.name} resmi bergabung sebagai Free Agent selama ${years} tahun!`
        : `Kesepakatan tercapai! ${player.name} resmi pindah dari ${seller?.name ?? 'klub asal'} ke ${buyer.name}.`,
    };

    // Auto-register newly signed foreign player ONLY if registration slot is still available & window is open
    let nextRegForeign = [...get().registeredForeignIds];
    if (
      isForeignPlayer(player.nationality, buyer.leagueId) &&
      windowOpen &&
      nextRegForeign.length < getForeignPlayerLimit(buyer.leagueId) &&
      !nextRegForeign.includes(player.id)
    ) {
      nextRegForeign.push(player.id);
    }

    const updatedClubs = clubs.map((c) => {
      if (c.id === buyer.id) {
        return { ...c, budget: c.budget - signingCostEur };
      }
      if (seller && c.id === seller.id) {
        // Remove sold player from seller lineup/bench
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + offerFeeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      if (seller) {
        recordMidSeasonClubStint(cloned, seller.name, season, currentMatchday, nextPlayerHistory);
      }
      return {
        ...cloned,
        clubId: buyer.id,
        loanInfo: undefined,
        wage: offerWageEur,
        contractYears: years,
        morale: Math.min(100, cloned.morale + 8),
      };
    });

    const newsItem: TransferNewsItem = {
      id: `tr-user-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: seller ? seller.name : 'Free Agent',
      toClubName: buyer.name,
      feeEur: isFreeAgent ? 0 : offerFeeEur,
      type: isFreeAgent ? 'FREE_AGENT' : 'TRANSFER',
    };

    const clubNews: ClubNewsItem = {
      id: `news-tr-in-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER',
      title: `RESMI: ${player.name} Bergabung ke ${buyer.name}`,
      body: isFreeAgent
        ? `${buyer.name} resmi mengamankan jasa ${player.name} (${player.position}, OVR ${player.overall}) secara bebas transfer dengan kontrak ${years} tahun.`
        : `${buyer.name} resmi mendatangkan ${player.name} (${player.position}, OVR ${player.overall}) dari ${seller?.name ?? 'klub asal'} dengan kontrak ${years} tahun.`,
      isBreaking: player.overall >= 72 || offerFeeEur >= 400_000,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: buyer.id,
    };

    const newLedger =
      signingCostEur > 0
        ? [
            {
              id: `fin-buy-${Date.now()}`,
              season,
              matchday: currentMatchday,
              category: 'TRANSFER_OUT' as const,
              label: isFreeAgent
                ? `Biaya Tanda Tangan Free Agent: ${player.name}`
                : `Transfer masuk: ${player.name}`,
              amountEur: -signingCostEur,
            },
            ...get().financeLedger,
          ].slice(0, 120)
        : get().financeLedger;

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: nextRegForeign,
      recentlySignedPlayers: {
        ...get().recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      transferNews: [newsItem, ...transferNews].slice(0, 60),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
      financeLedger: newLedger,
    });
    void get().persistCurrentCareer();
    return result;
  },

  sellUserPlayer: (playerId) => {
    const {
      userClubId,
      clubs,
      players,
      currentMatchday,
      season,
      transferNews,
      recentlySignedPlayers,
      transferListedIds,
    } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!club || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.loanInfo) {
      return { ok: false, message: 'Pemain pinjaman tidak bisa dijual. Kembalikan atau tunggu masa pinjaman berakhir.' };
    }

    // Anti-Flip Cooldown: newly signed player cannot be sold in the same transfer window (< 12 matchdays)
    const signedInfo = recentlySignedPlayers[player.id];
    if (signedInfo && signedInfo.season === season && currentMatchday - signedInfo.matchday < 12) {
      return {
        ok: false,
        message: `${player.name} baru saja direkrut (Pekan ${signedInfo.matchday}). Baru bisa dijual pada bursa transfer berikutnya.`,
      };
    }

    const clubSquad = players.filter((p) => p.clubId === userClubId);
    if (clubSquad.length <= 20) {
      return { ok: false, message: `Skuad terlalu tipis (minimal 20 pemain untuk melepas; butuh ${MIN_SQUAD_SIZE} pemain untuk bertanding).` };
    }

    // Quick Sell gives 55% of Market Value (use Daftar Jual for 85-120% MV via incoming offers!)
    const feeEur = Math.max(10_000, Math.round((player.marketValue * 0.55) / 5000) * 5000);
    // Find an AI club that can afford this player, otherwise sold permanently abroad (NEVER back to Free Agent!)
    const aiBuyer = clubs.find(
      (c) => c.id !== userClubId && c.budget >= feeEur * 1.4
    );

    const updatedClubs = clubs.map((c) => {
      if (c.id === userClubId) {
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + feeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      if (aiBuyer && c.id === aiBuyer.id) {
        return { ...c, budget: c.budget - feeEur };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      recordMidSeasonClubStint(cloned, club.name, season, currentMatchday, nextPlayerHistory);
      return {
        ...cloned,
        clubId: aiBuyer ? aiBuyer.id : EXTERNAL_CLUB_ID,
        loanInfo: undefined,
        contractYears: aiBuyer ? 2 : 3,
      };
    });

    const newsItem: TransferNewsItem = {
      id: `tr-sell-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: club.name,
      toClubName: aiBuyer ? aiBuyer.name : 'Klub Luar Negeri',
      feeEur,
      type: 'TRANSFER',
    };

    const sellLedger: FinanceLedgerEntry = {
      id: `fin-sell-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER_IN',
      label: `Jual cepat: ${player.name}`,
      amountEur: feeEur,
    };

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      recentlySignedPlayers: {
        ...recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      registeredForeignIds: get().registeredForeignIds.filter((id) => id !== player.id),
      transferListedIds: transferListedIds.filter((id) => id !== player.id),
      transferNews: [newsItem, ...transferNews].slice(0, 60),
      financeLedger: [sellLedger, ...get().financeLedger].slice(0, 120),
    });
    // Ensure user still has 11 starters if a starter was sold
    get().autoPickUserLineup();
    void get().persistCurrentCareer();
    return {
      ok: true,
      feeEur,
      message: `${player.name} terjual cepat (55% MV) ke ${aiBuyer ? aiBuyer.name : 'Klub Luar Negeri'}!`,
    };
  },

  loanInPlayer: (playerId, wageSharePct = 60, optionToBuyEur, offeredFeeEur) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const buyerForWin = s.clubs.find((c) => c.id === s.userClubId);
    const loanTotalMds = buyerForWin
      ? s.fixtures
          .filter(
            (f) => f.leagueId === buyerForWin.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(s.currentMatchday, s.season, loanTotalMds, buyerForWin?.leagueId)) {
      return { ok: false, message: 'Bursa transfer sedang ditutup. Pinjaman hanya bisa dilakukan saat bursa dibuka.' };
    }
    const buyer = s.clubs.find((c) => c.id === s.userClubId);
    const player = s.players.find((p) => p.id === playerId);
    if (!buyer || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.clubId === buyer.id) return { ok: false, message: 'Pemain sudah di klub Anda.' };
    if (hasReachedSeasonClubLimit(player.id, player.clubId, s.season, s.playerHistory)) {
      return {
        ok: false,
        message: `${player.name} sudah membela 2 klub di musim ${s.season} (batas maksimal FIFA: 2 klub per musim).`,
      };
    }

    const seller = player.clubId ? s.clubs.find((c) => c.id === player.clubId) : undefined;
    const sellerSquad = seller ? s.players.filter((p) => p.clubId === seller.id) : [];

    // Check foreign quota
    const rules = getForeignQuotaRules(buyer.leagueId);
    if (
      isForeignPlayer(player.nationality, buyer.leagueId) &&
      countForeignPlayers(s.players, buyer.id, buyer.leagueId) >= rules.maxRegistered
    ) {
      return {
        ok: false,
        message: `Kuota pemain asing penuh (${rules.maxRegistered}/${rules.maxRegistered}).`,
      };
    }

    const evalRes = evaluateLoanInOffer(
      player,
      buyer,
      seller,
      sellerSquad,
      wageSharePct,
      offeredFeeEur
    );
    if (!evalRes.accepted || !seller) {
      return {
        ok: false,
        message: evalRes.reason,
        counterFeeEur: evalRes.counterFeeEur,
      };
    }

    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const bClub = clubs.find((c) => c.id === buyer.id)!;
    const sClub = clubs.find((c) => c.id === seller.id)!;
    const pl = players.find((p) => p.id === player.id)!;

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, sClub.name, s.season, s.currentMatchday, nextPlayerHistory);

    bClub.budget -= evalRes.feeEur;
    sClub.budget += evalRes.feeEur;
    pl.clubId = bClub.id;
    pl.loanInfo = {
      fromClubId: sClub.id,
      fromClubName: sClub.name,
      toClubId: bClub.id,
      toClubName: bClub.name,
      endSeason: s.season,
      wageSharePct,
      optionToBuyEur,
    };

    const nextReg = isForeignPlayer(pl.nationality, bClub.leagueId)
      ? [...new Set([...s.registeredForeignIds, pl.id])]
      : s.registeredForeignIds;

    set({
      clubs,
      players,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: nextReg,
      recentlySignedPlayers: {
        ...s.recentlySignedPlayers,
        [pl.id]: { season: s.season, matchday: s.currentMatchday },
      },
      financeLedger: [
        {
          id: `led-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_OUT',
          label: `Biaya pinjam ${pl.name} dari ${sClub.name}`,
          amountEur: -evalRes.feeEur,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: sClub.name,
          toClubName: bClub.name,
          feeEur: evalRes.feeEur,
          type: 'LOAN',
        },
        ...s.transferNews,
      ],
      newsItems: [
        {
          id: `news-loan-in-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER',
          title: `PINJAMAN: ${pl.name} Bergabung hingga Akhir Musim`,
          body: `${pl.name} resmi dipinjam dari ${sClub.name} (beban gaji ${wageSharePct}%). Pemain akan otomatis kembali di akhir musim ${s.season}.`,
          isBreaking: true,
          read: false,
          relatedPlayerId: pl.id,
          relatedClubId: sClub.id,
        },
        ...s.newsItems,
      ],
    });
    void get().persistCurrentCareer();
    return { ok: true, feeEur: evalRes.feeEur, message: evalRes.reason };
  },

  loanOutPlayer: (playerId, targetClubId) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const userClubForWin = s.clubs.find((c) => c.id === s.userClubId);
    const listTotalMds = userClubForWin
      ? s.fixtures
          .filter(
            (f) => f.leagueId === userClubForWin.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP')
          )
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(s.currentMatchday, s.season, listTotalMds, userClubForWin?.leagueId)) {
      return { ok: false, message: 'Bursa transfer sedang ditutup.' };
    }
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    const userSquad = s.players.filter((p) => p.clubId === s.userClubId);
    const player = userSquad.find((p) => p.id === playerId);
    if (!userClub || !player) return { ok: false, message: 'Pemain tidak ditemukan.' };
    if (player.loanInfo) {
      return { ok: false, message: 'Pemain sedang dipinjam / berasal dari pinjaman klub lain.' };
    }
    if (userSquad.length <= MIN_SQUAD_SIZE) {
      return {
        ok: false,
        message: `Skuad minimal ${MIN_SQUAD_SIZE} pemain. Tidak bisa meminjamkan pemain lagi.`,
      };
    }

    const destClub = targetClubId
      ? s.clubs.find((c) => c.id === targetClubId && c.id !== userClub.id)
      : pickLoanDestinationClub(player, userClub, s.clubs);
    if (!destClub) {
      return { ok: false, message: 'Belum ada klub peminat yang cocok untuk peminjaman saat ini.' };
    }

    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const uClub = clubs.find((c) => c.id === userClub.id)!;
    const dClub = clubs.find((c) => c.id === destClub.id)!;
    const pl = players.find((p) => p.id === player.id)!;

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, uClub.name, s.season, s.currentMatchday, nextPlayerHistory);

    const feeEur = Math.round(getLoanFeeEur(pl) * 0.7 / 5_000) * 5_000;
    uClub.budget += feeEur;
    dClub.budget -= Math.min(feeEur, Math.max(0, dClub.budget));
    pl.clubId = dClub.id;
    pl.loanInfo = {
      fromClubId: uClub.id,
      fromClubName: uClub.name,
      toClubId: dClub.id,
      toClubName: dClub.name,
      endSeason: s.season,
      wageSharePct: 70,
    };

    // Clean from user lineup/bench
    uClub.tactics.lineup = Object.fromEntries(
      Object.entries(uClub.tactics.lineup).filter(([, pid]) => pid !== pl.id)
    );
    uClub.tactics.bench = uClub.tactics.bench.filter((pid) => pid !== pl.id);

    set({
      clubs,
      players,
      playerHistory: nextPlayerHistory,
      registeredForeignIds: s.registeredForeignIds.filter((id) => id !== pl.id),
      financeLedger: [
        {
          id: `led-loan-out-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_IN',
          label: `Biaya peminjaman ${pl.name} ke ${dClub.name}`,
          amountEur: feeEur,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-out-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: uClub.name,
          toClubName: dClub.name,
          feeEur,
          type: 'LOAN',
        },
        ...s.transferNews,
      ],
    });
    get().autoPickUserLineup();
    void get().persistCurrentCareer();
    return {
      ok: true,
      message: `${pl.name} resmi dipinjamkan ke ${dClub.name} hingga akhir musim ${s.season}!`,
    };
  },

  recallLoanedPlayer: (playerId) => {
    const s = get();
    const plRef = s.players.find((p) => p.id === playerId);
    if (!plRef || !plRef.loanInfo) {
      return { ok: false, message: 'Pemain tidak sedang dalam masa pinjaman.' };
    }
    if (plRef.loanInfo.fromClubId !== s.userClubId) {
      return { ok: false, message: 'Hanya klub pemilik yang dapat menarik kembali pemain pinjaman.' };
    }
    const players = s.players.map(clonePlayerFast);
    const pl = players.find((p) => p.id === playerId)!;
    const fromClubName = pl.loanInfo!.toClubName;
    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...s.playerHistory };
    recordMidSeasonClubStint(pl, fromClubName, s.season, s.currentMatchday, nextPlayerHistory);
    pl.clubId = s.userClubId;
    pl.loanInfo = undefined;
    set({ players, playerHistory: nextPlayerHistory });
    void get().persistCurrentCareer();
    return { ok: true, message: `${pl.name} ditarik kembali dari masa pinjaman di ${fromClubName}.` };
  },

  exerciseLoanBuyOption: (playerId) => {
    const s = get();
    if (!s.userClubId) return { ok: false, message: 'Tidak ada klub aktif.' };
    const plRef = s.players.find((p) => p.id === playerId && p.clubId === s.userClubId);
    const buyFee = plRef?.loanInfo?.optionToBuyEur;
    if (!plRef || !plRef.loanInfo || !buyFee) {
      return { ok: false, message: 'Pemain ini tidak memiliki klausul opsi beli permanen.' };
    }
    const buyer = s.clubs.find((c) => c.id === s.userClubId);
    if (!buyer || buyer.budget < buyFee) {
      return { ok: false, message: 'Anggaran kas klub tidak mencukupi untuk menebus klausul opsi beli.' };
    }
    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    const bClub = clubs.find((c) => c.id === s.userClubId)!;
    const sClub = clubs.find((c) => c.id === plRef.loanInfo!.fromClubId);
    const pl = players.find((p) => p.id === playerId)!;
    const parentName = pl.loanInfo!.fromClubName;

    bClub.budget -= buyFee;
    if (sClub) sClub.budget += buyFee;
    pl.loanInfo = undefined;
    pl.contractYears = 3;

    set({
      clubs,
      players,
      financeLedger: [
        {
          id: `led-loan-buyout-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          category: 'TRANSFER_OUT',
          label: `Tebus opsi beli permanen ${pl.name} dari ${parentName}`,
          amountEur: -buyFee,
        },
        ...s.financeLedger,
      ],
      transferNews: [
        {
          id: `tr-loan-buyout-${Date.now()}`,
          season: s.season,
          matchday: s.currentMatchday,
          playerName: pl.name,
          position: pl.position,
          fromClubName: parentName,
          toClubName: bClub.name,
          feeEur: buyFee,
          type: 'TRANSFER',
        },
        ...s.transferNews,
      ],
    });
    void get().persistCurrentCareer();
    return {
      ok: true,
      message: `Klausul opsi beli ditebus! ${pl.name} resmi dipermanenkan dari ${parentName} (kontrak 3 tahun).`,
    };
  },

  toggleTransferList: (playerId) => {
    const { userClubId, players, transferListedIds, recentlySignedPlayers, season, currentMatchday } =
      get();
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!player) return { ok: false, message: 'Pemain tidak ditemukan.' };

    const isListed = transferListedIds.includes(playerId);
    if (isListed) {
      set({ transferListedIds: transferListedIds.filter((id) => id !== playerId) });
      schedulePersist(() => get().persistCurrentCareer());
      return { ok: true, message: `${player.name} dicabut dari Daftar Jual.` };
    }

    const signedInfo = recentlySignedPlayers[player.id];
    if (signedInfo && signedInfo.season === season && currentMatchday - signedInfo.matchday < 12) {
      return {
        ok: false,
        message: `${player.name} baru direkrut (Pekan ${signedInfo.matchday}). Baru bisa masuk Daftar Jual pada bursa berikutnya.`,
      };
    }

    set({ transferListedIds: [...transferListedIds, playerId] });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      ok: true,
      message: `${player.name} dimasukkan ke Daftar Jual! Tawaran dari klub lain akan masuk ke Berita & Info saat bursa dibuka.`,
    };
  },

  renewPlayerContract: (playerId, years, offeredWageEur, squadRole = 'FIRST_TEAM') => {
    const { userClubId, clubs, players, season, currentMatchday, newsItems } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!player || !club) return { accepted: false, reason: 'Pemain tidak ditemukan.' };

    const res = evaluatePlayerContractOffer(player, club, offeredWageEur, years, squadRole, true);
    if (!res.accepted) return res;

    const clubNews: ClubNewsItem = {
      id: `news-renew-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'CLUB',
      title: `Kontrak Baru: ${player.name} Bertahan ${years} Tahun`,
      body: `${player.name} (${player.position}, OVR ${player.overall}) resmi menandatangani perpanjangan kontrak bersama ${club.name} selama ${years} tahun.`,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: club.id,
    };

    set({
      players: players.map((p) =>
        p.id === player.id
          ? {
              ...p,
              contractYears: years,
              wage: offeredWageEur,
              morale: Math.min(100, p.morale + 6),
            }
          : p
      ),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
    });
    void get().persistCurrentCareer();
    return res;
  },

  markNewsRead: (newsId) => {
    set({
      newsItems: get().newsItems.map((n) => (n.id === newsId ? { ...n, read: true } : n)),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  markAllNewsRead: () => {
    set({
      newsItems: get().newsItems.map((n) => ({ ...n, read: true })),
    });
    schedulePersist(() => get().persistCurrentCareer());
  },

  acceptIncomingOffer: (offerId) => {
    const {
      userClubId,
      clubs,
      players,
      incomingOffers,
      season,
      currentMatchday,
      transferNews,
      newsItems,
      financeLedger,
      registeredForeignIds,
    } = get();
    const offer = incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    if (!offer || !userClubId) {
      return { ok: false, message: 'Tawaran sudah tidak berlaku.' };
    }
    const userClub = clubs.find((c) => c.id === userClubId);
    const buyerClub = clubs.find((c) => c.id === offer.fromClubId);
    const player = players.find((p) => p.id === offer.playerId && p.clubId === userClubId);
    if (!userClub || !player) {
      return { ok: false, message: 'Pemain sudah tidak berada di skuad Anda.' };
    }
    const clubSquad = players.filter((p) => p.clubId === userClubId);
    if (clubSquad.length <= 20) {
      return { ok: false, message: `Skuad terlalu tipis (minimal 20 pemain untuk melepas; butuh ${MIN_SQUAD_SIZE} pemain untuk bertanding).` };
    }

    const isLoanOffer = offer.offerType === 'LOAN';
    if (isLoanOffer && clubSquad.length <= MIN_SQUAD_SIZE) {
      return {
        ok: false,
        message: `Skuad harus lebih dari ${MIN_SQUAD_SIZE} pemain untuk meminjamkan pemain ke klub lain.`,
      };
    }

    const feeEur = offer.offerFeeEur;
    const updatedClubs = clubs.map((c) => {
      if (c.id === userClubId) {
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === player.id) delete nextLineup[k];
        }
        return {
          ...c,
          budget: c.budget + feeEur,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== player.id),
          },
        };
      }
      if (buyerClub && c.id === buyerClub.id) {
        return { ...c, budget: Math.max(0, c.budget - feeEur) };
      }
      return c;
    });

    const nextPlayerHistory: Record<string, PlayerClubHistoryEntry[]> = { ...get().playerHistory };
    const updatedPlayers = players.map((p) => {
      if (p.id !== player.id) return p;
      const cloned = clonePlayerFast(p);
      recordMidSeasonClubStint(cloned, userClub.name, season, currentMatchday, nextPlayerHistory);
      return isLoanOffer && buyerClub
        ? {
            ...cloned,
            clubId: buyerClub.id,
            loanInfo: {
              fromClubId: userClub.id,
              fromClubName: userClub.name,
              toClubId: buyerClub.id,
              toClubName: buyerClub.name,
              endSeason: season,
              wageSharePct: offer.wageSharePct ?? 70,
            },
          }
        : {
            ...cloned,
            clubId: buyerClub ? buyerClub.id : EXTERNAL_CLUB_ID,
            loanInfo: undefined,
            contractYears: 3,
          };
    });

    const updatedOffers = incomingOffers.map((o) =>
      o.id === offerId
        ? { ...o, status: 'ACCEPTED' as const }
        : o.playerId === player.id && o.status === 'PENDING'
        ? { ...o, status: 'EXPIRED' as const }
        : o
    );

    const trNews: TransferNewsItem = {
      id: `tr-in-acc-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      playerName: player.name,
      position: player.position,
      fromClubName: userClub.name,
      toClubName: offer.fromClubName,
      feeEur,
      type: isLoanOffer ? 'LOAN' : 'TRANSFER',
    };

    const clubNews: ClubNewsItem = {
      id: `news-in-acc-${Date.now()}-${player.id}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER',
      title: isLoanOffer
        ? `PINJAMAN: ${player.name} Dipinjamkan ke ${offer.fromClubName}`
        : `RESMI: ${player.name} Dilepas ke ${offer.fromClubName}`,
      body: isLoanOffer
        ? `${userClub.name} menyetujui peminjaman ${player.name} ke ${offer.fromClubName} hingga akhir musim ${season} (tanggungan gaji ${offer.wageSharePct ?? 70}%).`
        : `${userClub.name} menerima tawaran dari ${offer.fromClubName} untuk ${player.name} (${player.position}, OVR ${player.overall}). Dana transfer telah masuk ke kas klub.`,
      isBreaking: !isLoanOffer && feeEur >= 300_000,
      read: true,
      relatedPlayerId: player.id,
      relatedClubId: offer.fromClubId,
    };

    const ledger: FinanceLedgerEntry = {
      id: `fin-sell-offer-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'TRANSFER_IN',
      label: `Penjualan ${player.name} ke ${offer.fromClubName}`,
      amountEur: feeEur,
    };

    set({
      clubs: updatedClubs,
      players: updatedPlayers,
      playerHistory: nextPlayerHistory,
      recentlySignedPlayers: {
        ...get().recentlySignedPlayers,
        [player.id]: { season, matchday: currentMatchday },
      },
      incomingOffers: updatedOffers,
      registeredForeignIds: registeredForeignIds.filter((id) => id !== player.id),
      transferListedIds: get().transferListedIds.filter((id) => id !== player.id),
      transferNews: [trNews, ...transferNews].slice(0, 60),
      newsItems: [clubNews, ...newsItems].slice(0, 80),
      financeLedger: [ledger, ...financeLedger].slice(0, 120),
    });
    get().autoPickUserLineup();
    void get().persistCurrentCareer();
    return { ok: true, message: `${player.name} resmi dijual ke ${offer.fromClubName}!` };
  },

  rejectIncomingOffer: (offerId) => {
    const state = get();
    const offer = state.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    const nextOffers = state.incomingOffers.map((o) =>
      o.id === offerId ? { ...o, status: 'REJECTED' as const } : o
    );

    if (!offer || !state.userClubId) {
      set({ incomingOffers: nextOffers });
      void get().persistCurrentCareer();
      return;
    }

    const userClub = state.clubs.find((c) => c.id === state.userClubId);
    const bidderClub = state.clubs.find((c) => c.id === offer.fromClubId);
    const player = state.players.find((p) => p.id === offer.playerId);

    if (userClub && bidderClub && player) {
      const drama = handleRejectedBigClubOffer(
        player,
        userClub,
        bidderClub,
        offer.offerFeeEur,
        state.season
      );
      if (drama.triggered) {
        const nextPlayers = state.players.map((p) =>
          p.id === player.id
            ? {
                ...p,
                ambition: drama.ambition,
                morale: Math.max(10, Math.min(100, p.morale + drama.moraleDelta)),
                form: Math.max(25, Math.min(100, p.form + drama.formDelta)),
              }
            : p
        );
        const dramaNews =
          drama.headline && drama.body
            ? [
                {
                  id: `news-ambition-${player.id}-${Date.now()}`,
                  season: state.season,
                  matchday: state.currentMatchday,
                  category: 'TRANSFER' as const,
                  title: drama.headline,
                  body: drama.body,
                  isBreaking: drama.escalatedToStrike,
                  read: false,
                  relatedPlayerId: player.id,
                },
                ...state.newsItems,
              ].slice(0, 60)
            : state.newsItems;
        set({
          incomingOffers: nextOffers,
          players: nextPlayers,
          newsItems: dramaNews,
        });
        void get().persistCurrentCareer();
        return;
      }
    }

    set({ incomingOffers: nextOffers });
    void get().persistCurrentCareer();
  },

  setPlayerReleasePromise: (playerId, options) => {
    const state = get();
    const nextPlayers = state.players.map((p) => {
      if (p.id !== playerId) return p;
      const cloned = { ...p, ambition: p.ambition ? { ...p.ambition } : undefined };
      applyPlayerReleasePromise(cloned, options);
      return cloned;
    });
    set({ players: nextPlayers });
    void get().persistCurrentCareer();
  },

  counterIncomingOffer: (offerId, counterFeeEur) => {
    const offer = get().incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
    if (!offer) {
      return { outcome: 'REJECTED', message: 'Tawaran sudah tidak berlaku.' };
    }
    const evalRes = evaluateIncomingOfferCounter(offer, counterFeeEur);
    if (evalRes.outcome === 'ACCEPTED' && evalRes.revisedFeeEur !== undefined) {
      set({
        incomingOffers: get().incomingOffers.map((o) =>
          o.id === offerId ? { ...o, offerFeeEur: evalRes.revisedFeeEur! } : o
        ),
      });
      const acc = get().acceptIncomingOffer(offerId);
      return {
        outcome: 'ACCEPTED',
        message: acc.ok ? evalRes.message : acc.message,
        revisedFeeEur: evalRes.revisedFeeEur,
      };
    }
    if (evalRes.outcome === 'COUNTERED' && evalRes.revisedFeeEur !== undefined) {
      set({
        incomingOffers: get().incomingOffers.map((o) =>
          o.id === offerId
            ? {
                ...o,
                offerFeeEur: evalRes.revisedFeeEur!,
                message: `${o.fromClubName} menaikkan tawaran terakhir mereka untuk ${o.playerName}.`,
              }
            : o
        ),
      });
      void get().persistCurrentCareer();
      return evalRes;
    }
    set({
      incomingOffers: get().incomingOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'REJECTED' as const } : o
      ),
    });
    void get().persistCurrentCareer();
    return evalRes;
  },

  hireScout: (scout) => {
    const { userClubId, clubs, hiredScouts, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (hiredScouts.length >= 3) {
      return { ok: false, message: 'Maksimal 3 pencari bakat aktif secara bersamaan.' };
    }
    if (hiredScouts.some((s) => s.id === scout.id)) {
      return { ok: false, message: `${scout.name} sudah bekerja di klub Anda.` };
    }
    if (club.budget < scout.hiringFeeEur) {
      return { ok: false, message: 'Anggaran kas tidak mencukupi untuk merekrut pencari bakat ini.' };
    }

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-scout-hire-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'FACILITY',
      label: `Rekrut Pencari Bakat: ${scout.name} (${scout.stars}★)`,
      amountEur: -scout.hiringFeeEur,
    };

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget - scout.hiringFeeEur } : c
      ),
      hiredScouts: [...hiredScouts, { ...scout, status: 'IDLE' }],
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    void get().persistCurrentCareer();
    return { ok: true, message: `${scout.name} (${scout.stars}★) resmi bergabung sebagai pencari bakat!` };
  },

  fireScout: (scoutId) => {
    set({
      hiredScouts: get().hiredScouts.filter((s) => s.id !== scoutId),
      scoutAssignments: get().scoutAssignments.filter((a) => a.scoutId !== scoutId),
    });
    void get().persistCurrentCareer();
  },

  assignScoutToPlayer: (scoutId, playerId) => {
    const { hiredScouts, scoutAssignments, players, currentMatchday } = get();
    const scout = hiredScouts.find((s) => s.id === scoutId);
    const player = players.find((p) => p.id === playerId);
    if (!scout || !player) return { ok: false, message: 'Pencari bakat atau pemain tidak ditemukan.' };
    if (scout.status !== 'IDLE') {
      return { ok: false, message: `${scout.name} sedang menjalankan misi lain.` };
    }

    const duration = scout.stars >= 4 ? 1 : 2;
    const assignment: ScoutAssignment = {
      id: `sa-p-${Date.now()}`,
      scoutId: scout.id,
      scoutName: scout.name,
      scoutStars: scout.stars,
      type: 'PLAYER',
      startedMatchday: currentMatchday,
      completesMatchday: currentMatchday + duration,
      targetPlayerId: player.id,
      targetPlayerName: player.name,
    };

    set({
      hiredScouts: hiredScouts.map((s) =>
        s.id === scoutId ? { ...s, status: 'ASSIGNED' as const } : s
      ),
      scoutAssignments: [assignment, ...scoutAssignments],
    });
    void get().persistCurrentCareer();
    return {
      ok: true,
      message: `${scout.name} dikirim memantau ${player.name}. Laporan siap pada Pekan ${currentMatchday + duration}.`,
    };
  },

  assignScoutToSearch: (scoutId, criteria) => {
    const { hiredScouts, scoutAssignments, currentMatchday } = get();
    const scout = hiredScouts.find((s) => s.id === scoutId);
    if (!scout) return { ok: false, message: 'Pencari bakat tidak ditemukan.' };
    if (scout.status !== 'IDLE') {
      return { ok: false, message: `${scout.name} sedang menjalankan misi lain.` };
    }

    const assignment: ScoutAssignment = {
      id: `sa-s-${Date.now()}`,
      scoutId: scout.id,
      scoutName: scout.name,
      scoutStars: scout.stars,
      type: 'SEARCH',
      startedMatchday: currentMatchday,
      completesMatchday: currentMatchday + 2,
      searchZone: criteria.searchZone,
      minAge: criteria.minAge,
      maxAge: criteria.maxAge,
      minOvr: criteria.minOvr,
      maxOvr: criteria.maxOvr,
      nationality: criteria.nationality,
      maxMarketValueEur: criteria.maxMarketValueEur,
    };

    set({
      hiredScouts: hiredScouts.map((s) =>
        s.id === scoutId ? { ...s, status: 'ASSIGNED' as const } : s
      ),
      scoutAssignments: [assignment, ...scoutAssignments],
    });
    void get().persistCurrentCareer();
    return {
      ok: true,
      message: `${scout.name} berangkat mencari bakat. Laporan siap pada Pekan ${currentMatchday + 2}.`,
    };
  },

  setAutoTransferListConfig: (patch) => {
    const next = { ...get().autoTransferListConfig, ...patch };
    set({ autoTransferListConfig: next });
    if (next.enabled) {
      get().applyAutoTransferListNow();
    }
  },

  applyAutoTransferListNow: () => {
    const { userClubId, clubs, players, transferListedIds, autoTransferListConfig } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { added: 0, totalListed: transferListedIds.length, message: 'Klub tidak ditemukan.' };
    const squad = players.filter((p) => p.clubId === club.id);
    const matchedIds = evaluateAutoTransferListIds(squad, club, autoTransferListConfig);
    const existingSet = new Set(transferListedIds);
    let added = 0;
    for (const id of matchedIds) {
      if (!existingSet.has(id)) {
        existingSet.add(id);
        added += 1;
      }
    }
    const nextListed = Array.from(existingSet);
    set({ transferListedIds: nextListed });
    schedulePersist(() => get().persistCurrentCareer());
    return {
      added,
      totalListed: nextListed.length,
      message:
        added > 0
          ? `${added} pemain otomatis masuk ke Daftar Jual (total ${nextListed.length} pemain).`
          : `Tidak ada pemain baru yang memenuhi kriteria (total ${nextListed.length} di Daftar Jual).`,
    };
  },

  setTicketPriceEur: (price) => {
    const clamped = Math.max(3.0, Math.min(45.0, Number(price.toFixed(2))));
    set((s) => ({
      ticketPriceEur: clamped,
      ticketPrices: { ...s.ticketPrices, league: clamped },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  setTicketPriceForComp: (comp, price) => {
    const maxCap = comp === 'international' ? 250.0 : comp === 'cup' ? 180.0 : 160.0;
    const clamped = Math.max(3.0, Math.min(maxCap, Number(price.toFixed(2))));
    set((s) => ({
      ticketPriceEur: comp === 'league' ? clamped : s.ticketPriceEur,
      ticketPrices: { ...s.ticketPrices, [comp]: clamped },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  setWageAllocationPct: (pct) => {
    const clamped = Math.max(10, Math.min(80, Math.round(pct)));
    const s = get();
    const clubs = s.clubs.map(cloneClubFast);
    const userClub = clubs.find((c) => c.id === s.userClubId);
    if (userClub) {
      const squad = s.players.filter((p) => p.clubId === userClub.id);
      const activeSponsors = Object.values(s.sponsorContracts).filter(
        (sc): sc is SponsorContract => Boolean(sc)
      );
      const weeklySponsor = activeSponsors.reduce((sum, sc) => sum + sc.weeklyIncomeEur, 0);
      const weeklyMerch = getWeeklyMerchandiseIncome(
        userClub,
        squad,
        s.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0)
      );
      const estIncome = weeklySponsor + weeklyMerch + 25_000;
      userClub.wageBudget = computeDynamicWageBudget(userClub.budget, clamped, estIncome);
    }
    set({ wageAllocationPct: clamped, clubs });
    schedulePersist(() => get().persistCurrentCareer());
  },

  setAutoRenewConfig: (patch) => {
    set((s) => ({
      autoRenewConfig: { ...s.autoRenewConfig, ...patch },
    }));
    schedulePersist(() => get().persistCurrentCareer());
  },

  runAutoRenewExpiringContracts: () => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub) {
      return { renewed: 0, skipped: 0, failedBudget: 0, message: 'Klub tidak ditemukan.' };
    }
    const cfg = s.autoRenewConfig;
    const listedSet = new Set(s.transferListedIds);
    const players = s.players.map(clonePlayerFast);
    const squad = players.filter((p) => p.clubId === userClub.id);
    let currentWeeklyWages = squad.reduce((sum, p) => sum + p.wage, 0);

    // Prioritize higher OVR players first when wage budget is limited
    const expiring = squad
      .filter((p) => p.contractYears <= 1)
      .sort((a, b) => b.overall - a.overall);

    let renewed = 0;
    let skipped = 0;
    let failedBudget = 0;

    for (const p of expiring) {
      if (cfg.skipTransferListed && listedSet.has(p.id)) {
        skipped += 1;
        continue;
      }
      if (p.age > cfg.maxAge || p.overall < cfg.minOverall) {
        skipped += 1;
        continue;
      }
      const { expectedWageEur } = getExpectedRenewalWage(p);
      const maxAllowedWage = Math.round((p.wage * (1 + cfg.maxWageIncreasePct / 100)) / 50) * 50;
      if (expectedWageEur > maxAllowedWage) {
        skipped += 1;
        continue;
      }
      const wageDelta = expectedWageEur - p.wage;
      if (cfg.respectWageBudget && currentWeeklyWages + wageDelta > userClub.wageBudget) {
        failedBudget += 1;
        continue;
      }
      p.wage = expectedWageEur;
      p.contractYears = Math.max(1, Math.min(5, cfg.contractYears));
      p.morale = Math.min(100, p.morale + 5);
      currentWeeklyWages += wageDelta;
      renewed += 1;
    }

    set({ players });
    void get().persistCurrentCareer();
    const msg =
      renewed > 0
        ? `Auto-Renew selesai: ${renewed} pemain diperpanjang (${cfg.contractYears} thn)${skipped > 0 ? `, ${skipped} dilewati kriteria` : ''}${failedBudget > 0 ? `, ${failedBudget} terhalang anggaran gaji` : ''}.`
        : `Tidak ada pemain yang memenuhi kriteria Auto-Renew${failedBudget > 0 ? ` (${failedBudget} terhalang batas anggaran gaji)` : ''}.`;
    return { renewed, skipped, failedBudget, message: msg };
  },

  setSponsorTier: (sponsorTier) => {
    set({ sponsorTier });
    void get().persistCurrentCareer();
  },

  signSponsorContract: (offer) => {
    const current = get().sponsorContracts;
    if (current[offer.slot]) {
      return {
        ok: false,
        message: 'Slot sponsor ini sudah terikat kontrak dan tidak dapat diubah hingga kontrak berakhir.',
      };
    }
    set({
      sponsorContracts: {
        ...current,
        [offer.slot]: { ...offer, signedSeason: get().season },
      },
    });
    void get().persistCurrentCareer();
    return {
      ok: true,
      message: `Kontrak sponsor dengan ${offer.brandName} resmi ditandatangani selama ${offer.durationSeasons} musim!`,
    };
  },

  autoFillEmptySponsors: (strategy) => {
    const s = get();
    const userClub = s.clubs.find((c) => c.id === s.userClubId);
    if (!userClub) return { signedCount: 0, message: 'Klub tidak ditemukan.' };
    const trophyCount = s.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
    const seasonNumber = s.seasonHistory.length + 1;
    const clubRankMult = s.clubRankings.find((r) => r.clubId === userClub.id)?.sponsorMultiplier ?? 1.0;
    const idx = strategy === 'SAFE' ? 0 : strategy === 'BALANCED' ? 1 : 2;
    const nextContracts = { ...s.sponsorContracts };
    let signedCount = 0;

    const userLeague = s.leagues.find((l) => l.id === userClub.leagueId);
    const userCountry = getCountryByLeagueId(userClub.leagueId);
    const tier1League = s.leagues.find((l) => l.id === userCountry.tier1LeagueId);

    for (const slot of ALL_SPONSOR_SLOTS) {
      if (nextContracts[slot]) continue;
      const offers = generateSponsorOffersForSlot(
        userClub,
        slot,
        trophyCount,
        s.season,
        seasonNumber,
        clubRankMult,
        userLeague?.name,
        tier1League?.name
      );
      const chosen = offers[idx] ?? offers[0];
      if (chosen) {
        nextContracts[slot] = { ...chosen, signedSeason: s.season };
        signedCount += 1;
      }
    }

    if (signedCount > 0) {
      set({ sponsorContracts: nextContracts });
      void get().persistCurrentCareer();
    }
    return {
      signedCount,
      message:
        signedCount > 0
          ? `${signedCount} slot sponsor kosong berhasil diisi otomatis (${strategy})!`
          : 'Semua slot sponsor sudah terisi.',
    };
  },

  acceptMidSeasonJobOffer: async (offerId) => {
    const s = get();
    const offer = s.jobOffers.find((j) => j.id === offerId);
    if (!offer) return { ok: false, message: 'Tawaran kerja tidak ditemukan.' };
    const newClub = s.clubs.find((c) => c.id === offer.clubId);
    if (!newClub) return { ok: false, message: 'Klub tujuan tidak ditemukan.' };

    const leagues = structuredClone(s.leagues);
    const clubs = s.clubs.map(cloneClubFast);
    const players = s.players.map(clonePlayerFast);
    let fixtures = structuredClone(s.fixtures);

    // If the new club's league wasn't simulated yet this season, generate its fixtures & simulate up to currentMatchday - 1
    const newLeague = leagues.find((l) => l.id === newClub.leagueId);
    if (newLeague && !fixtures.some((f) => f.leagueId === newLeague.id)) {
      const lgClubs = clubs.filter((c) => c.leagueId === newLeague.id);
      const newLgFixtures = generateLeagueRegularFixtures(
        newLeague,
        lgClubs.map((c) => c.id)
      );
      const clubsMap = new Map(clubs.map((c) => [c.id, c]));
      for (const f of newLgFixtures) {
        if (f.matchday < s.currentMatchday) {
          const hc = clubsMap.get(f.homeClubId);
          const ac = clubsMap.get(f.awayClubId);
          if (hc && ac) {
            const res = simulateMatchInstant(
              hc,
              ac,
              players.filter((p) => p.clubId === hc.id),
              players.filter((p) => p.clubId === ac.id)
            );
            f.played = true;
            f.homeGoals = res.homeGoals;
            f.awayGoals = res.awayGoals;
          }
        }
      }
      fixtures = [...fixtures, ...newLgFixtures];
    }

    const targetClub = clubs.find((c) => c.id === offer.clubId)!;
    buildCountryNamePools(players);
    const nextRegForeign = autoRegisterForeignPlayers(players, targetClub.id, targetClub.leagueId);
    const nextProspects = generateYouthProspects(targetClub, 4, Date.now() % 1000);
    const nextTicketPrices = getDefaultTicketPrices(targetClub.leagueId);
    const nextManager = {
      ...s.managerProfile,
      clubsManaged: s.managerProfile.clubsManaged.includes(targetClub.name)
        ? s.managerProfile.clubsManaged
        : [...s.managerProfile.clubsManaged, targetClub.name],
    };

    const moveNews: ClubNewsItem = {
      id: `news-job-move-${Date.now()}`,
      season: s.season,
      matchday: s.currentMatchday,
      category: 'CLUB',
      title: `RESMI: ${nextManager.name} Tangani ${targetClub.name}!`,
      body: `${targetClub.name} (${offer.leagueName}) resmi menunjuk ${nextManager.name} di tengah musim ${s.season} untuk memimpin klub meraih target baru.`,
      isBreaking: true,
      read: false,
      relatedClubId: targetClub.id,
    };

    set({
      userClubId: targetClub.id,
      leagues,
      clubs,
      players,
      fixtures,
      sponsorContracts: {},
      bankLoans: [],
      incomingOffers: [],
      transferListedIds: [],
      youthProspects: nextProspects,
      registeredForeignIds: nextRegForeign,
      ticketPrices: nextTicketPrices,
      ticketPriceEur: nextTicketPrices.league,
      jobOffers: [],
      managerProfile: nextManager,
      consecutiveDeficitSeasons: 0,
      newsItems: [moveNews, ...s.newsItems].slice(0, 80),
      activeTab: 'dashboard',
    });

    await get().persistCurrentCareer();
    navigateTo('/dashboard');
    return {
      ok: true,
      message: `Selamat! Anda resmi melatih ${targetClub.name} (${offer.leagueName}) mulai Pekan ${s.currentMatchday}!`,
    };
  },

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

  toggleForeignRegistration: (playerId) => {
    const { userClubId, clubs, players, fixtures, season, currentMatchday, registeredForeignIds } = get();
    const regClub = clubs.find((c) => c.id === userClubId);
    const regTotalMds = regClub
      ? fixtures
          .filter((f) => f.leagueId === regClub.leagueId && (f.stage === 'REGULAR' || f.stage === 'GROUP'))
          .reduce((m, f) => Math.max(m, f.matchday), 0) || 38
      : 38;
    if (!isTransferWindowOpen(currentMatchday, season, regTotalMds, regClub?.leagueId)) {
      return {
        ok: false,
        message: 'Pendaftaran pemain asing hanya dapat diubah saat Bursa Transfer dibuka (1 Jul – 1 Sep & 1 Jan – 1 Feb).',
      };
    }
    const club = clubs.find((c) => c.id === userClubId);
    const player = players.find((p) => p.id === playerId && p.clubId === userClubId);
    if (!club || !player || !isForeignPlayer(player.nationality, club.leagueId)) {
      return { ok: false, message: 'Pemain asing tidak ditemukan.' };
    }

    const isRegistered = registeredForeignIds.includes(playerId);
    if (isRegistered) {
      const nextReg = registeredForeignIds.filter((id) => id !== playerId);
      // Also remove from lineup/bench if currently selected
      const nextClubs = clubs.map((c) => {
        if (c.id !== userClubId) return c;
        const nextLineup = { ...c.tactics.lineup };
        for (const [k, v] of Object.entries(nextLineup)) {
          if (v === playerId) delete nextLineup[k];
        }
        return {
          ...c,
          tactics: {
            ...c.tactics,
            lineup: nextLineup,
            bench: c.tactics.bench.filter((id) => id !== playerId),
          },
        };
      });
      set({ clubs: nextClubs, registeredForeignIds: nextReg });
      get().autoPickUserLineup();
      void get().persistCurrentCareer();
      return { ok: true, message: `${player.name} dicabut dari daftar pemain asing.` };
    } else {
      const limit = getForeignPlayerLimit(club.leagueId);
      if (registeredForeignIds.length >= limit) {
        return {
          ok: false,
          message: `Kuota pendaftaran pemain asing penuh (${registeredForeignIds.length}/${limit}). Cabut pemain asing lain terlebih dahulu.`,
        };
      }
      set({ registeredForeignIds: [...registeredForeignIds, playerId] });
      void get().persistCurrentCareer();
      return { ok: true, message: `${player.name} resmi didaftarkan untuk kompetisi!` };
    }
  },

  takeBankLoan: (principalEur, weeks) => {
    const { userClubId, clubs, bankLoans, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    if (!club) return { ok: false, message: 'Klub tidak ditemukan.' };
    if (bankLoans.length >= 2) {
      return { ok: false, message: 'Maksimal 2 pinjaman bank aktif secara bersamaan.' };
    }
    const totalWithInterest = Math.round(principalEur * 1.1);
    const weeklyInstallmentEur = Math.ceil(totalWithInterest / weeks);
    const loan: BankLoan = {
      id: `loan-${Date.now()}`,
      principalEur,
      remainingEur: totalWithInterest,
      weeklyInstallmentEur,
      weeksLeft: weeks,
    };

    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-loan-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'LOAN_IN',
      label: `Pinjaman Bank (${weeks} pekan, bunga 10%)`,
      amountEur: principalEur,
    };

    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget + principalEur } : c
      ),
      bankLoans: [...bankLoans, loan],
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    void get().persistCurrentCareer();
    return { ok: true, message: 'Dana pinjaman bank berhasil masuk ke kas klub!' };
  },

  repayLoanEarly: (loanId) => {
    const { userClubId, clubs, bankLoans, season, currentMatchday, financeLedger } = get();
    const club = clubs.find((c) => c.id === userClubId);
    const loan = bankLoans.find((l) => l.id === loanId);
    if (!club || !loan) return { ok: false, message: 'Pinjaman tidak ditemukan.' };
    if (club.budget < loan.remainingEur) {
      return { ok: false, message: 'Kas klub belum cukup untuk melunasi sisa pinjaman.' };
    }
    const ledgerEntry: FinanceLedgerEntry = {
      id: `fin-repay-${Date.now()}`,
      season,
      matchday: currentMatchday,
      category: 'LOAN_REPAY',
      label: 'Pelunasan penuh pinjaman bank',
      amountEur: -loan.remainingEur,
    };
    set({
      clubs: clubs.map((c) =>
        c.id === userClubId ? { ...c, budget: c.budget - loan.remainingEur } : c
      ),
      bankLoans: bankLoans.filter((l) => l.id !== loanId),
      financeLedger: [ledgerEntry, ...financeLedger].slice(0, 120),
    });
    void get().persistCurrentCareer();
    return { ok: true, message: 'Pinjaman bank berhasil dilunasi!' };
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
    const workerOutcomes = await simulateFixturesOffThread(
      aiFixturesToSim,
      clubsById,
      squadsByClubId,
      userCountryLeagueIds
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
            'LEAGUE'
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

        const broadcastEur = getWeeklyBroadcastIncome(club, seasonNumber, afcRank, avgLeagueRep);
        const merchEur = getWeeklyMerchandiseIncome(club, squad, trophyCount);
        const facilityUpkeep = getWeeklyFacilityUpkeep(club);
        const opsCost = getWeeklyClubOperationsCost(club, squad.length, state.youthProspects.length);
        const sponsorTotal = sponsorWeekly + broadcastEur;
        const scoutWagesWeekly = state.hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0);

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
          matchPlayerBonus = computeMatchPlayerBonusEur(totalWages, outcome);
        }

        club.budget +=
          sponsorTotal + merchEur - facilityUpkeep - opsCost - scoutWagesWeekly - matchPlayerBonus;

        newLedgerEntries.push({
          id: `fin-spon-${md}`,
          season: state.season,
          matchday: md,
          category: 'SPONSOR',
          label: `Sponsor (${activeSponsors.length} slot) & Hak Siar (Rank #${afcRank} AFC) P${md}`,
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
            scoutWagesWeekly > 0
              ? `Pemeliharaan Fasilitas, Staf, Akademi & Scout P${md}`
              : `Pemeliharaan Fasilitas, Staf & Operasional Klub P${md}`,
          amountEur: -(facilityUpkeep + opsCost + scoutWagesWeekly),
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
    let nextManager = structuredClone(state.managerProfile);
    if (dueCupMatches.length > 0) {
      for (const cm of dueCupMatches) {
        const hClub = clubsById.get(cm.homeClubId);
        const aClub = clubsById.get(cm.awayClubId);
        if (!hClub || !aClub) continue;
        const isGroupMatch = cm.roundIndex === 0;
        const isLeg1 = cm.leg === 1;
        const isLeg2 = cm.leg === 2;
        const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
          neutralVenue: cm.roundIndex === 5,
          allowPenalties: !isGroupMatch && !isLeg1 && !isLeg2,
        });
        cm.played = true;
        cm.homeGoals = res.homeGoals;
        cm.awayGoals = res.awayGoals;
        cm.penalties = res.penalties;

        if (isLeg2 && cm.tieId) {
          const leg1 = nextCupMatches.find((m) => m.tieId === cm.tieId && m.leg === 1);
          const homeAgg = (cm.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const awayAgg = (cm.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          if (homeAgg > awayAgg) {
            cm.winnerId = cm.homeClubId;
          } else if (awayAgg > homeAgg) {
            cm.winnerId = cm.awayClubId;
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
        const isGroupOrLeague = am.stage === 'GROUP' || am.stage === 'LEAGUE';
        const isSingleLegKnockout = !isGroupOrLeague && !am.leg;
        const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
          neutralVenue: Boolean(am.neutralVenue),
          allowPenalties: isSingleLegKnockout,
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
          const res = simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
            neutralVenue: Boolean(um.neutralVenue),
            allowPenalties: isSingleLegKo,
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
        userClubRef?.leagueId
      );
    }

    // Generate Berita & Info + Incoming Transfer Offers for this matchday
    const nextMatchdayNum = allPlayed ? md : md + 1;
    const generatedNews: ClubNewsItem[] = [...championNews];
    if (midSeasonJobNews) generatedNews.unshift(midSeasonJobNews);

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
    let nextHiredScouts = state.hiredScouts.map((s) => ({ ...s }));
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
    let nextRegForeignForPending = [...state.registeredForeignIds];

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
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      transferNews: [...executedPendingNews, ...aiNews, ...state.transferNews].slice(0, 350),
      newsItems: [...generatedNews, ...state.newsItems].slice(0, 80),
      incomingOffers: nextIncomingOffers,
    });

    // Non-blocking debounced background save so matchday progression stays instant even after 50+ seasons
    schedulePersist(() => get().persistCurrentCareer(), 350);
  },

  completeUserAfcMatch: async (tournamentId, matchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const clubs = state.clubs.map(cloneClubFast);
    const players = state.players.map(clonePlayerFast);
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    // Apply player match deltas (stamina, goals, assists, rating) for the user's live AFC match
    for (const [pid, delta] of Object.entries(userResult.playerDeltas)) {
      const p = playersById.get(pid);
      if (!p) continue;
      const prevApps = p.seasonStats.appearances;
      p.seasonStats.appearances += 1;
      if (delta.started === false) {
        p.seasonStats.subAppearances = (p.seasonStats.subAppearances ?? 0) + 1;
      } else {
        p.seasonStats.starts = (p.seasonStats.starts ?? 0) + 1;
      }
      p.seasonStats.goals += delta.goals;
      p.seasonStats.assists += delta.assists;
      p.seasonStats.avgRating = Number(
        ((p.seasonStats.avgRating * prevApps + delta.rating) / (prevApps + 1)).toFixed(2)
      );
      if (delta.injuryWeeksAdded > 0) p.injuryWeeks = Math.max(p.injuryWeeks, delta.injuryWeeksAdded);
      // Midweek recovery before weekend league match
      p.stamina = Math.min(100, Math.max(45, delta.staminaAfter + 12));
    }

    const nextAfcTournaments = structuredClone(state.afcTournaments);
    const nextAfcChampionsHistory = [...state.afcChampionsHistory];
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const afcChampNews: ClubNewsItem[] = [];

    for (const tourn of nextAfcTournaments) {
      const dueAfc = tourn.matches.filter((m) => !m.played && m.matchdayTrigger === md);
      if (dueAfc.length === 0) continue;

      for (const am of dueAfc) {
        const hClub = clubsById.get(am.homeClubId);
        const aClub = clubsById.get(am.awayClubId);
        if (!hClub || !aClub) continue;
        const isUserMatch = tourn.id === tournamentId && am.id === matchId;
        const isGroupOrLeague = am.stage === 'GROUP' || am.stage === 'LEAGUE';
        const isSingleLegKnockout = !isGroupOrLeague && !am.leg;

        const res = isUserMatch
          ? userResult
          : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
              neutralVenue: Boolean(am.neutralVenue),
              allowPenalties: isSingleLegKnockout,
              unlimitedForeign: true,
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
          const leg1 = tourn.matches.find((x) => x.tieId === am.tieId && x.leg === 1);
          const homeAgg = (am.homeGoals ?? 0) + (leg1?.awayGoals ?? 0);
          const awayAgg = (am.awayGoals ?? 0) + (leg1?.homeGoals ?? 0);
          if (homeAgg > awayAgg) am.winnerId = am.homeClubId;
          else if (awayAgg > homeAgg) am.winnerId = am.awayClubId;
          else if (res.penalties) {
            am.winnerId = res.penalties.home > res.penalties.away ? am.homeClubId : am.awayClubId;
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
                nextManager.xp += 120;
              }
            }
          }
        }

        if (isUserMatch && state.userClubId) {
          const isH = am.homeClubId === state.userClubId;
          const gf = isH ? res.homeGoals : res.awayGoals;
          const ga = isH ? res.awayGoals : res.homeGoals;
          // Award international competition ticket revenue when user hosts an AFC match
          if (isH && !am.neutralVenue) {
            const uClub = clubsById.get(state.userClubId);
            if (uClub) {
              const tCount = state.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
              const att = estimateMatchAttendance(
                uClub,
                state.ticketPrices.international,
                [],
                tCount,
                'INTERNATIONAL'
              );
              uClub.budget += att.ticketRevenueEur;
              newLedgerEntries.push({
                id: `fin-afc-tkt-${tourn.id}-${am.id}`,
                season: state.season,
                matchday: md,
                category: 'TICKET',
                label: `Tiket ${tourn.shortName} (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
                amountEur: att.ticketRevenueEur,
              });
            }
          }
          nextManager.matchesManaged += 1;
          if (gf > ga) nextManager.wins += 1;
          else if (gf === ga) nextManager.draws += 1;
          else nextManager.losses += 1;
        }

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
            afcChampNews.push({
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

    nextManager.level = 1 + Math.floor(nextManager.xp / 600);

    set({
      clubs,
      players,
      afcTournaments: nextAfcTournaments,
      afcChampionsHistory: nextAfcChampionsHistory,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        afcChampNews.length > 0
          ? [...afcChampNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 350);
  },

  completeUserUefaMatch: async (tournamentId, matchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const clubs = state.clubs.map(cloneClubFast);
    const players = state.players.map(clonePlayerFast);
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    let nextUefaTournaments = structuredClone(state.uefaTournaments);
    const nextUefaChampionsHistory = [...state.uefaChampionsHistory];
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const newUefaNews: ClubNewsItem[] = [];
    const prevChampByUefaId = new Map(nextUefaTournaments.map((t) => [t.id, t.championId]));

    // Determine if the user's match is Leg 1 of a same-trigger 2-leg qualifying tie;
    // if so, only simulate Leg 1 matches now so the user gets to play Leg 2 next!
    const userTourn = nextUefaTournaments.find((t) => t.id === tournamentId);
    const userMatchObj = userTourn?.matches.find((m) => m.id === matchId);
    const targetLegOnly = userMatchObj?.leg === 1 ? 1 : undefined;

    for (let tIdx = 0; tIdx < nextUefaTournaments.length; tIdx++) {
      const tourn = nextUefaTournaments[tIdx];
      const dueUefa = tourn.matches
        .filter((m) => {
          if (m.played || m.matchdayTrigger !== md) return false;
          if (targetLegOnly === 1 && m.leg === 2) return false;
          return true;
        })
        .sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
      if (dueUefa.length === 0) continue;

      for (const um of dueUefa) {
        const hClub = clubsById.get(um.homeClubId);
        const aClub = clubsById.get(um.awayClubId);
        if (!hClub || !aClub) continue;
        const isUserMatch = tourn.id === tournamentId && um.id === matchId;
        const isLeaguePhase = um.stage === 'LEAGUE_PHASE';
        const isSingleLegKo = !isLeaguePhase && !um.leg;

        const res = isUserMatch
          ? userResult
          : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
              neutralVenue: Boolean(um.neutralVenue),
              allowPenalties: isSingleLegKo,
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
          if (aggHome > aggAway) um.winnerId = um.homeClubId;
          else if (aggAway > aggHome) um.winnerId = um.awayClubId;
          else if (res.penalties) {
            um.winnerId = res.penalties.home >= res.penalties.away ? um.homeClubId : um.awayClubId;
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

    const progressed = progressUefaBundleStages(nextUefaTournaments, clubs);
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
      newUefaNews.push({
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
        if (runnerClub) runnerClub.budget += tourn.prizeRunnerUpEur;
      }
    }

    set({
      clubs,
      players,
      uefaTournaments: nextUefaTournaments,
      uefaChampionsHistory: nextUefaChampionsHistory,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        newUefaNews.length > 0
          ? [...newUefaNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 350);
  },

  completeUserCupMatch: async (cupMatchId, userResult) => {
    const state = get();
    const md = state.currentMatchday;
    const clubs = state.clubs.map(cloneClubFast);
    const players = state.players.map(clonePlayerFast);
    const clubsById = new Map(clubs.map((c) => [c.id, c]));
    const playersById = new Map(players.map((p) => [p.id, p]));
    const squadsByClubId = new Map<string, Player[]>();
    for (const p of players) {
      if (!p.clubId) continue;
      let list = squadsByClubId.get(p.clubId);
      if (!list) {
        list = [];
        squadsByClubId.set(p.clubId, list);
      }
      list.push(p);
    }
    const getSquad = (cid: string) => squadsByClubId.get(cid) ?? [];

    for (const [pid, delta] of Object.entries(userResult.playerDeltas)) {
      const p = playersById.get(pid);
      if (!p) continue;
      const prevApps = p.seasonStats.appearances;
      p.seasonStats.appearances += 1;
      if (delta.started === false) {
        p.seasonStats.subAppearances = (p.seasonStats.subAppearances ?? 0) + 1;
      } else {
        p.seasonStats.starts = (p.seasonStats.starts ?? 0) + 1;
      }
      p.seasonStats.goals += delta.goals;
      p.seasonStats.assists += delta.assists;
      p.seasonStats.avgRating = Number(
        ((p.seasonStats.avgRating * prevApps + delta.rating) / (prevApps + 1)).toFixed(2)
      );
      if (delta.injuryWeeksAdded > 0) p.injuryWeeks = Math.max(p.injuryWeeks, delta.injuryWeeksAdded);
      p.stamina = Math.min(100, Math.max(45, delta.staminaAfter + 12));
    }

    const nextCupMatches = structuredClone(state.cupMatches);
    const dueCupMatches = nextCupMatches.filter((m) => !m.played && m.matchdayTrigger === md);
    const nextManager = structuredClone(state.managerProfile);
    const newLedgerEntries: FinanceLedgerEntry[] = [];
    const cupChampNews: ClubNewsItem[] = [];

    for (const cm of dueCupMatches) {
      const hClub = clubsById.get(cm.homeClubId);
      const aClub = clubsById.get(cm.awayClubId);
      if (!hClub || !aClub) continue;
      const isUserMatch = cm.id === cupMatchId;
      const res = isUserMatch
        ? userResult
        : simulateMatchWeightedFast(hClub, aClub, getSquad(hClub.id), getSquad(aClub.id), {
            neutralVenue: cm.roundIndex === 5,
            allowPenalties: true,
          });
      cm.played = true;
      cm.homeGoals = res.homeGoals;
      cm.awayGoals = res.awayGoals;
      cm.penalties = res.penalties;
      if (res.homeGoals > res.awayGoals) cm.winnerId = cm.homeClubId;
      else if (res.awayGoals > res.homeGoals) cm.winnerId = cm.awayClubId;
      else if (res.penalties) {
        cm.winnerId = res.penalties.home > res.penalties.away ? cm.homeClubId : cm.awayClubId;
      } else {
        cm.winnerId = cm.homeClubId;
      }

      if (isUserMatch && state.userClubId) {
        const isH = cm.homeClubId === state.userClubId;
        const gf = isH ? res.homeGoals : res.awayGoals;
        const ga = isH ? res.awayGoals : res.homeGoals;
        // Award domestic cup ticket revenue when user hosts a cup match
        if (isH && cm.roundIndex !== 5) {
          const uClub = clubsById.get(state.userClubId);
          if (uClub) {
            const tCount = state.seasonHistory.reduce((sum, h) => sum + h.trophies.length, 0);
            const att = estimateMatchAttendance(
              uClub,
              state.ticketPrices.cup,
              [],
              tCount,
              'CUP'
            );
            uClub.budget += att.ticketRevenueEur;
            newLedgerEntries.push({
              id: `fin-cup-tkt-${cm.id}`,
              season: state.season,
              matchday: md,
              category: 'TICKET',
              label: `Tiket Piala Domestik (${att.expectedFans.toLocaleString('id-ID')} penonton)`,
              amountEur: att.ticketRevenueEur,
            });
          }
        }
        nextManager.matchesManaged += 1;
        if (gf > ga) nextManager.wins += 1;
        else if (gf === ga) nextManager.draws += 1;
        else nextManager.losses += 1;
      }

      if (cm.roundIndex === 5 && cm.winnerId) {
        const champClub = clubsById.get(cm.winnerId);
        const runnerClub = clubsById.get(
          cm.winnerId === cm.homeClubId ? cm.awayClubId : cm.homeClubId
        );
        if (champClub) {
          const ct = getCountryByLeagueId(champClub.leagueId);
          champClub.budget += ct.cupPrizeEur;
          cupChampNews.push({
            id: `news-champ-cup-${state.season}-${champClub.id}`,
            season: state.season,
            matchday: md,
            category: 'MATCH',
            title: `JUARA ${ct.domesticCupName.toUpperCase()}! ${champClub.name} Angkat Trofi`,
            body: `${champClub.name} resmi menjuarai ${ct.domesticCupName} ${state.season}${runnerClub ? ` usai menaklukkan ${runnerClub.name} di partai puncak` : ''}!`,
            isBreaking: true,
            read: false,
            relatedClubId: champClub.id,
          });
          if (champClub.id === state.userClubId) {
            newLedgerEntries.push({
              id: `fin-cup-${state.season}`,
              season: state.season,
              matchday: md,
              category: 'PRIZE',
              label: `Hadiah Juara ${ct.domesticCupName}`,
              amountEur: ct.cupPrizeEur,
            });
            nextManager.trophies.push(`${ct.domesticCupName} ${state.season}`);
            nextManager.xp += 500;
          }
        }
      }
    }

    const cupUserClub2 = state.userClubId ? clubs.find((c) => c.id === state.userClubId) : undefined;
    const cupName2 = cupUserClub2 ? getCountryByLeagueId(cupUserClub2.leagueId).domesticCupName : 'Piala Domestik';
    const nextRound = generateNextCupRound(dueCupMatches, cupName2);
    if (nextRound.length > 0) nextCupMatches.push(...nextRound);
    nextManager.level = 1 + Math.floor(nextManager.xp / 600);

    set({
      clubs,
      players,
      cupMatches: nextCupMatches,
      managerProfile: nextManager,
      financeLedger: [...newLedgerEntries.reverse(), ...state.financeLedger].slice(0, 120),
      newsItems:
        cupChampNews.length > 0
          ? [...cupChampNews, ...state.newsItems].slice(0, 80)
          : state.newsItems,
    });
    schedulePersist(() => get().persistCurrentCareer(), 350);
  },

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

    // Persistent Youth Academy (max 20, +4/season, existing prospects age & develop, age >= 22 auto-promotes!)
    const academyPromoNews: ClubNewsItem[] = [];
    const academyPromoTransfers: TransferNewsItem[] = [];
    let nextSeasonProspects: YouthProspect[] = [];
    if (userClubNext) {
      if (switchToClubId) {
        nextSeasonProspects = generateYouthProspects(userClubNext, 4, 100);
      } else {
        const acadRes = advanceAcademyProspectsOneSeason(state.youthProspects, userClubNext);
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

    const nextMgr = structuredClone(state.managerProfile);
    if (userLeagueBefore && userClubBefore) {
      const wonUserLeague =
        (userLeagueBefore.id === 'idn-liga-1' && res.liga1Champion === userClubBefore.id) ||
        (userLeagueBefore.id === 'idn-liga-2' && res.liga2Champion === userClubBefore.id) ||
        (userLeagueBefore.id !== 'idn-liga-1' &&
          userLeagueBefore.id !== 'idn-liga-2' &&
          nextHistory[0]?.position === 1);
      if (wonUserLeague) {
        const label = `${userLeagueBefore.name} ${state.season}`;
        if (!nextMgr.trophies.includes(label)) {
          nextMgr.trophies.push(label);
          nextMgr.xp += userLeagueBefore.tier === 1 ? 600 : 400;
        }
      }
    }
    // Also ensure Domestic Cup & AFC trophies are in managerProfile if not already added on final matchday
    const cupFinalCheck = state.cupMatches.find((m) => m.roundIndex === 5 && m.played);
    if (cupFinalCheck && cupFinalCheck.winnerId === state.userClubId && userClubBefore) {
      const ct = getCountryByLeagueId(userClubBefore.leagueId);
      const cupLabel = `${ct.domesticCupName} ${state.season}`;
      if (!nextMgr.trophies.includes(cupLabel)) {
        nextMgr.trophies.push(cupLabel);
        nextMgr.xp += 500;
      }
    }
    for (const t of state.afcTournaments) {
      if (t.championId === state.userClubId) {
        const afcLabel = `${t.shortName} ${state.season}`;
        if (!nextMgr.trophies.includes(afcLabel)) {
          nextMgr.trophies.push(afcLabel);
          nextMgr.xp += 800;
        }
      }
    }
    if (switchToClubId && userClubNext && !nextMgr.clubsManaged.includes(userClubNext.name)) {
      nextMgr.clubsManaged.push(userClubNext.name);
    }
    nextMgr.level = 1 + Math.floor(nextMgr.xp / 600);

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
      sponsorContracts: switchToClubId ? {} : state.sponsorContracts,
      registeredForeignIds: nextRegForeign,
      pendingTransfers: remainingPendingNextSeason,
      recentlySignedPlayers: nextSeasonSignedMap,
      clubSpendBySeason: prunedClubSpend,
      transferNews: [...academyPromoTransfers, ...state.transferNews].slice(0, 350),
      newsItems: [...clubReputationNews, ...contractExpiredNews, ...academyPromoNews, ...nextSeasonArrivalNews, ...state.newsItems].slice(0, 80),
      seasonHistory: nextHistory,
      clubFinishHistory: nextClubFinishHistory,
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
}));

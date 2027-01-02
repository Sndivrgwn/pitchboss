import Dexie, { type EntityTable } from 'dexie';
import type { AfcCoefficientHistory } from '@/lib/competition/afcCoefficientEngine';
import type {
  AfcChampionRecord,
  AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import type { UefaCoefficientHistory } from '@/lib/competition/uefaCoefficientEngine';
import type {
  UefaChampionRecord,
  UefaTournament,
} from '@/lib/competition/uefaContinentalEngine';
import type { IntercontinentalChampionRecord } from '@/lib/competition/globalEndgameEngine';
import type { ClubRankingRow } from '@/lib/competition/clubRankingEngine';
import type { SeasonResolution } from '@/lib/competition/competitionEngine';
import type {
  AutoPickMode,
  AutoRenewConfig,
  BankLoan,
  BoardState,
  ClubNewsItem,
  ClubSeasonSpend,
  CupMatch,
  DeadlineDaySession,
  DynamicRivalryRecord,
  FinanceLedgerEntry,
  FriendlyMatch,
  IncomingTransferOffer,
  JobMarketVacancy,
  JobOffer,
  LeagueChampionRecord,
  ManagerProfile,
  PendingTransfer,
  PlayerClubHistoryEntry,
  Scout,
  ScoutAssignment,
  ScoutMissionRecord,
  ScoutReport,
  SeasonHistoryEntry,
  SponsorContract,
  SponsorSlotType,
  SponsorTierId,
  TicketPrices,
  TrainingFocus,
  TransferNewsItem,
  YouthProspect,
} from '@/lib/engine/managementEngine';
import type { FfpSeasonRecord } from '@/lib/engine/europeanEconomyEngine';
import type {
  AfcCompetitionId,
  Club,
  ClubStaffMember,
  Confederation,
  ConstructionProject,
  ContinentalTournamentConfig,
  DomesticCupConfig,
  Fixture,
  League,
  MatchBonusConfig,
  Player,
  PositionTrainingProgram,
  StaffAutomationConfig,
  StaffRole,
  YouthLeagueState,
} from '@/lib/types/game';
import type { CustomDbPatch } from '@/lib/db/customDbPatch';

export interface WeeklySnapshot {
  season: string;
  matchday: number;
  rank: number;
  budgetEur: number;
}

export interface ClubSeasonFinishEntry {
  season: string;
  leagueId: string;
  leagueName: string;
  rank: number;
  totalTeams: number;
  points: number;
  avgXiOvr: number;
  avgSquadOvr: number;
}

export interface SaveSlotRecord {
  id: string;
  schemaVersion?: number;
  name: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  season: string;
  matchday: number;
  updatedAt: string;
  leagues: League[];
  clubs: Club[];
  players: Player[];
  fixtures: Fixture[];
  lastSeasonResolution: SeasonResolution | null;
  trainingFocus?: TrainingFocus;
  autoPickMode?: AutoPickMode;
  youthProspects?: YouthProspect[];
  transferNews?: TransferNewsItem[];
  newsItems?: ClubNewsItem[];
  incomingOffers?: IncomingTransferOffer[];
  transferListedIds?: string[];
  recentlySignedPlayers?: Record<string, { season: string; matchday: number }>;
  pendingTransfers?: PendingTransfer[];
  hiredScouts?: Scout[];
  scoutAssignments?: ScoutAssignment[];
  scoutReports?: Record<string, ScoutReport>;
  scoutHistory?: ScoutMissionRecord[];
  ticketPriceEur?: number;
  ticketPrices?: TicketPrices;
  wageAllocationPct?: number;
  matchBonusConfig?: MatchBonusConfig;
  constructionProjects?: ConstructionProject[];
  positionTrainingPrograms?: PositionTrainingProgram[];
  clubStaff?: Partial<Record<StaffRole, ClubStaffMember>>;
  availableStaff?: ClubStaffMember[];
  staffAutomation?: StaffAutomationConfig;
  youthLeague?: YouthLeagueState | null;
  u21AssignedPlayerIds?: string[];
  autoRenewConfig?: AutoRenewConfig;
  friendlyMatches?: FriendlyMatch[];
  clubSpendBySeason?: Record<string, Record<string, ClubSeasonSpend>>;
  sponsorTier?: SponsorTierId;
  sponsorContracts?: Partial<Record<SponsorSlotType, SponsorContract>>;
  bankLoans?: BankLoan[];
  financeLedger?: FinanceLedgerEntry[];
  seasonHistory?: SeasonHistoryEntry[];
  clubFinishHistory?: Record<string, ClubSeasonFinishEntry[]>;
  clubTransferArchive?: Record<string, Record<string, TransferNewsItem[]>>;
  leagueChampionsHistory?: LeagueChampionRecord[];
  playerHistory?: Record<string, PlayerClubHistoryEntry[]>;
  registeredForeignIds?: string[];
  weeklySnapshots?: WeeklySnapshot[];
  managerProfile?: ManagerProfile;
  jobOffers?: JobOffer[];
  jobVacancies?: JobMarketVacancy[];
  appliedJobClubIds?: string[];
  boardState?: BoardState | null;
  dynamicRivalries?: Record<string, DynamicRivalryRecord>;
  deadlineDayCompletedKeys?: string[];
  activeDeadlineDay?: DeadlineDaySession | null;
  cupMatches?: CupMatch[];
  afcTournaments?: AfcTournament[];
  afcChampionsHistory?: AfcChampionRecord[];
  afcCoefficients?: AfcCoefficientHistory;
  uefaTournaments?: UefaTournament[];
  uefaChampionsHistory?: UefaChampionRecord[];
  uefaCoefficients?: UefaCoefficientHistory;
  intercontinentalHistory?: IntercontinentalChampionRecord[];
  clubRankings?: ClubRankingRow[];
  consecutiveDeficitSeasons?: number;
  ffpHistory?: FfpSeasonRecord[];
  ffpBreachCount?: number;
  ffpEmbargoActive?: boolean;
  activeConfederation?: Confederation;
  gameOverReason?: string | null;
  isCustomDb?: boolean;
  domesticCupConfigs?: Record<string, DomesticCupConfig[]>;
  continentalConfigs?: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>>;
}

export interface SaveSlotClubPreview {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string;
}

export interface SaveSlotSummary {
  id: string;
  name: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  season: string;
  matchday: number;
  updatedAt: string;
  isCustomDb?: boolean;
  clubPreview?: SaveSlotClubPreview;
}

export interface CustomDbPatchRecord {
  id: 'global';
  updatedAt: string;
  patch: CustomDbPatch;
}

export function extractSaveSlotSummary(rec: SaveSlotRecord): SaveSlotSummary {
  const club = rec.clubs?.find((c) => c.id === rec.clubId);
  return {
    id: rec.id,
    name: rec.name,
    clubId: rec.clubId,
    clubName: rec.clubName,
    leagueName: rec.leagueName,
    season: rec.season,
    matchday: rec.matchday,
    updatedAt: rec.updatedAt,
    isCustomDb: rec.isCustomDb,
    clubPreview: club
      ? {
          id: club.id,
          name: club.name,
          shortCode: club.shortCode,
          primaryColor: club.primaryColor,
          secondaryColor: club.secondaryColor,
          logoUrl: club.logoUrl,
        }
      : undefined,
  };
}

class PitchBossDexie extends Dexie {
  saves!: EntityTable<SaveSlotRecord, 'id'>;
  saveMeta!: EntityTable<SaveSlotSummary, 'id'>;
  customPatches!: EntityTable<CustomDbPatchRecord, 'id'>;

  constructor() {
    super('PitchBossDB');
    this.version(1).stores({
      saves: 'id, updatedAt, clubId',
    });
    this.version(2).stores({
      saves: 'id, updatedAt, clubId',
      customPatches: 'id',
    });
    this.version(3).stores({
      saves: 'id, updatedAt, clubId',
      saveMeta: 'id, updatedAt, clubId',
      customPatches: 'id',
    });
  }
}

export const db = new PitchBossDexie();

export async function loadCustomDbPatch(): Promise<CustomDbPatch | null> {
  const rec = await db.customPatches.get('global');
  return rec?.patch ?? null;
}

export async function saveCustomDbPatch(patch: CustomDbPatch): Promise<void> {
  await db.customPatches.put({
    id: 'global',
    updatedAt: new Date().toISOString(),
    patch,
  });
}

export async function clearCustomDbPatch(): Promise<void> {
  await db.customPatches.delete('global');
}

export async function listSaveSlots(): Promise<SaveSlotSummary[]> {
  const normalizeSlotLogo = (slot: SaveSlotSummary): SaveSlotSummary => {
    const lu = slot.clubPreview?.logoUrl;
    if (lu && lu.startsWith('/logos/') && /\.(png|jpe?g|gif)$/i.test(lu)) {
      return {
        ...slot,
        clubPreview: {
          ...slot.clubPreview!,
          logoUrl: lu.replace(/\.(png|jpe?g|gif)$/i, '.webp'),
        },
      };
    }
    return slot;
  };
  const metaList = await db.saveMeta.orderBy('updatedAt').reverse().toArray();
  if (metaList.length > 0) return metaList.map(normalizeSlotLogo);

  // One-time backfill for existing saves created before v3 saveMeta table
  const backfilled: SaveSlotSummary[] = [];
  await db.saves.each((rec) => {
    backfilled.push(extractSaveSlotSummary(rec));
  });
  if (backfilled.length > 0) {
    await db.saveMeta.bulkPut(backfilled);
    backfilled.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return backfilled;
}

export async function saveCareerToDexie(record: SaveSlotRecord): Promise<void> {
  const summary = extractSaveSlotSummary(record);
  await db.transaction('rw', db.saves, db.saveMeta, async () => {
    await db.saves.put(record);
    await db.saveMeta.put(summary);
  });
}

export async function loadCareerFromDexie(id: string): Promise<SaveSlotRecord | undefined> {
  return db.saves.get(id);
}

export async function deleteCareerFromDexie(id: string): Promise<void> {
  await db.transaction('rw', db.saves, db.saveMeta, async () => {
    await db.saves.delete(id);
    await db.saveMeta.delete(id);
  });
}

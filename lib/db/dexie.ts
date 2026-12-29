import Dexie, { type EntityTable } from 'dexie';
import type { AfcCoefficientHistory } from '@/lib/competition/afcCoefficientEngine';
import type {
  AfcChampionRecord,
  AfcTournament,
} from '@/lib/competition/afcContinentalEngine';
import type { ClubRankingRow } from '@/lib/competition/clubRankingEngine';
import type { SeasonResolution } from '@/lib/competition/competitionEngine';
import type {
  AutoPickMode,
  AutoRenewConfig,
  BankLoan,
  ClubNewsItem,
  ClubSeasonSpend,
  CupMatch,
  FinanceLedgerEntry,
  FriendlyMatch,
  IncomingTransferOffer,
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
import type { Club, DomesticCupConfig, Fixture, League, Player } from '@/lib/types/game';
import type { CustomDbPatch } from '@/lib/db/customDbPatch';

export interface WeeklySnapshot {
  season: string;
  matchday: number;
  rank: number;
  budgetEur: number;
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
  autoRenewConfig?: AutoRenewConfig;
  friendlyMatches?: FriendlyMatch[];
  clubSpendBySeason?: Record<string, Record<string, ClubSeasonSpend>>;
  sponsorTier?: SponsorTierId;
  sponsorContracts?: Partial<Record<SponsorSlotType, SponsorContract>>;
  bankLoans?: BankLoan[];
  financeLedger?: FinanceLedgerEntry[];
  seasonHistory?: SeasonHistoryEntry[];
  leagueChampionsHistory?: LeagueChampionRecord[];
  playerHistory?: Record<string, PlayerClubHistoryEntry[]>;
  registeredForeignIds?: string[];
  weeklySnapshots?: WeeklySnapshot[];
  managerProfile?: ManagerProfile;
  jobOffers?: JobOffer[];
  cupMatches?: CupMatch[];
  afcTournaments?: AfcTournament[];
  afcChampionsHistory?: AfcChampionRecord[];
  afcCoefficients?: AfcCoefficientHistory;
  clubRankings?: ClubRankingRow[];
  consecutiveDeficitSeasons?: number;
  gameOverReason?: string | null;
  isCustomDb?: boolean;
  domesticCupConfigs?: Record<string, DomesticCupConfig[]>;
}

export interface CustomDbPatchRecord {
  id: 'global';
  updatedAt: string;
  patch: CustomDbPatch;
}

class PitchBossDexie extends Dexie {
  saves!: EntityTable<SaveSlotRecord, 'id'>;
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

export async function listSaveSlots(): Promise<SaveSlotRecord[]> {
  return db.saves.orderBy('updatedAt').reverse().toArray();
}

export async function saveCareerToDexie(record: SaveSlotRecord): Promise<void> {
  await db.saves.put(record);
}

export async function loadCareerFromDexie(id: string): Promise<SaveSlotRecord | undefined> {
  return db.saves.get(id);
}

export async function deleteCareerFromDexie(id: string): Promise<void> {
  await db.saves.delete(id);
}

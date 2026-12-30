import { z } from 'zod';

export const POSITIONS = [
  'GK',
  'LB', 'RB', 'CB',
  'CDM', 'CM', 'CAM', 'LM', 'RM',
  'LW', 'RW', 'CF', 'ST',
] as const;

export const PositionSchema = z.enum(POSITIONS);
export type Position = z.infer<typeof PositionSchema>;

export const CURRENCY_CODES = ['EUR', 'GBP', 'USD', 'IDR'] as const;
export const CurrencyCodeSchema = z.enum(CURRENCY_CODES);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const LANGUAGE_CODES = ['id', 'en'] as const;
export const LanguageCodeSchema = z.enum(LANGUAGE_CODES);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const MENTALITIES = ['DEF', 'BAL', 'ATT'] as const;
export const MentalitySchema = z.enum(MENTALITIES);
export type Mentality = z.infer<typeof MentalitySchema>;

export const FORMATION_IDS = [
  '4-3-3',
  '4-4-2',
  '3-5-2',
  '4-2-3-1',
  '5-3-2',
  '4-1-4-1',
] as const;
export const FormationIdSchema = z.enum(FORMATION_IDS);
export type FormationId = z.infer<typeof FormationIdSchema>;

export const LeagueGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  clubIds: z.array(z.string()),
});
export type LeagueGroup = z.infer<typeof LeagueGroupSchema>;

export const LeagueSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  tier: z.number().int().min(1),
  format: z.enum(['ROUND_ROBIN', 'REGIONAL_GROUPS_PLAYOFF']),
  groups: z.array(LeagueGroupSchema).optional(),
  promotionSpots: z.number().int().min(0),
  relegationSpots: z.number().int().min(0),
  logoUrl: z.string().optional(),
  championPrizeEur: z.number().nonnegative().optional(),
  promotionBonusEur: z.number().nonnegative().optional(),
  meritPoolMultiplier: z.number().min(0.2).max(5).optional(),
});
export type League = z.infer<typeof LeagueSchema>;

export const DOMESTIC_CUP_FORMATS = [
  'KNOCKOUT_SINGLE',
  'KNOCKOUT_TWO_LEGS',
  'GROUP_KNOCKOUT',
] as const;
export const DomesticCupFormatSchema = z.enum(DOMESTIC_CUP_FORMATS);
export type DomesticCupFormat = z.infer<typeof DomesticCupFormatSchema>;

export const DOMESTIC_CUP_ELIGIBILITIES = [
  'ALL_TIERS',
  'TIER_1_ONLY',
  'TIER_2_ONLY',
] as const;
export const DomesticCupEligibilitySchema = z.enum(DOMESTIC_CUP_ELIGIBILITIES);
export type DomesticCupEligibility = z.infer<typeof DomesticCupEligibilitySchema>;

export const DomesticCupConfigSchema = z.object({
  id: z.string(),
  countryCode: z.string(),
  name: z.string(),
  format: DomesticCupFormatSchema,
  eligibility: DomesticCupEligibilitySchema,
  prizeEur: z.number().nonnegative(),
  logoUrl: z.string().optional(),
});
export type DomesticCupConfig = z.infer<typeof DomesticCupConfigSchema>;

export const ClubFacilitiesSchema = z.object({
  stadium: z.number().int().min(1).max(20),
  training: z.number().int().min(1).max(20),
  academy: z.number().int().min(1).max(20),
});
export type ClubFacilities = z.infer<typeof ClubFacilitiesSchema>;

export const ClubTacticsSchema = z.object({
  formation: FormationIdSchema,
  mentality: MentalitySchema,
  lineup: z.record(z.string(), z.string()),
  bench: z.array(z.string()),
});
export type ClubTactics = z.infer<typeof ClubTacticsSchema>;

export const ClubSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortCode: z.string().min(2).max(5),
  leagueId: z.string(),
  groupId: z.string().optional(),
  city: z.string().optional(),
  stadiumName: z.string().optional(),
  stadiumCapacity: z.number().int().positive().optional(),
  logoUrl: z.string().optional(),
  primaryColor: z.string(),
  secondaryColor: z.string(),
  reputation: z.number().int().min(1).max(100),
  budget: z.number(),
  wageBudget: z.number().nonnegative(),
  facilities: ClubFacilitiesSchema,
  /** Tracks the last season each facility was upgraded (enforces max 1 upgrade per facility per year/season) */
  facilityUpgradedSeason: z
    .object({
      stadium: z.string().optional(),
      training: z.string().optional(),
      academy: z.string().optional(),
    })
    .optional(),
  recentForm: z.array(z.enum(['W', 'D', 'L'])).optional(),
  tactics: ClubTacticsSchema,
});
export type Club = z.infer<typeof ClubSchema>;

export const PlayerStatsSchema = z.object({
  atk: z.number().int().min(1).max(99),
  mid: z.number().int().min(1).max(99),
  def: z.number().int().min(1).max(99),
  gk: z.number().int().min(1).max(99),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

export const PlayerSeasonStatsSchema = z.object({
  appearances: z.number().int().min(0),
  starts: z.number().int().min(0).optional(),
  subAppearances: z.number().int().min(0).optional(),
  goals: z.number().int().min(0),
  assists: z.number().int().min(0),
  cleanSheets: z.number().int().min(0),
  avgRating: z.number().min(0).max(10),
});
export type PlayerSeasonStats = z.infer<typeof PlayerSeasonStatsSchema>;

export const GROWTH_RATES = ['FAST', 'STANDARD', 'SLOW'] as const;
export const GrowthRateSchema = z.enum(GROWTH_RATES);
export type GrowthRate = z.infer<typeof GrowthRateSchema>;

export const PlayerLoanInfoSchema = z.object({
  fromClubId: z.string(),
  fromClubName: z.string(),
  toClubId: z.string(),
  toClubName: z.string(),
  endSeason: z.string(),
  wageSharePct: z.number().min(0).max(100),
  optionToBuyEur: z.number().nonnegative().optional(),
});
export type PlayerLoanInfo = z.infer<typeof PlayerLoanInfoSchema>;

export const PlayerSchema = z.object({
  id: z.string(),
  clubId: z.string().nullable(),
  name: z.string(),
  age: z.number().int().min(15).max(50),
  nationality: z.string(),
  position: PositionSchema,
  secondaryPositions: z.array(PositionSchema),
  adaptability: z.number().int().min(1).max(100),
  stats: PlayerStatsSchema,
  overall: z.number().int().min(1).max(99),
  potential: z.number().int().min(1).max(99),
  basePotential: z.number().int().min(1).max(99).optional(),
  growthRate: GrowthRateSchema.optional(),
  stamina: z.number().min(0).max(100),
  morale: z.number().min(0).max(100),
  form: z.number().min(0).max(100),
  marketValue: z.number().nonnegative(),
  wage: z.number().nonnegative(),
  contractYears: z.number().int().min(0),
  injuryWeeks: z.number().int().min(0),
  yellowCards: z.number().int().min(0),
  redCards: z.number().int().min(0),
  suspendedMatches: z.number().int().min(0),
  loanInfo: PlayerLoanInfoSchema.optional(),
  /** Club ID where this player graduated from the Youth Academy (potential remains visible while at this club) */
  academyOriginClubId: z.string().optional(),
  seasonStats: PlayerSeasonStatsSchema,
});
export type Player = z.infer<typeof PlayerSchema>;

export const DatabaseSchema = z.object({
  version: z.string(),
  season: z.string(),
  generatedAt: z.string(),
  leagues: z.array(LeagueSchema),
  clubs: z.array(ClubSchema),
  players: z.array(PlayerSchema),
});
export type PitchBossDatabase = z.infer<typeof DatabaseSchema>;

// ---------------------------------------------------------------------------
// Match & Competition Types
// ---------------------------------------------------------------------------

export type MatchEventType =
  | 'KICKOFF'
  | 'GOAL'
  | 'CHANCE'
  | 'SAVE'
  | 'YELLOW_CARD'
  | 'RED_CARD'
  | 'INJURY'
  | 'SUBSTITUTION'
  | 'TACTIC_CHANGE'
  | 'HALFTIME'
  | 'EXTRA_TIME'
  | 'FULLTIME';

export interface MatchEvent {
  minute: number;
  /** Optional added/stoppage time minutes (e.g. minute 90, addedMinute 3 => 90+3') */
  addedMinute?: number;
  type: MatchEventType;
  team: 'HOME' | 'AWAY' | 'NEUTRAL';
  playerId?: string;
  playerName?: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
  subOutPlayerId?: string;
  subOutPlayerName?: string;
  isPenalty?: boolean;
  isKeyHighlight: boolean;
  /** Normalized 0-100 pitch coordinates for 2D mini-pitch highlight */
  pitchOrigin?: { x: number; y: number };
  pitchTarget?: { x: number; y: number };
  commentary: string;
}

export interface MatchStats {
  possession: [number, number]; // [home%, away%]
  shots: [number, number];
  shotsOnTarget: [number, number];
  xg: [number, number];
  fouls: [number, number];
  yellowCards: [number, number];
  redCards: [number, number];
}

export interface Fixture {
  id: string;
  leagueId: string;
  stage: 'REGULAR' | 'GROUP' | 'PROMOTION_PLAYOFF' | 'RELEGATION_PLAYOFF' | 'FINAL';
  groupId?: string;
  matchday: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  /** For knockout/playoff ties decided by penalties */
  penalties?: { home: number; away: number };
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

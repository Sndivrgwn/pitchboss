import { z } from 'zod';
import {
  CURRENCY_CODES,
  DOMESTIC_CUP_ELIGIBILITIES,
  DOMESTIC_CUP_FORMATS,
  FORMATION_IDS,
  GROWTH_RATES,
  LANGUAGE_CODES,
  MENTALITIES,
  POSITIONS,
} from '@/lib/types/game';

export const PositionSchema = z.enum(POSITIONS);
export const CurrencyCodeSchema = z.enum(CURRENCY_CODES);
export const LanguageCodeSchema = z.enum(LANGUAGE_CODES);
export const MentalitySchema = z.enum(MENTALITIES);
export const FormationIdSchema = z.enum(FORMATION_IDS);

export const LeagueGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  clubIds: z.array(z.string()),
});

export const LeagueSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  confederation: z.enum(['AFC', 'UEFA']).optional(),
  tier: z.number().int().min(1),
  format: z.enum(['ROUND_ROBIN', 'REGIONAL_GROUPS_PLAYOFF']),
  groups: z.array(LeagueGroupSchema).optional(),
  promotionSpots: z.number().int().min(0),
  relegationSpots: z.number().int().min(0),
  playoffFormat: z
    .enum([
      'NONE',
      'EFL_4',
      'EFL_6_CHAMPIONSHIP',
      'NL_6',
      'SERIE_B_6',
      'SERIE_C_28',
      'RELEGATION_2LEG',
      'EERSTE_DIVISIE_PERIODS',
      'IDN_LIGA2',
    ])
    .optional(),
  promotionPlayoffSpots: z.number().int().min(0).optional(),
  relegationPlayoffSpots: z.number().int().min(0).optional(),
  parentTierLeagueId: z.string().optional(),
  logoUrl: z.string().optional(),
  championPrizeEur: z.number().nonnegative().optional(),
  promotionBonusEur: z.number().nonnegative().optional(),
  meritPoolMultiplier: z.number().min(0.2).max(5).optional(),
});

export const DomesticCupFormatSchema = z.enum(DOMESTIC_CUP_FORMATS);
export const DomesticCupEligibilitySchema = z.enum(DOMESTIC_CUP_ELIGIBILITIES);

export const DomesticCupConfigSchema = z.object({
  id: z.string(),
  countryCode: z.string(),
  name: z.string(),
  format: DomesticCupFormatSchema,
  eligibility: DomesticCupEligibilitySchema,
  prizeEur: z.number().nonnegative(),
  logoUrl: z.string().optional(),
});

export const ClubFacilitiesSchema = z.object({
  stadium: z.number().int().min(1).max(20),
  training: z.number().int().min(1).max(20),
  academy: z.number().int().min(1).max(20),
  commercial: z.number().int().min(1).max(20).optional(),
});

export const ClubTacticsSchema = z.object({
  formation: FormationIdSchema,
  mentality: MentalitySchema,
  lineup: z.record(z.string(), z.string()),
  bench: z.array(z.string()),
});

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
  facilityUpgradedSeason: z
    .object({
      stadium: z.string().optional(),
      training: z.string().optional(),
      academy: z.string().optional(),
      commercial: z.string().optional(),
    })
    .optional(),
  recentForm: z.array(z.enum(['W', 'D', 'L'])).optional(),
  isReserveTeam: z.boolean().optional(),
  parentClubId: z.string().optional(),
  ffpPointsDeduction: z.number().int().min(0).optional(),
  tactics: ClubTacticsSchema,
});

export const PlayerStatsSchema = z.object({
  atk: z.number().int().min(1).max(99),
  mid: z.number().int().min(1).max(99),
  def: z.number().int().min(1).max(99),
  gk: z.number().int().min(1).max(99),
});

export const PlayerSeasonStatsSchema = z.object({
  appearances: z.number().int().min(0),
  starts: z.number().int().min(0).optional(),
  subAppearances: z.number().int().min(0).optional(),
  goals: z.number().int().min(0),
  assists: z.number().int().min(0),
  cleanSheets: z.number().int().min(0),
  avgRating: z.number().min(0).max(10),
});

export const GrowthRateSchema = z.enum(GROWTH_RATES);

export const PlayerLoanInfoSchema = z.object({
  fromClubId: z.string(),
  fromClubName: z.string(),
  toClubId: z.string(),
  toClubName: z.string(),
  endSeason: z.string(),
  wageSharePct: z.number().min(0).max(100),
  optionToBuyEur: z.number().nonnegative().optional(),
});

export const PlayerSchema = z.object({
  id: z.string(),
  clubId: z.string().nullable(),
  name: z.string(),
  age: z.number().int().min(15).max(50),
  nationality: z.string(),
  isEu: z.boolean().optional(),
  isHomegrown: z.boolean().optional(),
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
  academyOriginClubId: z.string().optional(),
  seasonStats: PlayerSeasonStatsSchema,
});

export const DatabaseSchema = z.object({
  version: z.string(),
  season: z.string(),
  generatedAt: z.string(),
  leagues: z.array(LeagueSchema),
  clubs: z.array(ClubSchema),
  players: z.array(PlayerSchema),
});

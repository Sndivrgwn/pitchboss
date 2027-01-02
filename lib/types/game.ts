export const POSITIONS = [
  'GK',
  'LB', 'RB', 'CB',
  'CDM', 'CM', 'CAM', 'LM', 'RM',
  'LW', 'RW', 'CF', 'ST',
] as const;

export type Position = (typeof POSITIONS)[number];

export const CURRENCY_CODES = ['EUR', 'GBP', 'USD', 'IDR'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const LANGUAGE_CODES = ['id', 'en'] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

export const MENTALITIES = ['DEF', 'BAL', 'ATT'] as const;
export type Mentality = (typeof MENTALITIES)[number];

export const TACTICAL_INSTRUCTIONS = [
  'BALANCED',
  'HIGH_PRESS',
  'COUNTER_ATTACK',
  'PLAY_THROUGH_WINGS',
  'PARK_THE_BUS',
] as const;
export type TacticalInstruction = (typeof TACTICAL_INSTRUCTIONS)[number];

export interface SetPieceTakers {
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
}

export const FORMATION_IDS = [
  '4-3-3',
  '4-4-2',
  '3-5-2',
  '4-2-3-1',
  '5-3-2',
  '4-1-4-1',
] as const;
export type FormationId = (typeof FORMATION_IDS)[number];

export interface LeagueGroup {
  id: string;
  name: string;
  clubIds: string[];
}

export type UniversalCompetitionFormat =
  | 'LEAGUE_ROUND_ROBIN'
  | 'GROUP_KNOCKOUT'
  | 'KNOCKOUT'
  | 'SWISS_LEAGUE_STAGE';

export interface CompetitionFormatSpec {
  format: UniversalCompetitionFormat;
  /** Target participant count (e.g. 8, 12, 16, 18, 20, 24, 32, 36, 48) */
  teamCount: number;
  /** Number of rounds in league/group stage: 1 (single leg) or 2 (home & away) */
  rounds: 1 | 2;
  /** Number of groups for GROUP_KNOCKOUT (2..12) */
  groupCount?: number;
  /** Auto-qualifiers per group (1 or 2) */
  qualifyPerGroup?: 1 | 2;
  /** Best 3rd-place qualifiers advancing to knockout (0..8) */
  bestThirdCount?: number;
  /** Matches per team in SWISS_LEAGUE_STAGE (e.g. 6 or 8) */
  swissMatchesPerTeam?: number;
  /** Number of teams advancing from SWISS_LEAGUE_STAGE to knockout (e.g. 8, 16, 24) */
  swissQualifyCount?: number;
  /** Split into West/East regions (AFC) vs unified table (UEFA) */
  regionSplit?: boolean;
  /** Two-legged Home & Away aggregate ties in knockout rounds before Final */
  knockoutTwoLegs: boolean;
  /** Extra time (15'+15') before penalty shootout */
  extraTime: boolean;
  /** Include 3rd-place playoff match */
  thirdPlaceMatch: boolean;
  /** Regular penalty kicks in shootout (3 or 5) */
  penaltyKicks?: 3 | 5;
}

export type Confederation = 'AFC' | 'UEFA' | 'CAF' | 'CONCACAF' | 'CONMEBOL' | 'OFC';

export type PlayoffFormat =
  | 'NONE'
  | 'EFL_4'
  | 'EFL_6_CHAMPIONSHIP'
  | 'NL_6'
  | 'SERIE_B_6'
  | 'SERIE_C_28'
  | 'RELEGATION_2LEG'
  | 'EERSTE_DIVISIE_PERIODS'
  | 'IDN_LIGA2';

export type SquadRegistrationRuleType =
  | 'AFC_FOREIGN_QUOTA'
  | 'HOMEGROWN_ENGLAND'
  | 'NON_EU_LIMIT'
  | 'OPEN_EUROPE';

export interface League {
  id: string;
  name: string;
  country: string;
  confederation?: Confederation;
  tier: number;
  format: 'ROUND_ROBIN' | 'REGIONAL_GROUPS_PLAYOFF';
  groups?: LeagueGroup[];
  promotionSpots: number;
  relegationSpots: number;
  playoffFormat?: PlayoffFormat;
  promotionPlayoffSpots?: number;
  relegationPlayoffSpots?: number;
  /** For parallel regional divisions at the same tier (e.g. National League North & South) */
  parentTierLeagueId?: string;
  logoUrl?: string;
  championPrizeEur?: number;
  promotionBonusEur?: number;
  meritPoolMultiplier?: number;
  /** Dynamic competition rule overrides (defaults: 3/1/0 points, country default foreign quota) */
  pointsWin?: number;
  pointsDraw?: number;
  pointsLoss?: number;
  foreignPlayerLimit?: number;
  /** Modular universal format specification (foundation for custom leagues & UEFA expansion) */
  formatSpec?: CompetitionFormatSpec;
}

export type AfcCompetitionId = 'ACLE' | 'ACL2' | 'ACGL';

export type ContinentalFormatType =
  | 'SWISS_LEAGUE_STAGE'
  | 'GROUPS_HOME_AWAY'
  | 'GROUPS_CENTRALIZED_1LEG';

export interface ContinentalTournamentConfig {
  id: AfcCompetitionId;
  enabled: boolean;
  confederation: 'AFC' | 'UEFA';
  tier: 1 | 2 | 3;
  name: string;
  shortName: string;
  logoUrl?: string;
  formatType: ContinentalFormatType;
  formatLabel: string;
  formatSpec?: CompetitionFormatSpec;
  regionSplit: boolean;
  knockoutTwoLegs: boolean;
  prizeParticipationEur: number;
  travelSubsidyEur: number;
  prizeGroupWinEur: number;
  prizeR16Eur: number;
  prizeQfEur: number;
  prizeSfEur: number;
  prizeRunnerUpEur: number;
  prizeChampionEur: number;
  coeffMultiplier?: number;
}

export const DOMESTIC_CUP_FORMATS = [
  'KNOCKOUT_SINGLE',
  'KNOCKOUT_TWO_LEGS',
  'GROUP_KNOCKOUT',
] as const;
export type DomesticCupFormat = (typeof DOMESTIC_CUP_FORMATS)[number];

export const DOMESTIC_CUP_ELIGIBILITIES = [
  'ALL_TIERS',
  'TIER_1_ONLY',
  'TIER_2_ONLY',
] as const;
export type DomesticCupEligibility = (typeof DOMESTIC_CUP_ELIGIBILITIES)[number];

export interface DomesticCupConfig {
  id: string;
  countryCode: string;
  name: string;
  format: DomesticCupFormat;
  eligibility: DomesticCupEligibility;
  /** Explicit tier numbers allowed (e.g. [1,2,3,4] for Carabao Cup, [3,4] for EFL Trophy, [5,6] for FA Trophy) */
  eligibleTiers?: number[];
  /** Whether higher-tier clubs enter in later rounds (e.g. FA Cup, Carabao Cup) */
  staggeredEntry?: boolean;
  /** Whether to dynamically include 16 Premier League U21 squads (EFL Trophy) */
  includePremierU21?: boolean;
  /** Pre-season Super Cup (League Winner vs Cup Winner / 4-team Super Cup) */
  isSuperCup?: boolean;
  prizeEur: number;
  logoUrl?: string;
  formatSpec?: CompetitionFormatSpec;
}

export type StadiumSectorId =
  | 'NORTH'
  | 'SOUTH'
  | 'EAST'
  | 'WEST'
  | 'NW'
  | 'NE'
  | 'SW'
  | 'SE';

export type StadiumSectors = Record<StadiumSectorId, number>;

export type MatchBonusPreset = 'LOW' | 'NORMAL' | 'HIGH' | 'CUSTOM';

export interface MatchBonusConfig {
  preset: MatchBonusPreset;
  /** % of weekly squad wage paid as win bonus (0..35) */
  winBonusPct: number;
  /** % of weekly squad wage paid as draw bonus (0..15) */
  drawBonusPct: number;
  /** % of weekly squad wage paid as clean sheet bonus (0..10) */
  cleanSheetBonusPct: number;
}

export type CampusId = 'TRAINING' | 'ACADEMY' | 'COMMERCIAL';

export type CampusBuildingId =
  | 'TR_PITCHES'
  | 'TR_GYM'
  | 'TR_MEDICAL'
  | 'TR_ANALYTICS'
  | 'AC_PITCHES'
  | 'AC_SCOUTING'
  | 'AC_DORMITORY'
  | 'AC_COACHING'
  | 'CM_SPONSOR_HQ'
  | 'CM_MEGASTORE'
  | 'CM_MEDIA'
  | 'CM_MUSEUM';

export type ClubCampusBuildings = Record<CampusBuildingId, number>;

export interface PositionTrainingProgram {
  id: string;
  playerId: string;
  playerName: string;
  targetPosition: Position;
  totalWeeks: number;
  remainingWeeks: number;
  startedSeason: string;
  startedMatchday: number;
  startedDateLabel: string;
  estimatedCompletionLabel: string;
}

export const STAFF_ROLES = [
  'ASSISTANT_MANAGER',
  'HEAD_OF_YOUTH',
  'TECHNICAL_COACH',
  'GK_COACH',
  'FITNESS_COACH',
  'HEAD_PHYSIO',
  'COMMERCIAL_DIRECTOR',
  'DIRECTOR_OF_FOOTBALL',
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export interface ClubStaffMember {
  id: string;
  role: StaffRole;
  name: string;
  nationality: string;
  age: number;
  /** Staff overall rating (50..99), drives effectiveness, wage, and hiring fee */
  ovr: number;
  stars: 1 | 2 | 3 | 4 | 5;
  weeklyWageEur: number;
  hiringFeeEur: number;
  contractYears: number;
  specialtyId: string;
  specialtyEn: string;
}

export interface StaffAutomationConfig {
  /** Commercial Director auto-signs unlocked empty sponsor slots */
  commercialAutoAcceptSponsors: boolean;
  commercialSponsorStrategy: 'SAFE' | 'BALANCED' | 'AMBITIOUS';
  /** Director of Football auto-signs needed players & auto-accepts fair bids for listed players */
  dofAutoTransfer: boolean;
  /** Max % of club budget DoF is allowed to spend on a single signing (10..60) */
  dofMaxBudgetSharePct: number;
  dofAutoSellListed: boolean;
}

export interface YouthMatchFixture {
  id: string;
  round: number;
  /** Senior league matchday when this U-21 match is auto-simulated */
  seniorMatchdayTrigger: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  userScorers?: { name: string; goals: number }[];
}

export interface YouthLeagueState {
  season: string;
  leagueId: string;
  leagueName: string;
  participantIds: string[];
  fixtures: YouthMatchFixture[];
  championClubId?: string;
}

export interface ConstructionProject {
  id: string;
  targetType: 'FACILITY' | 'STADIUM_SECTOR' | 'PITCH' | 'CAMPUS_BUILDING';
  facilityKey?: 'stadium' | 'training' | 'academy' | 'commercial';
  sectorId?: StadiumSectorId;
  buildingId?: CampusBuildingId;
  label: string;
  fromLevel: number;
  toLevel: number;
  totalWeeks: number;
  remainingWeeks: number;
  startedSeason: string;
  startedMatchday: number;
  startedDateLabel: string;
  estimatedCompletionLabel: string;
  costEur: number;
}

export interface ClubFacilities {
  stadium: number;
  training: number;
  academy: number;
  /** Penjualan & Merchandise (Lv.1-20): boosts merchandise base income & commercial/sponsor revenue multiplier */
  commercial?: number;
}

export interface ClubTactics {
  formation: FormationId;
  mentality: Mentality;
  instruction?: TacticalInstruction;
  setPieceTakers?: SetPieceTakers;
  lineup: Record<string, string>;
  bench: string[];
}

export interface Club {
  id: string;
  name: string;
  shortCode: string;
  leagueId: string;
  groupId?: string;
  city?: string;
  stadiumName?: string;
  stadiumCapacity?: number;
  /** 8-sector modular stadium tiers (4 main stands Tier 1..5 + 4 corners Tier 0..5) */
  stadiumSectors?: StadiumSectors;
  /** Pitch / grass surface quality tier (1..5): reduces home injury risk & boosts home passing sharpness */
  pitchQuality?: number;
  /** 12 modular campus buildings across Training, Academy & Commercial (Tier 1..5 each) */
  campusBuildings?: ClubCampusBuildings;
  /** Loyal supporter base size */
  fanbase?: number;
  /** Supporter happiness / atmosphere (0..100) */
  fanHappiness?: number;
  /** Short note describing the latest fan mood shift */
  lastFanMoodNote?: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  reputation: number;
  budget: number;
  wageBudget: number;
  facilities: ClubFacilities;
  /** Tracks the last season each facility was upgraded (enforces max 1 upgrade per facility per year/season) */
  facilityUpgradedSeason?: {
    stadium?: string;
    training?: string;
    academy?: string;
    commercial?: string;
  };
  recentForm?: ('W' | 'D' | 'L')[];
  /** Reserve / B-team / Jong team flag (cannot be promoted to same or higher tier as parentClubId) */
  isReserveTeam?: boolean;
  parentClubId?: string;
  /** Points deducted in current season due to FFP/PSR breach */
  ffpPointsDeduction?: number;
  tactics: ClubTactics;
}

export interface PlayerStats {
  atk: number;
  mid: number;
  def: number;
  gk: number;
}

export interface PlayerSeasonStats {
  appearances: number;
  starts?: number;
  subAppearances?: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  avgRating: number;
}

export const GROWTH_RATES = ['FAST', 'STANDARD', 'SLOW'] as const;
export type GrowthRate = (typeof GROWTH_RATES)[number];

export interface PlayerLoanInfo {
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  endSeason: string;
  wageSharePct: number;
  optionToBuyEur?: number;
}

export type PlayerUnhappyStatus = 'CONTENT' | 'UNSETTLED' | 'TRANSFER_REQUESTED' | 'ON_STRIKE';

export interface PlayerAmbitionMeta {
  status: PlayerUnhappyStatus;
  interestedClubId?: string;
  interestedClubName?: string;
  rejectedBigOfferCount: number;
  /** Weeks remaining on strike (player unavailable for selection while > 0) */
  strikeWeeksRemaining: number;
  /** Manager promised to accept offers at or above this EUR amount */
  agreedAskingPriceEur?: number;
  /** Manager promised to let the player leave at the end of this season */
  releasePromiseSeason?: string;
}

export interface PlayerSellOnClause {
  beneficiaryClubId: string;
  beneficiaryClubName: string;
  /** Percentage of next transfer fee paid to beneficiary club (e.g. 10..25) */
  percentage: number;
}

export interface Player {
  id: string;
  clubId: string | null;
  name: string;
  age: number;
  nationality: string;
  /** True if player holds EU/EEA citizenship (used for Spain/Italy/France Non-EU rules) */
  isEu?: boolean;
  /** True if player counts as Homegrown in their domestic league (used for England Homegrown rule) */
  isHomegrown?: boolean;
  position: Position;
  secondaryPositions: Position[];
  adaptability: number;
  stats: PlayerStats;
  overall: number;
  potential: number;
  basePotential?: number;
  growthRate?: GrowthRate;
  stamina: number;
  morale: number;
  form: number;
  marketValue: number;
  wage: number;
  contractYears: number;
  injuryWeeks: number;
  yellowCards: number;
  redCards: number;
  suspendedMatches: number;
  loanInfo?: PlayerLoanInfo;
  /** Club ID where this player graduated from the Youth Academy (potential remains visible while at this club) */
  academyOriginClubId?: string;
  /** Ambition, unhappiness, strike state & release promises */
  ambition?: PlayerAmbitionMeta;
  /** Active sell-on clause owed to a former club on future permanent transfer */
  sellOnClause?: PlayerSellOnClause;
  /** Optional buyout / release clause in EUR (if met by a bidding club, seller must accept) */
  releaseClauseEur?: number;
  seasonStats: PlayerSeasonStats;
}

export interface PitchBossDatabase {
  version: string;
  season: string;
  generatedAt: string;
  leagues: League[];
  clubs: Club[];
  players: Player[];
}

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
  setPieceType?: 'PENALTY' | 'FREE_KICK' | 'CORNER';
  tacticalTag?: 'COUNTER_ATTACK' | 'WING_CROSS' | 'HIGH_PRESS';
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
  /** Optional ISO date YYYY-MM-DD mapped by the realistic Aug-May calendar */
  scheduledDate?: string;
  /** True when scheduled as a midweek (Tue/Wed) league round */
  isMidweek?: boolean;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  /** For knockout/playoff ties decided by penalties */
  penalties?: { home: number; away: number };
  /** Human-readable playoff round name (e.g. 'Playoff Semifinal 1', 'Playoff Final (Wembley)') */
  roundLabel?: string;
  /** Internal stage key for multi-round interactive playoff progression */
  playoffKey?: string;
  /** Shared tie identifier for 2-legged home & away playoff ties */
  tieId?: string;
  /** Leg number (1 or 2) for 2-legged playoff ties */
  leg?: 1 | 2;
  /** True when played at a neutral venue (e.g. Wembley Final) */
  neutralVenue?: boolean;
  /** Target upper league ID for cross-tier promotion/relegation playoffs */
  targetLeagueId?: string;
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

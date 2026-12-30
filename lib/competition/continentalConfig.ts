import type {
  AfcCompetitionId,
  ContinentalTournamentConfig,
} from '@/lib/types/game';

export const CONTINENTAL_COMPETITION_IDS: AfcCompetitionId[] = ['ACLE', 'ACL2', 'ACGL'];

export const DEFAULT_CONTINENTAL_CONFIGS: Record<
  AfcCompetitionId,
  ContinentalTournamentConfig
> = {
  ACLE: {
    id: 'ACLE',
    enabled: true,
    confederation: 'AFC',
    tier: 1,
    name: 'AFC Champions League Elite',
    shortName: 'ACLE',
    logoUrl: '/logos/competitions/acle.webp',
    formatType: 'SWISS_LEAGUE_STAGE',
    formatLabel:
      '24 Tim • Play-off (Kalah→ACL2) → League Stage (8 Laga) → 16 Besar (2 Leg) → Final Stage',
    formatSpec: {
      format: 'SWISS_LEAGUE_STAGE',
      teamCount: 24,
      rounds: 1,
      swissMatchesPerTeam: 8,
      swissQualifyCount: 16,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
    regionSplit: true,
    knockoutTwoLegs: true,
    prizeParticipationEur: 740_000,
    travelSubsidyEur: 51_000,
    prizeGroupWinEur: 92_500,
    prizeR16Eur: 185_000,
    prizeQfEur: 370_000,
    prizeSfEur: 555_000,
    prizeRunnerUpEur: 3_700_000,
    prizeChampionEur: 9_250_000,
    coeffMultiplier: 1.0,
  },
  ACL2: {
    id: 'ACL2',
    enabled: true,
    confederation: 'AFC',
    tier: 2,
    name: 'AFC Champions League Two',
    shortName: 'ACL2',
    logoUrl: '/logos/competitions/acl2.webp',
    formatType: 'GROUPS_HOME_AWAY',
    formatLabel:
      '32 Tim • Play-off (Kalah→ACGL) → 8 Grup (6 Laga) → 16 Besar, QF, SF (2 Leg) → Final (1 Leg)',
    formatSpec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 32,
      rounds: 2,
      groupCount: 8,
      qualifyPerGroup: 2,
      bestThirdCount: 0,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
    regionSplit: true,
    knockoutTwoLegs: true,
    prizeParticipationEur: 278_000,
    travelSubsidyEur: 42_000,
    prizeGroupWinEur: 46_000,
    prizeR16Eur: 74_000,
    prizeQfEur: 148_000,
    prizeSfEur: 222_000,
    prizeRunnerUpEur: 925_000,
    prizeChampionEur: 2_315_000,
    coeffMultiplier: 1.0,
  },
  ACGL: {
    id: 'ACGL',
    enabled: true,
    confederation: 'AFC',
    tier: 3,
    name: 'AFC Challenge League',
    shortName: 'ACGL',
    logoUrl: '/logos/competitions/acgl.webp',
    formatType: 'GROUPS_CENTRALIZED_1LEG',
    formatLabel:
      '18 Tim • Play-off + Turun Kasta ACL2 → Fase Grup Terpusat (1 Leg) → QF & SF (2 Leg) → Final',
    formatSpec: {
      format: 'GROUP_KNOCKOUT',
      teamCount: 18,
      rounds: 1,
      groupCount: 5,
      qualifyPerGroup: 1,
      bestThirdCount: 3,
      regionSplit: true,
      knockoutTwoLegs: true,
      extraTime: true,
      thirdPlaceMatch: false,
      penaltyKicks: 5,
    },
    regionSplit: true,
    knockoutTwoLegs: true,
    prizeParticipationEur: 92_500,
    travelSubsidyEur: 37_000,
    prizeGroupWinEur: 18_500,
    prizeR16Eur: 0,
    prizeQfEur: 74_000,
    prizeSfEur: 111_000,
    prizeRunnerUpEur: 463_000,
    prizeChampionEur: 925_000,
    coeffMultiplier: 1.0,
  },
};

export function getEffectiveContinentalConfigs(
  overrides?: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>> | null
): Record<AfcCompetitionId, ContinentalTournamentConfig> {
  const result = {} as Record<AfcCompetitionId, ContinentalTournamentConfig>;
  for (const id of CONTINENTAL_COMPETITION_IDS) {
    const base = DEFAULT_CONTINENTAL_CONFIGS[id];
    const ov = overrides?.[id];
    result[id] = ov ? { ...base, ...ov, id } : { ...base };
  }
  return result;
}

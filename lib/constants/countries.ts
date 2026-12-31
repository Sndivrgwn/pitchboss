import type { ForeignQuotaRules } from '@/lib/engine/managementEngine';
import type { Confederation, PlayoffFormat, SquadRegistrationRuleType } from '@/lib/types/game';
import { UEFA_COUNTRIES, isEuNationality } from '@/lib/constants/uefaCountries';

export type AfcZone = 'AFF' | 'EAFF' | 'WAFF' | 'CAFA' | 'SAFF';
export type UefaZone = 'UEFA_WEST' | 'UEFA_SOUTH' | 'UEFA_CENTRAL' | 'UEFA_NORTH' | 'UEFA_EAST';
export type ContinentZone = AfcZone | UefaZone;
export type AfcRegion = 'EAST' | 'WEST';

export interface LeagueTierConfig {
  tier: number;
  leagueId: string;
  name: string;
  clubCount: number;
  promotionSpots: number;
  promotionPlayoffSpots?: number;
  relegationSpots: number;
  relegationPlayoffSpots?: number;
  playoffFormat?: PlayoffFormat;
  /** For parallel regional divisions at the same tier (e.g. National League North & South) */
  parallelDivisionIds?: string[];
}

export interface CountryConfig {
  code: string; // e.g. 'idn', 'tha', 'jpn', 'eng', 'esp'
  fifaCode: string; // e.g. 'IDN', 'THA', 'JPN', 'ENG', 'ESP'
  name: string;
  /** Defaults to 'AFC' for existing AFC countries */
  confederation?: Confederation;
  zone: ContinentZone;
  region: AfcRegion;
  hasTier2: boolean;
  tier1LeagueId: string;
  tier2LeagueId: string;
  /** Dynamic N-tier pyramid configuration (1..6+ tiers); auto-derived for 1-2 tier AFC countries via getCountryTiers() */
  tiers?: LeagueTierConfig[];
  domesticCupName: string;
  cupPrizeEur: number;
  superCupName?: string;
  superCupPrizeEur?: number;
  /** National youth talent rating (1..100) governing regen & academy potential distribution */
  youthRating?: number;
  /** Relative economic index (Premier League = 1.00, Indonesia = 0.08) */
  economyIndex?: number;
  /** Whether citizens of this country count as EU/EEA */
  isEuNation?: boolean;
  /** Squad registration regime */
  registrationRule?: SquadRegistrationRuleType;
  /** Max Non-EU players for NON_EU_LIMIT countries (ESP/ITA/FRA) */
  nonEuLimit?: number;
  /** Minimum Homegrown players in 25-man squad for HOMEGROWN_ENGLAND */
  minHomegrown?: number;
  foreignRulesTier1: ForeignQuotaRules;
  foreignRulesTier2: ForeignQuotaRules;
}

export const UEFA_ZONE_LABELS: Record<UefaZone, string> = {
  UEFA_WEST: 'UEFA Barat (ENG, FRA, NED, BEL, SCO, IRL, WAL, NIR, LUX)',
  UEFA_SOUTH: 'UEFA Selatan (ESP, ITA, POR, TUR, GRE, CRO, SRB, dll.)',
  UEFA_CENTRAL: 'UEFA Tengah (GER, AUT, SUI, CZE, POL, HUN, SVK, SVN, LIE)',
  UEFA_NORTH: 'UEFA Utara (DEN, NOR, SWE, FIN, ISL, LVA, LTU, EST, FRO)',
  UEFA_EAST: 'UEFA Timur (RUS, UKR, ROU, BUL, AZE, KAZ, GEO, ARM, BLR, MDA)',
};

export const UEFA_ZONES_ORDER: UefaZone[] = [
  'UEFA_WEST',
  'UEFA_SOUTH',
  'UEFA_CENTRAL',
  'UEFA_NORTH',
  'UEFA_EAST',
];

export const AFC_ZONE_LABELS: Record<AfcZone, string> = {
  AFF: 'AFF — Asia Tenggara & Australia (12)',
  EAFF: 'EAFF — Asia Timur (10)',
  WAFF: 'WAFF — Asia Barat (12)',
  CAFA: 'CAFA — Asia Tengah (6)',
  SAFF: 'SAFF — Asia Selatan (7)',
};

export const AFC_ZONES_ORDER: AfcZone[] = ['AFF', 'EAFF', 'WAFF', 'CAFA', 'SAFF'];

function mkTier1Only(
  code: string,
  fifaCode: string,
  name: string,
  zone: AfcZone,
  domesticCupName: string,
  cupPrizeEur: number,
  maxReg: number,
  maxSquad: number,
  maxPitch: number
): CountryConfig {
  const region: AfcRegion = zone === 'AFF' || zone === 'EAFF' ? 'EAST' : 'WEST';
  return {
    code,
    fifaCode,
    name,
    zone,
    region,
    hasTier2: false,
    tier1LeagueId: `${code}-liga-1`,
    tier2LeagueId: `${code}-liga-2`,
    domesticCupName,
    cupPrizeEur,
    foreignRulesTier1: { maxRegistered: maxReg, maxMatchdaySquad: maxSquad, maxOnPitch: maxPitch },
    foreignRulesTier2: { maxRegistered: Math.max(2, maxReg - 2), maxMatchdaySquad: Math.max(2, maxSquad - 2), maxOnPitch: Math.max(2, maxPitch - 1) },
  };
}

/**
 * All 47 AFC Member Associations grouped across 5 regional sub-confederations:
 * - AFF (12) + EAFF (10) = 22 East Region
 * - WAFF (12) + CAFA (6) + SAFF (7) = 25 West Region
 */
export const AFC_COUNTRIES: CountryConfig[] = [
  // ==================== AFF (12) ====================
  {
    code: 'idn',
    fifaCode: 'IDN',
    name: 'Indonesia',
    zone: 'AFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'idn-liga-1',
    tier2LeagueId: 'idn-liga-2',
    domesticCupName: 'Piala Indonesia',
    cupPrizeEur: 200_000,
    foreignRulesTier1: { maxRegistered: 11, maxMatchdaySquad: 9, maxOnPitch: 7 },
    foreignRulesTier2: { maxRegistered: 3, maxMatchdaySquad: 3, maxOnPitch: 3 },
  },
  {
    code: 'tha',
    fifaCode: 'THA',
    name: 'Thailand',
    zone: 'AFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'tha-liga-1',
    tier2LeagueId: 'tha-liga-2',
    domesticCupName: 'Thai FA Cup',
    cupPrizeEur: 220_000,
    foreignRulesTier1: { maxRegistered: 9, maxMatchdaySquad: 7, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 5, maxMatchdaySquad: 5, maxOnPitch: 3 },
  },
  {
    code: 'mas',
    fifaCode: 'MAS',
    name: 'Malaysia',
    zone: 'AFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'mas-liga-1',
    tier2LeagueId: 'mas-liga-2',
    domesticCupName: 'Piala FA Malaysia',
    cupPrizeEur: 180_000,
    foreignRulesTier1: { maxRegistered: 9, maxMatchdaySquad: 7, maxOnPitch: 6 },
    foreignRulesTier2: { maxRegistered: 4, maxMatchdaySquad: 4, maxOnPitch: 3 },
  },
  {
    code: 'vie',
    fifaCode: 'VIE',
    name: 'Vietnam',
    zone: 'AFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'vie-liga-1',
    tier2LeagueId: 'vie-liga-2',
    domesticCupName: 'Vietnamese National Cup',
    cupPrizeEur: 150_000,
    foreignRulesTier1: { maxRegistered: 4, maxMatchdaySquad: 4, maxOnPitch: 3 },
    foreignRulesTier2: { maxRegistered: 2, maxMatchdaySquad: 2, maxOnPitch: 1 },
  },
  {
    code: 'sgp',
    fifaCode: 'SGP',
    name: 'Singapura',
    zone: 'AFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'sgp-liga-1',
    tier2LeagueId: 'sgp-liga-2',
    domesticCupName: 'Singapore Cup',
    cupPrizeEur: 120_000,
    foreignRulesTier1: { maxRegistered: 6, maxMatchdaySquad: 6, maxOnPitch: 4 },
    foreignRulesTier2: { maxRegistered: 3, maxMatchdaySquad: 3, maxOnPitch: 2 },
  },
  mkTier1Only('aus', 'AUS', 'Australia', 'AFF', 'Australia Cup', 350_000, 5, 5, 5),
  mkTier1Only('phi', 'PHI', 'Filipina', 'AFF', 'Copa Paulino Alcantara', 80_000, 6, 6, 4),
  mkTier1Only('cam', 'CAM', 'Kamboja', 'AFF', 'Hun Sen Cup', 75_000, 6, 5, 4),
  mkTier1Only('mya', 'MYA', 'Myanmar', 'AFF', 'General Aung San Shield', 65_000, 4, 4, 3),
  mkTier1Only('lao', 'LAO', 'Laos', 'AFF', 'Lao FF Cup', 50_000, 4, 4, 3),
  mkTier1Only('bru', 'BRU', 'Brunei Darussalam', 'AFF', 'Brunei FA Cup', 45_000, 4, 4, 3),
  mkTier1Only('tls', 'TLS', 'Timor Leste', 'AFF', 'Taça 12 de Novembro', 40_000, 4, 4, 3),

  // ==================== EAFF (10) ====================
  {
    code: 'jpn',
    fifaCode: 'JPN',
    name: 'Jepang',
    zone: 'EAFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'jpn-liga-1',
    tier2LeagueId: 'jpn-liga-2',
    domesticCupName: "Emperor's Cup",
    cupPrizeEur: 600_000,
    foreignRulesTier1: { maxRegistered: 10, maxMatchdaySquad: 5, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 8, maxMatchdaySquad: 5, maxOnPitch: 5 },
  },
  {
    code: 'kor',
    fifaCode: 'KOR',
    name: 'Korea Selatan',
    zone: 'EAFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'kor-liga-1',
    tier2LeagueId: 'kor-liga-2',
    domesticCupName: 'Korea Cup',
    cupPrizeEur: 450_000,
    foreignRulesTier1: { maxRegistered: 6, maxMatchdaySquad: 6, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 5, maxMatchdaySquad: 5, maxOnPitch: 4 },
  },
  {
    code: 'chn',
    fifaCode: 'CHN',
    name: 'Tiongkok',
    zone: 'EAFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'chn-liga-1',
    tier2LeagueId: 'chn-liga-2',
    domesticCupName: 'Chinese FA Cup',
    cupPrizeEur: 500_000,
    foreignRulesTier1: { maxRegistered: 6, maxMatchdaySquad: 5, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 3, maxMatchdaySquad: 3, maxOnPitch: 3 },
  },
  {
    code: 'hkg',
    fifaCode: 'HKG',
    name: 'Hong Kong',
    zone: 'EAFF',
    region: 'EAST',
    hasTier2: true,
    tier1LeagueId: 'hkg-liga-1',
    tier2LeagueId: 'hkg-liga-2',
    domesticCupName: 'Hong Kong FA Cup',
    cupPrizeEur: 120_000,
    foreignRulesTier1: { maxRegistered: 8, maxMatchdaySquad: 6, maxOnPitch: 6 },
    foreignRulesTier2: { maxRegistered: 4, maxMatchdaySquad: 4, maxOnPitch: 3 },
  },
  mkTier1Only('tpe', 'TPE', 'Taiwan', 'EAFF', 'Taiwan President FA Cup', 65_000, 6, 5, 4),
  mkTier1Only('mac', 'MAC', 'Makau', 'EAFF', 'Taça de Macau', 45_000, 5, 4, 3),
  mkTier1Only('prk', 'PRK', 'Korea Utara', 'EAFF', 'Hwaebul Cup', 60_000, 0, 0, 0),
  mkTier1Only('mng', 'MNG', 'Mongolia', 'EAFF', 'MFF Cup', 50_000, 5, 4, 3),
  mkTier1Only('gum', 'GUM', 'Guam', 'EAFF', 'Guam FA Cup', 35_000, 4, 4, 3),
  mkTier1Only('nmi', 'NMI', 'Kep. Mariana Utara', 'EAFF', 'NMIFA Cup', 30_000, 4, 4, 3),

  // ==================== WAFF (12) ====================
  {
    code: 'sau',
    fifaCode: 'SAU',
    name: 'Arab Saudi',
    zone: 'WAFF',
    region: 'WEST',
    hasTier2: true,
    tier1LeagueId: 'sau-liga-1',
    tier2LeagueId: 'sau-liga-2',
    domesticCupName: "King's Cup",
    cupPrizeEur: 800_000,
    foreignRulesTier1: { maxRegistered: 10, maxMatchdaySquad: 8, maxOnPitch: 8 },
    foreignRulesTier2: { maxRegistered: 7, maxMatchdaySquad: 6, maxOnPitch: 6 },
  },
  {
    code: 'uae',
    fifaCode: 'UAE',
    name: 'Uni Emirat Arab',
    zone: 'WAFF',
    region: 'WEST',
    hasTier2: true,
    tier1LeagueId: 'uae-liga-1',
    tier2LeagueId: 'uae-liga-2',
    domesticCupName: "UAE President's Cup",
    cupPrizeEur: 500_000,
    foreignRulesTier1: { maxRegistered: 10, maxMatchdaySquad: 7, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 5, maxMatchdaySquad: 4, maxOnPitch: 4 },
  },
  {
    code: 'qat',
    fifaCode: 'QAT',
    name: 'Qatar',
    zone: 'WAFF',
    region: 'WEST',
    hasTier2: true,
    tier1LeagueId: 'qat-liga-1',
    tier2LeagueId: 'qat-liga-2',
    domesticCupName: 'Amir Cup',
    cupPrizeEur: 500_000,
    foreignRulesTier1: { maxRegistered: 7, maxMatchdaySquad: 7, maxOnPitch: 7 },
    foreignRulesTier2: { maxRegistered: 4, maxMatchdaySquad: 4, maxOnPitch: 4 },
  },
  mkTier1Only('irq', 'IRQ', 'Irak', 'WAFF', 'Iraq FA Cup', 220_000, 6, 6, 5),
  mkTier1Only('jor', 'JOR', 'Yordania', 'WAFF', 'Jordan FA Cup', 140_000, 4, 4, 3),
  mkTier1Only('oma', 'OMA', 'Oman', 'WAFF', 'Sultan Qaboos Cup', 140_000, 4, 4, 3),
  mkTier1Only('bhr', 'BHR', 'Bahrain', 'WAFF', "Bahraini King's Cup", 130_000, 5, 5, 4),
  mkTier1Only('kuw', 'KUW', 'Kuwait', 'WAFF', 'Kuwait Emir Cup', 160_000, 5, 5, 4),
  mkTier1Only('syr', 'SYR', 'Suriah', 'WAFF', 'Syrian Cup', 85_000, 3, 3, 2),
  mkTier1Only('lbn', 'LBN', 'Lebanon', 'WAFF', 'Lebanese FA Cup', 85_000, 4, 4, 3),
  mkTier1Only('yem', 'YEM', 'Yaman', 'WAFF', 'Yemeni President Cup', 50_000, 3, 3, 2),
  mkTier1Only('ple', 'PLE', 'Palestina', 'WAFF', 'Palestine Cup', 65_000, 3, 3, 2),

  // ==================== CAFA (6) ====================
  {
    code: 'irn',
    fifaCode: 'IRN',
    name: 'Iran',
    zone: 'CAFA',
    region: 'WEST',
    hasTier2: true,
    tier1LeagueId: 'irn-liga-1',
    tier2LeagueId: 'irn-liga-2',
    domesticCupName: 'Hazfi Cup',
    cupPrizeEur: 350_000,
    foreignRulesTier1: { maxRegistered: 6, maxMatchdaySquad: 5, maxOnPitch: 5 },
    foreignRulesTier2: { maxRegistered: 3, maxMatchdaySquad: 3, maxOnPitch: 3 },
  },
  mkTier1Only('uzb', 'UZB', 'Uzbekistan', 'CAFA', 'Uzbekistan Cup', 260_000, 6, 5, 5),
  mkTier1Only('tjk', 'TJK', 'Tajikistan', 'CAFA', 'Tajikistan Cup', 90_000, 6, 5, 4),
  mkTier1Only('kgz', 'KGZ', 'Kirgistan', 'CAFA', 'Kyrgyzstan Cup', 80_000, 5, 5, 4),
  mkTier1Only('tkm', 'TKM', 'Turkmenistan', 'CAFA', 'Turkmenistan Cup', 85_000, 4, 4, 3),
  mkTier1Only('afg', 'AFG', 'Afghanistan', 'CAFA', 'Afghanistan Cup', 45_000, 3, 3, 2),

  // ==================== SAFF (7) ====================
  {
    code: 'ind',
    fifaCode: 'IND',
    name: 'India',
    zone: 'SAFF',
    region: 'WEST',
    hasTier2: true,
    tier1LeagueId: 'ind-liga-1',
    tier2LeagueId: 'ind-liga-2',
    domesticCupName: 'Super Cup India',
    cupPrizeEur: 200_000,
    foreignRulesTier1: { maxRegistered: 6, maxMatchdaySquad: 6, maxOnPitch: 4 },
    foreignRulesTier2: { maxRegistered: 4, maxMatchdaySquad: 4, maxOnPitch: 3 },
  },
  mkTier1Only('ban', 'BAN', 'Bangladesh', 'SAFF', 'Federation Cup Bangladesh', 85_000, 6, 5, 4),
  mkTier1Only('mdv', 'MDV', 'Maladewa', 'SAFF', 'Maldives FA Cup', 65_000, 4, 4, 3),
  mkTier1Only('nep', 'NEP', 'Nepal', 'SAFF', 'Aaha! Rara Gold Cup', 55_000, 4, 4, 3),
  mkTier1Only('sri', 'SRI', 'Sri Lanka', 'SAFF', 'Sri Lanka FA Cup', 45_000, 4, 4, 3),
  mkTier1Only('bhu', 'BHU', 'Bhutan', 'SAFF', 'Bhutan Premier Cup', 45_000, 4, 4, 3),
  mkTier1Only('pak', 'PAK', 'Pakistan', 'SAFF', 'Pakistan Challenge Cup', 50_000, 3, 3, 2),
];

/**
 * Explicit Youth Rating table (1..100) for all 47 AFC nations so regen/academy generation
 * reflects real-world global football hierarchy alongside UEFA_COUNTRIES:
 * - Top Asia (JPN 78, KOR 76, IRN 71, AUS 70): domestic 66-76, European-level stars 78-84, rare 85+
 * - Mid Asia (UZB 66, SAU 64, IRQ 63, QAT/UAE/CHN/THA 58-62)
 * - ASEAN / Developing (IDN 56, VIE 55, MAS 53, IND 51, etc.): top wonderkids 74-80, ultra-rare 81-84
 */
export const AFC_YOUTH_RATINGS: Record<string, number> = {
  jpn: 78, kor: 76, irn: 71, aus: 70, uzb: 66, sau: 64, irq: 63,
  qat: 60, uae: 60, chn: 60, tha: 59, jor: 58, oma: 56, bhr: 55,
  idn: 56, vie: 55, mas: 53, kuw: 53, syr: 53, ind: 51, prk: 54,
  tjk: 52, kgz: 51, tkm: 50, lbn: 50, ple: 50, hkg: 48, sgp: 48,
  phi: 48, mya: 46, cam: 45, ban: 45, yem: 45, afg: 44, tpe: 44,
  nep: 42, mdv: 42, pak: 42, sri: 40, lao: 40, mng: 40, mac: 38,
  bru: 38, bhu: 36, tls: 36, gum: 35, nmi: 34,
};

/**
 * Relative economic index for AFC leagues (Premier League = 1.00).
 */
export const AFC_ECONOMY_INDEX: Record<string, number> = {
  sau: 0.35, jpn: 0.22, uae: 0.20, qat: 0.20, kor: 0.16, chn: 0.15,
  aus: 0.13, irn: 0.12, tha: 0.10, uzb: 0.09, ind: 0.09, mas: 0.08,
  idn: 0.08, vie: 0.07, irq: 0.07, kuw: 0.07, hkg: 0.06, sgp: 0.06,
};

export { UEFA_COUNTRIES, isEuNationality };

export const ALL_COUNTRIES: CountryConfig[] = [...AFC_COUNTRIES, ...UEFA_COUNTRIES];

export function getCountryConfederation(country: CountryConfig): Confederation {
  return country.confederation ?? 'AFC';
}

export function getCountryByCode(code: string): CountryConfig | undefined {
  return ALL_COUNTRIES.find((c) => c.code === code);
}

export function getCountryByLeagueId(leagueId: string): CountryConfig {
  const prefix = leagueId.split('-')[0];
  return ALL_COUNTRIES.find((c) => c.code === prefix) ?? AFC_COUNTRIES[0];
}

/**
 * Returns the full N-tier configuration for any country (AFC or UEFA).
 * Backward-compatible: auto-derives Tier 1 (+ Tier 2 if hasTier2) for AFC countries.
 */
export function getCountryTiers(country: CountryConfig): LeagueTierConfig[] {
  if (country.tiers && country.tiers.length > 0) {
    return country.tiers;
  }
  const derived: LeagueTierConfig[] = [
    {
      tier: 1,
      leagueId: country.tier1LeagueId,
      name: `${country.name} Tier 1`,
      clubCount: 18,
      promotionSpots: 0,
      relegationSpots: country.hasTier2 ? 3 : 0,
      playoffFormat: 'NONE',
    },
  ];
  if (country.hasTier2) {
    derived.push({
      tier: 2,
      leagueId: country.tier2LeagueId,
      name: `${country.name} Tier 2`,
      clubCount: 20,
      promotionSpots: 3,
      relegationSpots: 3,
      playoffFormat: country.code === 'idn' ? 'IDN_LIGA2' : 'NONE',
    });
  }
  return derived;
}

/** Returns all league IDs belonging to a country across all tiers (1..6+). */
export function getCountryLeagueIds(country: CountryConfig): string[] {
  return getCountryTiers(country).map((t) => t.leagueId);
}

/** Parses the numeric tier (1..6) from a leagueId (e.g. 'eng-liga-6-north' -> 6, 'idn-liga-1' -> 1). */
export function getLeagueTierNumber(leagueId: string): number {
  const country = getCountryByLeagueId(leagueId);
  const match = country.tiers?.find((t) => t.leagueId === leagueId);
  if (match) return match.tier;
  const m = leagueId.match(/-liga-(\d+)/);
  if (m) return Math.max(1, parseInt(m[1], 10));
  return 1;
}

/** Returns the national youth rating (1..100) for any country code or FIFA code. */
export function getCountryYouthRating(codeOrFifa: string): number {
  const norm = codeOrFifa.toLowerCase();
  const c =
    ALL_COUNTRIES.find((x) => x.code === norm || x.fifaCode.toLowerCase() === norm);
  if (c?.youthRating !== undefined) return c.youthRating;
  if (c && AFC_YOUTH_RATINGS[c.code] !== undefined) return AFC_YOUTH_RATINGS[c.code];
  if (AFC_YOUTH_RATINGS[norm] !== undefined) return AFC_YOUTH_RATINGS[norm];
  // Strong non-AFC/UEFA football nations (e.g. BRA, ARG, URU, COL, MAR, NGA, SEN, USA, MEX)
  const extraWorld: Record<string, number> = {
    bra: 96, arg: 95, uru: 86, col: 84, ecu: 78, chi: 76, par: 74, per: 70, ven: 68,
    mar: 82, sen: 81, nga: 80, civ: 80, gha: 78, egy: 76, cmr: 76, alg: 76, tun: 72,
    usa: 78, mex: 78, can: 73,
  };
  return extraWorld[norm] ?? 52;
}

/** Returns the economic scale index (Premier League = 1.00) for a country. */
export function getCountryEconomyIndex(code: string): number {
  const c = getCountryByCode(code);
  if (c?.economyIndex !== undefined) return c.economyIndex;
  return AFC_ECONOMY_INDEX[code] ?? 0.05;
}

export function getCountryRegistrationRule(country: CountryConfig): SquadRegistrationRuleType {
  if (country.registrationRule) return country.registrationRule;
  return getCountryConfederation(country) === 'UEFA' ? 'OPEN_EUROPE' : 'AFC_FOREIGN_QUOTA';
}

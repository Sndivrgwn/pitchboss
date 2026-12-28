import type { ForeignQuotaRules } from '@/lib/engine/managementEngine';

export type AfcZone = 'AFF' | 'EAFF' | 'WAFF' | 'CAFA' | 'SAFF';
export type AfcRegion = 'EAST' | 'WEST';

export interface CountryConfig {
  code: string; // e.g. 'idn', 'tha', 'jpn', 'aus'
  fifaCode: string; // e.g. 'IDN', 'THA', 'JPN', 'AUS'
  name: string;
  zone: AfcZone;
  region: AfcRegion;
  hasTier2: boolean;
  tier1LeagueId: string;
  tier2LeagueId: string;
  domesticCupName: string;
  cupPrizeEur: number;
  foreignRulesTier1: ForeignQuotaRules;
  foreignRulesTier2: ForeignQuotaRules;
}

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

export function getCountryByCode(code: string): CountryConfig | undefined {
  return AFC_COUNTRIES.find((c) => c.code === code);
}

export function getCountryByLeagueId(leagueId: string): CountryConfig {
  const prefix = leagueId.split('-')[0];
  return AFC_COUNTRIES.find((c) => c.code === prefix) ?? AFC_COUNTRIES[0];
}

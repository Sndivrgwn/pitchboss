import type { LanguageCode } from '@/lib/types/game';

/**
 * Maps 3-letter FIFA/ISO nationality codes (from Wikipedia / PitchBoss DB)
 * to ISO-2 codes (for crisp real flag rendering on Windows/macOS/mobile)
 * and Indonesian country names.
 */
const COUNTRY_MAP: Record<string, { iso2: string; name: string }> = {
  IDN: { iso2: 'id', name: 'Indonesia' },
  BRA: { iso2: 'br', name: 'Brasil' },
  ARG: { iso2: 'ar', name: 'Argentina' },
  NED: { iso2: 'nl', name: 'Belanda' },
  ESP: { iso2: 'es', name: 'Spanyol' },
  POR: { iso2: 'pt', name: 'Portugal' },
  FRA: { iso2: 'fr', name: 'Prancis' },
  GER: { iso2: 'de', name: 'Jerman' },
  ENG: { iso2: 'gb-eng', name: 'Inggris' },
  SCO: { iso2: 'gb-sct', name: 'Skotlandia' },
  WAL: { iso2: 'gb-wls', name: 'Wales' },
  IRL: { iso2: 'ie', name: 'Irlandia' },
  ITA: { iso2: 'it', name: 'Italia' },
  BEL: { iso2: 'be', name: 'Belgia' },
  LUX: { iso2: 'lu', name: 'Luksemburg' },
  SUI: { iso2: 'ch', name: 'Swiss' },
  AUT: { iso2: 'at', name: 'Austria' },
  CRO: { iso2: 'hr', name: 'Kroasia' },
  SRB: { iso2: 'rs', name: 'Serbia' },
  SVN: { iso2: 'si', name: 'Slovenia' },
  BIH: { iso2: 'ba', name: 'Bosnia & Herzegovina' },
  MNE: { iso2: 'me', name: 'Montenegro' },
  MKD: { iso2: 'mk', name: 'Makedonia Utara' },
  ALB: { iso2: 'al', name: 'Albania' },
  KOS: { iso2: 'xk', name: 'Kosovo' },
  POL: { iso2: 'pl', name: 'Polandia' },
  SWE: { iso2: 'se', name: 'Swedia' },
  DEN: { iso2: 'dk', name: 'Denmark' },
  NOR: { iso2: 'no', name: 'Norwegia' },
  FIN: { iso2: 'fi', name: 'Finlandia' },
  ISL: { iso2: 'is', name: 'Islandia' },
  CZE: { iso2: 'cz', name: 'Ceko' },
  SVK: { iso2: 'sk', name: 'Slowakia' },
  HUN: { iso2: 'hu', name: 'Hungaria' },
  ROU: { iso2: 'ro', name: 'Rumania' },
  BUL: { iso2: 'bg', name: 'Bulgaria' },
  GRE: { iso2: 'gr', name: 'Yunani' },
  TUR: { iso2: 'tr', name: 'Turki' },
  UKR: { iso2: 'ua', name: 'Ukraina' },
  RUS: { iso2: 'ru', name: 'Rusia' },
  GEO: { iso2: 'ge', name: 'Georgia' },
  ARM: { iso2: 'am', name: 'Armenia' },
  EST: { iso2: 'ee', name: 'Estonia' },
  LVA: { iso2: 'lv', name: 'Latvia' },
  LTU: { iso2: 'lt', name: 'Lituania' },
  CYP: { iso2: 'cy', name: 'Siprus' },
  AZE: { iso2: 'az', name: 'Azerbaijan' },
  BLR: { iso2: 'by', name: 'Belarus' },
  FRO: { iso2: 'fo', name: 'Kepulauan Faroe' },
  AND: { iso2: 'ad', name: 'Andorra' },
  GIB: { iso2: 'gi', name: 'Gibraltar' },
  SMR: { iso2: 'sm', name: 'San Marino' },
  LIE: { iso2: 'li', name: 'Liechtenstein' },
  // Additional FIFA member nations (CONCACAF, CAF, OFC)
  LBY: { iso2: 'ly', name: 'Libya' },
  MWI: { iso2: 'mw', name: 'Malawi' },
  GUA: { iso2: 'gt', name: 'Guatemala' },
  NCA: { iso2: 'ni', name: 'Nikaragua' },
  CUB: { iso2: 'cu', name: 'Kuba' },
  PUR: { iso2: 'pr', name: 'Puerto Riko' },
  GUY: { iso2: 'gy', name: 'Guyana' },
  BAR: { iso2: 'bb', name: 'Barbados' },
  BER: { iso2: 'bm', name: 'Bermuda' },
  FIJ: { iso2: 'fj', name: 'Fiji' },
  TAH: { iso2: 'pf', name: 'Tahiti' },
  PNG: { iso2: 'pg', name: 'Papua Nugini' },
  JPN: { iso2: 'jp', name: 'Jepang' },
  KOR: { iso2: 'kr', name: 'Korea Selatan' },
  PRK: { iso2: 'kp', name: 'Korea Utara' },
  CHN: { iso2: 'cn', name: 'Tiongkok' },
  AUS: { iso2: 'au', name: 'Australia' },
  NZL: { iso2: 'nz', name: 'Selandia Baru' },
  MAS: { iso2: 'my', name: 'Malaysia' },
  SGP: { iso2: 'sg', name: 'Singapura' },
  THA: { iso2: 'th', name: 'Thailand' },
  PHI: { iso2: 'ph', name: 'Filipina' },
  VIE: { iso2: 'vn', name: 'Vietnam' },
  MYA: { iso2: 'mm', name: 'Myanmar' },
  CAM: { iso2: 'kh', name: 'Kamboja' },
  LAO: { iso2: 'la', name: 'Laos' },
  BRU: { iso2: 'bn', name: 'Brunei' },
  TLS: { iso2: 'tl', name: 'Timor Leste' },
  UZB: { iso2: 'uz', name: 'Uzbekistan' },
  TJK: { iso2: 'tj', name: 'Tajikistan' },
  KGZ: { iso2: 'kg', name: 'Kirgizstan' },
  TKM: { iso2: 'tm', name: 'Turkmenistan' },
  KAZ: { iso2: 'kz', name: 'Kazakhstan' },
  IRN: { iso2: 'ir', name: 'Iran' },
  SAU: { iso2: 'sa', name: 'Arab Saudi' },
  UAE: { iso2: 'ae', name: 'Uni Emirat Arab' },
  QAT: { iso2: 'qa', name: 'Qatar' },
  KWT: { iso2: 'kw', name: 'Kuwait' },
  BHR: { iso2: 'bh', name: 'Bahrain' },
  OMA: { iso2: 'om', name: 'Oman' },
  IRQ: { iso2: 'iq', name: 'Irak' },
  SYR: { iso2: 'sy', name: 'Suriah' },
  JOR: { iso2: 'jo', name: 'Yordania' },
  PLE: { iso2: 'ps', name: 'Palestina' },
  LBN: { iso2: 'lb', name: 'Lebanon' },
  AFG: { iso2: 'af', name: 'Afghanistan' },
  IND: { iso2: 'in', name: 'India' },
  HKG: { iso2: 'hk', name: 'Hong Kong' },
  TPE: { iso2: 'tw', name: 'Taiwan' },
  MAC: { iso2: 'mo', name: 'Makau' },
  MNG: { iso2: 'mn', name: 'Mongolia' },
  GUM: { iso2: 'gu', name: 'Guam' },
  NMI: { iso2: 'mp', name: 'Kep. Mariana Utara' },
  KUW: { iso2: 'kw', name: 'Kuwait' },
  YEM: { iso2: 'ye', name: 'Yaman' },
  BAN: { iso2: 'bd', name: 'Bangladesh' },
  MDV: { iso2: 'mv', name: 'Maladewa' },
  NEP: { iso2: 'np', name: 'Nepal' },
  SRI: { iso2: 'lk', name: 'Sri Lanka' },
  BHU: { iso2: 'bt', name: 'Bhutan' },
  PAK: { iso2: 'pk', name: 'Pakistan' },
  COL: { iso2: 'co', name: 'Kolombia' },
  URU: { iso2: 'uy', name: 'Uruguay' },
  CHI: { iso2: 'cl', name: 'Chili' },
  PER: { iso2: 'pe', name: 'Peru' },
  ECU: { iso2: 'ec', name: 'Ekuador' },
  PAR: { iso2: 'py', name: 'Paraguay' },
  VEN: { iso2: 've', name: 'Venezuela' },
  BOL: { iso2: 'bo', name: 'Bolivia' },
  MEX: { iso2: 'mx', name: 'Meksiko' },
  USA: { iso2: 'us', name: 'Amerika Serikat' },
  CAN: { iso2: 'ca', name: 'Kanada' },
  CRC: { iso2: 'cr', name: 'Kosta Rika' },
  PAN: { iso2: 'pa', name: 'Panama' },
  JAM: { iso2: 'jm', name: 'Jamaika' },
  HAI: { iso2: 'ht', name: 'Haiti' },
  HON: { iso2: 'hn', name: 'Honduras' },
  SLV: { iso2: 'sv', name: 'El Salvador' },
  SUR: { iso2: 'sr', name: 'Suriname' },
  CUW: { iso2: 'cw', name: 'Curaçao' },
  BOT: { iso2: 'bw', name: 'Botswana' },
  SEN: { iso2: 'sn', name: 'Senegal' },
  GHA: { iso2: 'gh', name: 'Ghana' },
  CIV: { iso2: 'ci', name: 'Pantai Gading' },
  NGA: { iso2: 'ng', name: 'Nigeria' },
  CMR: { iso2: 'cm', name: 'Kamerun' },
  MAR: { iso2: 'ma', name: 'Maroko' },
  EGY: { iso2: 'eg', name: 'Mesir' },
  TUN: { iso2: 'tn', name: 'Tunisia' },
  ALG: { iso2: 'dz', name: 'Aljazair' },
  MLI: { iso2: 'ml', name: 'Mali' },
  GUI: { iso2: 'gn', name: 'Guinea' },
  BDI: { iso2: 'bi', name: 'Burundi' },
  RSA: { iso2: 'za', name: 'Afrika Selatan' },
  CPV: { iso2: 'cv', name: 'Tanjung Verde' },
  GNB: { iso2: 'gw', name: 'Guinea-Bissau' },
  ANG: { iso2: 'ao', name: 'Angola' },
  COD: { iso2: 'cd', name: 'RD Kongo' },
  CGO: { iso2: 'cg', name: 'Kongo' },
  GAB: { iso2: 'ga', name: 'Gabon' },
  TOG: { iso2: 'tg', name: 'Togo' },
  BEN: { iso2: 'bj', name: 'Benin' },
  BFA: { iso2: 'bf', name: 'Burkina Faso' },
  ZAM: { iso2: 'zm', name: 'Zambia' },
  ZIM: { iso2: 'zw', name: 'Zimbabwe' },
  KEN: { iso2: 'ke', name: 'Kenya' },
  TAN: { iso2: 'tz', name: 'Tanzania' },
  UGA: { iso2: 'ug', name: 'Uganda' },
  LBR: { iso2: 'lr', name: 'Liberia' },
  SLE: { iso2: 'sl', name: 'Sierra Leone' },
  GAM: { iso2: 'gm', name: 'Gambia' },
  EQG: { iso2: 'gq', name: 'Guinea Khatulistiwa' },
  MAD: { iso2: 'mg', name: 'Madagaskar' },
  MOZ: { iso2: 'mz', name: 'Mozambik' },
  NAM: { iso2: 'na', name: 'Namibia' },
  // Additional FIFA / IOC / Wikipedia codes & aliases
  KSA: { iso2: 'sa', name: 'Arab Saudi' },
  SIN: { iso2: 'sg', name: 'Singapura' },
  INA: { iso2: 'id', name: 'Indonesia' },
  IRA: { iso2: 'ir', name: 'Iran' },
  IRI: { iso2: 'ir', name: 'Iran' },
  NGR: { iso2: 'ng', name: 'Nigeria' },
  BAH: { iso2: 'bh', name: 'Bahrain' },
  SER: { iso2: 'rs', name: 'Serbia' },
  MAL: { iso2: 'my', name: 'Malaysia' },
  MLT: { iso2: 'mt', name: 'Malta' },
  ISR: { iso2: 'il', name: 'Israel' },
  SUD: { iso2: 'sd', name: 'Sudan' },
  SPA: { iso2: 'es', name: 'Spanyol' },
  NIG: { iso2: 'ne', name: 'Niger' },
  MOR: { iso2: 'ma', name: 'Maroko' },
  JAP: { iso2: 'jp', name: 'Jepang' },
  DRC: { iso2: 'cd', name: 'RD Kongo' },
  SLO: { iso2: 'si', name: 'Slovenia' },
  SOM: { iso2: 'so', name: 'Somalia' },
  NET: { iso2: 'nl', name: 'Belanda' },
  EQU: { iso2: 'gq', name: 'Guinea Khatulistiwa' },
  COM: { iso2: 'km', name: 'Komoro' },
  TRI: { iso2: 'tt', name: 'Trinidad & Tobago' },
  THE: { iso2: 'gm', name: 'Gambia' },
  TGO: { iso2: 'tg', name: 'Togo' },
  SOU: { iso2: 'za', name: 'Afrika Selatan' },
  RWA: { iso2: 'rw', name: 'Rwanda' },
  ROM: { iso2: 'ro', name: 'Rumania' },
  ROK: { iso2: 'kr', name: 'Korea Selatan' },
  PAL: { iso2: 'ps', name: 'Palestina' },
  NIR: { iso2: 'gb-nir', name: 'Irlandia Utara' },
  NCL: { iso2: 'nc', name: 'Kaledonia Baru' },
  MTQ: { iso2: 'mq', name: 'Martinik' },
  MTN: { iso2: 'mr', name: 'Mauritania' },
  MDA: { iso2: 'md', name: 'Moldova' },
  LIT: { iso2: 'lt', name: 'Lituania' },
  LIB: { iso2: 'lb', name: 'Lebanon' },
  KVX: { iso2: 'xk', name: 'Kosovo' },
  GLP: { iso2: 'gp', name: 'Guadeloupe' },
  GDL: { iso2: 'gp', name: 'Guadeloupe' },
  GIN: { iso2: 'gn', name: 'Guinea' },
  ETH: { iso2: 'et', name: 'Etiopia' },
  ERI: { iso2: 'er', name: 'Eritrea' },
  DOM: { iso2: 'do', name: 'Rep. Dominika' },
  CHA: { iso2: 'td', name: 'Chad' },
};

const NATIONALITY_ALIAS_TO_CANONICAL: Record<string, string> = {
  KSA: 'SAU',
  SIN: 'SGP',
  INA: 'IDN',
  IRA: 'IRN',
  IRI: 'IRN',
  BAH: 'BHR',
  MAL: 'MAS',
  JAP: 'JPN',
  ROK: 'KOR',
  PAL: 'PLE',
  LIB: 'LBN',
  KWT: 'KUW',
  SER: 'SRB',
  NGR: 'NGA',
  SPA: 'ESP',
  NET: 'NED',
  MOR: 'MAR',
  DRC: 'COD',
  SLO: 'SVN',
  EQU: 'EQG',
  THE: 'GAM',
  TGO: 'TOG',
  SOU: 'RSA',
  ROM: 'ROU',
  LIT: 'LTU',
  KVX: 'KOS',
  GIN: 'GUI',
  GDL: 'GLP',
  NLD: 'NED',
  DEU: 'GER',
  PRT: 'POR',
  CHE: 'SUI',
  HRV: 'CRO',
};

/**
 * Normalizes alternate FIFA/IOC/Wikipedia 3-letter codes (e.g. KSA -> SAU, SIN -> SGP, SER -> SRB)
 * to a single canonical code for local/foreign quota checks and country filters.
 */
export function normalizeNationalityCode(code: string): string {
  const up = code.trim().toUpperCase();
  return NATIONALITY_ALIAS_TO_CANONICAL[up] ?? up;
}

export function getCountryIso2(code: string): string | null {
  const up = code.trim().toUpperCase();
  return COUNTRY_MAP[up]?.iso2 ?? COUNTRY_MAP[normalizeNationalityCode(up)]?.iso2 ?? null;
}

/**
 * Football-standard English names for FIFA entities without a standard ISO-3166 alpha-2 code
 * or where Intl.DisplayNames returns a verbose official name.
 */
const ENGLISH_NAME_OVERRIDES: Record<string, string> = {
  ENG: 'England',
  SCO: 'Scotland',
  WAL: 'Wales',
  NIR: 'Northern Ireland',
  KOS: 'Kosovo',
  TPE: 'Chinese Taipei',
  TAH: 'Tahiti',
  NMI: 'Northern Mariana Islands',
  KOR: 'South Korea',
  PRK: 'North Korea',
  TUR: 'Turkey',
  CZE: 'Czechia',
  CIV: 'Ivory Coast',
  PLE: 'Palestine',
  BIH: 'Bosnia & Herzegovina',
  TRI: 'Trinidad & Tobago',
  COD: 'DR Congo',
  CGO: 'Congo',
  MAC: 'Macau',
  HKG: 'Hong Kong',
  TLS: 'Timor-Leste',
  UAE: 'United Arab Emirates',
  USA: 'United States',
  CUW: 'Curaçao',
  MKD: 'North Macedonia',
  CPV: 'Cape Verde',
  DOM: 'Dominican Republic',
  BRU: 'Brunei',
  FRO: 'Faroe Islands',
  PNG: 'Papua New Guinea',
  IRL: 'Ireland',
  NED: 'Netherlands',
  RSA: 'South Africa',
  NZL: 'New Zealand',
  SAU: 'Saudi Arabia',
  MYA: 'Myanmar',
};

let enRegionDisplayNames: Intl.DisplayNames | null | undefined;
const enNameCache = new Map<string, string>();

function getEnglishDisplayName(canonicalCode: string, fallback: string): string {
  const cached = enNameCache.get(canonicalCode);
  if (cached) return cached;

  const override = ENGLISH_NAME_OVERRIDES[canonicalCode];
  if (override) {
    enNameCache.set(canonicalCode, override);
    return override;
  }

  const iso2 = COUNTRY_MAP[canonicalCode]?.iso2;
  if (iso2 && iso2.length === 2) {
    try {
      if (enRegionDisplayNames === undefined) {
        enRegionDisplayNames =
          typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
            ? new Intl.DisplayNames(['en'], { type: 'region' })
            : null;
      }
      const resolved = enRegionDisplayNames?.of(iso2.toUpperCase());
      if (resolved && resolved.toUpperCase() !== iso2.toUpperCase()) {
        enNameCache.set(canonicalCode, resolved);
        return resolved;
      }
    } catch {
      // Fallback below
    }
  }

  enNameCache.set(canonicalCode, fallback);
  return fallback;
}

export function getCountryName(code: string, language: LanguageCode = 'id'): string {
  const up = code.trim().toUpperCase();
  const canonical = normalizeNationalityCode(up);
  const idName = COUNTRY_MAP[up]?.name ?? COUNTRY_MAP[canonical]?.name ?? up;
  if (language === 'en') {
    return getEnglishDisplayName(canonical, idName);
  }
  return idName;
}

/**
 * Returns lowercased search terms covering English name, Indonesian name, and FIFA codes
 * so users can search in either language regardless of the active UI locale.
 */
export function getCountrySearchText(code: string, extraName?: string): string {
  const up = code.trim().toUpperCase();
  const canonical = normalizeNationalityCode(up);
  const idName = getCountryName(canonical, 'id');
  const enName = getCountryName(canonical, 'en');
  return `${enName} ${idName} ${canonical} ${up} ${extraName ?? ''}`.toLowerCase();
}

export interface WorldCountryOption {
  code: string;
  name: string;
}

const cachedWorldCountriesByLang: Partial<Record<LanguageCode, WorldCountryOption[]>> = {};

export function getAllWorldCountries(language: LanguageCode = 'id'): WorldCountryOption[] {
  const cached = cachedWorldCountriesByLang[language];
  if (cached) return cached;
  const seen = new Set<string>();
  const list: WorldCountryOption[] = [];
  for (const [code] of Object.entries(COUNTRY_MAP)) {
    const canonical = normalizeNationalityCode(code);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    list.push({ code: canonical, name: getCountryName(canonical, language) });
  }
  list.sort((a, b) => a.name.localeCompare(b.name, language === 'en' ? 'en' : 'id'));
  cachedWorldCountriesByLang[language] = list;
  return list;
}

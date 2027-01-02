import type { UefaCoefficientRow } from '@/lib/competition/uefaCoefficientEngine';

export interface AfcLeagueSlots {
  acle: number;
  acl2: number;
  acgl: number;
}
import {
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryTiers,
  type CountryConfig,
  type LeagueTierConfig,
} from '@/lib/constants/countries';
import { getNonLeagueId } from '@/lib/db/customDbPatch';
import type { Club, LanguageCode, League, PlayoffFormat } from '@/lib/types/game';
import { getCountryName } from '@/lib/utils/flags';

export type ZoneTone = 'emerald' | 'sky' | 'amber' | 'violet' | 'red';

export interface StandingsZoneItem {
  id: string;
  label: string;
  shortLabel: string;
  /** 1-indexed inclusive start rank */
  startRank: number;
  /** 1-indexed inclusive end rank */
  endRank: number;
  count: number;
  tone: ZoneTone;
  borderClass: string;
  dotClass: string;
  badgeClass: string;
}

export interface LeagueZoneSpec {
  zones: StandingsZoneItem[];
  directPromotion: number;
  promotionPlayoff: number;
  relegationPlayoff: number;
  directRelegation: number;
  relegationNote?: string;
  playoffFormat?: PlayoffFormat;
}

const TONE_STYLES: Record<
  ZoneTone,
  { borderClass: string; dotClass: string; badgeClass: string }
> = {
  emerald: {
    borderClass: 'border-l-4 border-l-emerald-600',
    dotClass: 'bg-emerald-600',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  sky: {
    borderClass: 'border-l-4 border-l-sky-500',
    dotClass: 'bg-sky-500',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  amber: {
    borderClass: 'border-l-4 border-l-amber-500',
    dotClass: 'bg-amber-500',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  violet: {
    borderClass: 'border-l-4 border-l-violet-500',
    dotClass: 'bg-violet-500',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  },
  red: {
    borderClass: 'border-l-4 border-l-red-600',
    dotClass: 'bg-red-600',
    badgeClass:
      'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
  },
};

function makeZone(
  id: string,
  label: string,
  shortLabel: string,
  startRank: number,
  endRank: number,
  tone: ZoneTone
): StandingsZoneItem {
  const styles = TONE_STYLES[tone];
  return {
    id,
    label,
    shortLabel,
    startRank,
    endRank,
    count: Math.max(0, endRank - startRank + 1),
    tone,
    ...styles,
  };
}

export function formatRankRange(startRank: number, endRank: number): string {
  return startRank === endRank ? `#${startRank}` : `#${startRank}–${endRank}`;
}

export function getTierConfigForLeague(league: League): LeagueTierConfig | undefined {
  const country = getCountryByLeagueId(league.id);
  const tiers = getCountryTiers(country);
  return tiers.find((t) => t.leagueId === league.id);
}

/**
 * Computes effective relegation spots for a league:
 * - If a lower playable tier exists in the same country (e.g. ENG Tier 1..5), always applies.
 * - If it is the lowest playable tier, applies if a non-league pool exists OR if tier config specifies relegationSpots
 *   (marked as virtual/non-league relegation so standings remain informative).
 */
export function computeEffectiveRelegationInfo(
  league: League,
  leagues: League[],
  clubs: Club[],
  tierCfg?: LeagueTierConfig
): { directRelegation: number; relegationPlayoff: number; note?: string } {
  const country = getCountryByLeagueId(league.id);
  const rawDirect = league.relegationSpots ?? tierCfg?.relegationSpots ?? 0;
  const rawPlayoff = tierCfg?.relegationPlayoffSpots ?? 0;

  if (rawDirect <= 0 && rawPlayoff <= 0) {
    return { directRelegation: 0, relegationPlayoff: 0 };
  }

  if (league.format === 'REGIONAL_GROUPS_PLAYOFF') {
    return { directRelegation: 1, relegationPlayoff: 1 };
  }

  const hasLowerTier = leagues.some(
    (l) => l.id.startsWith(`${country.code}-`) && l.tier > league.tier
  );
  if (hasLowerTier) {
    return { directRelegation: rawDirect, relegationPlayoff: rawPlayoff };
  }

  const nlId = getNonLeagueId(country.code);
  const nonLeagueCount = clubs.filter((c) => c.leagueId === nlId).length;
  if (nonLeagueCount > 0) {
    return {
      directRelegation: Math.min(rawDirect, nonLeagueCount),
      relegationPlayoff: rawPlayoff,
    };
  }

  // Lowest tier without non-league pool: still display official relegation zone if configured in UEFA/multi-tier pyramids
  if (getCountryConfederation(country) === 'UEFA' && rawDirect > 0) {
    return {
      directRelegation: rawDirect,
      relegationPlayoff: rawPlayoff,
      note: 'Degradasi ke divisi amatir/regional',
    };
  }

  return { directRelegation: 0, relegationPlayoff: 0 };
}

/**
 * Pure engine function that computes every standings zone (continental qualification,
 * direct promotion, promotion playoff, relegation playoff, direct relegation)
 * for any AFC or UEFA league at any tier.
 */
export function getLeagueZoneSpec(params: {
  league: League;
  totalRows: number;
  leagues: League[];
  clubs: Club[];
  isLiga2Group?: boolean;
  afcSlots?: AfcLeagueSlots;
  uefaCoeffRankings?: UefaCoefficientRow[];
}): LeagueZoneSpec {
  const {
    league,
    totalRows,
    leagues,
    clubs,
    isLiga2Group = false,
    afcSlots,
    uefaCoeffRankings,
  } = params;

  const zones: StandingsZoneItem[] = [];
  if (totalRows <= 0) {
    return {
      zones,
      directPromotion: 0,
      promotionPlayoff: 0,
      relegationPlayoff: 0,
      directRelegation: 0,
    };
  }

  // Indonesian Liga 2 Regional Groups + Playoff
  if (isLiga2Group || league.format === 'REGIONAL_GROUPS_PLAYOFF') {
    zones.push(makeZone('promo-direct', 'Juara Grup & Promosi', 'Promosi', 1, 1, 'emerald'));
    if (totalRows >= 2) {
      zones.push(makeZone('promo-playoff', 'Playoff Promosi', 'Playoff', 2, 2, 'sky'));
    }
    if (totalRows >= 4) {
      zones.push(
        makeZone(
          'releg-playoff',
          'Playoff Degradasi',
          'Playoff Deg.',
          totalRows - 1,
          totalRows - 1,
          'amber'
        )
      );
      zones.push(
        makeZone('releg-direct', 'Zona Degradasi', 'Degradasi', totalRows, totalRows, 'red')
      );
    }
    return {
      zones,
      directPromotion: 1,
      promotionPlayoff: 1,
      relegationPlayoff: totalRows >= 4 ? 1 : 0,
      directRelegation: totalRows >= 4 ? 1 : 0,
    };
  }

  const country = getCountryByLeagueId(league.id);
  const conf = getCountryConfederation(country);
  const tierCfg = getTierConfigForLeague(league);
  const relegInfo = computeEffectiveRelegationInfo(league, leagues, clubs, tierCfg);

  let directPromotion = 0;
  let promotionPlayoff = 0;

  // Top zone: Tier > 1 (Promotion + Promotion Playoff) OR Tier 1 (Continental Qualification / Champion)
  if (league.tier > 1) {
    directPromotion = Math.max(0, league.promotionSpots ?? tierCfg?.promotionSpots ?? 0);
    promotionPlayoff = Math.max(0, tierCfg?.promotionPlayoffSpots ?? 0);

    let cursor = 1;
    if (directPromotion > 0 && cursor <= totalRows) {
      const end = Math.min(totalRows, cursor + directPromotion - 1);
      zones.push(
        makeZone('promo-direct', 'Promosi Langsung', 'Promosi', cursor, end, 'emerald')
      );
      cursor = end + 1;
    }
    if (promotionPlayoff > 0 && cursor <= totalRows) {
      const end = Math.min(totalRows, cursor + promotionPlayoff - 1);
      zones.push(
        makeZone('promo-playoff', 'Playoff Promosi', 'Playoff', cursor, end, 'sky')
      );
    }
  } else if (conf === 'UEFA') {
    const uefaRow = uefaCoeffRankings?.find((r) => r.countryCode === country.code);
    const slots = uefaRow?.slots;
    if (slots) {
      let cursor = 1;
      const uclTotal = slots.uclDirect + slots.uclQualifying;
      const uelTotal = slots.uelDirect + slots.uelQualifying;
      const ueclTotal = slots.ueclQualifying;

      if (uclTotal > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + uclTotal - 1);
        const uclLabel = slots.hasEpsBonus
          ? 'UEFA Champions League (+1 EPS)'
          : slots.uclQualifying > 0 && slots.uclDirect === 0
          ? 'Kualifikasi UEFA Champions League'
          : 'UEFA Champions League (UCL)';
        zones.push(makeZone('ucl', uclLabel, 'UCL', cursor, end, 'emerald'));
        cursor = end + 1;
      }
      if (uelTotal > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + uelTotal - 1);
        zones.push(makeZone('uel', 'UEFA Europa League (UEL)', 'UEL', cursor, end, 'sky'));
        cursor = end + 1;
      }
      if (ueclTotal > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + ueclTotal - 1);
        zones.push(
          makeZone('uecl', 'UEFA Conference League (UECL)', 'UECL', cursor, end, 'violet')
        );
      }
    } else {
      zones.push(makeZone('champ', 'Juara Liga', 'Juara', 1, 1, 'emerald'));
    }
  } else {
    // AFC Tier 1
    if (afcSlots && afcSlots.acle + afcSlots.acl2 + afcSlots.acgl > 0) {
      let cursor = 1;
      if (afcSlots.acle > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + afcSlots.acle - 1);
        zones.push(
          makeZone('acle', 'AFC Champions League Elite (ACLE)', 'ACLE', cursor, end, 'emerald')
        );
        cursor = end + 1;
      }
      if (afcSlots.acl2 > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + afcSlots.acl2 - 1);
        zones.push(
          makeZone('acl2', 'AFC Champions League Two (ACL2)', 'ACL2', cursor, end, 'sky')
        );
        cursor = end + 1;
      }
      if (afcSlots.acgl > 0 && cursor <= totalRows) {
        const end = Math.min(totalRows, cursor + afcSlots.acgl - 1);
        zones.push(
          makeZone('acgl', 'AFC Challenge League (ACGL)', 'ACGL', cursor, end, 'amber')
        );
      }
    } else {
      zones.push(makeZone('champ', 'Juara Liga', 'Juara', 1, 1, 'emerald'));
    }
  }

  // Bottom zone: Relegation Playoff & Direct Relegation
  const directReleg = Math.min(relegInfo.directRelegation, totalRows);
  const playoffReleg = Math.min(
    relegInfo.relegationPlayoff,
    Math.max(0, totalRows - directReleg)
  );

  if (playoffReleg > 0) {
    const start = totalRows - directReleg - playoffReleg + 1;
    const end = totalRows - directReleg;
    if (start >= 1 && start <= end) {
      zones.push(
        makeZone('releg-playoff', 'Playoff Degradasi', 'Playoff Deg.', start, end, 'amber')
      );
    }
  }
  if (directReleg > 0) {
    const start = totalRows - directReleg + 1;
    const end = totalRows;
    if (start >= 1 && start <= end) {
      zones.push(makeZone('releg-direct', 'Zona Degradasi', 'Degradasi', start, end, 'red'));
    }
  }

  return {
    zones,
    directPromotion,
    promotionPlayoff,
    relegationPlayoff: playoffReleg,
    directRelegation: directReleg,
    relegationNote: relegInfo.note,
    playoffFormat: tierCfg?.playoffFormat,
  };
}

/**
 * Finds the matching zone for a 1-indexed standings rank.
 */
export function getZoneForRank(
  rank: number,
  spec: LeagueZoneSpec
): StandingsZoneItem | undefined {
  return spec.zones.find((z) => rank >= z.startRank && rank <= z.endRank);
}

export function describePlayoffFormat(
  format?: PlayoffFormat,
  language: LanguageCode = 'id'
): string | null {
  const isEn = language === 'en';
  switch (format) {
    case 'EFL_4':
      return isEn
        ? '4-Team Playoff (2-Leg Semi-Finals → Wembley Final)'
        : 'Playoff 4 Tim (Semifinal 2 Leg → Final Wembley)';
    case 'NL_6':
      return isEn
        ? '6-Team Playoff (Eliminator → Semi-Final → Final)'
        : 'Playoff 6 Tim (Eliminator → Semifinal → Final)';
    case 'SERIE_B_6':
      return isEn
        ? '6-Team Playoff (Preliminary → 2-Leg Semi-Finals → 2-Leg Final)'
        : 'Playoff 6 Tim (Preliminary → Semifinal 2 Leg → Final 2 Leg)';
    case 'SERIE_C_28':
      return isEn ? '28-Team National Playoff' : 'Playoff Nasional 28 Tim';
    case 'RELEGATION_2LEG':
      return isEn ? '2-Leg Home & Away Playoff' : 'Playoff 2 Leg Kandang-Tandang';
    default:
      return null;
  }
}

export function getRegistrationRuleSummary(
  country: CountryConfig,
  leagueTier: number,
  language: LanguageCode = 'id'
): {
  title: string;
  detail: string;
} {
  const isEn = language === 'en';
  const countryLabel = getCountryName(country.fifaCode, language);
  if (country.registrationRule === 'HOMEGROWN_ENGLAND') {
    const minHg = country.minHomegrown ?? 8;
    return {
      title: `Min. ${minHg} Homegrown`,
      detail: isEn
        ? `Max 25 senior squad • Min. ${minHg} homegrown players (${countryLabel})`
        : `Maks. 25 skuad senior • Min. ${minHg} pemain binaan lokal (${countryLabel})`,
    };
  }
  if (country.registrationRule === 'NON_EU_LIMIT') {
    const limit =
      leagueTier === 1
        ? country.foreignRulesTier1.maxRegistered
        : country.foreignRulesTier2.maxRegistered;
    return {
      title: isEn ? `Max. ${limit} Non-EU` : `Maks. ${limit} Non-EU`,
      detail: isEn
        ? `EU/EEA players exempt • Max. ${limit} registered Non-EU players`
        : `Pemain EU/EEA bebas kuota • Maks. ${limit} pemain Non-EU terdaftar`,
    };
  }
  if (country.registrationRule === 'OPEN_EUROPE') {
    return {
      title: isEn ? 'Open (Europe)' : 'Terbuka (Eropa)',
      detail: isEn
        ? 'No strict foreign quota (follows European league registration rules)'
        : 'Tanpa batasan ketat pemain asing (mengikuti aturan registrasi liga Eropa)',
    };
  }
  const f = leagueTier === 1 ? country.foreignRulesTier1 : country.foreignRulesTier2;
  return {
    title: `${f.maxRegistered} / ${f.maxMatchdaySquad} / ${f.maxOnPitch}`,
    detail: isEn
      ? `${f.maxRegistered} Registered • ${f.maxMatchdaySquad} Matchday • ${f.maxOnPitch} On Pitch`
      : `${f.maxRegistered} Daftar • ${f.maxMatchdaySquad} Matchday • ${f.maxOnPitch} Lapangan`,
  };
}

export function getTransferWindowDescription(_country: CountryConfig, _leagueTier: number): string {
  return '1 Jul – 1 Sep & 1 Jan – 1 Feb';
}

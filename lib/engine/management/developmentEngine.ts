import {
  getCountryByLeagueId,
  getCountryEconomyIndex,
  getLeagueTierNumber,
} from '@/lib/constants/countries';
import {
  getLeagueDevelopmentSoftCap,
  getSoftCapGrowthMultiplier,
  isPlayerOnStrike,
  rollYouthPotentialByNation,
  tickPlayerStrikeWeekly,
} from '@/lib/engine/globalProgressionEngine';
import {
  DIASPORA_BY_COUNTRY,
  NON_LEAGUE_GLOBAL_REGEN_NATIONS,
  REGIONAL_ZONE_NAME_POOLS,
  STATIC_COUNTRY_NAME_POOLS,
  SURNAME_PARTICLES,
  pickWeightedItem,
} from '@/lib/constants/namePools';
import { normalizeNationalityCode } from '@/lib/utils/flags';
import {
  POSITIONS,
  type Club,
  type GrowthRate,
  type Player,
  type Position,
} from '@/lib/types/game';
import { getClubCampusEffects } from './campusEngine';
import {
  ensurePlayerPotentialMetadata,
  EXTERNAL_CLUB_ID,
  getPlayerGrowthRate,
  type TrainingFocus,
} from './scoutingEngine';
import {
  ACADEMY_AUTO_PROMOTE_AGE,
  ACADEMY_INTAKE_PER_SEASON,
  AI_MAX_SQUAD_SIZE,
  AI_MIN_SQUAD_SIZE,
  ANNUAL_REGEN_TARGET_MAX,
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
  getForeignPlayerLimit,
  GLOBAL_PLAYER_POPULATION_CAP,
  isForeignPlayer,
  MAX_ACADEMY_SIZE,
  MIN_SQUAD_SIZE,
  OVER_CAP_REGEN_SURPLUS_MAX,
} from './economyEngine';
import type { YouthProspect } from './transferEngine';

/**
 * Realistic weekly training progression:
 * - Respects individual growthRate (FAST 1.45x / STANDARD 1.0x / SLOW 0.65x)
 * - Prevents jumping 80 -> 90 in a single season (~1.5 to 3.5 OVR/season depending on trait, training, and form)
 * - Even players at/near their basePotential can break through up to +3 if performing well
 */
export function applyWeeklyTraining(
  squad: Player[],
  focus: TrainingFocus,
  trainingLevel: number,
  leagueId?: string,
  isInEliteContinental = false
): { improvedCount: number } {
  let improvedCount = 0;
  // Balanced weekly base chance: Lv1 = 1.0%, Lv10 = 3.0%, Lv20 = 5.2% per week
  const baseGrowChance = 0.008 + trainingLevel * 0.0022;

  for (const p of squad) {
    // Tick weekly strike countdown; striking players skip training & lose slight form
    tickPlayerStrikeWeekly(p);
    if (isPlayerOnStrike(p)) {
      p.form = Math.max(30, p.form - 2);
      continue;
    }
    if (p.injuryWeeks > 0) continue;
    ensurePlayerPotentialMetadata(p);

    // Physical focus gives extra stamina boost
    if (focus === 'PHYSICAL') {
      p.stamina = Math.min(100, p.stamina + 8);
    }

    // Gradual in-season decline for players over 32 years old
    if (p.age > 32 && p.overall > 46) {
      const yearsOver32 = p.age - 32;
      const gkFactor = p.position === 'GK' ? 0.55 : 1.0;
      const trainingCushion = Math.max(0.65, 1 - trainingLevel * 0.015);
      const weeklyDeclineChance = Math.min(0.08, (0.012 + yearsOver32 * 0.008) * gkFactor * trainingCushion);
      if (Math.random() < weeklyDeclineChance) {
        if (p.position === 'GK') p.stats.gk = Math.max(30, p.stats.gk - 1);
        else if (['CB', 'LB', 'RB'].includes(p.position)) p.stats.def = Math.max(30, p.stats.def - 1);
        else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) p.stats.atk = Math.max(30, p.stats.atk - 1);
        else p.stats.mid = Math.max(30, p.stats.mid - 1);
        p.overall = Math.max(46, p.overall - 1);
        p.potential = Math.max(p.overall, Math.min(p.potential, p.overall));
        p.marketValue = computeGlobalMarketValue(
          p.overall,
          p.age,
          p.position,
          p.potential,
          p.seasonStats.avgRating
        );
      }
      continue;
    }

    const growthRate = getPlayerGrowthRate(p);
    const basePot = p.basePotential ?? p.potential;
    const isLowPotential = basePot <= p.overall + 2;
    // Every player has a dynamic ceiling so nobody is permanently stuck:
    // Low-potential players max out at basePotential + 3; high-potential players can push up to basePotential + 5
    const dynamicCeiling = Math.min(99, basePot + (isLowPotential ? 3 : 5));
    const effectiveCap = Math.max(p.potential, Math.min(dynamicCeiling, p.potential + 1));

    // Max development age: SLOW late bloomers can still grow up to 30; others up to 28 (or 29 in top form)
    const maxGrowAge = growthRate === 'SLOW' ? 30 : p.seasonStats.avgRating >= 7.3 ? 29 : 27;
    if (p.age > maxGrowAge) continue;

    // Can grow if below current potential, OR in standout form to break past potential up to dynamicCeiling
    const canBreakthrough =
      p.overall >= p.potential &&
      p.overall < dynamicCeiling &&
      p.seasonStats.appearances >= 8 &&
      p.seasonStats.avgRating >= 7.35;
    if (p.overall >= p.potential && !canBreakthrough) continue;

    const rateMult = growthRate === 'FAST' ? 1.45 : growthRate === 'SLOW' ? 0.65 : 1.0;
    const ageMult =
      p.age <= 20
        ? 1.25
        : p.age <= 24
        ? 1.0
        : p.age <= 27
        ? growthRate === 'SLOW'
          ? 0.9
          : 0.55
        : 0.3;

    // Playing time & form factor
    const formMult =
      p.seasonStats.appearances >= 3
        ? p.seasonStats.avgRating >= 7.2 || p.form >= 78
          ? 1.3
          : p.seasonStats.avgRating >= 6.6
          ? 1.0
          : 0.7
        : 0.5;

    // Natural high-OVR dampener so 80 -> 90 takes multiple realistic seasons
    const ovrDampener =
      p.overall >= 88
        ? 0.45
        : p.overall >= 84
        ? 0.6
        : p.overall >= 79
        ? 0.78
        : 1.0;

    const breakthroughMult = canBreakthrough ? 0.35 : 1.0;
    const softCapMult = leagueId
      ? getSoftCapGrowthMultiplier(p.overall, leagueId, trainingLevel, isInEliteContinental)
      : 1.0;
    const finalChance =
      baseGrowChance * rateMult * ageMult * formMult * ovrDampener * breakthroughMult * softCapMult;

    if (Math.random() > finalChance) continue;

    let grew = false;
    if (focus === 'ATTACK' && ['LW', 'RW', 'CF', 'ST', 'CAM', 'LM', 'RM'].includes(p.position)) {
      p.stats.atk = Math.min(99, p.stats.atk + 1);
      grew = true;
    } else if (focus === 'DEFENSE' && ['GK', 'CB', 'LB', 'RB', 'CDM'].includes(p.position)) {
      if (p.position === 'GK') p.stats.gk = Math.min(99, p.stats.gk + 1);
      else p.stats.def = Math.min(99, p.stats.def + 1);
      grew = true;
    } else if (focus === 'TACTICS') {
      p.stats.mid = Math.min(99, p.stats.mid + 1);
      p.adaptability = Math.min(98, p.adaptability + 1);
      grew = true;
    } else if (focus === 'BALANCED' || focus === 'PHYSICAL') {
      if (p.position === 'GK') p.stats.gk = Math.min(99, p.stats.gk + 1);
      else if (['CB', 'LB', 'RB'].includes(p.position)) p.stats.def = Math.min(99, p.stats.def + 1);
      else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) p.stats.atk = Math.min(99, p.stats.atk + 1);
      else p.stats.mid = Math.min(99, p.stats.mid + 1);
      grew = true;
    }

    if (grew) {
      p.overall = Math.min(effectiveCap, p.overall + 1);
      if (p.overall > p.potential) {
        p.potential = p.overall;
      }
      p.marketValue = Math.max(
        p.marketValue,
        computeGlobalMarketValue(p.overall, p.age, p.position, p.potential, p.seasonStats.avgRating)
      );
      improvedCount += 1;
    }
  }

  return { improvedCount };
}

/**
 * End-of-season Dynamic Potential & OVR evolution:
 * - Strictly respects the league's development soft-cap (plus Dynasty Override for Training Lv.15+ in UCL/ACLE)
 *   so small clubs in lower-reputation leagues cannot inflate regens to 94-97 OVR.
 * - Potential can rise above basePotential (max +2, or +3 for U21 elite performers in Tier 1),
 *   never exceeding the league's development ceiling + 2.
 * - OVR growth dampens naturally at 85+ so 90+ OVR remains the rare habitat of elite giants.
 */
export function applyEndOfSeasonDevelopment(
  p: Player,
  prevApps: number,
  prevAvgRtg: number,
  prevGA: number,
  context?: {
    leagueId?: string;
    trainingLevel?: number;
    clubReputation?: number;
    isInEliteContinental?: boolean;
    isUserClub?: boolean;
  }
): void {
  ensurePlayerPotentialMetadata(p);
  const growthRate = getPlayerGrowthRate(p);
  const basePot = p.basePotential ?? p.potential;
  const isLowPotential = basePot <= p.overall + 2;

  const leagueId = context?.leagueId;
  const trainingLevel = context?.trainingLevel ?? 5;
  const clubReputation = context?.clubReputation ?? 65;
  const isInEliteContinental = context?.isInEliteContinental ?? false;

  const softCap = leagueId
    ? getLeagueDevelopmentSoftCap(leagueId, trainingLevel, isInEliteContinental)
    : 84;
  const softCapMult = leagueId
    ? getSoftCapGrowthMultiplier(p.overall, leagueId, trainingLevel, isInEliteContinental)
    : 0.5;

  // Dynamic Potential ceiling: max +2 (or +3 for U21 breakout stars in strong leagues),
  // capped by the league's soft-cap so small leagues cannot manufacture 94+ POT players.
  const isTier1League = !leagueId || getLeagueTierNumber(leagueId) === 1;
  const dynamicBonusCap =
    isLowPotential ? 2 : p.age <= 22 && isTier1League && clubReputation >= 80 ? 3 : 2;
  const leagueAwarePotCap = Math.min(99, Math.max(basePot, softCap + 2));
  const maxDynamicPot = Math.min(leagueAwarePotCap, basePot + dynamicBonusCap);

  // 1) Dynamic Potential shift based on actual season performance
  if (p.age <= 28) {
    if (prevApps >= 16 && (prevAvgRtg >= 7.5 || prevGA >= 18) && p.potential < maxDynamicPot) {
      const potGain = prevAvgRtg >= 7.85 && p.age <= 22 ? 2 : 1;
      p.potential = Math.min(maxDynamicPot, p.potential + potGain);
    } else if (prevApps >= 10 && prevAvgRtg >= 7.2 && Math.random() < 0.3 && p.potential < maxDynamicPot) {
      p.potential = Math.min(maxDynamicPot, p.potential + 1);
    } else if (
      p.age >= 21 &&
      p.potential > p.overall &&
      ((prevApps >= 8 && prevAvgRtg < 6.4) || (prevApps < 4 && Math.random() < 0.55))
    ) {
      const potDrop = prevAvgRtg > 0 && prevAvgRtg < 6.1 ? 2 : 1;
      p.potential = Math.max(p.overall, p.potential - potDrop);
    }
  }

  // 2) End-of-season OVR evolution (respecting league soft-cap, training facility & elite OVR dampener)
  const maxGrowAge = growthRate === 'SLOW' ? 28 : 26;
  const effectiveOvrCeiling = Math.min(p.potential, softCap + (isInEliteContinental ? 2 : 1));

  if (p.age <= maxGrowAge && p.overall < effectiveOvrCeiling) {
    const gap = effectiveOvrCeiling - p.overall;
    const rateChance = growthRate === 'FAST' ? 0.78 : growthRate === 'SLOW' ? 0.42 : 0.6;
    const perfBonus = prevApps >= 12 && prevAvgRtg >= 7.1 ? 0.2 : prevApps < 4 ? -0.18 : 0;
    const facilityBonus = Math.max(-0.08, Math.min(0.14, (trainingLevel - 6) * 0.012));

    // Balanced high-OVR dampener: allows elite young superstars (age <= 25, high potential)
    // at top clubs to genuinely reach 90-97 OVR while keeping 98-99 rare.
    const isYoungElite = p.age <= 25 && p.potential >= 90 && clubReputation >= 82;
    const eliteDampener =
      p.overall >= 95
        ? clubReputation >= 86 && prevAvgRtg >= 7.3
          ? 0.35
          : 0.08
        : p.overall >= 91
        ? isYoungElite
          ? 0.68
          : clubReputation >= 84 && prevAvgRtg >= 7.2
          ? 0.45
          : 0.14
        : p.overall >= 87
        ? isYoungElite
          ? 0.85
          : clubReputation >= 80
          ? 0.65
          : 0.28
        : p.overall >= 84
        ? 0.82
        : 1.0;

    const growProb = Math.max(
      0.06,
      Math.min(0.96, (rateChance + perfBonus + facilityBonus) * softCapMult * eliteDampener)
    );

    if (Math.random() < growProb) {
      let step = 1;
      if (p.overall >= 92) {
        step = isYoungElite && gap >= 4 && prevAvgRtg >= 7.2 ? 2 : 1;
      } else if (p.overall >= 88) {
        step = Math.min(gap, isYoungElite && gap >= 3 ? 2 : 1);
      } else if (p.overall >= 84) {
        step = Math.min(
          gap,
          (isYoungElite || (growthRate === 'FAST' && prevAvgRtg >= 7.1)) && gap >= 3 ? 2 : 1
        );
      } else if (p.age <= 22 && gap >= 10 && growthRate === 'FAST' && softCapMult >= 0.9) {
        // Realistic wonderkid breakout: +3 to +6 OVR in a strong season
        const breakoutChance = prevApps >= 8 ? 0.52 : 0.28;
        if (Math.random() < breakoutChance) {
          step = Math.min(gap, 4 + Math.floor(Math.random() * 3)); // +4 to +6 OVR
        } else {
          step = Math.min(gap, 2 + Math.floor(Math.random() * 2)); // +2 to +3 OVR
        }
      } else if (p.age <= 23 && gap >= 5 && softCapMult >= 0.9) {
        step =
          growthRate === 'FAST'
            ? Math.min(gap, 2 + Math.floor(Math.random() * 2)) // +2 to +3
            : Math.min(gap, 1 + (Math.random() < 0.72 ? 1 : 0)); // +1 to +2
      } else if (growthRate === 'FAST' && p.age <= 22 && prevAvgRtg >= 7.2 && softCapMult >= 0.9) {
        step = Math.min(gap, 2);
      }

      const prevOvr = p.overall;
      p.overall = Math.min(effectiveOvrCeiling, p.overall + step);
      const gained = p.overall - prevOvr;
      if (gained > 0) {
        const isGk = p.position === 'GK';
        if (isGk) {
          p.stats.gk = Math.min(99, p.stats.gk + gained);
          p.stats.def = Math.min(99, p.stats.def + Math.ceil(gained * 0.4));
        } else {
          const isAtk = ['LW', 'RW', 'CF', 'ST'].includes(p.position);
          const isMid = ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position);
          const isDef = ['CB', 'LB', 'RB'].includes(p.position);
          p.stats.atk = Math.min(99, p.stats.atk + (isAtk ? gained : Math.ceil(gained * 0.65)));
          p.stats.mid = Math.min(99, p.stats.mid + (isMid ? gained : Math.ceil(gained * 0.75)));
          p.stats.def = Math.min(99, p.stats.def + (isDef ? gained : Math.ceil(gained * 0.55)));
        }
      }
    }
    // Performance wage indexing for AI clubs only: prevents AI breakout youngsters from sitting on
    // tiny starter wages, while strictly keeping the user's active player contracts locked until renewal!
    if (!context?.isUserClub) {
      const fairWage = computeRealisticWeeklyWage(p.marketValue, p.overall, p.id);
      if (p.wage < fairWage * 0.72) {
        const step = fairWage >= 50_000 ? 1_000 : fairWage >= 5_000 ? 250 : 50;
        p.wage = Math.max(p.wage, Math.round((fairWage * 0.85) / step) * step);
      }
    }
  } else if (p.age > 32 && p.overall > 46) {
    // Gradual age-related performance decline for players over 32 (both OVR & core stats)
    const yearsOver32 = p.age - 32;
    const isGk = p.position === 'GK';
    const declineChance = isGk
      ? Math.min(0.95, 0.45 + yearsOver32 * 0.12)
      : Math.min(0.98, (prevAvgRtg >= 7.3 ? 0.65 : 0.85) + yearsOver32 * 0.05);
    if (Math.random() < declineChance) {
      const baseDrop =
        yearsOver32 >= 5 ? 3 : yearsOver32 >= 3 ? 2 : yearsOver32 >= 2 && Math.random() < 0.45 ? 2 : 1;
      const drop = isGk ? Math.max(1, Math.round(baseDrop * 0.7)) : baseDrop;
      p.overall = Math.max(46, p.overall - drop);
      p.potential = Math.max(p.overall, Math.min(p.potential, p.overall));
      if (isGk) {
        p.stats.gk = Math.max(30, p.stats.gk - drop);
      } else {
        p.stats.atk = Math.max(20, p.stats.atk - (['LW', 'RW', 'CF', 'ST', 'CAM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
        p.stats.mid = Math.max(20, p.stats.mid - (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
        p.stats.def = Math.max(20, p.stats.def - (['CB', 'LB', 'RB', 'CDM'].includes(p.position) ? drop : Math.ceil(drop / 2)));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Hybrid Country Name Pools (Dynamic DB + Curated Static Fallback)
// ---------------------------------------------------------------------------

// Dynamic Country Name Pools built from real (non-regen) players in the database
const dynamicCountryNamePools = new Map<string, { first: string[]; last: string[]; surnameFirst?: boolean }>();

/**
 * Splits a real player's full name into { first, last } while preserving compound
 * surname particles such as "van Dijk", "de Jong", "van den Berg", "de la Cruz", "dos Santos".
 */
function parseRealPlayerName(rawName: string, isKorean: boolean): { first: string; last: string } | null {
  const parts = rawName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !/\d/.test(w));
  if (parts.length < 2) return null;

  if (isKorean) {
    // Database Korean players are typically stored as "Choi Ju-ho" (surname first)
    // or occasionally "Jae-Won Kim" (given name with hyphen first).
    const firstHasHyphen = parts[0].includes('-');
    const lastHasHyphen = parts[parts.length - 1].includes('-');
    if (firstHasHyphen && !lastHasHyphen) {
      return { first: parts[0], last: parts[parts.length - 1] };
    }
    return { first: parts[parts.length - 1], last: parts[0] };
  }

  let firstEndIdx = 1;
  // Preserve multi-word given names starting with a particle (e.g. "El Hadji", "Al Hassan")
  if (parts.length >= 3 && SURNAME_PARTICLES.has(parts[0].toLowerCase())) {
    firstEndIdx = 2;
  }
  const first = parts.slice(0, firstEndIdx).join(' ');
  let lastStartIdx = parts.length - 1;
  // Walk backwards to attach surname particles (e.g. "van", "de", "den", "la", "dos")
  while (lastStartIdx > firstEndIdx && SURNAME_PARTICLES.has(parts[lastStartIdx - 1].toLowerCase())) {
    lastStartIdx -= 1;
  }
  const last = parts.slice(lastStartIdx).join(' ');
  if (!first || !last || SURNAME_PARTICLES.has(first.toLowerCase()) || first.toLowerCase() === last.toLowerCase()) return null;
  return { first, last };
}

const SYNTHETIC_ANGLO_FIRST_NAMES = new Set([
  'Josh', 'Liam', 'Joe', 'Connor', 'Callum', 'Dan', 'Charlie', 'Jack', 'Jamie', 'Max',
  'George', 'Tom', 'Ben', 'Alfie', 'Ethan', 'Oliver', 'Sam', 'Harry', 'Ryan', 'Luke',
]);
const SYNTHETIC_ANGLO_LAST_NAMES = new Set([
  'Turner', 'Thompson', 'Hughes', 'Carter', 'Taylor', 'Wilson', 'Walker', 'Green', 'Roberts', 'Bennett',
  'Evans', 'Hall', 'Smith', 'Ward', 'Clarke', 'Wright', 'White', 'Thomas', 'Edwards', 'Brown',
]);
const ANGLO_NATIONALITIES = new Set([
  'ENG', 'SCO', 'WAL', 'NIR', 'IRL', 'USA', 'CAN', 'AUS', 'NZL',
  'JAM', 'TRI', 'BAR', 'GUY', 'BER', 'GIB', 'MLT', 'RSA',
]);

export function isSyntheticAngloFillerName(name: string, nationality: string): boolean {
  const code = normalizeNationalityCode(nationality);
  if (!name || !code || ANGLO_NATIONALITIES.has(code)) return false;
  const parts = name.trim().split(/\s+/);
  return (
    parts.length === 2 &&
    SYNTHETIC_ANGLO_FIRST_NAMES.has(parts[0]) &&
    SYNTHETIC_ANGLO_LAST_NAMES.has(parts[1])
  );
}

/**
 * Builds nationality-authentic first & last name pools from real (non-regen) players in the database
 * so newly generated players always receive realistic names matching their exact country.
 */
export function buildCountryNamePools(players: Player[]): void {
  const byNat = new Map<string, { first: Set<string>; last: Set<string> }>();
  for (const p of players) {
    if (!p.nationality || !p.name) continue;
    // Ignore generated players & legacy Anglo-filler players so they never pollute non-Anglo pools
    if (p.id.startsWith('regen-') || p.id.startsWith('youth-')) continue;
    if (isSyntheticAngloFillerName(p.name, p.nationality)) continue;
    const code = normalizeNationalityCode(p.nationality);
    if (code.length < 2) continue;

    const parsed = parseRealPlayerName(p.name, code === 'KOR');
    if (!parsed) continue;

    let entry = byNat.get(code);
    if (!entry) {
      entry = { first: new Set<string>(), last: new Set<string>() };
      byNat.set(code, entry);
    }
    entry.first.add(parsed.first);
    entry.last.add(parsed.last);
  }

  dynamicCountryNamePools.clear();
  for (const [code, sets] of byNat.entries()) {
    if (sets.first.size >= 4 && sets.last.size >= 4) {
      dynamicCountryNamePools.set(code, {
        first: Array.from(sets.first),
        last: Array.from(sets.last),
        surnameFirst: code === 'KOR',
      });
    }
  }
}

/**
 * Save-safe repair: renames any legacy non-Anglo players carrying synthetic 20x20 Anglo filler names
 * (e.g. Greek "Liam Evans" or Serbian "Joe Hughes") using authentic mixed names from their own country.
 */
export function repairMismatchedAngloFillerNames(players: Player[]): number {
  const usedByNat = new Map<string, Set<string>>();
  for (const p of players) {
    if (!p.nationality || !p.name) continue;
    if (isSyntheticAngloFillerName(p.name, p.nationality)) continue;
    const code = normalizeNationalityCode(p.nationality);
    let set = usedByNat.get(code);
    if (!set) {
      set = new Set<string>();
      usedByNat.set(code, set);
    }
    set.add(p.name);
  }

  let fixed = 0;
  for (const p of players) {
    if (!p.nationality || !p.name) continue;
    if (!isSyntheticAngloFillerName(p.name, p.nationality)) continue;
    const code = normalizeNationalityCode(p.nationality);
    let used = usedByNat.get(code);
    if (!used) {
      used = new Set<string>();
      usedByNat.set(code, used);
    }
    const nextName = pickAuthenticNameForCountry(code, undefined, used);
    used.add(nextName);
    p.name = nextName;
    fixed += 1;
  }
  return fixed;
}

export function pickAuthenticNameForCountry(
  countryCode: string,
  zone?: string,
  excludeNames?: Set<string>
): string {
  const code = normalizeNationalityCode(countryCode);
  const dynamicPool = dynamicCountryNamePools.get(code);
  const staticCountryPool = STATIC_COUNTRY_NAME_POOLS[code];
  const zonePool = zone ? REGIONAL_ZONE_NAME_POOLS[zone] : undefined;

  const pool =
    dynamicPool && dynamicPool.first.length >= 4 && dynamicPool.last.length >= 4
      ? dynamicPool
      : staticCountryPool ?? zonePool ?? REGIONAL_ZONE_NAME_POOLS.GLOBAL_DEFAULT;

  const surnameFirst = Boolean(pool.surnameFirst ?? staticCountryPool?.surnameFirst);

  for (let attempt = 0; attempt < 12; attempt++) {
    const fn = pool.first[Math.floor(Math.random() * pool.first.length)];
    let ln = pool.last[Math.floor(Math.random() * pool.last.length)];
    if (ln.toLowerCase() === fn.toLowerCase() && pool.last.length > 1) {
      ln = pool.last[(pool.last.indexOf(ln) + 1) % pool.last.length];
    }
    const candidate = surnameFirst ? `${ln} ${fn}` : `${fn} ${ln}`;
    if (!excludeNames || !excludeNames.has(candidate)) {
      return candidate;
    }
  }

  const fn = pool.first[Math.floor(Math.random() * pool.first.length)];
  const ln = pool.last[Math.floor(Math.random() * pool.last.length)];
  return surnameFirst ? `${ln} ${fn}` : `${fn} ${ln}`;
}

/**
 * Rolls an authentic nationality for an academy prospect or club regen:
 * ~88% domestic (`localFifa`), ~12% historical diaspora / neighboring nation when configured.
 */
export function rollAcademyOrClubNationality(localFifa: string, allowDiaspora = true): string {
  const canonical = normalizeNationalityCode(localFifa);
  if (!allowDiaspora) return canonical;
  const diasporaList = DIASPORA_BY_COUNTRY[canonical];
  if (!diasporaList || diasporaList.length === 0) return canonical;
  if (Math.random() < 0.12) {
    return pickWeightedItem(diasporaList).fifaCode;
  }
  return canonical;
}

function pickYouthName(countryCode: string, zone?: string, excludeNames?: Set<string>): string {
  return pickAuthenticNameForCountry(countryCode, zone, excludeNames);
}

const SECONDARY_MAP: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LM', 'CB', 'RB'],
  RB: ['RM', 'CB', 'LB'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'CF', 'LW', 'RW'],
  LM: ['LW', 'LB', 'CM'],
  RM: ['RW', 'RB', 'CM'],
  LW: ['RW', 'LM', 'ST'],
  RW: ['LW', 'RM', 'ST'],
  CF: ['ST', 'CAM', 'LW'],
  ST: ['CF', 'LW', 'RW'],
};

export function generateYouthProspects(
  club: Club,
  count: number,
  seedOffset = 0,
  existingNames?: Set<string>
): YouthProspect[] {
  const acadLvl = club.facilities.academy; // 1..20
  const country = getCountryByLeagueId(club.leagueId);
  const tier = getLeagueTierNumber(club.leagueId);
  const prospects: YouthProspect[] = [];
  const usedNames = new Set<string>(existingNames ? Array.from(existingNames) : []);

  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
    const prospectNat = rollAcademyOrClubNationality(country.fifaCode, true);
    const fullName = pickYouthName(prospectNat, country.zone, usedNames);
    usedNames.add(fullName);
    const age = 16 + Math.floor(Math.random() * 3); // 16-18

    const rolled = rollYouthPotentialByNation(country.code, acadLvl, club.reputation, tier);
    const overall = rolled.overall;
    const potential = rolled.potential;

    const secPool = SECONDARY_MAP[pos];
    const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(3, secPool.length + 1));
    const secondaryPositions = secPool.slice(0, secCount);
    const adaptability = 55 + Math.floor(Math.random() * 35);

    const clamp = (v: number) => Math.max(20, Math.min(95, v));
    const stats =
      pos === 'GK'
        ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
        : ['CB', 'LB', 'RB'].includes(pos)
        ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
        : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
        ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
        : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

    prospects.push({
      id: `youth-${club.id}-${Date.now()}-${seedOffset + i}`,
      name: fullName,
      age,
      nationality: prospectNat,
      position: pos,
      secondaryPositions,
      adaptability,
      overall,
      potential,
      stats,
    });
  }
  return prospects;
}

/**
 * Generates a position-balanced initial or topped-up Youth Academy squad (default 12 players:
 * 1 GK, 4 DEF, 4 MID, 3 ATK) so the U-21 Development League always starts with a real XI!
 */
export function generateBalancedYouthSquad(
  club: Club,
  targetCount = 12,
  existingProspects: YouthProspect[] = []
): YouthProspect[] {
  const needed = Math.max(0, targetCount - existingProspects.length);
  if (needed === 0) return existingProspects;

  const existingNames = new Set(existingProspects.map((p) => p.name));
  const raw = generateYouthProspects(club, needed, Date.now() % 10000, existingNames);

  // Desired balanced position template for a real U-21 Starting XI
  const desiredPositions: Position[] = [
    'GK',
    'CB', 'CB', 'LB', 'RB',
    'CDM', 'CM', 'CM', 'CAM',
    'LW', 'RW', 'ST',
    'ST', 'CB', 'CM', 'GK',
  ];

  const existingPosCounts = new Map<Position, number>();
  for (const p of existingProspects) {
    existingPosCounts.set(p.position, (existingPosCounts.get(p.position) ?? 0) + 1);
  }

  const missingPositions: Position[] = [];
  const usedTemplate = new Map<Position, number>();
  for (const pos of desiredPositions) {
    const have = existingPosCounts.get(pos) ?? 0;
    const alreadyAllocated = usedTemplate.get(pos) ?? 0;
    if (have > alreadyAllocated) {
      usedTemplate.set(pos, alreadyAllocated + 1);
    } else {
      missingPositions.push(pos);
    }
  }

  const clamp = (v: number) => Math.max(20, Math.min(95, v));
  const rebalanced = raw.map((p, idx) => {
    const pos = missingPositions[idx] ?? p.position;
    const secPool = SECONDARY_MAP[pos];
    const secCount = secPool.length === 0 ? 0 : Math.min(2, secPool.length);
    const ovr = p.overall;
    const stats =
      pos === 'GK'
        ? { atk: 24, mid: 34, def: 38, gk: clamp(ovr + 2) }
        : ['CB', 'LB', 'RB'].includes(pos)
        ? { atk: clamp(ovr - 16), mid: clamp(ovr - 8), def: clamp(ovr + 2), gk: 16 }
        : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
        ? { atk: clamp(ovr - 6), mid: clamp(ovr + 2), def: clamp(ovr - 8), gk: 16 }
        : { atk: clamp(ovr + 3), mid: clamp(ovr - 8), def: clamp(ovr - 22), gk: 16 };
    return {
      ...p,
      position: pos,
      secondaryPositions: secPool.slice(0, secCount),
      stats,
    };
  });

  return [...existingProspects, ...rebalanced];
}

export function promoteProspectToPlayer(prospect: YouthProspect, clubId: string): Player {
  const marketValue = computeGlobalMarketValue(
    prospect.overall,
    prospect.age,
    prospect.position,
    prospect.potential
  );
  const wage = computeRealisticWeeklyWage(marketValue, prospect.overall);
  const r = Math.random();
  const growthRate: GrowthRate = r < 0.24 ? 'FAST' : r < 0.78 ? 'STANDARD' : 'SLOW';

  return {
    id: prospect.id,
    clubId,
    name: prospect.name,
    age: prospect.age,
    nationality: prospect.nationality,
    position: prospect.position,
    secondaryPositions: prospect.secondaryPositions,
    adaptability: prospect.adaptability,
    stats: prospect.stats,
    overall: prospect.overall,
    potential: prospect.potential,
    basePotential: prospect.potential,
    growthRate,
    stamina: 96,
    morale: 82,
    form: 70,
    marketValue,
    wage,
    contractYears: 3,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    academyOriginClubId: clubId,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

/**
 * Advances the club's Youth Academy by 1 season:
 * 1) Existing prospects age by +1 year and develop OVR/stats based on academy facility level.
 * 2) Any prospect reaching age >= ACADEMY_AUTO_PROMOTE_AGE (22) is automatically promoted to the senior squad.
 * 3) Adds up to ACADEMY_INTAKE_PER_SEASON (4) new 16-18yo prospects, capped at MAX_ACADEMY_SIZE (20).
 */
export function advanceAcademyProspectsOneSeason(
  existingProspects: YouthProspect[],
  club: Club,
  headOfYouthBonus = 0
): {
  autoPromoted: YouthProspect[];
  nextProspects: YouthProspect[];
  newIntakeCount: number;
} {
  const acadLvl = club.facilities.academy;
  const campusFx = getClubCampusEffects(club);
  const autoPromoted: YouthProspect[] = [];
  const agedRemaining: YouthProspect[] = [];

  for (const raw of existingProspects) {
    const p: YouthProspect = {
      ...raw,
      stats: { ...raw.stats },
      secondaryPositions: [...raw.secondaryPositions],
      age: raw.age + 1,
    };

    // Annual academy development (+1 to +5 OVR depending on academy level, Youth Coaching Lab, Head of Youth & U-21 League form!)
    const u21PerfBonus =
      raw.youthStats &&
      raw.youthStats.appearances >= 5 &&
      (raw.youthStats.avgRating >= 7.2 || raw.youthStats.goals >= 6)
        ? 1
        : 0;
    if (u21PerfBonus > 0 && raw.youthStats && raw.youthStats.avgRating >= 7.5 && p.potential < 94) {
      p.potential = Math.min(94, p.potential + 1);
    }
    // Reset U-21 seasonal stats for the upcoming season
    p.youthStats = { appearances: 0, goals: 0, assists: 0, avgRating: 0 };

    const gap = Math.max(0, p.potential - p.overall);
    if (gap > 0) {
      const baseGain =
        1 +
        Math.floor((acadLvl - 1) / 7) +
        campusFx.academyAnnualGrowthBonus +
        u21PerfBonus +
        (Math.random() < 0.45 + headOfYouthBonus * 0.4 ? 1 : 0);
      const gain = Math.min(gap, Math.max(1, Math.min(6, baseGain)));
      p.overall += gain;
      if (p.position === 'GK') {
        p.stats.gk = Math.min(99, p.stats.gk + gain);
      } else if (['CB', 'LB', 'RB'].includes(p.position)) {
        p.stats.def = Math.min(99, p.stats.def + gain);
        p.stats.mid = Math.min(99, p.stats.mid + Math.ceil(gain * 0.5));
      } else if (['LW', 'RW', 'CF', 'ST'].includes(p.position)) {
        p.stats.atk = Math.min(99, p.stats.atk + gain);
        p.stats.mid = Math.min(99, p.stats.mid + Math.ceil(gain * 0.5));
      } else {
        p.stats.mid = Math.min(99, p.stats.mid + gain);
        p.stats.atk = Math.min(99, p.stats.atk + Math.ceil(gain * 0.5));
        p.stats.def = Math.min(99, p.stats.def + Math.ceil(gain * 0.5));
      }
    }

    if (p.age >= ACADEMY_AUTO_PROMOTE_AGE) {
      autoPromoted.push(p);
    } else {
      agedRemaining.push(p);
    }
  }

  const maxAcadCap = Math.max(MAX_ACADEMY_SIZE, campusFx.academyMaxSize);
  const freeSlots = Math.max(0, maxAcadCap - agedRemaining.length);
  const intakeTarget = Math.max(ACADEMY_INTAKE_PER_SEASON - 2, campusFx.academyAnnualIntake);
  const intakeCount = Math.min(intakeTarget, freeSlots);
  const existingNames = new Set(agedRemaining.map((p) => p.name));
  const newIntake =
    intakeCount > 0 ? generateYouthProspects(club, intakeCount, Date.now() % 10000, existingNames) : [];

  return {
    autoPromoted,
    nextProspects: [...agedRemaining, ...newIntake].slice(0, maxAcadCap),
    newIntakeCount: newIntake.length,
  };
}

// ---------------------------------------------------------------------------
// Regional Youth Regen Generator & Global Population Maintenance
// (Retired players are permanently removed and NEVER reused)
// ---------------------------------------------------------------------------

let regenSeqCounter = 1;

export function createRegenPlayer(
  clubId: string | null,
  leagueId: string,
  clubReputation: number,
  academyLevel: number,
  season: string,
  preferredPos?: Position,
  ageOverride?: number,
  tierOverride?: 'ELITE_WONDERKID' | 'SLEEPER_WONDERKID',
  nationalityOverride?: string,
  excludeNames?: Set<string>
): Player {
  const country = getCountryByLeagueId(leagueId);
  const nationality = normalizeNationalityCode(nationalityOverride ?? country.fifaCode);
  const fullName = pickAuthenticNameForCountry(nationality, country.zone, excludeNames);
  const pos = preferredPos ?? POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
  const age = ageOverride ?? 16 + Math.floor(Math.random() * 4); // 16-19

  let overall: number;
  let potential: number;
  let growthRate: GrowthRate;

  if (tierOverride === 'ELITE_WONDERKID') {
    // True elite prodigy spawned only at top giants (74-81 OVR, 86-92 POT, ultra-rare 93-94)
    overall = 74 + Math.floor(Math.random() * 8); // 74-81
    const rawPot = 86 + Math.floor(Math.random() * 7) + (Math.random() < 0.12 ? 2 : 0); // 86-92, rare 93-94
    potential = Math.min(94, Math.max(overall + 5, rawPot));
    growthRate = Math.random() < 0.65 ? 'FAST' : 'STANDARD';
  } else if (tierOverride === 'SLEEPER_WONDERKID') {
    // High-upside gem at strong academies (58-66 OVR, 81-87 POT, rare 88-89)
    overall = 58 + Math.floor(Math.random() * 9); // 58-66
    potential = 81 + Math.floor(Math.random() * 7) + (Math.random() < 0.15 ? 2 : 0); // 81-87, rare 88-89
    growthRate = 'FAST';
  } else {
    const tier = getLeagueTierNumber(leagueId);
    const rolled = rollYouthPotentialByNation(country.code, academyLevel, clubReputation, tier);
    overall = rolled.overall;
    potential = rolled.potential;
    if (rolled.isGenerationalWonderkid) {
      growthRate = 'FAST';
    } else {
      const r = Math.random();
      growthRate = r < 0.28 ? 'FAST' : r < 0.8 ? 'STANDARD' : 'SLOW';
    }
  }

  const secPool = SECONDARY_MAP[pos];
  const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(2, secPool.length + 1));
  const secondaryPositions = secPool.slice(0, secCount);
  const adaptability = 55 + Math.floor(Math.random() * 35);

  const clamp = (v: number) => Math.max(20, Math.min(95, v));
  const stats =
    pos === 'GK'
      ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
      : ['CB', 'LB', 'RB'].includes(pos)
      ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
      ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
      : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

  const marketValue = computeGlobalMarketValue(overall, age, pos, potential);
  const wage = computeRealisticWeeklyWage(marketValue, overall);
  const id = `regen-${season.replace('/', '-')}-${clubId ?? 'fa'}-${Date.now()}-${regenSeqCounter++}`;

  return {
    id,
    clubId,
    name: fullName,
    age,
    nationality,
    position: pos,
    secondaryPositions,
    adaptability,
    stats,
    overall,
    potential,
    basePotential: potential,
    growthRate,
    stamina: 95,
    morale: 80,
    form: 70,
    marketValue,
    wage,
    contractYears: clubId ? 3 : 0,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    academyOriginClubId: clubId ?? undefined,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

/**
 * Generates a U21 Free Agent or Wonderkid from a top footballing nation whose domestic
 * league is not yet in the database (e.g. Brazil, Argentina, Uruguay, Colombia, Morocco,
 * Nigeria, Senegal, Ivory Coast, Egypt, Ghana, USA, Mexico).
 */
export function createNonLeagueGlobalRegen(
  season: string,
  preferredPos?: Position,
  ageOverride?: number,
  tierOverride?: 'ELITE_WONDERKID' | 'SLEEPER_WONDERKID',
  excludeNames?: Set<string>
): Player {
  const nation = pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS);
  const fullName = pickAuthenticNameForCountry(nation.fifaCode, nation.zone, excludeNames);
  const pos = preferredPos ?? POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
  const age = ageOverride ?? 17 + Math.floor(Math.random() * 5); // 17-21

  let overall: number;
  let potential: number;
  let growthRate: GrowthRate;

  if (tierOverride === 'ELITE_WONDERKID') {
    overall = 72 + Math.floor(Math.random() * 7); // 72-78
    potential = Math.min(91, Math.max(overall + 5, 85 + Math.floor(Math.random() * 6))); // 85-90
    growthRate = Math.random() < 0.65 ? 'FAST' : 'STANDARD';
  } else if (tierOverride === 'SLEEPER_WONDERKID') {
    overall = 58 + Math.floor(Math.random() * 8); // 58-65
    potential = 80 + Math.floor(Math.random() * 7); // 80-86
    growthRate = 'FAST';
  } else {
    // Scale OVR & POT realistically by nation's youthRating (e.g. BRA 95 -> stronger ceiling than JAM 73)
    const ratingFactor = Math.max(0.55, Math.min(1.0, nation.youthRating / 100));
    const baseOvr = Math.round(52 + ratingFactor * 14 + Math.random() * 8);
    const potSpread = Math.round(6 + ratingFactor * 12 + Math.random() * 7);
    overall = Math.max(50, Math.min(76, baseOvr));
    potential = Math.max(overall + 4, Math.min(86, overall + potSpread));
    const r = Math.random();
    growthRate = potential >= 83 ? 'FAST' : r < 0.25 ? 'FAST' : r < 0.78 ? 'STANDARD' : 'SLOW';
  }

  const secPool = SECONDARY_MAP[pos];
  const secCount = secPool.length === 0 ? 0 : Math.floor(Math.random() * Math.min(2, secPool.length + 1));
  const secondaryPositions = secPool.slice(0, secCount);
  const adaptability = 58 + Math.floor(Math.random() * 34);

  const clamp = (v: number) => Math.max(20, Math.min(95, v));
  const stats =
    pos === 'GK'
      ? { atk: 24, mid: 34, def: 38, gk: clamp(overall + 2) }
      : ['CB', 'LB', 'RB'].includes(pos)
      ? { atk: clamp(overall - 16), mid: clamp(overall - 8), def: clamp(overall + 2), gk: 16 }
      : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)
      ? { atk: clamp(overall - 6), mid: clamp(overall + 2), def: clamp(overall - 8), gk: 16 }
      : { atk: clamp(overall + 3), mid: clamp(overall - 8), def: clamp(overall - 22), gk: 16 };

  const marketValue = computeGlobalMarketValue(overall, age, pos, potential);
  const wage = computeRealisticWeeklyWage(marketValue, overall);
  const id = `regen-${season.replace('/', '-')}-global-${nation.fifaCode.toLowerCase()}-${Date.now()}-${regenSeqCounter++}`;

  return {
    id,
    clubId: null,
    name: fullName,
    age,
    nationality: nation.fifaCode,
    position: pos,
    secondaryPositions,
    adaptability,
    stats,
    overall,
    potential,
    basePotential: potential,
    growthRate,
    stamina: 95,
    morale: 80,
    form: 70,
    marketValue,
    wage,
    contractYears: 0,
    injuryWeeks: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      avgRating: 0,
    },
  };
}

interface SquadNeedProfile {
  urgentPositions: Set<Position>;
  neededPositions: Set<Position>;
  overstockedPositions: Set<Position>;
}

/**
 * Evaluates a club's squad depth, quality weak-spots, and aging positions
 * for a healthy 29-32 player roster so AI transfers target genuine club needs.
 */
export function analyzeSquadNeeds(squad: Player[]): SquadNeedProfile {
  const urgentPositions = new Set<Position>();
  const neededPositions = new Set<Position>();
  const overstockedPositions = new Set<Position>();

  const buckets: { positions: Position[]; minUrgent: number; target: number; maxCap: number }[] = [
    { positions: ['GK'], minUrgent: 3, target: 3, maxCap: 4 },
    { positions: ['CB'], minUrgent: 4, target: 5, maxCap: 7 },
    { positions: ['LB'], minUrgent: 2, target: 3, maxCap: 4 },
    { positions: ['RB'], minUrgent: 2, target: 3, maxCap: 4 },
    { positions: ['CDM', 'CM'], minUrgent: 5, target: 6, maxCap: 8 },
    { positions: ['CAM', 'LM', 'RM'], minUrgent: 3, target: 4, maxCap: 6 },
    { positions: ['LW', 'RW'], minUrgent: 3, target: 4, maxCap: 6 },
    { positions: ['ST', 'CF'], minUrgent: 3, target: 4, maxCap: 6 },
  ];

  const avgTop11 =
    squad.length > 0
      ? [...squad]
          .sort((a, b) => b.overall - a.overall)
          .slice(0, 11)
          .reduce((s, p) => s + p.overall, 0) / Math.min(11, squad.length)
      : 60;

  for (const b of buckets) {
    const group = squad.filter((p) => b.positions.includes(p.position));
    if (group.length < b.minUrgent) {
      for (const pos of b.positions) {
        urgentPositions.add(pos);
        neededPositions.add(pos);
      }
    } else if (group.length < b.target) {
      for (const pos of b.positions) neededPositions.add(pos);
    } else if (group.length >= b.maxCap) {
      for (const pos of b.positions) overstockedPositions.add(pos);
    }

    // Quality gap or aging starter gap
    if (group.length > 0) {
      const sorted = [...group].sort((a, b2) => b2.overall - a.overall);
      const best = sorted[0];
      const hasYoungSuccessor = group.some((p) => p.age <= 25 && p.overall >= best.overall - 5);
      if (best.overall < avgTop11 - 2.5 || (best.age >= 32 && !hasYoungSuccessor)) {
        for (const pos of b.positions) neededPositions.add(pos);
      }
    }
  }

  return { urgentPositions, neededPositions, overstockedPositions };
}

export function pickNeededPositionForSquad(squad: Player[]): Position {
  const gkCount = squad.filter((p) => p.position === 'GK').length;
  if (gkCount < 3) return 'GK';
  const cbCount = squad.filter((p) => p.position === 'CB').length;
  if (cbCount < 5) return 'CB';
  const lbCount = squad.filter((p) => p.position === 'LB').length;
  if (lbCount < 2) return 'LB';
  const rbCount = squad.filter((p) => p.position === 'RB').length;
  if (rbCount < 2) return 'RB';
  const midCount = squad.filter((p) => ['CDM', 'CM'].includes(p.position)).length;
  if (midCount < 6) {
    const mids: Position[] = ['CDM', 'CM', 'CM'];
    return mids[Math.floor(Math.random() * mids.length)];
  }
  const attMidCount = squad.filter((p) => ['CAM', 'LM', 'RM'].includes(p.position)).length;
  if (attMidCount < 4) {
    const ams: Position[] = ['CAM', 'LM', 'RM'];
    return ams[Math.floor(Math.random() * ams.length)];
  }
  const wingCount = squad.filter((p) => ['LW', 'RW'].includes(p.position)).length;
  if (wingCount < 4) {
    return Math.random() < 0.5 ? 'LW' : 'RW';
  }
  const stCount = squad.filter((p) => ['ST', 'CF'].includes(p.position)).length;
  if (stCount < 4) {
    return Math.random() < 0.75 ? 'ST' : 'CF';
  }
  const allOutfield: Position[] = ['CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  return allOutfield[Math.floor(Math.random() * allOutfield.length)];
}

/**
 * Ensures EVERY club meets its minimum squad floor (AI_MIN_SQUAD_SIZE = 29 for AI clubs,
 * MIN_SQUAD_SIZE = 23 for user club when skipUserClub=false).
 * Pulls suitable Free Agents first, then promotes brand-new academy regens matched to squad needs.
 */
export function ensureMinimumSquadSizes(
  clubs: Club[],
  players: Player[],
  season: string,
  userClubId?: string | null,
  skipUserClub = false
): number {
  const squadMap = new Map<string, Player[]>();
  const freeAgents: Player[] = [];
  for (const p of players) {
    if (p.clubId === EXTERNAL_CLUB_ID) continue;
    if (!p.clubId) {
      freeAgents.push(p);
    } else {
      const list = squadMap.get(p.clubId) ?? [];
      list.push(p);
      squadMap.set(p.clubId, list);
    }
  }

  let addedCount = 0;
  for (const club of clubs) {
    if (skipUserClub && club.id === userClubId) continue;
    const squad = squadMap.get(club.id) ?? [];
    if (!squadMap.has(club.id)) squadMap.set(club.id, squad);
    const targetFloor = club.id === userClubId ? MIN_SQUAD_SIZE : AI_MIN_SQUAD_SIZE;

    while (squad.length < targetFloor) {
      const neededPos = pickNeededPositionForSquad(squad);
      const clubCountryFifa = getCountryByLeagueId(club.leagueId).fifaCode;
      // Try signing an affordable, preferably domestic free agent matching position & tier first
      const faIdx = freeAgents.findIndex(
        (fa) =>
          fa.clubId === null &&
          fa.position === neededPos &&
          (fa.nationality === clubCountryFifa ||
            squad.filter((x) => isForeignPlayer(x.nationality, club.leagueId)).length <
              getForeignPlayerLimit(club.leagueId)) &&
          fa.overall <= club.reputation + 10 &&
          fa.wage <= Math.max(3_500, club.wageBudget * 0.09)
      );
      if (faIdx >= 0) {
        const fa = freeAgents.splice(faIdx, 1)[0];
        fa.clubId = club.id;
        fa.contractYears = 2;
        squad.push(fa);
      } else {
        const clubUsedNames = new Set(squad.map((p) => p.name));
        // Mandatory squad filler stays domestic on strict foreign-quota leagues; open/UEFA leagues allow ~12% diaspora
        const allowDiaspora = getForeignPlayerLimit(club.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(clubCountryFifa, allowDiaspora);
        const regen = createRegenPlayer(
          club.id,
          club.leagueId,
          club.reputation,
          club.facilities.academy,
          season,
          neededPos,
          undefined,
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        squad.push(regen);
        addedCount += 1;
      }
    }
  }

  return addedCount;
}

/**
 * Generates up to ~1,000 new players per season distributed across ALL countries in the DB,
 * balanced with annual retirements so every AI club stays supplied at 29-32 (>=28) players
 * every season and young talents never deplete.
 */
export function maintainAnnualYouthPopulation(
  clubs: Club[],
  players: Player[],
  season: string,
  userClubId: string | null,
  retiredCount: number,
  activeLeagueIds?: Set<string>
): number {
  let created = 0;
  const squadMap = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId || p.clubId === EXTERNAL_CLUB_ID) continue;
    const list = squadMap.get(p.clubId) ?? [];
    list.push(p);
    squadMap.set(p.clubId, list);
  }

  // 1) Ensure every AI club meets AI_MIN_SQUAD_SIZE (29) using need-based positions
  created += ensureMinimumSquadSizes(clubs, players, season, userClubId, true);

  // Refresh squadMap after step 1
  squadMap.clear();
  for (const p of players) {
    if (!p.clubId || p.clubId === EXTERNAL_CLUB_ID) continue;
    const list = squadMap.get(p.clubId) ?? [];
    list.push(p);
    squadMap.set(p.clubId, list);
  }

  // 2) Curated Annual Wonderkid Class — Habitat of Big Clubs & Strong Academies!
  //    Exclude reserve/Jong teams and non-league clubs so tiny clubs don't flood 90+ OVR superstars.
  const aiClubsAll = clubs.filter(
    (c) => c.id !== userClubId && !c.leagueId.endsWith('-non-league') && !c.isReserveTeam
  );
  const eliteClubsPool = aiClubsAll
    .filter((c) => {
      const ct = getCountryByLeagueId(c.leagueId);
      const tier = getLeagueTierNumber(c.leagueId);
      return c.reputation >= 82 && tier === 1 && getCountryEconomyIndex(ct.code) >= 0.45;
    })
    .sort(() => Math.random() - 0.5);
  const strongAcademyPool = aiClubsAll
    .filter((c) => {
      const ct = getCountryByLeagueId(c.leagueId);
      const tier = getLeagueTierNumber(c.leagueId);
      return (
        c.reputation >= 72 &&
        tier <= 2 &&
        getCountryEconomyIndex(ct.code) >= 0.25 &&
        c.facilities.academy >= 6
      );
    })
    .sort(() => Math.random() - 0.5);
  const eliteSource =
    eliteClubsPool.length > 0
      ? eliteClubsPool
      : aiClubsAll.filter((c) => c.reputation >= 76).sort(() => Math.random() - 0.5);
  const midSource = strongAcademyPool.length > 0 ? strongAcademyPool : eliteSource;

  // 5 Elite Wonderkids/season at true giant clubs (rotated across positions)
  const shuffledPositions = [...POSITIONS].sort(() => Math.random() - 0.5);
  for (let i = 0; i < 5 && eliteSource.length > 0; i++) {
    const pos = shuffledPositions[i % shuffledPositions.length];
    const hostClub = eliteSource[i % eliteSource.length];
    if (!hostClub) continue;
    const sq = squadMap.get(hostClub.id) ?? [];
    const clubUsedNames = new Set(sq.map((p) => p.name));
    const hostCountry = getCountryByLeagueId(hostClub.leagueId);
    const isOpenLeague = getForeignPlayerLimit(hostClub.leagueId) >= 15;
    const natOverride =
      isOpenLeague && Math.random() < 0.22
        ? pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS).fifaCode
        : rollAcademyOrClubNationality(hostCountry.fifaCode, isOpenLeague);
    const eliteWk = createRegenPlayer(
      hostClub.id,
      hostClub.leagueId,
      hostClub.reputation,
      Math.max(10, hostClub.facilities.academy),
      season,
      pos,
      17 + Math.floor(Math.random() * 4),
      'ELITE_WONDERKID',
      natOverride,
      clubUsedNames
    );
    players.push(eliteWk);
    sq.push(eliteWk);
    squadMap.set(hostClub.id, sq);
    created += 1;
  }

  // 8 Sleeper Wonderkids/season at strong reputable academies (never random tiny clubs)
  for (let i = 0; i < 8 && midSource.length > 0; i++) {
    const pos = shuffledPositions[(i + 5) % shuffledPositions.length];
    const hostClub = midSource[i % midSource.length];
    const sq = squadMap.get(hostClub.id) ?? [];
    const clubUsedNames = new Set(sq.map((p) => p.name));
    const hostCountry = getCountryByLeagueId(hostClub.leagueId);
    const isOpenLeague = getForeignPlayerLimit(hostClub.leagueId) >= 15;
    const natOverride =
      isOpenLeague && Math.random() < 0.18
        ? pickWeightedItem(NON_LEAGUE_GLOBAL_REGEN_NATIONS).fifaCode
        : rollAcademyOrClubNationality(hostCountry.fifaCode, isOpenLeague);
    const sleeperWk = createRegenPlayer(
      hostClub.id,
      hostClub.leagueId,
      hostClub.reputation,
      hostClub.facilities.academy,
      season,
      pos,
      16 + Math.floor(Math.random() * 4),
      'SLEEPER_WONDERKID',
      natOverride,
      clubUsedNames
    );
    players.push(sleeperWk);
    sq.push(sleeperWk);
    squadMap.set(hostClub.id, sq);
    created += 1;
  }

  // 3) Distributed National Youth Generation with 25,000 global population cap:
  //    - Once global population reaches >= 25,000, new regens are capped at retiredCount + 100
  //      (e.g., if 500 retire, at most 600 total new players are generated that season).
  //    - Below 25,000, population can grow smoothly toward the cap up to ANNUAL_REGEN_TARGET_MAX (1,000).
  const preRegenPop = players.length - created + retiredCount;
  const isAtOrOverCap = preRegenPop >= GLOBAL_PLAYER_POPULATION_CAP;
  const targetTotalNew = isAtOrOverCap
    ? Math.min(ANNUAL_REGEN_TARGET_MAX, retiredCount + OVER_CAP_REGEN_SURPLUS_MAX)
    : Math.min(
        ANNUAL_REGEN_TARGET_MAX,
        Math.max(
          retiredCount + OVER_CAP_REGEN_SURPLUS_MAX,
          Math.min(700, GLOBAL_PLAYER_POPULATION_CAP - (players.length - created) + retiredCount)
        )
      );
  let remainingBudget = Math.max(0, targetTotalNew - created);

  // Reserve ~18% of remaining regen budget for top non-league global nations (CONMEBOL, CAF, CONCACAF)
  const nonLeagueGlobalQuota =
    remainingBudget > 0 ? Math.min(remainingBudget, Math.max(8, Math.round(remainingBudget * 0.18))) : 0;
  let domesticBudget = Math.max(0, remainingBudget - nonLeagueGlobalQuota);

  if (domesticBudget > 0 && aiClubsAll.length > 0) {
    // Group clubs by country code so EVERY nation gets a proportional share of new regens
    const clubsByCountry = new Map<string, Club[]>();
    for (const c of aiClubsAll) {
      const code = getCountryByLeagueId(c.leagueId).code;
      const list = clubsByCountry.get(code) ?? [];
      list.push(c);
      clubsByCountry.set(code, list);
    }

    const countryEntries = Array.from(clubsByCountry.entries());
    const totalAiClubs = aiClubsAll.length;

    for (const [, countryClubs] of countryEntries) {
      if (domesticBudget <= 0) break;
      // Proportional share + floor of at least 4 youth regens per country
      const share = Math.min(
        domesticBudget,
        Math.max(4, Math.round((countryClubs.length / totalAiClubs) * targetTotalNew * 0.65))
      );
      const shuffled = [...countryClubs].sort(() => Math.random() - 0.5);

      for (let i = 0; i < share && domesticBudget > 0; i++) {
        const refClub = shuffled[i % shuffled.length];
        const sq = squadMap.get(refClub.id) ?? [];
        const isActive = !activeLeagueIds || activeLeagueIds.has(refClub.leagueId);
        // Place ~65% directly into clubs with room (< AI_MAX_SQUAD_SIZE = 32), ~35% into national Free Agent pool
        const placeInClub = sq.length < AI_MAX_SQUAD_SIZE && (isActive ? Math.random() < 0.7 : Math.random() < 0.6);
        const pos = placeInClub ? pickNeededPositionForSquad(sq) : undefined;
        const refCountry = getCountryByLeagueId(refClub.leagueId);
        const allowDiaspora = !placeInClub || getForeignPlayerLimit(refClub.leagueId) >= 15;
        const regenNat = rollAcademyOrClubNationality(refCountry.fifaCode, allowDiaspora);
        const clubUsedNames = placeInClub ? new Set(sq.map((p) => p.name)) : undefined;
        const regen = createRegenPlayer(
          placeInClub ? refClub.id : null,
          refClub.leagueId,
          refClub.reputation,
          Math.max(3, refClub.facilities.academy),
          season,
          pos,
          16 + Math.floor(Math.random() * 5), // 16-20
          undefined,
          regenNat,
          clubUsedNames
        );
        players.push(regen);
        if (placeInClub) {
          sq.push(regen);
          squadMap.set(refClub.id, sq);
        }
        created += 1;
        domesticBudget -= 1;
        remainingBudget -= 1;
      }
    }
  }

  // 3b) Spawn weighted U21 Free Agents & Wonderkids from top non-league nations (BRA, ARG, CAF, CONCACAF)
  const globalFaUsedNames = new Set<string>();
  for (let i = 0; i < nonLeagueGlobalQuota && remainingBudget > 0; i++) {
    const tier = i === 0 ? 'ELITE_WONDERKID' : i <= 3 ? 'SLEEPER_WONDERKID' : undefined;
    const regen = createNonLeagueGlobalRegen(
      season,
      undefined,
      17 + Math.floor(Math.random() * 5),
      tier,
      globalFaUsedNames
    );
    globalFaUsedNames.add(regen.name);
    players.push(regen);
    created += 1;
    remainingBudget -= 1;
  }

  // 4) Top up any remaining budget into U21 Free Agents across all countries + non-league nations
  while (remainingBudget > 0 && aiClubsAll.length > 0) {
    if (Math.random() < 0.25) {
      const regen = createNonLeagueGlobalRegen(
        season,
        undefined,
        17 + Math.floor(Math.random() * 5),
        undefined,
        globalFaUsedNames
      );
      globalFaUsedNames.add(regen.name);
      players.push(regen);
    } else {
      const refClub = aiClubsAll[Math.floor(Math.random() * aiClubsAll.length)];
      const refCountry = getCountryByLeagueId(refClub.leagueId);
      const regenNat = rollAcademyOrClubNationality(refCountry.fifaCode, true);
      const regen = createRegenPlayer(
        null,
        refClub.leagueId,
        refClub.reputation,
        Math.max(4, refClub.facilities.academy),
        season,
        undefined,
        17 + Math.floor(Math.random() * 5),
        undefined,
        regenNat,
        globalFaUsedNames
      );
      globalFaUsedNames.add(regen.name);
      players.push(regen);
    }
    created += 1;
    remainingBudget -= 1;
  }

  // 5) Cap surplus older Free Agents (keep max 650 Free Agents globally across all ~47 nations)
  const MAX_FREE_AGENTS = 650;
  const allFAs = players.filter((p) => p.clubId === null);
  if (allFAs.length > MAX_FREE_AGENTS) {
    const excess = allFAs.length - MAX_FREE_AGENTS;
    const toDrop = new Set(
      allFAs
        .filter((p) => p.age >= 24)
        .sort((a, b) => a.overall - b.overall || b.age - a.age)
        .slice(0, excess)
        .map((p) => p.id)
    );
    if (toDrop.size > 0) {
      let writeIdx = 0;
      for (let i = 0; i < players.length; i++) {
        if (!toDrop.has(players[i].id)) {
          players[writeIdx++] = players[i];
        }
      }
      players.length = writeIdx;
    }
  }

  return created;
}

// ---------------------------------------------------------------------------

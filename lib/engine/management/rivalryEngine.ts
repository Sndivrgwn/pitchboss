import { CURATED_RIVALRIES } from '@/lib/constants/rivalries';
import type { Club } from '@/lib/types/game';

export type DerbyType = 'HISTORICAL' | 'LOCAL_CITY' | 'COMPETITIVE';

export interface DerbyInfo {
  isDerby: boolean;
  type?: DerbyType;
  nameId?: string;
  nameEn?: string;
  intensity: 0 | 1 | 2 | 3;
}

export interface DynamicRivalryRecord {
  clubA: string;
  clubB: string;
  score: number;
  clashes: number;
  lastSeason: string;
}

export interface DerbyMatchModifiers {
  attendanceBonusPct: number; // +0.15..0.28
  foulCardMult: number; // 1.25..1.35
  staminaDrainMult: number; // 1.10..1.15
  gritEqualizerFactor: number; // 0.16..0.22 (reduces raw OVR gap)
  fanMoodMult: number; // 2.0
  boardConfidenceMult: number; // 1.5..2.0
  winXpBonus: number; // 30..50
}

export interface ClubRivalSummary {
  clubId: string;
  clubName: string;
  type: DerbyType;
  nameId: string;
  nameEn: string;
  intensity: 1 | 2 | 3;
}

export function makeRivalryPairKey(clubAId: string, clubBId: string): string {
  return clubAId < clubBId ? `${clubAId}::${clubBId}` : `${clubBId}::${clubAId}`;
}

function matchesAnyPattern(clubName: string, patterns: string[]): boolean {
  const norm = clubName.toLowerCase().trim();
  return patterns.some((p) => {
    const pat = p.toLowerCase().trim();
    // Avoid false-positive short matches like "inter" matching "internacional" if another club exists,
    // while keeping "inter milan" or exact word boundaries safe.
    if (pat.length <= 4) {
      const regex = new RegExp(`(^|\\s|-)${pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s|-)`, 'i');
      return regex.test(norm);
    }
    return norm.includes(pat);
  });
}

function normalizeCity(city?: string): string {
  return (city ?? '')
    .toLowerCase()
    .replace(/^(kota|kab\.?|kabupaten|city of)\s+/i, '')
    .trim();
}

/**
 * Hybrid 3-layer derby detector:
 * 1. Curated historical derbies (AFC & UEFA iconic clashes)
 * 2. Automatic Local City Derby (same city & same league — works for Custom Clubs too!)
 * 3. Dynamic Competitive Rivalry (born from close title races or cup finals across seasons)
 */
export function detectMatchDerby(
  homeClub: Club | undefined,
  awayClub: Club | undefined,
  dynamicRivalries?: Record<string, DynamicRivalryRecord>
): DerbyInfo {
  if (!homeClub || !awayClub || homeClub.id === awayClub.id) {
    return { isDerby: false, intensity: 0 };
  }

  // Layer 1: Curated Historical Derby
  for (const def of CURATED_RIVALRIES) {
    const direct =
      matchesAnyPattern(homeClub.name, def.clubAPatterns) &&
      matchesAnyPattern(awayClub.name, def.clubBPatterns);
    const reverse =
      matchesAnyPattern(homeClub.name, def.clubBPatterns) &&
      matchesAnyPattern(awayClub.name, def.clubAPatterns);
    if (direct || reverse) {
      return {
        isDerby: true,
        type: 'HISTORICAL',
        nameId: def.nameId,
        nameEn: def.nameEn,
        intensity: def.intensity,
      };
    }
  }

  // Layer 2: Automatic Local City Derby (same city & same league)
  const cityA = normalizeCity(homeClub.city);
  const cityB = normalizeCity(awayClub.city);
  if (cityA.length >= 3 && cityA === cityB && homeClub.leagueId === awayClub.leagueId) {
    const displayCity = homeClub.city?.trim() || awayClub.city?.trim() || 'Lokal';
    return {
      isDerby: true,
      type: 'LOCAL_CITY',
      nameId: `Derbi ${displayCity}`,
      nameEn: `${displayCity} Derby`,
      intensity: 2,
    };
  }

  // Layer 3: Dynamic Competitive Rivalry
  if (dynamicRivalries) {
    const key = makeRivalryPairKey(homeClub.id, awayClub.id);
    const rec = dynamicRivalries[key];
    if (rec && rec.score >= 2) {
      return {
        isDerby: true,
        type: 'COMPETITIVE',
        nameId: rec.score >= 4 ? 'Rivalitas Sengit' : 'Rival Gelar',
        nameEn: rec.score >= 4 ? 'Fierce Rivalry' : 'Title Rivalry',
        intensity: rec.score >= 4 ? 3 : 2,
      };
    }
  }

  return { isDerby: false, intensity: 0 };
}

export function getDerbyMatchModifiers(derby: DerbyInfo): DerbyMatchModifiers | null {
  if (!derby.isDerby || derby.intensity === 0) return null;
  if (derby.intensity === 3) {
    return {
      attendanceBonusPct: 0.25,
      foulCardMult: 1.35,
      staminaDrainMult: 1.15,
      gritEqualizerFactor: 0.22,
      fanMoodMult: 2.0,
      boardConfidenceMult: 1.85,
      winXpBonus: 50,
    };
  }
  if (derby.intensity === 2) {
    return {
      attendanceBonusPct: 0.18,
      foulCardMult: 1.28,
      staminaDrainMult: 1.12,
      gritEqualizerFactor: 0.18,
      fanMoodMult: 2.0,
      boardConfidenceMult: 1.6,
      winXpBonus: 40,
    };
  }
  return {
    attendanceBonusPct: 0.15,
    foulCardMult: 1.22,
    staminaDrainMult: 1.1,
    gritEqualizerFactor: 0.15,
    fanMoodMult: 1.75,
    boardConfidenceMult: 1.45,
    winXpBonus: 30,
  };
}

/**
 * Increments dynamic competitive rivalry between two clubs (e.g., tight title race
 * or domestic/continental cup final clash).
 */
export function recordCompetitiveRivalryClash(
  dynamicRivalries: Record<string, DynamicRivalryRecord>,
  clubAId: string,
  clubBId: string,
  season: string,
  scoreDelta = 1
): Record<string, DynamicRivalryRecord> {
  if (!clubAId || !clubBId || clubAId === clubBId) return dynamicRivalries;
  const key = makeRivalryPairKey(clubAId, clubBId);
  const existing = dynamicRivalries[key];
  const nextScore = Math.min(6, (existing?.score ?? 0) + scoreDelta);
  return {
    ...dynamicRivalries,
    [key]: {
      clubA: clubAId < clubBId ? clubAId : clubBId,
      clubB: clubAId < clubBId ? clubBId : clubAId,
      score: nextScore,
      clashes: (existing?.clashes ?? 0) + 1,
      lastSeason: season,
    },
  };
}

/**
 * Lists all active rivals for a club (curated, same-city, and dynamic) for UI display.
 */
export function getClubActiveRivals(
  club: Club,
  allClubs: Club[],
  dynamicRivalries?: Record<string, DynamicRivalryRecord>
): ClubRivalSummary[] {
  const results: ClubRivalSummary[] = [];
  for (const other of allClubs) {
    if (other.id === club.id) continue;
    const derby = detectMatchDerby(club, other, dynamicRivalries);
    if (derby.isDerby && derby.type && derby.intensity > 0) {
      results.push({
        clubId: other.id,
        clubName: other.name,
        type: derby.type,
        nameId: derby.nameId ?? 'Derbi',
        nameEn: derby.nameEn ?? 'Derby',
        intensity: derby.intensity as 1 | 2 | 3,
      });
    }
  }
  return results.sort((a, b) => b.intensity - a.intensity).slice(0, 6);
}

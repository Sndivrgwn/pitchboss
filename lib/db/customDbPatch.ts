import { ALL_COUNTRIES, AFC_COUNTRIES, getCountryByLeagueId } from '@/lib/constants/countries';
import { getDefaultEuropeanCupConfigs } from '@/lib/competition/europeanCupEngine';
import {
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
} from '@/lib/engine/managementEngine';
import type { AfcTournament } from '@/lib/competition/afcContinentalEngine';
import type {
  AfcCompetitionId,
  Club,
  ContinentalTournamentConfig,
  DomesticCupConfig,
  League,
  PitchBossDatabase,
  Player,
  PlayerStats,
  Position,
} from '@/lib/types/game';
import { POSITION_ZONE } from '@/lib/utils/positions';

export const INSTANT_BANKRUPTCY_THRESHOLD_EUR = -20_000_000;
export const MAX_DOMESTIC_CUPS_PER_COUNTRY = 6;

export type EditableClubPatch = Partial<Omit<Club, 'id' | 'budget'>>;
export type EditablePlayerPatch = Partial<Omit<Player, 'id' | 'wage'>>;

export interface CustomDbPatch {
  version: number;
  updatedAt: string;
  leagueOverrides: Record<string, Partial<League>>;
  cupConfigs: Record<string, DomesticCupConfig[]>;
  continentalConfigs?: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>>;
  clubOverrides: Record<string, EditableClubPatch>;
  addedClubs: Club[];
  playerOverrides: Record<string, EditablePlayerPatch>;
  addedPlayers: Player[];
}

export function createEmptyCustomDbPatch(): CustomDbPatch {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    leagueOverrides: {},
    cupConfigs: {},
    continentalConfigs: {},
    clubOverrides: {},
    addedClubs: [],
    playerOverrides: {},
    addedPlayers: [],
  };
}

export function isPatchNonEmpty(patch: CustomDbPatch | null | undefined): boolean {
  if (!patch) return false;
  return (
    Object.keys(patch.leagueOverrides ?? {}).length > 0 ||
    Object.keys(patch.cupConfigs ?? {}).length > 0 ||
    Object.keys(patch.continentalConfigs ?? {}).length > 0 ||
    Object.keys(patch.clubOverrides ?? {}).length > 0 ||
    (patch.addedClubs?.length ?? 0) > 0 ||
    Object.keys(patch.playerOverrides ?? {}).length > 0 ||
    (patch.addedPlayers?.length ?? 0) > 0
  );
}

export function getNonLeagueId(countryCode: string): string {
  return `${countryCode}-non-league`;
}

export function isNonLeagueId(leagueId: string): boolean {
  return leagueId.endsWith('-non-league');
}

export function getDefaultDomesticCups(countryCode: string): DomesticCupConfig[] {
  const euroCups = getDefaultEuropeanCupConfigs(countryCode);
  if (euroCups.length > 0) {
    return euroCups.slice(0, MAX_DOMESTIC_CUPS_PER_COUNTRY);
  }
  const ct = ALL_COUNTRIES.find((c) => c.code === countryCode) ?? AFC_COUNTRIES[0];
  return [
    {
      id: `${ct.code}-cup-1`,
      countryCode: ct.code,
      name: ct.domesticCupName,
      format: 'KNOCKOUT_SINGLE',
      eligibility: 'ALL_TIERS',
      prizeEur: ct.cupPrizeEur,
    },
  ];
}

function dedupeCupConfigs(configs: DomesticCupConfig[]): DomesticCupConfig[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: DomesticCupConfig[] = [];
  for (const cfg of configs) {
    const idKey = cfg.id.trim().toLowerCase();
    const nameKey = cfg.name.trim().toLowerCase();
    if (seenIds.has(idKey) || seenNames.has(nameKey)) continue;
    seenIds.add(idKey);
    seenNames.add(nameKey);
    out.push(cfg);
  }
  return out.slice(0, MAX_DOMESTIC_CUPS_PER_COUNTRY);
}

export function getEffectiveDomesticCups(
  countryCode: string,
  patch?: CustomDbPatch | null,
  savedConfigs?: Record<string, DomesticCupConfig[]>
): DomesticCupConfig[] {
  const fromSaved = savedConfigs?.[countryCode];
  if (fromSaved !== undefined) return dedupeCupConfigs(fromSaved);
  const fromPatch = patch?.cupConfigs?.[countryCode];
  if (fromPatch !== undefined) return dedupeCupConfigs(fromPatch);
  return dedupeCupConfigs(getDefaultDomesticCups(countryCode));
}

/**
 * Safely applies cosmetic & structural (anti-cheat) DB Editor overrides to an already-running career save:
 * - Leagues: name, logo, promotion/relegation spots ONLY (prize money stays locked!)
 * - Domestic Cups: add/remove/rename/format cup configs (takes full effect next season; prize capped to country default)
 * - Clubs: name, shortCode, city, stadiumName, colors, logo ONLY (reputation, stadiumCapacity, budget, leagueId, tactics locked!)
 * - Players: name, nationality, position, secondaryPositions ONLY (OVR, stats, potential, contract, wage locked!)
 */
export function applySafeDbPatchToActiveCareer(
  current: {
    leagues: League[];
    clubs: Club[];
    players: Player[];
    domesticCupConfigs: Record<string, DomesticCupConfig[]>;
    continentalConfigs?: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>>;
    afcTournaments?: AfcTournament[];
  },
  patch: CustomDbPatch
): {
  leagues: League[];
  clubs: Club[];
  players: Player[];
  domesticCupConfigs: Record<string, DomesticCupConfig[]>;
  continentalConfigs: Partial<Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>>;
  afcTournaments: AfcTournament[];
  counts: {
    leagues: number;
    cups: number;
    continental: number;
    clubs: number;
    players: number;
    addedPlayers: number;
  };
} {
  let leaguesUpdated = 0;
  let clubsUpdated = 0;
  let playersUpdated = 0;

  const leagues = current.leagues.map((lg) => {
    const ov = patch.leagueOverrides?.[lg.id];
    if (!ov) return lg;
    leaguesUpdated += 1;
    return {
      ...lg,
      name: ov.name ?? lg.name,
      logoUrl: ov.logoUrl !== undefined ? ov.logoUrl : lg.logoUrl,
      promotionSpots: ov.promotionSpots !== undefined ? ov.promotionSpots : lg.promotionSpots,
      relegationSpots: ov.relegationSpots !== undefined ? ov.relegationSpots : lg.relegationSpots,
    };
  });

  const domesticCupConfigs: Record<string, DomesticCupConfig[]> = {
    ...current.domesticCupConfigs,
  };
  let cupsUpdated = 0;
  for (const [countryCode, cups] of Object.entries(patch.cupConfigs ?? {})) {
    const ct = ALL_COUNTRIES.find((c) => c.code === countryCode);
    const defaultPrize = ct?.cupPrizeEur ?? 150_000;
    const prevById = new Map((current.domesticCupConfigs[countryCode] ?? []).map((c) => [c.id, c]));
    domesticCupConfigs[countryCode] = cups
      .slice(0, MAX_DOMESTIC_CUPS_PER_COUNTRY)
      .map((c) => ({
        ...c,
        prizeEur: prevById.get(c.id)?.prizeEur ?? defaultPrize,
      }));
    cupsUpdated += 1;
  }

  const clubs = current.clubs.map((c) => {
    const ov = patch.clubOverrides?.[c.id];
    if (!ov) return c;
    clubsUpdated += 1;
    return {
      ...c,
      name: ov.name ?? c.name,
      shortCode: ov.shortCode ?? c.shortCode,
      city: ov.city !== undefined ? ov.city : c.city,
      stadiumName: ov.stadiumName !== undefined ? ov.stadiumName : c.stadiumName,
      primaryColor: ov.primaryColor ?? c.primaryColor,
      secondaryColor: ov.secondaryColor ?? c.secondaryColor,
      logoUrl: ov.logoUrl !== undefined ? ov.logoUrl : c.logoUrl,
    };
  });

  const players = current.players.map((p) => {
    const ov = patch.playerOverrides?.[p.id];
    if (!ov) return p;
    playersUpdated += 1;
    return {
      ...p,
      name: ov.name ?? p.name,
      age: ov.age !== undefined ? Math.max(15, Math.min(45, ov.age)) : p.age,
      nationality: ov.nationality ?? p.nationality,
      position: ov.position ?? p.position,
      secondaryPositions: ov.secondaryPositions ?? p.secondaryPositions,
    };
  });

  // Allow adding brand-new players into the active career (never overwriting existing player IDs)
  const existingPlayerIds = new Set(players.map((p) => p.id));
  const validClubIds = new Set(clubs.map((c) => c.id));
  let addedPlayersCount = 0;
  for (const np of patch.addedPlayers ?? []) {
    if (!np || existingPlayerIds.has(np.id)) continue;
    const ovr = Math.max(30, Math.min(99, Math.round(np.overall)));
    const pot = Math.max(ovr, Math.min(99, Math.round(np.potential)));
    const age = Math.max(15, Math.min(45, Math.round(np.age)));
    const mv =
      np.marketValue > 0 ? np.marketValue : computeGlobalMarketValue(ovr, age, np.position);
    const wage = computeRealisticWeeklyWage(mv, ovr);
    const clubId = np.clubId && validClubIds.has(np.clubId) ? np.clubId : null;
    players.push({
      ...np,
      clubId,
      age,
      overall: ovr,
      potential: pot,
      basePotential: pot,
      marketValue: mv,
      wage,
    });
    existingPlayerIds.add(np.id);
    addedPlayersCount += 1;
  }

  // Safe cosmetic updates to continental tournaments (name, shortName, logoUrl ONLY — prizes/format locked!)
  const continentalConfigs: Partial<
    Record<AfcCompetitionId, Partial<ContinentalTournamentConfig>>
  > = { ...(current.continentalConfigs ?? {}) };
  let continentalUpdated = 0;
  for (const [cidKey, ov] of Object.entries(patch.continentalConfigs ?? {})) {
    const cid = cidKey as AfcCompetitionId;
    if (!ov) continue;
    const prev = continentalConfigs[cid] ?? {};
    const safeOv: Partial<ContinentalTournamentConfig> = { ...prev };
    let touched = false;
    if (ov.name !== undefined) {
      safeOv.name = ov.name;
      touched = true;
    }
    if (ov.shortName !== undefined) {
      safeOv.shortName = ov.shortName;
      touched = true;
    }
    if (ov.logoUrl !== undefined) {
      safeOv.logoUrl = ov.logoUrl;
      touched = true;
    }
    if (touched) {
      continentalConfigs[cid] = safeOv;
      continentalUpdated += 1;
    }
  }

  const afcTournaments: AfcTournament[] = (current.afcTournaments ?? []).map((t) => {
    const ov = continentalConfigs[t.id];
    if (!ov) return t;
    return {
      ...t,
      name: ov.name ?? t.name,
      shortName: ov.shortName ?? t.shortName,
      logoUrl: ov.logoUrl !== undefined ? ov.logoUrl : t.logoUrl,
    };
  });

  return {
    leagues,
    clubs,
    players,
    domesticCupConfigs,
    continentalConfigs,
    afcTournaments,
    counts: {
      leagues: leaguesUpdated,
      cups: cupsUpdated,
      continental: continentalUpdated,
      clubs: clubsUpdated,
      players: playersUpdated,
      addedPlayers: addedPlayersCount,
    },
  };
}

/**
 * Computes realistic automatic starting budget for a newly created club (anti-cheat: not user-editable).
 */
export function computeAutoBudgetForNewClub(leagueId: string, reputation: number): number {
  const isTier1 = leagueId.endsWith('-liga-1');
  const isNonLeague = isNonLeagueId(leagueId);
  const rep = Math.max(40, Math.min(95, reputation));
  if (isNonLeague) {
    return Math.round((150_000 + Math.max(0, rep - 45) * 12_000) / 10_000) * 10_000;
  }
  if (isTier1) {
    return Math.round((600_000 + Math.max(0, rep - 55) * 85_000) / 25_000) * 25_000;
  }
  return Math.round((250_000 + Math.max(0, rep - 50) * 25_000) / 10_000) * 10_000;
}

/**
 * Computes OVR from position + 4-stat profile (matches PitchBoss match engine weighting).
 */
export function computeOverallFromStats(position: Position, stats: PlayerStats): number {
  const zone = POSITION_ZONE[position];
  let raw: number;
  if (zone === 'GK') {
    raw = stats.gk * 0.85 + stats.def * 0.1 + stats.mid * 0.05;
  } else if (zone === 'DEF') {
    raw = stats.def * 0.65 + stats.mid * 0.25 + stats.atk * 0.1;
  } else if (zone === 'MID') {
    raw = stats.mid * 0.58 + stats.atk * 0.22 + stats.def * 0.2;
  } else {
    raw = stats.atk * 0.68 + stats.mid * 0.24 + stats.def * 0.08;
  }
  return Math.max(30, Math.min(99, Math.round(raw)));
}

/**
 * Generates balanced default stats for a given position and target OVR.
 */
export function computeStatsFromOverall(position: Position, targetOvr: number): PlayerStats {
  const ovr = Math.max(30, Math.min(99, Math.round(targetOvr)));
  const clamp = (v: number) => Math.max(15, Math.min(99, Math.round(v)));
  const zone = POSITION_ZONE[position];
  if (zone === 'GK') {
    return {
      atk: clamp(ovr - 38),
      mid: clamp(ovr - 24),
      def: clamp(ovr - 18),
      gk: clamp(ovr + 2),
    };
  }
  if (zone === 'DEF') {
    return {
      atk: clamp(ovr - 16),
      mid: clamp(ovr - 7),
      def: clamp(ovr + 3),
      gk: clamp(20),
    };
  }
  if (zone === 'MID') {
    return {
      atk: clamp(ovr - 5),
      mid: clamp(ovr + 2),
      def: clamp(ovr - 6),
      gk: clamp(20),
    };
  }
  return {
    atk: clamp(ovr + 3),
    mid: clamp(ovr - 6),
    def: clamp(ovr - 20),
    gk: clamp(20),
  };
}

/**
 * Proportionally scales a player's existing ATK/MID/DEF/GK when OVR is edited in DB Editor.
 */
export function scaleStatsToOverall(
  position: Position,
  currentStats: PlayerStats,
  targetOverall: number
): PlayerStats {
  const curOvr = computeOverallFromStats(position, currentStats);
  const delta = Math.round(targetOverall) - curOvr;
  if (delta === 0) return { ...currentStats };

  const clamp = (v: number) => Math.max(15, Math.min(99, Math.round(v)));
  const zone = POSITION_ZONE[position];
  if (zone === 'GK') {
    return {
      atk: clamp(currentStats.atk + delta * 0.35),
      mid: clamp(currentStats.mid + delta * 0.5),
      def: clamp(currentStats.def + delta * 0.6),
      gk: clamp(currentStats.gk + delta * 1.05),
    };
  }
  return {
    atk: clamp(currentStats.atk + delta * (zone === 'ATK' ? 1.05 : zone === 'MID' ? 0.9 : 0.7)),
    mid: clamp(currentStats.mid + delta * (zone === 'MID' ? 1.05 : 0.85)),
    def: clamp(currentStats.def + delta * (zone === 'DEF' ? 1.05 : zone === 'MID' ? 0.85 : 0.6)),
    gk: currentStats.gk,
  };
}

/**
 * Applies a Global CustomDbPatch on top of a loaded PitchBossDatabase (non-mutating).
 * Enforces anti-cheat rules:
 * - Club budgets from overrides are ignored (only base budget or auto-computed budget for new clubs).
 * - Player wages are ALWAYS recomputed from OVR, age, and leagueId.
 */
export function applyCustomDbPatch(
  baseDb: PitchBossDatabase,
  patch: CustomDbPatch | null | undefined
): PitchBossDatabase {
  if (!isPatchNonEmpty(patch) || !patch) {
    return baseDb;
  }

  // 1. Leagues (immutable fast path: zero structuredClone on untouched items)
  const hasLeagueOverrides = Object.keys(patch.leagueOverrides ?? {}).length > 0;
  const leagues: League[] = hasLeagueOverrides
    ? baseDb.leagues.map((l) => {
        const ov = patch.leagueOverrides[l.id];
        if (!ov) return l;
        return {
          ...l,
          ...ov,
          id: l.id,
        };
      })
    : baseDb.leagues;

  // 2. Clubs (base + overrides without budget + addedClubs)
  const hasClubOverrides = Object.keys(patch.clubOverrides ?? {}).length > 0;
  const hasAddedClubs = (patch.addedClubs?.length ?? 0) > 0;
  let clubs: Club[] =
    hasClubOverrides || hasAddedClubs
      ? baseDb.clubs.map((c) => {
          const ov = patch.clubOverrides[c.id];
          if (!ov) return c;
          return {
            ...c,
            ...ov,
            id: c.id,
            budget: c.budget, // Anti-cheat: never allow budget override on existing clubs
            facilities: ov.facilities ? { ...c.facilities, ...ov.facilities } : c.facilities,
          };
        })
      : baseDb.clubs;

  if (hasAddedClubs) {
    const existingClubIds = new Set(clubs.map((c) => c.id));
    for (const added of patch.addedClubs ?? []) {
      if (existingClubIds.has(added.id)) continue;
      const ov = patch.clubOverrides[added.id];
      const leagueId = ov?.leagueId ?? added.leagueId;
      const reputation = ov?.reputation ?? added.reputation;
      const budget = computeAutoBudgetForNewClub(leagueId, reputation);
      clubs.push({
        ...added,
        ...(ov ?? {}),
        id: added.id,
        budget,
        wageBudget: Math.max(15_000, Math.round((budget * 0.015) / 500) * 500),
      });
      existingClubIds.add(added.id);
    }
  }

  // Rebalance Indonesia Liga 2 groups cleanly ONLY if clubs changed
  let finalLeagues = leagues;
  if (hasClubOverrides || hasAddedClubs) {
    const liga2Idx = leagues.findIndex((l) => l.id === 'idn-liga-2');
    const liga2 = liga2Idx >= 0 ? leagues[liga2Idx] : undefined;
    if (liga2 && liga2.groups && liga2.groups.length === 2) {
      const l2Clubs = clubs.filter((c) => c.leagueId === 'idn-liga-2');
      const half = Math.ceil(l2Clubs.length / 2);
      const westIds = l2Clubs.slice(0, half).map((c) => c.id);
      const eastIds = l2Clubs.slice(half).map((c) => c.id);
      const westSet = new Set(westIds);
      const g0 = { ...liga2.groups[0], clubIds: westIds };
      const g1 = { ...liga2.groups[1], clubIds: eastIds };
      finalLeagues = leagues.map((l, idx) =>
        idx === liga2Idx ? { ...l, groups: [g0, g1] } : l
      );
      clubs = clubs.map((c) =>
        c.leagueId === 'idn-liga-2'
          ? { ...c, groupId: westSet.has(c.id) ? g0.id : g1.id }
          : c
      );
    }
  }

  // 3. Players (O(1) pass-through when no player edits exist — avoids cloning 15,000+ players!)
  const hasPlayerOverrides = Object.keys(patch.playerOverrides ?? {}).length > 0;
  const hasAddedPlayers = (patch.addedPlayers?.length ?? 0) > 0;
  let players: Player[] = baseDb.players;

  if (hasPlayerOverrides || hasAddedPlayers) {
    players = baseDb.players.map((p) => {
      const ov = patch.playerOverrides[p.id];
      if (!ov) return p;
      const merged: Player = {
        ...p,
        ...ov,
        id: p.id,
        stats: ov.stats ? { ...p.stats, ...ov.stats } : p.stats,
      };
      if (
        ov.marketValue === undefined &&
        (ov.overall !== undefined || ov.age !== undefined || ov.position !== undefined)
      ) {
        merged.marketValue = computeGlobalMarketValue(merged.overall, merged.age, merged.position);
      }
      merged.wage = computeRealisticWeeklyWage(merged.marketValue, merged.overall);
      return merged;
    });

    if (hasAddedPlayers) {
      const existingPlayerIds = new Set(players.map((p) => p.id));
      for (const added of patch.addedPlayers ?? []) {
        if (existingPlayerIds.has(added.id)) continue;
        const ov = patch.playerOverrides[added.id];
        const merged: Player = {
          ...added,
          ...(ov ?? {}),
          id: added.id,
        };
        merged.wage = computeRealisticWeeklyWage(merged.marketValue, merged.overall);
        players.push(merged);
        existingPlayerIds.add(added.id);
      }
    }
  }

  return {
    ...baseDb,
    leagues: finalLeagues,
    clubs,
    players,
  };
}

/**
 * Compresses an uploaded image file to a small <=128x128 WebP/PNG data URL for lightweight IndexedDB storage.
 */
export function compressImageToDataUrl(file: File, maxSize = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // Prefer WebP for tiny size with alpha transparency; fallback to PNG
        const webp = canvas.toDataURL('image/webp', 0.85);
        if (webp.startsWith('data:image/webp')) {
          resolve(webp);
        } else {
          resolve(canvas.toDataURL('image/png'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates a realistic 23-player squad for a brand-new club created in DB Editor.
 */
export function generateStarterSquadForNewClub(
  club: Club,
  season: string
): Player[] {
  const country = getCountryByLeagueId(club.leagueId);
  const nat = country.fifaCode;
  const positions: Position[] = [
    'GK', 'GK', 'GK',
    'CB', 'CB', 'CB', 'CB', 'LB', 'LB', 'RB', 'RB',
    'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM',
    'LW', 'RW', 'LM', 'RM', 'ST', 'ST',
  ];
  const baseOvr = Math.max(46, Math.min(82, club.reputation - 2));
  return positions.map((pos, idx) => {
    const spread = Math.round((Math.random() - 0.45) * 8);
    const ovr = Math.max(45, Math.min(88, baseOvr + spread));
    const age = 18 + Math.floor(Math.random() * 14);
    const pot = Math.min(94, Math.max(ovr, ovr + (age <= 22 ? 6 + Math.floor(Math.random() * 8) : 2)));
    const stats = computeStatsFromOverall(pos, ovr);
    const mv = computeGlobalMarketValue(ovr, age, pos);
    const wage = computeRealisticWeeklyWage(mv, ovr);
    return {
      id: `custom-p-${club.id}-${idx + 1}-${Date.now().toString(36)}`,
      clubId: club.id,
      name: `${club.shortCode} Player ${idx + 1}`,
      age,
      nationality: nat,
      position: pos,
      secondaryPositions: [],
      adaptability: 55 + Math.floor(Math.random() * 30),
      stats,
      overall: ovr,
      potential: pot,
      basePotential: pot,
      growthRate: age <= 21 ? 'FAST' : 'STANDARD',
      stamina: 92,
      morale: 75,
      form: 70,
      marketValue: mv,
      wage,
      contractYears: 2 + Math.floor(Math.random() * 3),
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
  });
}

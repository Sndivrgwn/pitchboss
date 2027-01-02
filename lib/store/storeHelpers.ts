import {
  computeAfcCoefficientRankings,
} from '@/lib/competition/afcCoefficientEngine';
import {
  type AfcTournament,
} from '@/lib/competition/afcContinentalEngine';

import {
  type UefaTournament,
} from '@/lib/competition/uefaContinentalEngine';

import {
  AFC_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
  getCountryLeagueIds,
} from '@/lib/constants/countries';

import { FORMATIONS } from '@/lib/constants/formations';

import {
  type ClubSeasonFinishEntry,
  type SaveSlotRecord,
} from '@/lib/db/dexie';
import {
  getNonLeagueId,
} from '@/lib/db/customDbPatch';
import {
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
  ensurePlayerPotentialMetadata,
  getForeignPlayerLimit,
  getForeignQuotaRules,
  isForeignPlayer,
  isScoutSeasonStillValid,
  type AutoPickMode,
  type ClubSeasonSpend,
  type LeagueChampionRecord,
  type ManagerProfile,
  type PlayerClubHistoryEntry,
  type ScoutReport,
  type TransferNewsItem,
} from '@/lib/engine/managementEngine';
import {
  buildPureBestLineupForClub,
  pickClubNaturalFormation,
} from '@/lib/engine/matchEngine';
import {
  type Club,
  type Fixture,
  type FormationId,
  type League,
  type Player,
} from '@/lib/types/game';
import {
  getEffectiveSlotRating,
  getPositionFit,
} from '@/lib/utils/positions';
import type {
  GameSettings,
  GameState,
  ThemeMode,
} from './types';

const SETTINGS_KEY = 'pitchboss_settings_v1';

export function loadStoredSettings(): GameSettings {
  if (typeof window === 'undefined') {
    return { language: 'id', currency: 'IDR', theme: 'light' };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { language: 'id', currency: 'IDR', theme: 'light' };
    const parsed = JSON.parse(raw);
    return {
      language: parsed.language === 'en' ? 'en' : 'id',
      currency: ['EUR', 'GBP', 'USD', 'IDR'].includes(parsed.currency) ? parsed.currency : 'IDR',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return { language: 'id', currency: 'IDR', theme: 'light' };
  }
}

export function saveStoredSettings(s: GameSettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

export function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function hasPendingUserAfcMatch(
  afcTournaments: AfcTournament[],
  currentMatchday: number,
  userClubId: string | null
): boolean {
  if (!userClubId) return false;
  return afcTournaments.some((t) =>
    t.matches.some(
      (m) =>
        !m.played &&
        m.matchdayTrigger === currentMatchday &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    )
  );
}

export function buildBestLineupForClub(
  formation: FormationId,
  squad: Player[],
  leagueId: string,
  registeredForeignSet?: Set<string>,
  unlimitedForeign = false,
  mode: AutoPickMode = 'OVR'
): { lineup: Record<string, string>; bench: string[] } {
  const slots = FORMATIONS[formation].slots;
  const rules = getForeignQuotaRules(leagueId);
  const eligible = squad.filter((p) => {
    if (p.injuryWeeks > 0 || p.suspendedMatches > 0) return false;
    if (
      !unlimitedForeign &&
      registeredForeignSet &&
      isForeignPlayer(p.nationality, leagueId) &&
      !registeredForeignSet.has(p.id)
    ) {
      return false;
    }
    return true;
  });
  const pool = eligible.length >= 11 ? eligible : squad;
  const used = new Set<string>();
  const lineup: Record<string, string> = {};
  let foreignInXI = 0;

  const scoreForMode = (p: Player, slotPos: Player['position']): number => {
    const eff = getEffectiveSlotRating(p, slotPos);
    switch (mode) {
      case 'FRESHNESS':
        // Strongly prioritize fresh players while still respecting position fit
        return eff * 0.58 + p.stamina * 0.62;
      case 'YOUTH':
        // Strongly prioritize young players & wonderkids while keeping position sanity
        return eff * 0.58 + Math.max(0, 34 - p.age) * 2.4 + Math.max(0, p.potential - p.overall) * 0.6;
      case 'FORM': {
        const ratingBonus = p.seasonStats.avgRating > 0 ? (p.seasonStats.avgRating - 6.0) * 10 : 0;
        return eff * 0.58 + p.form * 0.35 + p.morale * 0.12 + ratingBonus;
      }
      case 'BALANCED': {
        // Rotate tired players automatically so starters rest before hitting extreme fatigue
        const tiredPenalty = p.stamina < 55 ? -22 : p.stamina < 65 ? -12 : p.stamina < 72 ? -5 : 0;
        return eff * 0.72 + p.stamina * 0.24 + p.form * 0.14 + tiredPenalty;
      }
      case 'LEAST_PLAYED': {
        // Strictly respect formation fit: only pick NATURAL (green), SECONDARY (blue), or ADEQUATE (orange).
        // Never pick OUT_OF_POSITION / EMERGENCY_GK (red) unless no valid fit exists.
        const fit = getPositionFit(p, slotPos).fit;
        if (fit === 'OUT_OF_POSITION' || fit === 'EMERGENCY_GK') {
          return -10_000 + eff;
        }
        const fitBonus = fit === 'NATURAL' ? 12 : fit === 'SECONDARY' ? 6 : 0;
        const apps = p.seasonStats.appearances;
        const starts = p.seasonStats.starts ?? apps;
        return 1_000 + fitBonus + eff * 0.4 - apps * 14 - starts * 4;
      }
      case 'OVR':
      default:
        return eff;
    }
  };

  for (const slot of slots) {
    let best: Player | undefined;
    let bestScore = -Infinity;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (!unlimitedForeign && isForeignPlayer(p.nationality, leagueId) && foreignInXI >= rules.maxOnPitch) continue;
      const score = scoreForMode(p, slot.position);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) {
      // Fallback if club genuinely has too few local players
      best = pool.find((p) => !used.has(p.id));
    }
    if (best) {
      lineup[slot.slotKey] = best.id;
      used.add(best.id);
      if (isForeignPlayer(best.nationality, leagueId)) foreignInXI += 1;
    }
  }

  let foreignInMatchday = foreignInXI;
  const bench: string[] = [];
  const benchSort = (a: Player, b: Player) => {
    if (mode === 'YOUTH') return a.age - b.age || b.potential - a.potential;
    if (mode === 'FRESHNESS') return b.stamina - a.stamina || b.overall - a.overall;
    if (mode === 'FORM') return b.form - a.form || b.overall - a.overall;
    if (mode === 'LEAST_PLAYED') {
      return a.seasonStats.appearances - b.seasonStats.appearances || b.overall - a.overall;
    }
    return b.overall - a.overall;
  };
  for (const p of pool.filter((x) => !used.has(x.id)).sort(benchSort)) {
    if (bench.length >= 9) break;
    if (!unlimitedForeign && isForeignPlayer(p.nationality, leagueId) && foreignInMatchday >= rules.maxMatchdaySquad) continue;
    bench.push(p.id);
    if (isForeignPlayer(p.nationality, leagueId)) foreignInMatchday += 1;
  }

  return { lineup, bench };
}

export function incrementSeasonLabel(season: string): string {
  const parts = season.split('/');
  if (parts.length === 2) {
    const y1 = parseInt(parts[0], 10);
    const y2 = parseInt(parts[1], 10);
    if (!Number.isNaN(y1) && !Number.isNaN(y2)) {
      return `${y1 + 1}/${y2 + 1}`;
    }
  }
  return '2026/2027';
}

export function cleanPlayerName(raw: string): string {
  return raw
    .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s*\([^)]*(?:football|soccer|born|pemain|lahir|\d{4})[^)]*\)/gi, '')
    .replace(/[\[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function autoRegisterForeignPlayers(players: Player[], clubId: string, leagueId: string): string[] {
  const limit = getForeignPlayerLimit(leagueId);
  return players
    .filter((p) => p.clubId === clubId && isForeignPlayer(p.nationality, leagueId))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, limit)
    .map((p) => p.id);
}

/**
 * Returns the set of league IDs that should be simulated this season:
 * 1) User's own domestic country leagues (Tier 1 + Tier 2 if any)
 * 2) Any league that has at least one club competing in the current season's AFC main tournaments (ACLE, ACL2, ACGL)
 * Non-simulated leagues remain in the DB and can still qualify via AFC coefficient;
 * once a country enters AFC main stage, its league is automatically simulated that season.
 */
export function getSimulatedLeagueIds(
  leagues: League[],
  clubs: Club[],
  userClubId: string | null,
  afcTournaments: AfcTournament[],
  uefaTournaments: UefaTournament[] = []
): Set<string> {
  const active = new Set<string>();
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  // Always simulate ALL tiers (1..6+) of the user's domestic country
  const userClub = userClubId ? clubMap.get(userClubId) : undefined;
  const userCountry = userClub ? getCountryByLeagueId(userClub.leagueId) : AFC_COUNTRIES[0];
  const activeConfederation = getCountryConfederation(userCountry);
  for (const lid of getCountryLeagueIds(userCountry)) {
    active.add(lid);
  }
  if (userClub) active.add(userClub.leagueId);

  // Full World Mode tiered sim: only full-simulate continental participant leagues in the active confederation;
  // non-active continent runs super-lightweight seasonal resolution to keep CPU & RAM fast.
  if (activeConfederation === 'AFC') {
    for (const tourn of afcTournaments) {
      for (const grp of tourn.groups) {
        for (const cid of grp.clubIds) {
          const c = clubMap.get(cid);
          if (c) active.add(c.leagueId);
        }
      }
    }
  } else {
    for (const tourn of uefaTournaments) {
      for (const cid of tourn.leaguePhaseClubIds) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
      for (const cid of tourn.directClubIds ?? []) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
      for (const cid of tourn.qualifyingPoolClubIds ?? []) {
        const c = clubMap.get(cid);
        if (c) active.add(c.leagueId);
      }
    }
  }

  // Filter to leagues that actually exist
  const existing = new Set(leagues.map((l) => l.id));
  for (const id of Array.from(active)) {
    if (!existing.has(id)) active.delete(id);
  }
  return active;
}

/**
 * Keeps every AI club's stored `tactics.lineup` and `bench` synced to their
 * PURE Best XI (ranked by OVR & position fit, ignoring temporary fatigue) so
 * Club Profile views always display the opponent's genuine Best Starting XI.
 */
// Cached AFC coefficient rankings keyed by object reference (only recomputed when AFC tournaments/coefficients change)
type AfcCoeffArg = Parameters<typeof computeAfcCoefficientRankings>[0];
let cachedAfcCoeffRef: AfcCoeffArg | null = null;
let cachedAfcTournRef: AfcTournament[] | null = null;
let cachedAfcRankings: ReturnType<typeof computeAfcCoefficientRankings> | null = null;

export function getCachedAfcCoefficientRankings(
  afcCoefficients: AfcCoeffArg,
  afcTournaments: AfcTournament[],
  clubs: Club[]
): ReturnType<typeof computeAfcCoefficientRankings> {
  if (
    cachedAfcRankings &&
    cachedAfcCoeffRef === afcCoefficients &&
    cachedAfcTournRef === afcTournaments
  ) {
    return cachedAfcRankings;
  }
  cachedAfcCoeffRef = afcCoefficients;
  cachedAfcTournRef = afcTournaments;
  cachedAfcRankings = computeAfcCoefficientRankings(afcCoefficients, afcTournaments, clubs);
  return cachedAfcRankings;
}

export function syncAllAIBestLineups(
  clubs: Club[],
  players: Player[],
  userClubId?: string | null,
  onlyClubIds?: Set<string>
): void {
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    if (onlyClubIds && !onlyClubIds.has(p.clubId)) continue;
    let arr = byClub.get(p.clubId);
    if (!arr) {
      arr = [];
      byClub.set(p.clubId, arr);
    }
    arr.push(p);
  }
  for (const c of clubs) {
    if (c.id === userClubId) continue;
    if (onlyClubIds && !onlyClubIds.has(c.id)) continue;
    const sq = byClub.get(c.id) ?? [];
    if (sq.length === 0) continue;
    const { lineup, bench } = buildPureBestLineupForClub(c.tactics.formation, sq, c.leagueId);
    c.tactics = {
      ...c.tactics,
      lineup,
      bench,
    };
  }
}

export function normalizeBalancedWages(
  clubs: Club[],
  players: Player[],
  userClubId?: string | null,
  assignAiFormations = false,
  recomputeWages = true
): void {
  // Normalize Market Value (no €256M bloat), Dynamic Potential metadata & OVR-scaled Weekly Wages
  // NOTE: recomputeWages is ONLY true on fresh career initialization so active contracts keep their locked wages!
  for (const p of players) {
    ensurePlayerPotentialMetadata(p);
    p.marketValue = computeGlobalMarketValue(
      p.overall,
      p.age,
      p.position,
      p.potential,
      p.seasonStats.avgRating,
      p.seasonStats.goals + p.seasonStats.assists
    );
    if (recomputeWages || !Number.isFinite(p.wage) || p.wage <= 0) {
      p.wage = computeRealisticWeeklyWage(p.marketValue, p.overall);
    }
  }
  const byClub = new Map<string, Player[]>();
  for (const p of players) {
    if (!p.clubId) continue;
    let arr = byClub.get(p.clubId);
    if (!arr) {
      arr = [];
      byClub.set(p.clubId, arr);
    }
    arr.push(p);
  }
  for (const c of clubs) {
    const clubPlayers = byClub.get(c.id) ?? [];
    const totalWages = clubPlayers.reduce((s, p) => s + p.wage, 0);
    c.wageBudget = Math.max(8000, Math.round((totalWages * 1.35) / 500) * 500);
    if (c.id !== userClubId) {
      const targetForm =
        assignAiFormations && c.tactics.formation === '4-3-3'
          ? pickClubNaturalFormation(c)
          : c.tactics.formation;
      const { lineup, bench } = buildPureBestLineupForClub(
        targetForm,
        clubPlayers,
        c.leagueId
      );
      c.tactics = {
        ...c.tactics,
        formation: targetForm,
        lineup,
        bench,
      };
    }
  }
}

export const SAVE_SCHEMA_VERSION = 2;
export const storeRuntime = {
  persistQueue: Promise.resolve() as Promise<void>,
  initAppPromise: null as Promise<void> | null,
  baseDbLoadPromise: null as Promise<void> | null,
};
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPersistFn: (() => Promise<void>) | null = null;
let pagehideHooked = false;

export function cancelPendingPersist(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  pendingPersistFn = null;
}

export function flushPendingPersist(): void {
  if (!pendingPersistFn) return;
  const fn = pendingPersistFn;
  cancelPendingPersist();
  void fn();
}

export function schedulePersist(fn: () => Promise<void>, delayMs = 1200): void {
  if (typeof window !== 'undefined' && !pagehideHooked) {
    pagehideHooked = true;
    window.addEventListener('pagehide', flushPendingPersist);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingPersist();
    });
  }
  if (persistTimer) clearTimeout(persistTimer);
  pendingPersistFn = fn;
  persistTimer = setTimeout(() => {
    const run = pendingPersistFn;
    persistTimer = null;
    pendingPersistFn = null;
    if (!run) return;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
        () => {
          void run();
        },
        { timeout: 2500 }
      );
    } else {
      void run();
    }
  }, delayMs);
}

// Fast shallow-clone helpers (15-25x faster than structuredClone for 15,000+ players every matchday)
export function clonePlayerFast(p: Player): Player {
  return {
    ...p,
    stats: { ...p.stats },
    seasonStats: { ...p.seasonStats },
    loanInfo: p.loanInfo ? { ...p.loanInfo } : undefined,
  };
}

export function cloneClubFast(c: Club): Club {
  return {
    ...c,
    facilities: { ...c.facilities },
    facilityUpgradedSeason: c.facilityUpgradedSeason ? { ...c.facilityUpgradedSeason } : undefined,
    tactics: {
      ...c.tactics,
      lineup: { ...c.tactics.lineup },
      bench: [...c.tactics.bench],
    },
  };
}

export function cloneFixtureFast(f: Fixture): Fixture {
  return f.penalties ? { ...f, penalties: { ...f.penalties } } : { ...f };
}

export function cloneClubSpendShallow(
  spend: Record<string, Record<string, ClubSeasonSpend>>
): Record<string, Record<string, ClubSeasonSpend>> {
  const out: Record<string, Record<string, ClubSeasonSpend>> = {};
  for (const [cid, bySeason] of Object.entries(spend)) {
    const inner: Record<string, ClubSeasonSpend> = {};
    for (const [sn, val] of Object.entries(bySeason)) {
      inner[sn] = { ...val };
    }
    out[cid] = inner;
  }
  return out;
}

const DEFAULT_EXPECTED_LEAGUE_COUNTS: Record<string, number> = {
  'idn-liga-1': 18,
  'idn-liga-2': 20,
};

export function computeExpectedLeagueCounts(clubs: Club[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of clubs) {
    counts[c.leagueId] = (counts[c.leagueId] ?? 0) + 1;
  }
  return counts;
}

/**
 * League Size Invariant Guard:
 * Ensures no country's Tier 1 league ever loses participants across seasons
 * (and automatically heals legacy saves where e.g. Indonesia Liga 1 shrunk below 18 clubs).
 * Always rebalances Indonesia Liga 2 groups even when baseDb has been freed from RAM!
 */
export function repairLeagueParticipantCounts(
  clubs: Club[],
  leagues: League[],
  baseDb: { clubs: Club[] } | null,
  userClubId?: string | null,
  expectedCountsOverride?: Record<string, number>
): void {
  const expectedByLeague = new Map<string, number>();
  if (baseDb && baseDb.clubs.length > 0) {
    for (const bc of baseDb.clubs) {
      expectedByLeague.set(bc.leagueId, (expectedByLeague.get(bc.leagueId) ?? 0) + 1);
    }
  } else if (expectedCountsOverride && Object.keys(expectedCountsOverride).length > 0) {
    for (const [lid, cnt] of Object.entries(expectedCountsOverride)) {
      if (cnt > 0) expectedByLeague.set(lid, cnt);
    }
  }
  // Built-in safety fallback for Indonesia so Liga 1 (18) & Liga 2 (20) are ALWAYS protected
  for (const [lid, cnt] of Object.entries(DEFAULT_EXPECTED_LEAGUE_COUNTS)) {
    if (!expectedByLeague.has(lid) && leagues.some((l) => l.id === lid)) {
      expectedByLeague.set(lid, cnt);
    }
  }

  for (const country of AFC_COUNTRIES) {
    const t1Id = country.tier1LeagueId;
    const expectedT1 = expectedByLeague.get(t1Id) ?? 0;
    if (expectedT1 <= 0) continue;

    const currentT1 = clubs.filter((c) => c.leagueId === t1Id);
    if (currentT1.length < expectedT1) {
      let needed = expectedT1 - currentT1.length;
      const pools: string[] = [];
      if (country.hasTier2 && country.tier2LeagueId) pools.push(country.tier2LeagueId);
      pools.push(getNonLeagueId(country.code));

      for (const poolId of pools) {
        if (needed <= 0) break;
        const candidates = clubs
          .filter((c) => c.leagueId === poolId && c.id !== userClubId)
          .sort((a, b) => b.reputation - a.reputation);
        for (const cand of candidates) {
          if (needed <= 0) break;
          cand.leagueId = t1Id;
          delete cand.groupId;
          needed -= 1;
        }
      }
    } else if (currentT1.length > expectedT1 && country.hasTier2 && country.tier2LeagueId) {
      const excess = currentT1.length - expectedT1;
      const candidates = currentT1
        .filter((c) => c.id !== userClubId)
        .sort((a, b) => a.reputation - b.reputation)
        .slice(0, excess);
      for (const cand of candidates) {
        cand.leagueId = country.tier2LeagueId;
      }
    }

    // Also guard Tier 2 participant count against Non-League pool if expectedT2 is known
    if (country.hasTier2 && country.tier2LeagueId) {
      const t2Id = country.tier2LeagueId;
      const expectedT2 = expectedByLeague.get(t2Id) ?? 0;
      const nlId = getNonLeagueId(country.code);
      if (expectedT2 > 0) {
        const currentT2 = clubs.filter((c) => c.leagueId === t2Id);
        if (currentT2.length < expectedT2) {
          const neededT2 = expectedT2 - currentT2.length;
          const nlCands = clubs
            .filter((c) => c.leagueId === nlId && c.id !== userClubId)
            .sort((a, b) => b.reputation - a.reputation)
            .slice(0, neededT2);
          for (const cand of nlCands) {
            cand.leagueId = t2Id;
          }
        }
      }
    }
  }

  // Always clear stale groupId from clubs not in Indonesia Liga 2
  for (const c of clubs) {
    if (c.leagueId !== 'idn-liga-2' && c.groupId) {
      delete c.groupId;
    }
  }

  // ALWAYS rebalance Liga 2 groups to match current idn-liga-2 clubs (even when baseDb is null!)
  const liga2 = leagues.find((l) => l.id === 'idn-liga-2');
  if (liga2 && liga2.groups && liga2.groups.length === 2) {
    const liga2Clubs = clubs.filter((c) => c.leagueId === 'idn-liga-2');
    const half = Math.ceil(liga2Clubs.length / 2);
    const westIds = liga2Clubs.slice(0, half).map((c) => c.id);
    const eastIds = liga2Clubs.slice(half).map((c) => c.id);
    const westSet = new Set(westIds);
    liga2.groups[0].clubIds = westIds;
    liga2.groups[1].clubIds = eastIds;
    for (const c of liga2Clubs) {
      c.groupId = westSet.has(c.id) ? liga2.groups[0].id : liga2.groups[1].id;
    }
  }
}

/** Keeps only active players in playerHistory & caps entries per player so multi-decade saves never bloat */
export function prunePlayerHistoryForActive(
  history: Record<string, PlayerClubHistoryEntry[]>,
  activePlayerIds: Set<string>,
  priorityPlayerIds?: Set<string>,
  maxEntriesPerPlayer = 5,
  maxPriorityEntries = 10
): Record<string, PlayerClubHistoryEntry[]> {
  const out: Record<string, PlayerClubHistoryEntry[]> = {};
  for (const [pid, entries] of Object.entries(history)) {
    if (!activePlayerIds.has(pid)) continue;
    const cap = priorityPlayerIds?.has(pid) ? maxPriorityEntries : maxEntriesPerPlayer;
    out[pid] = entries.length > cap ? entries.slice(0, cap) : entries;
  }
  return out;
}

/** Appends transfer items into per-club, per-season archive (max 6 seasons & 30 items/season/club) */
export function appendTransfersToArchive(
  existing: Record<string, Record<string, TransferNewsItem[]>>,
  items: TransferNewsItem[],
  clubIdByName: Map<string, string>
): Record<string, Record<string, TransferNewsItem[]>> {
  if (items.length === 0) return existing;
  const next: Record<string, Record<string, TransferNewsItem[]>> = { ...existing };

  const pushForClub = (clubId: string, item: TransferNewsItem) => {
    const bySeason = next[clubId] ? { ...next[clubId] } : {};
    const cur = bySeason[item.season] ? [...bySeason[item.season]] : [];
    if (!cur.some((x) => x.id === item.id)) {
      cur.unshift(item);
      if (cur.length > 30) cur.length = 30;
    }
    bySeason[item.season] = cur;
    const seasonKeys = Object.keys(bySeason).sort();
    if (seasonKeys.length > 6) {
      for (const oldKey of seasonKeys.slice(0, seasonKeys.length - 6)) {
        delete bySeason[oldKey];
      }
    }
    next[clubId] = bySeason;
  };

  for (const item of items) {
    const toId = clubIdByName.get(item.toClubName);
    const fromId = clubIdByName.get(item.fromClubName);
    if (toId) pushForClub(toId, item);
    if (fromId && fromId !== toId) pushForClub(fromId, item);
  }
  return next;
}

/** Keeps only the last N seasons per club in clubSpendBySeason */
export function pruneClubSpendBySeason(
  spend: Record<string, Record<string, ClubSeasonSpend>>,
  maxSeasonsPerClub = 6
): Record<string, Record<string, ClubSeasonSpend>> {
  const out: Record<string, Record<string, ClubSeasonSpend>> = {};
  for (const [cid, bySeason] of Object.entries(spend)) {
    const keys = Object.keys(bySeason).sort().slice(-maxSeasonsPerClub);
    if (keys.length === 0) continue;
    const trimmed: Record<string, ClubSeasonSpend> = {};
    for (const k of keys) trimmed[k] = bySeason[k];
    out[cid] = trimmed;
  }
  return out;
}

/** Removes retired/expired scout reports */
export function pruneScoutReportsForActive(
  reports: Record<string, ScoutReport>,
  activePlayerIds: Set<string>,
  currentSeason: string
): Record<string, ScoutReport> {
  const out: Record<string, ScoutReport> = {};
  for (const [pid, rep] of Object.entries(reports)) {
    if (!activePlayerIds.has(pid)) continue;
    if (!isScoutSeasonStillValid(rep.season, currentSeason)) continue;
    out[pid] = rep;
  }
  return out;
}

/** Keeps only current-season cooldown entries */
export function pruneRecentlySigned(
  signed: Record<string, { season: string; matchday: number }>,
  currentSeason: string
): Record<string, { season: string; matchday: number }> {
  const out: Record<string, { season: string; matchday: number }> = {};
  for (const [pid, info] of Object.entries(signed)) {
    if (info.season === currentSeason) out[pid] = info;
  }
  return out;
}

/**
 * Caps per-club league finish history across 1,000+ AI clubs (default 12 latest seasons)
 * while retaining deeper history (up to 50 seasons) for the user's active club.
 */
export function pruneClubFinishHistory(
  history: Record<string, ClubSeasonFinishEntry[]>,
  userClubId?: string | null,
  maxAiSeasons = 12,
  maxUserSeasons = 50
): Record<string, ClubSeasonFinishEntry[]> {
  const out: Record<string, ClubSeasonFinishEntry[]> = {};
  for (const [cid, entries] of Object.entries(history)) {
    if (!entries || entries.length === 0) continue;
    const cap = cid === userClubId ? maxUserSeasons : maxAiSeasons;
    out[cid] = entries.length > cap ? entries.slice(0, cap) : entries;
  }
  return out;
}

/**
 * Yields back to the browser event loop during heavy multi-league season transitions
 * so UI frames & animations never freeze. Zero-cost no-op in headless/Node test runs.
 */
export function yieldToMainThread(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function buildSaveSlotRecord(s: GameState): SaveSlotRecord | null {
  if (!s.saveId || !s.userClubId) return null;
  const club = s.clubs.find((c) => c.id === s.userClubId);
  const league = s.leagues.find((l) => l.id === club?.leagueId);
  return {
    id: s.saveId,
    schemaVersion: SAVE_SCHEMA_VERSION,
    name: `${club?.name ?? 'Klub'} (${s.season})`,
    clubId: s.userClubId,
    clubName: club?.name ?? 'Klub',
    leagueName: league?.name ?? 'Liga',
    season: s.season,
    matchday: s.currentMatchday,
    updatedAt: new Date().toISOString(),
    leagues: s.leagues,
    clubs: s.clubs,
    players: s.players,
    fixtures: s.fixtures,
    lastSeasonResolution: s.lastSeasonResolution,
    trainingFocus: s.trainingFocus,
    autoPickMode: s.autoPickMode,
    youthProspects: s.youthProspects,
    transferNews: s.transferNews.slice(0, 300),
    newsItems: s.newsItems.slice(0, 80),
    incomingOffers: s.incomingOffers,
    transferListedIds: s.transferListedIds,
    recentlySignedPlayers: s.recentlySignedPlayers,
    pendingTransfers: s.pendingTransfers,
    hiredScouts: s.hiredScouts,
    scoutAssignments: s.scoutAssignments,
    scoutReports: s.scoutReports,
    scoutHistory: s.scoutHistory.slice(0, 50),
    ticketPriceEur: s.ticketPriceEur,
    ticketPrices: s.ticketPrices,
    wageAllocationPct: s.wageAllocationPct,
    matchBonusConfig: s.matchBonusConfig,
    constructionProjects: s.constructionProjects,
    positionTrainingPrograms: s.positionTrainingPrograms,
    clubStaff: s.clubStaff,
    availableStaff: s.availableStaff,
    staffAutomation: s.staffAutomation,
    youthLeague: s.youthLeague,
    u21AssignedPlayerIds: s.u21AssignedPlayerIds,
    autoRenewConfig: s.autoRenewConfig,
    friendlyMatches: s.friendlyMatches,
    clubSpendBySeason: s.clubSpendBySeason,
    sponsorTier: s.sponsorTier,
    sponsorContracts: s.sponsorContracts,
    bankLoans: s.bankLoans,
    financeLedger: s.financeLedger.slice(0, 120),
    seasonHistory: s.seasonHistory,
    clubFinishHistory: pruneClubFinishHistory(s.clubFinishHistory, s.userClubId),
    clubTransferArchive: s.clubTransferArchive,
    leagueChampionsHistory: s.leagueChampionsHistory,
    playerHistory: s.playerHistory,
    registeredForeignIds: s.registeredForeignIds,
    weeklySnapshots: s.weeklySnapshots.slice(-160),
    managerProfile: s.managerProfile,
    jobOffers: s.jobOffers,
    jobVacancies: s.jobVacancies,
    appliedJobClubIds: s.appliedJobClubIds,
    boardState: s.boardState,
    dynamicRivalries: s.dynamicRivalries,
    deadlineDayCompletedKeys: s.deadlineDayCompletedKeys,
    activeDeadlineDay: s.activeDeadlineDay,
    cupMatches: s.cupMatches,
    afcTournaments: s.afcTournaments,
    afcChampionsHistory: s.afcChampionsHistory,
    afcCoefficients: s.afcCoefficients,
    uefaTournaments: s.uefaTournaments,
    uefaChampionsHistory: s.uefaChampionsHistory,
    uefaCoefficients: s.uefaCoefficients,
    intercontinentalHistory: s.intercontinentalHistory,
    clubRankings: s.clubRankings,
    consecutiveDeficitSeasons: s.consecutiveDeficitSeasons,
    ffpHistory: s.ffpHistory.slice(-12),
    ffpBreachCount: s.ffpBreachCount,
    ffpEmbargoActive: s.ffpEmbargoActive,
    activeConfederation: s.activeConfederation,
    gameOverReason: s.gameOverReason,
    isCustomDb: s.isCustomDb,
    domesticCupConfigs: s.domesticCupConfigs,
    continentalConfigs: s.continentalConfigs,
  };
}

export const DEFAULT_MANAGER: ManagerProfile = {
  name: 'Pelatih Kepala',
  level: 1,
  xp: 0,
  reputation: 60,
  matchesManaged: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  trophies: [],
  clubsManaged: [],
};

export const INITIAL_LEAGUE_CHAMPIONS: LeagueChampionRecord[] = [
  { season: '2024/2025', leagueId: 'idn-liga-1', clubId: 'persib', clubName: 'Persib Bandung', points: 69 },
  { season: '2023/2024', leagueId: 'idn-liga-1', clubId: 'persib', clubName: 'Persib Bandung' },
  { season: '2022/2023', leagueId: 'idn-liga-1', clubId: 'psm', clubName: 'PSM Makassar', points: 75 },
  { season: '2024/2025', leagueId: 'idn-liga-2', clubId: 'psim', clubName: 'PSIM Yogyakarta' },
  { season: '2023/2024', leagueId: 'idn-liga-2', clubId: 'psbs-biak', clubName: 'PSBS Biak' },
];

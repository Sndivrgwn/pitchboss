import { ECONOMY_BALANCE } from '@/lib/constants/economyBalance';
import { FORMATIONS } from '@/lib/constants/formations';
import { getForeignQuotaRules, isForeignPlayer } from '@/lib/engine/managementEngine';
import { getClubCampusEffects } from '@/lib/engine/management/campusEngine';
import { getClubFanSummary } from '@/lib/engine/management/fanEngine';
import {
  resolveEffectiveSetPieceTaker,
  type MatchWeatherReport,
} from '@/lib/engine/management/tacticalBriefEngine';
import {
  computeStadiumMetrics,
  ensureClubPitchQuality,
  getPitchQualityMeta,
} from '@/lib/engine/management/stadiumEngine';
import {
  FORMATION_IDS,
  type Club,
  type ConstructionProject,
  type FormationId,
  type LanguageCode,
  type MatchEvent,
  type MatchStats,
  type Mentality,
  type Player,
  type Position,
  type SetPieceTakers,
  type TacticalInstruction,
} from '@/lib/types/game';
import { getEffectiveSlotRating, getPositionFit, POSITION_ZONE } from '@/lib/utils/positions';

/**
 * Assigns each AI club a distinct natural formation (instead of every club using 4-3-3)
 * based on a deterministic hash of club ID + reputation + optional season salt so AI
 * clubs evolve their tactical identity across seasons.
 */
export function pickClubNaturalFormation(club: Club, seasonSalt = 0): FormationId {
  let hash = seasonSalt * 131;
  for (let i = 0; i < club.id.length; i++) {
    hash = (hash * 31 + club.id.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % FORMATION_IDS.length;
  // High-reputation clubs prefer proactive formations; lower-reputation prefer compact ones
  if (club.reputation >= 78) {
    const attackingPool: FormationId[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'];
    return attackingPool[Math.abs(hash) % attackingPool.length];
  }
  if (club.reputation <= 62) {
    const compactPool: FormationId[] = ['4-4-2', '5-3-2', '4-1-4-1', '4-2-3-1'];
    return compactPool[Math.abs(hash) % compactPool.length];
  }
  return FORMATION_IDS[idx];
}

function estimateSquadTop11Ovr(squad: Player[]): number {
  if (squad.length === 0) return 60;
  const top = [...squad].sort((a, b) => b.overall - a.overall).slice(0, 11);
  return top.reduce((s, p) => s + p.overall, 0) / top.length;
}

/**
 * Dynamically adapts an AI club's formation & mentality to its opponent AND varies
 * match-to-match based on squad profile, venue, form, and opponent hash so AI teams
 * don't play the exact same formation every single match or season.
 */
export function computeAdaptiveAITactics(
  aiClub: Club,
  aiSquad: Player[],
  oppSquad: Player[],
  isHome: boolean
): { formation: FormationId; mentality: Mentality } {
  const aiOvr = estimateSquadTop11Ovr(aiSquad);
  const oppOvr = estimateSquadTop11Ovr(oppSquad);
  const effectiveDiff = aiOvr - oppOvr + (isHome ? 2.0 : -1.8);
  const natural = aiClub.tactics?.formation ?? pickClubNaturalFormation(aiClub);

  // Match-level tactical variation seed (derived from club, opponent strength & recent form)
  const formStr = (aiClub.recentForm ?? []).join('');
  let matchHash = Math.round(oppOvr * 10) + (isHome ? 17 : 53) + formStr.length * 7;
  for (let i = 0; i < aiClub.id.length; i++) {
    matchHash = (matchHash * 31 + aiClub.id.charCodeAt(i)) | 0;
  }
  for (let i = 0; i < formStr.length; i++) {
    matchHash = (matchHash * 17 + formStr.charCodeAt(i)) | 0;
  }
  const roll = Math.abs(matchHash) % 100;

  // Count healthy strikers/wingers/CBs to avoid picking formations the squad can't field
  const fitCount = (positions: string[]) =>
    aiSquad.filter(
      (p) => p.injuryWeeks === 0 && p.suspendedMatches === 0 && positions.includes(p.position)
    ).length;
  const cbCount = fitCount(['CB']);
  const stCount = fitCount(['ST', 'CF']);
  const wingCount = fitCount(['LW', 'RW', 'LM', 'RM']);

  const pickFromPool = (pool: FormationId[]): FormationId => {
    const viable = pool.filter((f) => {
      if ((f === '3-5-2' || f === '5-3-2') && cbCount < 3) return false;
      if ((f === '4-4-2' || f === '3-5-2' || f === '5-3-2') && stCount < 2) return false;
      if ((f === '4-3-3' || f === '4-2-3-1') && wingCount < 2) return false;
      return true;
    });
    const list = viable.length > 0 ? viable : [natural];
    return list[Math.abs(matchHash) % list.length];
  };

  if (effectiveDiff <= -6.5) {
    const defForm = pickFromPool(['5-3-2', '4-1-4-1', '4-4-2']);
    return { formation: defForm, mentality: 'DEF' };
  }
  if (effectiveDiff <= -2.2) {
    const form = roll < 45 ? pickFromPool(['4-1-4-1', '4-4-2', '5-3-2', natural]) : natural;
    return { formation: form, mentality: roll < 22 && isHome ? 'BAL' : 'DEF' };
  }
  if (effectiveDiff >= 5.0) {
    const attForm = pickFromPool(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2']);
    return { formation: attForm, mentality: 'ATT' };
  }
  if (effectiveDiff >= 1.2 && isHome && (aiClub.reputation >= 72 || roll < 38)) {
    const form = roll < 45 ? pickFromPool(['4-3-3', '4-2-3-1', '3-5-2', natural]) : natural;
    return { formation: form, mentality: 'ATT' };
  }
  // Even match: ~40% chance AI tweaks shape tactically for the specific opponent
  const evenForm =
    roll < 40 ? pickFromPool(['4-2-3-1', '4-3-3', '4-4-2', '3-5-2', '4-1-4-1']) : natural;
  const recentLosses = (aiClub.recentForm ?? []).slice(-3).filter((r) => r === 'L').length;
  const evenMentality: Mentality =
    recentLosses >= 2 && !isHome ? 'DEF' : isHome && roll < 25 ? 'ATT' : 'BAL';
  return { formation: evenForm, mentality: evenMentality };
}

/**
 * Computes a club's canonical PURE Best Starting XI & Bench for a given formation,
 * strictly ranked by pure player quality (OVR) and position fit — ignoring temporary
 * stamina/fatigue dips, short-term form, or temporary injuries/suspensions.
 * Used for Club Profile displays and stored AI club lineups.
 */
export function buildPureBestLineupForClub(
  formation: FormationId,
  squad: Player[],
  leagueId: string,
  registeredForeignSet?: Set<string>,
  unlimitedForeign = false
): { lineup: Record<string, string>; bench: string[] } {
  const slots = FORMATIONS[formation].slots;
  const rules = getForeignQuotaRules(leagueId);
  const eligible = squad.filter((p) => {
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

  for (const slot of slots) {
    let best: Player | undefined;
    let bestScore = -Infinity;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (
        !unlimitedForeign &&
        isForeignPlayer(p.nationality, leagueId) &&
        foreignInXI >= rules.maxOnPitch
      ) {
        continue;
      }
      const fit = getPositionFit(p, slot.position);
      const naturalBonus = fit.fit === 'NATURAL' ? 1.5 : fit.fit === 'SECONDARY' ? 0.6 : 0;
      const score = p.overall * fit.multiplier + naturalBonus;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) {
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
  for (const p of [...pool].filter((x) => !used.has(x.id)).sort((a, b) => b.overall - a.overall)) {
    if (bench.length >= 9) break;
    if (
      !unlimitedForeign &&
      isForeignPlayer(p.nationality, leagueId) &&
      foreignInMatchday >= rules.maxMatchdaySquad
    ) {
      continue;
    }
    bench.push(p.id);
    if (isForeignPlayer(p.nationality, leagueId)) foreignInMatchday += 1;
  }

  return { lineup, bench };
}

/**
 * Builds an ephemeral matchday Club copy for an AI team:
 * - Starts from their Best XI adapted to the opponent's strength (formation & mentality)
 * - Excludes injured/suspended players
 * - Only rotates out a Best-XI starter when fatigued (stamina < 68), keeping fresh starters in!
 * Never mutates the permanent Club object so Club Profile always displays the pure Best XI.
 */
export function buildMatchdayClubForAI(
  aiClub: Club,
  aiSquad: Player[],
  oppSquad: Player[],
  isHome: boolean,
  unlimitedForeign = false
): Club {
  const tac = computeAdaptiveAITactics(aiClub, aiSquad, oppSquad, isHome);
  const slots = FORMATIONS[tac.formation].slots;
  const rules = getForeignQuotaRules(aiClub.leagueId);
  const available = aiSquad.filter((p) => p.injuryWeeks === 0 && p.suspendedMatches === 0);
  const pool = available.length >= 11 ? available : aiSquad;

  const used = new Set<string>();
  const lineup: Record<string, string> = {};
  let foreignInXI = 0;

  for (const slot of slots) {
    let best: Player | undefined;
    let bestScore = -Infinity;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (
        !unlimitedForeign &&
        isForeignPlayer(p.nationality, aiClub.leagueId) &&
        foreignInXI >= rules.maxOnPitch
      ) {
        continue;
      }
      const fit = getPositionFit(p, slot.position);
      const naturalBonus = fit.fit === 'NATURAL' ? 1.5 : fit.fit === 'SECONDARY' ? 0.6 : 0;
      const pureAbility = p.overall * fit.multiplier + naturalBonus;
      // Only apply rotation penalty when fatigued (< 68 stamina); fresh Best XI always starts!
      const fatiguePenalty =
        p.stamina >= 68
          ? 0
          : p.stamina >= 58
          ? (68 - p.stamina) * 1.15
          : 11.5 + (58 - p.stamina) * 1.65;
      const score = pureAbility - fatiguePenalty;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) {
      best = pool.find((p) => !used.has(p.id));
    }
    if (best) {
      lineup[slot.slotKey] = best.id;
      used.add(best.id);
      if (isForeignPlayer(best.nationality, aiClub.leagueId)) foreignInXI += 1;
    }
  }

  let foreignInMatchday = foreignInXI;
  const bench: string[] = [];
  for (const p of [...pool]
    .filter((x) => !used.has(x.id))
    .sort((a, b) => b.overall * (b.stamina >= 65 ? 1 : 0.9) - a.overall * (a.stamina >= 65 ? 1 : 0.9))) {
    if (bench.length >= 9) break;
    if (
      !unlimitedForeign &&
      isForeignPlayer(p.nationality, aiClub.leagueId) &&
      foreignInMatchday >= rules.maxMatchdaySquad
    ) {
      continue;
    }
    bench.push(p.id);
    if (isForeignPlayer(p.nationality, aiClub.leagueId)) foreignInMatchday += 1;
  }

  return {
    ...aiClub,
    tactics: {
      formation: tac.formation,
      mentality: tac.mentality,
      lineup,
      bench,
    },
  };
}

export type MatchSide = 'HOME' | 'AWAY';

export interface LiveTeamState {
  club: Club;
  formation: FormationId;
  mentality: Mentality;
  instruction: TacticalInstruction;
  setPieceTakers?: SetPieceTakers;
  /** slotKey -> playerId */
  lineup: Record<string, string>;
  bench: string[];
  playersById: Record<string, Player>;
  liveStamina: Record<string, number>;
  yellowCards: Record<string, number>;
  sentOff: string[];
  injured: string[];
  subsUsed: number;
  goals: number;
}

export interface LiveMatchState {
  minute: number;
  /** Stoppage/added minute offset when in injury time (e.g. minute 90, addedMinute 3 => 90+3') */
  addedMinute?: number;
  stoppageTime1?: number;
  stoppageTime2?: number;
  inExtraTime?: boolean;
  justHitHalftime?: boolean;
  finished: boolean;
  home: LiveTeamState;
  away: LiveTeamState;
  stats: MatchStats;
  /** Positive = home dominance, negative = away dominance (-100..100) */
  momentumHistory: number[];
  events: MatchEvent[];
  penalties?: { home: number; away: number };
  /** Internal cumulative possession ticks */
  _homePossTicks: number;
  _awayPossTicks: number;
  /** Unlimited foreign players on pitch (e.g. AFC ACLE/ACL2/ACGL international matches) */
  unlimitedForeign?: boolean;
  /** Commentary language ('id' default or 'en') */
  language?: LanguageCode;
  /** Seeded or Math.random RNG */
  _rngState: number;
}

export function formatMatchMinute(minute: number, addedMinute?: number): string {
  if (addedMinute && addedMinute > 0) return `${minute}+${addedMinute}'`;
  return `${minute}'`;
}

/**
 * Fast shallow clone for LiveMatchState so the live Matchday interval
 * avoids expensive structuredClone on immutable player objects every 65ms.
 */
export function cloneLiveMatchShallow(state: LiveMatchState): LiveMatchState {
  return {
    ...state,
    home: {
      ...state.home,
      lineup: { ...state.home.lineup },
      bench: [...state.home.bench],
      liveStamina: { ...state.home.liveStamina },
      yellowCards: { ...state.home.yellowCards },
      sentOff: [...state.home.sentOff],
      injured: [...state.home.injured],
    },
    away: {
      ...state.away,
      lineup: { ...state.away.lineup },
      bench: [...state.away.bench],
      liveStamina: { ...state.away.liveStamina },
      yellowCards: { ...state.away.yellowCards },
      sentOff: [...state.away.sentOff],
      injured: [...state.away.injured],
    },
    stats: {
      possession: [...state.stats.possession] as [number, number],
      shots: [...state.stats.shots] as [number, number],
      shotsOnTarget: [...state.stats.shotsOnTarget] as [number, number],
      xg: [...state.stats.xg] as [number, number],
      fouls: [...state.stats.fouls] as [number, number],
      yellowCards: [...state.stats.yellowCards] as [number, number],
      redCards: [...state.stats.redCards] as [number, number],
    },
    momentumHistory: [...state.momentumHistory],
    events: [...state.events],
  };
}

export interface MatchSimulationOptions {
  seed?: number;
  neutralVenue?: boolean;
  allowPenalties?: boolean;
  /**
   * For Leg 2 of a two-legged knockout tie: goals scored in Leg 1 mapped to
   * the current Leg 2 HOME and AWAY clubs (home = Leg 2 home club's Leg 1 goals,
   * away = Leg 2 away club's Leg 1 goals).
   * Extra time & penalties trigger ONLY when (homeGoals + firstLegAggregate.home) === (awayGoals + firstLegAggregate.away).
   */
  firstLegAggregate?: { home: number; away: number };
  unlimitedForeign?: boolean;
  aiAutoSubsHome?: boolean;
  aiAutoSubsAway?: boolean;
  /** When set, preserves this club's user-chosen tactics while auto-picking AI opponents */
  userClubId?: string | null;
  /** Defaults to true: picks AI's Best XI adapted to opponent with match-only fatigue rotation */
  autoPickAILineup?: boolean;
  /** When true, skips generating per-player deltas (used for foreign background leagues where only scores & standings are needed) */
  skipPlayerDeltas?: boolean;
  /** Commentary language ('id' default or 'en') */
  language?: LanguageCode;
  /** Optional custom match bonus motivation weight for HOME/AWAY (-0.45..+1.05) */
  homeMatchBonusWeight?: number;
  awayMatchBonusWeight?: number;
  /** Active construction projects at the home stadium (closed stands reduce home atmosphere) */
  homeStadiumProjects?: ConstructionProject[];
  /** Optional Staff bonuses for HOME/AWAY (Assistant Manager, GK Coach, Head Physio, Fitness Coach) */
  homeStaffBonus?: {
    assistantWeight?: number;
    gkBonus?: number;
    injuryRiskMult?: number;
  };
  awayStaffBonus?: {
    assistantWeight?: number;
    gkBonus?: number;
    injuryRiskMult?: number;
  };
  /** Point 4: Derby match modifiers (higher foul/card intensity, stamina drain, grit equalizer) */
  derbyModifiers?: {
    foulCardMult: number;
    staminaDrainMult: number;
    gritEqualizerFactor: number;
  };
  /** Point 4: Manager archetype/perk match bonuses for HOME/AWAY */
  homeManagerBonus?: {
    bigMatchBonus?: number;
    derbyBonus?: number;
    comebackSecondHalfBonus?: number;
  };
  awayManagerBonus?: {
    awayBonus?: number;
    bigMatchBonus?: number;
    derbyBonus?: number;
    comebackSecondHalfBonus?: number;
  };
  /** Point 2: Weather × Pitch Tier modifiers */
  weather?: MatchWeatherReport;
}

/**
 * Safely computes Leg 1 aggregate goals mapped to Leg 2's home and away clubs,
 * regardless of which club hosted Leg 1.
 */
export function computeFirstLegAggregate(
  leg1: { homeClubId: string; awayClubId: string; homeGoals?: number; awayGoals?: number } | undefined,
  leg2HomeClubId: string,
  leg2AwayClubId: string
): { home: number; away: number } | undefined {
  if (!leg1 || leg1.homeGoals === undefined || leg1.awayGoals === undefined) return undefined;
  const leg2HomeLeg1Goals =
    leg1.homeClubId === leg2HomeClubId
      ? leg1.homeGoals
      : leg1.awayClubId === leg2HomeClubId
      ? leg1.awayGoals
      : leg1.awayGoals;
  const leg2AwayLeg1Goals =
    leg1.homeClubId === leg2AwayClubId
      ? leg1.homeGoals
      : leg1.awayClubId === leg2AwayClubId
      ? leg1.awayGoals
      : leg1.homeGoals;
  return { home: leg2HomeLeg1Goals, away: leg2AwayLeg1Goals };
}

export function isTieLevelOnAggregate(
  homeGoals: number,
  awayGoals: number,
  firstLegAggregate?: { home: number; away: number }
): boolean {
  if (firstLegAggregate) {
    return homeGoals + firstLegAggregate.home === awayGoals + firstLegAggregate.away;
  }
  return homeGoals === awayGoals;
}

export interface PlayerMatchDelta {
  playerId: string;
  played: boolean;
  started?: boolean;
  staminaAfter: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  injuryWeeksAdded: number;
  rating: number;
}

export interface MatchResultSummary {
  homeGoals: number;
  awayGoals: number;
  penalties?: { home: number; away: number };
  stats: MatchStats;
  events: MatchEvent[];
  momentumHistory: number[];
  playerDeltas: Record<string, PlayerMatchDelta>;
}

const MAX_SUBS = 5;

function nextRand(state: LiveMatchState): number {
  // Mulberry32 PRNG step
  state._rngState = (state._rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state._rngState ^ (state._rngState >>> 15), 1 | state._rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function buildTeamState(club: Club, squad: Player[]): LiveTeamState {
  const playersById: Record<string, Player> = {};
  const liveStamina: Record<string, number> = {};
  for (const p of squad) {
    playersById[p.id] = p;
    liveStamina[p.id] = p.stamina;
  }

  // Filter out injured/suspended players from starting lineup if any slipped in
  const lineup: Record<string, string> = { ...club.tactics.lineup };
  const bench = club.tactics.bench.filter((id) => {
    const p = playersById[id];
    return p && p.injuryWeeks === 0 && p.suspendedMatches === 0;
  });

  return {
    club,
    formation: club.tactics.formation,
    mentality: club.tactics.mentality,
    instruction: club.tactics.instruction ?? 'BALANCED',
    setPieceTakers: club.tactics.setPieceTakers,
    lineup,
    bench,
    playersById,
    liveStamina,
    yellowCards: {},
    sentOff: [],
    injured: [],
    subsUsed: 0,
    goals: 0,
  };
}

export function createLiveMatch(
  homeClub: Club,
  awayClub: Club,
  homeSquad: Player[],
  awaySquad: Player[],
  options: MatchSimulationOptions = {}
): LiveMatchState {
  const seed = options.seed ?? Math.floor(Math.random() * 2_000_000_000);
  const lang: LanguageCode = options.language ?? 'id';
  const isEn = lang === 'en';
  const stadiumLabel = homeClub.stadiumName ?? (isEn ? 'the main stadium' : 'stadion utama');
  const state: LiveMatchState = {
    minute: 0,
    finished: false,
    home: buildTeamState(homeClub, homeSquad),
    away: buildTeamState(awayClub, awaySquad),
    stats: {
      possession: [50, 50],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      xg: [0, 0],
      fouls: [0, 0],
      yellowCards: [0, 0],
      redCards: [0, 0],
    },
    momentumHistory: [0],
    events: [
      {
        minute: 0,
        type: 'KICKOFF',
        team: 'NEUTRAL',
        isKeyHighlight: false,
        commentary: isEn
          ? `Kick-off! ${homeClub.name} host ${awayClub.name} at ${stadiumLabel}.`
          : `Kick-off! ${homeClub.name} menjamu ${awayClub.name} di ${stadiumLabel}.`,
      },
    ],
    unlimitedForeign: Boolean(options.unlimitedForeign),
    language: lang,
    _homePossTicks: 1,
    _awayPossTicks: 1,
    _rngState: seed,
  };
  return state;
}

interface TeamSectorRatings {
  atk: number;
  mid: number;
  def: number;
  gk: number;
  matchWeightBonus: number;
  activePlayerIds: string[];
}

/**
 * Computes multi-source match weight modifiers beyond raw OVR:
 * - Recent 5-match Form (-1.6 .. +1.6)
 * - Average Squad Morale (-2.0 .. +1.6)
 * - Collective Live Stamina / Sharpness (-1.8 .. +0.8)
 * - Positional Chemistry / Tactical Fit (-1.5 .. +1.1)
 */
function evaluateTeamRatings(team: LiveTeamState): TeamSectorRatings {
  const formDef = FORMATIONS[team.formation];
  let atkSum = 0;
  let atkCnt = 0;
  let midSum = 0;
  let midCnt = 0;
  let defSum = 0;
  let defCnt = 0;
  let gkRating = 45;
  let moraleSum = 0;
  let staminaSum = 0;
  let fitSum = 0;
  const activePlayerIds: string[] = [];

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    if (!p) continue;

    activePlayerIds.push(pid);
    const liveStam = team.liveStamina[pid] ?? p.stamina;
    const eff = getEffectiveSlotRating(p, slot.position, liveStam);
    const fitMult = getPositionFit(p, slot.position).multiplier;
    moraleSum += p.morale ?? 70;
    staminaSum += liveStam;
    fitSum += fitMult;
    const zone = POSITION_ZONE[slot.position];

    if (zone === 'GK') {
      gkRating = eff;
    } else if (zone === 'DEF') {
      defSum += eff;
      defCnt += 1;
      // Fullbacks contribute a little to midfield/attack
      if (slot.position === 'LB' || slot.position === 'RB') {
        midSum += eff * 0.25;
        midCnt += 0.25;
      }
    } else if (zone === 'MID') {
      midSum += eff;
      midCnt += 1;
      if (slot.position === 'CAM' || slot.position === 'LM' || slot.position === 'RM') {
        atkSum += eff * 0.35;
        atkCnt += 0.35;
      }
      if (slot.position === 'CDM') {
        defSum += eff * 0.35;
        defCnt += 0.35;
      }
    } else {
      atkSum += eff;
      atkCnt += 1;
    }
  }

  // Red card numerical disadvantage penalty
  const missingPlayers = Math.max(0, 11 - activePlayerIds.length);
  const manPenalty = Math.max(0.6, 1 - missingPlayers * 0.085);

  // Multi-source Match Weight calculations
  const n = Math.max(1, activePlayerIds.length);
  const avgMorale = moraleSum / n;
  const avgStamina = staminaSum / n;
  const avgFit = fitSum / n;

  // 1) Form weight from last 5 matches (W=+1, D=0, L=-1)
  const recentForm = (team.club.recentForm ?? []).slice(-5);
  const formRaw =
    recentForm.length > 0
      ? recentForm.reduce((acc: number, r: 'W' | 'D' | 'L') => acc + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0) /
        recentForm.length
      : 0;
  const formWeight = formRaw * 1.6; // -1.6 .. +1.6

  // 2) Team morale weight
  const moraleWeight = Math.max(-2.0, Math.min(1.6, (avgMorale - 70) * 0.055));

  // 3) Collective fitness/stamina sharpness weight
  const fitnessWeight =
    avgStamina >= 78
      ? Math.min(0.8, (avgStamina - 78) * 0.04)
      : avgStamina < 62
      ? Math.max(-1.8, (avgStamina - 62) * 0.09)
      : 0;

  // 4) Positional chemistry weight (reward natural XI, penalize makeshift out-of-position XI)
  const chemistryWeight =
    avgFit >= 0.99
      ? 1.1
      : avgFit >= 0.96
      ? 0.45
      : avgFit < 0.92
      ? Math.max(-1.5, (avgFit - 0.92) * 18)
      : 0;

  const matchWeightBonus = formWeight + moraleWeight + fitnessWeight + chemistryWeight;

  // Genuine mentality tactical weight (DEF = solid low-block, ATT = high-risk attacking pressure)
  const mentalityMod =
    team.mentality === 'ATT'
      ? { atk: 1.13, mid: 1.04, def: 0.87 }
      : team.mentality === 'DEF'
      ? { atk: 0.86, mid: 0.96, def: 1.15 }
      : { atk: 1.0, mid: 1.0, def: 1.0 };

  // Formation shape tactical bonuses
  const formMod: Record<FormationId, { atk: number; mid: number; def: number }> = {
    '5-3-2': { atk: 0.98, mid: 1.0, def: 1.04 },
    '4-1-4-1': { atk: 0.98, mid: 1.02, def: 1.03 },
    '3-5-2': { atk: 1.02, mid: 1.04, def: 0.97 },
    '4-3-3': { atk: 1.03, mid: 1.0, def: 0.99 },
    '4-2-3-1': { atk: 1.0, mid: 1.02, def: 1.01 },
    '4-4-2': { atk: 1.02, mid: 0.99, def: 1.01 },
  };
  const fm = formMod[team.formation];

  return {
    atk: (atkCnt > 0 ? atkSum / atkCnt : 45) * mentalityMod.atk * fm.atk * manPenalty + matchWeightBonus * 0.45,
    mid: (midCnt > 0 ? midSum / midCnt : 45) * mentalityMod.mid * fm.mid * manPenalty + matchWeightBonus * 0.55,
    def: (defCnt > 0 ? defSum / defCnt : 45) * mentalityMod.def * fm.def * manPenalty + matchWeightBonus * 0.4,
    gk: gkRating + moraleWeight * 0.35,
    matchWeightBonus,
    activePlayerIds,
  };
}

function pickWeightedPlayer(
  state: LiveMatchState,
  team: LiveTeamState,
  zoneBias: 'ATK' | 'MID' | 'DEF' | 'ANY'
): Player | undefined {
  const formDef = FORMATIONS[team.formation];
  const candidates: { player: Player; weight: number }[] = [];

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    if (!p) continue;
    const zone = POSITION_ZONE[slot.position];
    if (zone === 'GK' && zoneBias !== 'ANY') continue;

    let weight = 1;
    if (zoneBias === 'ATK') {
      weight = zone === 'ATK' ? 6 : zone === 'MID' ? 2.5 : 0.6;
    } else if (zoneBias === 'MID') {
      weight = zone === 'MID' ? 5 : zone === 'ATK' ? 2.5 : 1.5;
    } else if (zoneBias === 'DEF') {
      weight = zone === 'DEF' ? 5 : zone === 'MID' ? 2.5 : 1;
    }
    // Star players with higher OVR naturally get more touches, chances & assists
    const ovrBoost = Math.pow(Math.max(0.6, (p.overall - 45) / 22), 1.35);
    candidates.push({ player: p, weight: weight * ovrBoost });
  }

  if (candidates.length === 0) return undefined;
  const total = candidates.reduce((acc, c) => acc + c.weight, 0);
  let r = nextRand(state) * total;
  for (const c of candidates) {
    r -= c.weight;
    if (r <= 0) return c.player;
  }
  return candidates[candidates.length - 1].player;
}

function getGoalkeeper(team: LiveTeamState): Player | undefined {
  const gkId = team.lineup['GK'];
  return gkId ? team.playersById[gkId] : undefined;
}

export function countForeignOnPitch(team: LiveTeamState): number {
  let count = 0;
  for (const pid of Object.values(team.lineup)) {
    if (team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    if (p && isForeignPlayer(p.nationality, team.club.leagueId)) count += 1;
  }
  return count;
}

export function applySubstitution(
  state: LiveMatchState,
  side: MatchSide,
  outPlayerId: string,
  inPlayerId: string
): boolean {
  const team = side === 'HOME' ? state.home : state.away;
  if (team.subsUsed >= MAX_SUBS) return false;
  if (team.sentOff.includes(outPlayerId)) return false;
  if (!team.bench.includes(inPlayerId)) return false;

  const outP = team.playersById[outPlayerId];
  const inP = team.playersById[inPlayerId];

  // Enforce league max foreign players on pitch simultaneously (skipped for AFC international matches)
  if (!state.unlimitedForeign) {
    const rules = getForeignQuotaRules(team.club.leagueId);
    const outIsForeign = outP ? isForeignPlayer(outP.nationality, team.club.leagueId) : false;
    const inIsForeign = inP ? isForeignPlayer(inP.nationality, team.club.leagueId) : false;
    if (inIsForeign && !outIsForeign && countForeignOnPitch(team) >= rules.maxOnPitch) {
      return false;
    }
  }

  const slotEntry = Object.entries(team.lineup).find(([, pid]) => pid === outPlayerId);
  if (!slotEntry) return false;

  const [slotKey] = slotEntry;
  team.lineup[slotKey] = inPlayerId;
  team.bench = team.bench.filter((id) => id !== inPlayerId);
  team.subsUsed += 1;

  const isEn = state.language === 'en';
  const fallbackPlayer = isEn ? 'Player' : 'Pemain';
  state.events.push({
    minute: state.minute,
    type: 'SUBSTITUTION',
    team: side,
    playerId: inPlayerId,
    playerName: inP?.name,
    subOutPlayerId: outPlayerId,
    subOutPlayerName: outP?.name,
    isKeyHighlight: false,
    commentary: isEn
      ? `Substitution (${team.club.shortCode}): ${inP?.name ?? fallbackPlayer} comes on for ${outP?.name ?? fallbackPlayer}.`
      : `Pergantian pemain ${team.club.shortCode}: ${inP?.name ?? fallbackPlayer} masuk menggantikan ${outP?.name ?? fallbackPlayer}.`,
  });
  return true;
}

export function applyTacticChange(
  state: LiveMatchState,
  side: MatchSide,
  formation: FormationId,
  mentality: Mentality,
  instruction?: TacticalInstruction
): void {
  const team = side === 'HOME' ? state.home : state.away;
  const oldFormation = team.formation;
  team.mentality = mentality;
  if (instruction) {
    team.instruction = instruction;
  }

  if (oldFormation !== formation) {
    // Remap active players to new formation slots using best fit
    const activeIds = Object.values(team.lineup).filter((id) => !team.sentOff.includes(id));
    const newSlots = FORMATIONS[formation].slots;
    const newLineup: Record<string, string> = {};
    const remaining = new Set(activeIds);

    for (const slot of newSlots) {
      let bestId: string | undefined;
      let bestScore = -1;
      for (const pid of remaining) {
        const p = team.playersById[pid];
        if (!p) continue;
        const score = getEffectiveSlotRating(p, slot.position, team.liveStamina[pid]);
        if (score > bestScore) {
          bestScore = score;
          bestId = pid;
        }
      }
      if (bestId) {
        newLineup[slot.slotKey] = bestId;
        remaining.delete(bestId);
      }
    }
    team.formation = formation;
    team.lineup = newLineup;
  }

  const isEn = state.language === 'en';
  const mentalityLabel = isEn
    ? mentality === 'ATT'
      ? 'Attacking'
      : mentality === 'DEF'
      ? 'Defensive'
      : 'Balanced'
    : mentality === 'ATT'
    ? 'Menyerang'
    : mentality === 'DEF'
    ? 'Bertahan'
    : 'Seimbang';
  state.events.push({
    minute: state.minute,
    type: 'TACTIC_CHANGE',
    team: side,
    isKeyHighlight: false,
    commentary: isEn
      ? `Tactical switch (${team.club.shortCode}): ${formation} formation, ${mentalityLabel} mentality.`
      : `Perubahan taktik ${team.club.shortCode}: formasi ${formation}, mentalitas ${mentalityLabel}.`,
  });
}

export function runAISubstitutions(state: LiveMatchState, side: MatchSide): void {
  const team = side === 'HOME' ? state.home : state.away;
  if (team.subsUsed >= MAX_SUBS || team.bench.length === 0) return;

  const formDef = FORMATIONS[team.formation];
  // Prioritize injured player or tired outfield player (< 58 stamina after min 58)
  for (const slot of formDef.slots) {
    if (slot.position === 'GK') continue;
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const isInjured = team.injured.includes(pid);
    const stamina = team.liveStamina[pid] ?? 100;

    if (isInjured || (state.minute >= 58 && stamina < 62)) {
      let bestSubId: string | undefined;
      let bestScore = -1;
      for (const bid of team.bench) {
        const bp = team.playersById[bid];
        if (!bp || bp.position === 'GK') continue;
        const fit = getPositionFit(bp, slot.position).multiplier;
        const freshBonus = (team.liveStamina[bid] ?? bp.stamina) >= 75 ? 1.05 : 0.92;
        const score = bp.overall * fit * freshBonus;
        if (score > bestScore) {
          bestScore = score;
          bestSubId = bid;
        }
      }
      if (bestSubId) {
        applySubstitution(state, side, pid, bestSubId);
        return; // At most 1 AI sub per minute
      }
    }
  }
}

function drainStamina(team: LiveTeamState, isAttackingMentality: boolean): void {
  const formDef = FORMATIONS[team.formation];
  const drainMult = isAttackingMentality ? 1.18 : team.mentality === 'DEF' ? 0.9 : 1.0;

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    const ageMult = !p ? 1.0 : p.age >= 35 ? 1.15 : p.age >= 32 ? 1.08 : p.age <= 23 ? 0.94 : 1.0;
    const baseDrain = slot.position === 'GK' ? 0.07 : 0.27;
    const current = team.liveStamina[pid] ?? 80;
    team.liveStamina[pid] = Math.max(
      20,
      Number((current - baseDrain * drainMult * ageMult).toFixed(2))
    );
  }
}

export function stepMatchMinute(
  state: LiveMatchState,
  options: MatchSimulationOptions = {}
): MatchEvent[] {
  if (state.finished) return [];
  if (options.language) state.language = options.language;
  const isEn = state.language === 'en';
  state.justHitHalftime = false;

  // Handle clock progression with realistic stoppage time after 45' and 90'
  // plus Extra Time (91'–120') for knockout ties still level after regulation.
  const minuteEvents: MatchEvent[] = [];
  const inFirstHalfStoppage =
    state.minute === 45 &&
    !state.inExtraTime &&
    (state.stoppageTime1 ?? 0) > 0 &&
    (state.addedMinute ?? 0) < (state.stoppageTime1 ?? 0);
  const inSecondHalfStoppage =
    state.minute === 90 &&
    !state.inExtraTime &&
    (state.stoppageTime2 ?? 0) > 0 &&
    (state.addedMinute ?? 0) < (state.stoppageTime2 ?? 0);

  if (inFirstHalfStoppage) {
    state.addedMinute = (state.addedMinute ?? 0) + 1;
  } else if (inSecondHalfStoppage) {
    state.addedMinute = (state.addedMinute ?? 0) + 1;
  } else {
    state.addedMinute = 0;
    state.minute += 1;
  }

  // Trigger stoppage time announcement once at 45' and 90'
  if (state.minute === 45 && (state.stoppageTime1 ?? 0) === 0 && !state.inExtraTime) {
    const subs = state.home.subsUsed + state.away.subsUsed;
    const stop1 = Math.min(4, Math.max(1, 1 + Math.floor(nextRand(state) * 2) + (subs >= 2 ? 1 : 0)));
    state.stoppageTime1 = stop1;
    state.addedMinute = 0;
    const stopEv: MatchEvent = {
      minute: 45,
      type: 'CHANCE',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? `The fourth official holds up the board: ${stop1} minutes of first-half stoppage time.`
        : `Ofisial keempat mengangkat papan: tambahan waktu ${stop1} menit di babak pertama.`,
    };
    state.events.push(stopEv);
    minuteEvents.push(stopEv);
  }

  if (state.minute === 90 && (state.stoppageTime2 ?? 0) === 0 && !state.inExtraTime) {
    const subs = state.home.subsUsed + state.away.subsUsed;
    const goals = state.home.goals + state.away.goals;
    const stop2 = Math.min(
      6,
      Math.max(2, 2 + Math.floor(nextRand(state) * 2) + (subs >= 5 ? 1 : 0) + (goals >= 4 ? 1 : 0))
    );
    state.stoppageTime2 = stop2;
    state.addedMinute = 0;
    const stopEv: MatchEvent = {
      minute: 90,
      type: 'CHANCE',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? `${stop2} minutes of added time signaled for the second half!`
        : `Tambahan waktu ${stop2} menit di babak kedua!`,
    };
    state.events.push(stopEv);
    minuteEvents.push(stopEv);
  }

  if (state.minute === 105 && state.inExtraTime) {
    const etHtEv: MatchEvent = {
      minute: 105,
      type: 'HALFTIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? `Half-time in extra time! Score stands at ${state.home.club.shortCode} ${state.home.goals}–${state.away.goals} ${state.away.club.shortCode}.`
        : `Akhir babak pertama perpanjangan waktu! Skor sementara ${state.home.club.shortCode} ${state.home.goals}–${state.away.goals} ${state.away.club.shortCode}.`,
    };
    state.events.push(etHtEv);
    minuteEvents.push(etHtEv);
  }

  const eventAddedMin = state.addedMinute && state.addedMinute > 0 ? state.addedMinute : undefined;

  // Drain stamina (derby, High Press, Park the Bus, and Hot/Rain weather scale fatigue)
  drainStamina(state.home, state.home.mentality === 'ATT');
  drainStamina(state.away, state.away.mentality === 'ATT');
  const weatherStamExtra = ((options.weather?.staminaDrainMult ?? 1) - 1) * 0.45;
  const derbyStamExtra =
    options.derbyModifiers && options.derbyModifiers.staminaDrainMult > 1
      ? (options.derbyModifiers.staminaDrainMult - 1) * 0.45
      : 0;
  const applyExtraStamina = (team: LiveTeamState) => {
    const instExtra =
      team.instruction === 'HIGH_PRESS'
        ? 0.22
        : team.instruction === 'PARK_THE_BUS'
        ? -0.1
        : 0;
    const totalExtra = weatherStamExtra + derbyStamExtra + instExtra;
    if (Math.abs(totalExtra) < 0.01) return;
    for (const pid of Object.values(team.lineup)) {
      if (team.liveStamina[pid] !== undefined) {
        team.liveStamina[pid] = Math.max(15, Math.min(100, team.liveStamina[pid] - totalExtra));
      }
    }
  };
  applyExtraStamina(state.home);
  applyExtraStamina(state.away);

  // Optional AI auto-subs
  if (options.aiAutoSubsHome && (state.minute % 5 === 0 || state.home.injured.length > 0)) {
    runAISubstitutions(state, 'HOME');
  }
  if (options.aiAutoSubsAway && (state.minute % 5 === 0 || state.away.injured.length > 0)) {
    runAISubstitutions(state, 'AWAY');
  }

  const homeR = evaluateTeamRatings(state.home);
  const awayR = evaluateTeamRatings(state.away);
  if (options.homeStaffBonus?.gkBonus) homeR.gk += options.homeStaffBonus.gkBonus;
  if (options.awayStaffBonus?.gkBonus) awayR.gk += options.awayStaffBonus.gkBonus;

  // Dynamic Home Advantage Match Weight:
  // Combines base home crowd edge + stadium atmosphere (8-sector ultras & enclosed bowl) + Pitch Quality + 12th-Man Fan Happiness!
  const homeStadMetrics = computeStadiumMetrics(state.home.club, options.homeStadiumProjects);
  const homePitchMeta = getPitchQualityMeta(ensureClubPitchQuality(state.home.club));
  const homeFanSummary = getClubFanSummary(state.home.club);
  const closedRatio =
    homeStadMetrics.totalCapacity > 0
      ? homeStadMetrics.closedCapacity / homeStadMetrics.totalCapacity
      : 0;
  const homeAdv = options.neutralVenue
    ? 0
    : Math.max(
        0.5,
        (2.1 +
          homeStadMetrics.atmosphereBonus +
          homePitchMeta.homePitchBonus +
          Math.min(0.6, (homeStadMetrics.activeCapacity / 65_000) * 0.6) +
          homeFanSummary.homeAdvBonus) *
          (1 - closedRatio * 0.45)
      );

  // Tactical counter-mentality rock-paper-scissors weight (amplified by Tactical & Video Analysis Hub!):
  // ATT pressures BAL, BAL controls DEF, DEF counters ATT
  const homeTactBoost = getClubCampusEffects(state.home.club).tacticalCounterBonus;
  const awayTactBoost = getClubCampusEffects(state.away.club).tacticalCounterBonus;
  const tacticalMatchupEdge =
    state.home.mentality === 'ATT' && state.away.mentality === 'BAL'
      ? 0.85 + homeTactBoost
      : state.home.mentality === 'BAL' && state.away.mentality === 'DEF'
      ? 0.75 + homeTactBoost
      : state.home.mentality === 'DEF' && state.away.mentality === 'ATT'
      ? 0.75 + homeTactBoost
      : state.away.mentality === 'ATT' && state.home.mentality === 'BAL'
      ? -(0.85 + awayTactBoost)
      : state.away.mentality === 'BAL' && state.home.mentality === 'DEF'
      ? -(0.75 + awayTactBoost)
      : state.away.mentality === 'DEF' && state.home.mentality === 'ATT'
      ? -(0.75 + awayTactBoost)
      : 0;

  // Live momentum swing weight (-0.9 .. +0.9)
  const livePrevMom = state.momentumHistory[state.momentumHistory.length - 1] ?? 0;
  const momentumWeight = (livePrevMom / 100) * 0.9;

  /**
   * Compresses small OVR/sector differences (|diff| <= 4) so closely matched teams
   * play genuinely balanced matches while still keeping a small edge per OVR point.
   * Beyond 4 points, the advantage ramps smoothly up so clear class gaps still dominate.
   */
  const dampenRatingDiff = (diff: number): number => {
    const abs = Math.abs(diff);
    const sign = Math.sign(diff);
    if (abs <= 4) {
      return sign * (abs * 0.32);
    }
    if (abs <= 10) {
      return sign * (4 * 0.32 + (abs - 4) * 0.85);
    }
    return sign * (4 * 0.32 + 6 * 0.85 + (abs - 10) * 1.15);
  };

  const homeOvr = (homeR.atk + homeR.mid + homeR.def + homeR.gk * 0.6) / 3.6;
  const awayOvr = (awayR.atk + awayR.mid + awayR.def + awayR.gk * 0.6) / 3.6;

  // 1) Possession & momentum (weighted by midfield + overall team class + Home Advantage + multi-source match weights)
  const isDerbyMatch = Boolean(options.derbyModifiers);
  const homeManagerEdge =
    (state.away.club.reputation > state.home.club.reputation ? options.homeManagerBonus?.bigMatchBonus ?? 0 : 0) +
    (isDerbyMatch ? options.homeManagerBonus?.derbyBonus ?? 0 : 0) +
    (state.minute >= 46 && state.home.goals < state.away.goals ? options.homeManagerBonus?.comebackSecondHalfBonus ?? 0 : 0);
  const awayManagerEdge =
    (options.awayManagerBonus?.awayBonus ?? 0) +
    (state.home.club.reputation > state.away.club.reputation ? options.awayManagerBonus?.bigMatchBonus ?? 0 : 0) +
    (isDerbyMatch ? options.awayManagerBonus?.derbyBonus ?? 0 : 0) +
    (state.minute >= 46 && state.away.goals < state.home.goals ? options.awayManagerBonus?.comebackSecondHalfBonus ?? 0 : 0);

  const homeBonusEdge =
    (options.homeMatchBonusWeight ?? 0) +
    (options.homeStaffBonus?.assistantWeight ?? 0) +
    homeManagerEdge;
  const awayBonusEdge =
    (options.awayMatchBonusWeight ?? 0) +
    (options.awayStaffBonus?.assistantWeight ?? 0) +
    awayManagerEdge;

  // Point 2: Tactical Instructions counter-play + Weather × Pitch Tier modifiers
  const computeInstructionEdge = (own: LiveTeamState, opp: LiveTeamState): number => {
    let edge = 0;
    if (own.instruction === 'HIGH_PRESS') {
      edge += 1.25;
      if (opp.instruction === 'PLAY_THROUGH_WINGS') edge += 1.1;
      if (opp.instruction === 'COUNTER_ATTACK') edge -= 1.4;
    } else if (own.instruction === 'COUNTER_ATTACK') {
      edge -= 0.7; // gives up some possession
      if (opp.instruction === 'HIGH_PRESS' || opp.mentality === 'ATT') edge += 1.75;
      if (opp.instruction === 'PARK_THE_BUS') edge -= 1.1;
    } else if (own.instruction === 'PLAY_THROUGH_WINGS') {
      if (opp.instruction === 'PARK_THE_BUS') edge += 1.6;
      if (options.weather?.wingsMod) edge += options.weather.wingsMod;
    } else if (own.instruction === 'PARK_THE_BUS') {
      edge -= 1.2; // concedes possession to sit deep
      if (opp.instruction === 'COUNTER_ATTACK') edge += 1.1;
    }
    return edge;
  };
  const homeInstEdge = computeInstructionEdge(state.home, state.away);
  const awayInstEdge = computeInstructionEdge(state.away, state.home);
  const weatherPassDiff =
    options.weather?.passingMod && homeR.mid !== awayR.mid
      ? Math.sign(homeR.mid - awayR.mid) * options.weather.passingMod * 0.6
      : 0;

  const homeMidPow =
    homeR.mid * 0.7 +
    homeOvr * 0.3 +
    homeAdv +
    (isDerbyMatch && !options.neutralVenue ? 0.55 : 0) +
    tacticalMatchupEdge +
    momentumWeight +
    homeBonusEdge +
    homeInstEdge +
    weatherPassDiff;
  const awayMidPow = awayR.mid * 0.7 + awayOvr * 0.3 + awayBonusEdge + awayInstEdge;
  const gritFactor = options.derbyModifiers?.gritEqualizerFactor ?? 0;
  const effMidDiff = dampenRatingDiff((homeMidPow - awayMidPow) * (1 - gritFactor));
  const homePossProb = Math.max(0.26, Math.min(0.74, 0.5 + effMidDiff * 0.013));

  const homeHasBall = nextRand(state) < homePossProb;
  if (homeHasBall) state._homePossTicks += 1;
  else state._awayPossTicks += 1;

  const totalTicks = state._homePossTicks + state._awayPossTicks;
  const homePossPct = Math.round((state._homePossTicks / totalTicks) * 100);
  state.stats.possession = [homePossPct, 100 - homePossPct];

  const prevMom = state.momentumHistory[state.momentumHistory.length - 1] ?? 0;
  const targetMom = (homeHasBall ? 1 : -1) * (18 + nextRand(state) * 24) + effMidDiff * 1.45;
  const nextMom = Math.max(-100, Math.min(100, Math.round(prevMom * 0.72 + targetMom * 0.28)));
  state.momentumHistory.push(nextMom);

  // 2) Attacking chance creation (balanced within ±4 OVR, scales smoothly for bigger gaps)
  const attackingSide: MatchSide = homeHasBall ? 'HOME' : 'AWAY';
  const attTeam = homeHasBall ? state.home : state.away;
  const defTeam = homeHasBall ? state.away : state.home;
  const attR = homeHasBall ? homeR : awayR;
  const defR = homeHasBall ? awayR : homeR;
  const sideIdx = homeHasBall ? 0 : 1;

  // Tactical tempo & low-block modifiers:
  // - ATT pushes higher tempo (+chance) and leaves space behind (+opp chance)
  // - DEF sits in a compact low-block (-opp chance & -opp xG), with sharp counter-attacks vs ATT
  const attTempoMod =
    (attTeam.mentality === 'ATT' ? 0.03 : attTeam.mentality === 'DEF' ? -0.028 : 0) +
    (defTeam.mentality === 'DEF' ? -0.032 : defTeam.mentality === 'ATT' ? 0.025 : 0);

  const sectorDiff =
    attR.atk * 0.65 +
    attR.mid * 0.35 +
    (homeHasBall ? homeAdv * 0.55 + momentumWeight * 0.6 : -momentumWeight * 0.6) -
    (defR.def * 0.65 + defR.mid * 0.35);
  const effSectorDiff = dampenRatingDiff(sectorDiff);
  const baseChanceProb = 0.215 + effSectorDiff * 0.0032 + attTempoMod;
  const clampedChanceProb = Math.max(0.055, Math.min(0.38, baseChanceProb));

  if (nextRand(state) < clampedChanceProb) {
    const shooter = pickWeightedPlayer(state, attTeam, 'ATK');
    const assister = pickWeightedPlayer(state, attTeam, 'MID');
    const keeper = getGoalkeeper(defTeam);

    state.stats.shots[sideIdx] += 1;

    // Shot quality (xG) & finishing scale gently within ±4 OVR and strongly for bigger class gaps
    const duelDiff =
      attR.atk + (homeHasBall ? homeAdv * 0.4 : 0) - (defR.def * 0.6 + defR.gk * 0.4);
    const effDuelDiff = dampenRatingDiff(duelDiff);
    const counterBonus =
      (attTeam.mentality === 'DEF' && defTeam.mentality === 'ATT' ? 0.026 : 0) +
      (attTeam.instruction === 'COUNTER_ATTACK' &&
      (defTeam.instruction === 'HIGH_PRESS' || defTeam.mentality === 'ATT')
        ? 0.028
        : 0);
    const lowBlockPenalty =
      (defTeam.mentality === 'DEF' ? -0.016 : 0) +
      (defTeam.instruction === 'PARK_THE_BUS' && attTeam.instruction !== 'PLAY_THROUGH_WINGS'
        ? -0.025
        : 0) +
      (attTeam.instruction === 'PARK_THE_BUS' ? -0.028 : 0);
    const duelEdge = effDuelDiff * 0.0038 + counterBonus + lowBlockPenalty;
    const xg = Math.max(0.035, Math.min(0.36, 0.115 + duelEdge + (nextRand(state) - 0.5) * 0.07));
    state.stats.xg[sideIdx] = Number((state.stats.xg[sideIdx] + xg).toFixed(2));

    const onTargetProb = Math.max(0.22, Math.min(0.64, 0.42 + duelEdge * 1.1));
    const isOnTarget = nextRand(state) < onTargetProb;

    const originX = homeHasBall ? 66 + Math.round(nextRand(state) * 20) : 14 + Math.round(nextRand(state) * 20);
    const originY = 24 + Math.round(nextRand(state) * 52);
    const targetX = homeHasBall ? 98 : 2;
    const targetY = 44 + Math.round(nextRand(state) * 12);

    if (isOnTarget) {
      state.stats.shotsOnTarget[sideIdx] += 1;
      const gkSaveBonus = Math.max(
        -0.055,
        Math.min(0.055, dampenRatingDiff(defR.gk - attR.atk) * 0.0018)
      );
      const goalProb = Math.max(0.08, Math.min(0.54, xg / onTargetProb - gkSaveBonus));

      if (nextRand(state) < goalProb) {
        attTeam.goals += 1;
        const activeAttPlayers = Object.values(attTeam.lineup)
          .filter((id) => !attTeam.sentOff.includes(id))
          .map((id) => attTeam.playersById[id])
          .filter((p): p is Player => Boolean(p));

        // Contextual set-piece probabilities (Penalty, Direct Free Kick, Corner Header)
        const defFouls = state.stats.fouls[homeHasBall ? 1 : 0];
        const penChance = Math.max(
          0.055,
          Math.min(0.12, 0.065 + (defFouls > 10 ? 0.025 : 0) + (duelDiff > 6 ? 0.015 : 0))
        );
        const fkChance = options.weather?.type === 'WINDY' ? 0.045 : 0.075;
        const cornerChance = attTeam.instruction === 'PLAY_THROUGH_WINGS' ? 0.17 : 0.11;

        const spRoll = nextRand(state);
        const isPenalty = spRoll < penChance;
        const isFreeKick = !isPenalty && spRoll < penChance + fkChance;
        const isCorner = !isPenalty && !isFreeKick && spRoll < penChance + fkChance + cornerChance;

        let finalScorer = shooter;
        let finalAssister =
          !isPenalty && !isFreeKick && assister && assister.id !== shooter?.id
            ? assister
            : undefined;
        let evOriginX = originX;
        let evOriginY = originY;
        let setPieceType: MatchEvent['setPieceType'];
        let tacticalTag: MatchEvent['tacticalTag'];

        if (isPenalty) {
          setPieceType = 'PENALTY';
          finalScorer =
            resolveEffectiveSetPieceTaker(
              attTeam.setPieceTakers?.penaltyTakerId,
              'PENALTY',
              activeAttPlayers
            ) ?? shooter;
          finalAssister = undefined;
          evOriginX = homeHasBall ? 88 : 12;
          evOriginY = 50;
        } else if (isFreeKick) {
          setPieceType = 'FREE_KICK';
          finalScorer =
            resolveEffectiveSetPieceTaker(
              attTeam.setPieceTakers?.freeKickTakerId,
              'FREE_KICK',
              activeAttPlayers
            ) ?? shooter;
          finalAssister = undefined;
          evOriginX = homeHasBall ? 76 + Math.round(nextRand(state) * 6) : 18 + Math.round(nextRand(state) * 6);
          evOriginY = 30 + Math.round(nextRand(state) * 40);
        } else if (isCorner) {
          setPieceType = 'CORNER';
          const cTaker = resolveEffectiveSetPieceTaker(
            attTeam.setPieceTakers?.cornerTakerId,
            'CORNER',
            activeAttPlayers
          );
          if (cTaker && cTaker.id !== finalScorer?.id) {
            finalAssister = cTaker;
          }
          evOriginX = homeHasBall ? 96 : 4;
          evOriginY = nextRand(state) < 0.5 ? 6 : 94;
        } else if (attTeam.instruction === 'COUNTER_ATTACK') {
          tacticalTag = 'COUNTER_ATTACK';
          evOriginX = homeHasBall ? 52 + Math.round(nextRand(state) * 14) : 34 + Math.round(nextRand(state) * 14);
        } else if (attTeam.instruction === 'PLAY_THROUGH_WINGS') {
          tacticalTag = 'WING_CROSS';
          evOriginY = nextRand(state) < 0.5 ? 12 + Math.round(nextRand(state) * 10) : 78 + Math.round(nextRand(state) * 10);
        } else if (attTeam.instruction === 'HIGH_PRESS') {
          tacticalTag = 'HIGH_PRESS';
        }

        const fallbackFwd = isEn ? 'Forward' : 'Penyerang';
        const fallbackGk = isEn ? 'the keeper' : 'kiper lawan';
        const scorerName = finalScorer?.name ?? fallbackFwd;
        const commentary = isEn
          ? isPenalty
            ? `PENALTY GOAL! ${scorerName} calmly converts from the spot for ${attTeam.club.shortCode}!`
            : isFreeKick
            ? `DIRECT FREE KICK GOAL! ${scorerName} curls a stunning set-piece past ${keeper?.name ?? fallbackGk}!`
            : isCorner
            ? `CORNER HEADER GOAL! ${scorerName} powers home ${finalAssister ? `from ${finalAssister.name}'s whipped corner` : 'from the corner kick'}!`
            : tacticalTag === 'COUNTER_ATTACK'
            ? `COUNTER-ATTACK GOAL! Lightning break finished ruthlessly by ${scorerName} for ${attTeam.club.shortCode}!`
            : tacticalTag === 'WING_CROSS'
            ? `WING CROSS GOAL! ${scorerName} converts a pinpoint delivery from the flank${finalAssister ? ` by ${finalAssister.name}` : ''}!`
            : finalAssister
            ? `GOAL! ${scorerName} finishes a pinpoint pass from ${finalAssister.name} for ${attTeam.club.shortCode}!`
            : `GOAL! A thunderous strike by ${scorerName} beats ${keeper?.name ?? fallbackGk}!`
          : isPenalty
          ? `GOL PENALTI! ${scorerName} mengeksekusi penalti dengan tenang untuk ${attTeam.club.shortCode}!`
          : isFreeKick
          ? `GOL FREE KICK! Tendangan bebas melengkung ${scorerName} tak mampu dijangkau ${keeper?.name ?? fallbackGk}!`
          : isCorner
          ? `GOL SEPAK POJOK! ${scorerName} menyundul bola masuk ${finalAssister ? `dari umpan sudut tajam ${finalAssister.name}` : 'dari skema corner'}!`
          : tacticalTag === 'COUNTER_ATTACK'
          ? `GOL SERANGAN BALIK! Transisi kilat dituntaskan sempurna oleh ${scorerName} untuk ${attTeam.club.shortCode}!`
          : tacticalTag === 'WING_CROSS'
          ? `GOL UMPAN SAYAP! ${scorerName} menyambar umpan silang akurat${finalAssister ? ` dari ${finalAssister.name}` : ''}!`
          : finalAssister
          ? `GOL! ${scorerName} menuntaskan umpan matang ${finalAssister.name} untuk membawa ${attTeam.club.shortCode} mencetak gol!`
          : `GOL! Tembakan keras ${scorerName} gagal dibendung ${keeper?.name ?? fallbackGk}!`;

        const ev: MatchEvent = {
          minute: state.minute,
          addedMinute: eventAddedMin,
          type: 'GOAL',
          team: attackingSide,
          playerId: finalScorer?.id,
          playerName: scorerName,
          assistPlayerId: finalAssister?.id,
          assistPlayerName: finalAssister?.name,
          isPenalty,
          setPieceType,
          tacticalTag,
          isKeyHighlight: true,
          pitchOrigin: { x: evOriginX, y: evOriginY },
          pitchTarget: { x: targetX, y: targetY },
          commentary,
        };
        state.events.push(ev);
        minuteEvents.push(ev);
      } else {
        const ev: MatchEvent = {
          minute: state.minute,
          addedMinute: eventAddedMin,
          type: 'SAVE',
          team: attackingSide,
          playerId: shooter?.id,
          playerName: shooter?.name,
          isKeyHighlight: xg >= 0.16,
          pitchOrigin: { x: originX, y: originY },
          pitchTarget: { x: targetX, y: targetY },
          commentary: isEn
            ? `Brilliant save by ${keeper?.name ?? 'the keeper'}! ${shooter?.name ?? 'The attacker'}'s effort is parried away.`
            : `Penyelamatan gemilang ${keeper?.name ?? 'kiper'}! Sepakan ${shooter?.name ?? 'pemain'} masih bisa ditepis.`,
        };
        state.events.push(ev);
        minuteEvents.push(ev);
      }
    } else if (xg >= 0.17) {
      const ev: MatchEvent = {
        minute: state.minute,
        addedMinute: eventAddedMin,
        type: 'CHANCE',
        team: attackingSide,
        playerId: shooter?.id,
        playerName: shooter?.name,
        isKeyHighlight: false,
        pitchOrigin: { x: originX, y: originY },
        pitchTarget: { x: targetX, y: targetY },
        commentary: isEn
          ? `Big chance for ${attTeam.club.shortCode}! ${shooter?.name ?? 'The forward'}'s strike flashes inches wide of the post.`
          : `Peluang emas ${attTeam.club.shortCode}! Tembakan ${shooter?.name ?? 'pemain'} melenceng tipis dari tiang gawang.`,
      };
      state.events.push(ev);
      minuteEvents.push(ev);
    }
  }

  // 3) Fouls & discipline (~3-4 yellows per match, rare red; amplified in Derbies & heavy rain)
  const foulCardMult = (options.derbyModifiers?.foulCardMult ?? 1.0) * (options.weather?.foulMult ?? 1.0);
  if (nextRand(state) < Math.min(0.32, 0.14 * foulCardMult)) {
    const foulSide: MatchSide = nextRand(state) < 0.5 ? 'HOME' : 'AWAY';
    const foulIdx = foulSide === 'HOME' ? 0 : 1;
    const foulTeam = foulSide === 'HOME' ? state.home : state.away;
    state.stats.fouls[foulIdx] += 1;

    const cardRoll = nextRand(state);
    if (cardRoll < Math.min(0.42, 0.22 * foulCardMult)) {
      const culprit = pickWeightedPlayer(state, foulTeam, 'DEF');
      if (culprit) {
        const isDirectRed = cardRoll < 0.012;
        const prevYellows = foulTeam.yellowCards[culprit.id] ?? 0;

        if (isDirectRed || prevYellows >= 1) {
          foulTeam.sentOff.push(culprit.id);
          state.stats.redCards[foulIdx] += 1;
          const ev: MatchEvent = {
            minute: state.minute,
            type: 'RED_CARD',
            team: foulSide,
            playerId: culprit.id,
            playerName: culprit.name,
            isKeyHighlight: true,
            commentary: isEn
              ? isDirectRed
                ? `STRAIGHT RED CARD! ${culprit.name} (${foulTeam.club.shortCode}) is sent off for a reckless challenge.`
                : `RED CARD! ${culprit.name} (${foulTeam.club.shortCode}) picks up a second yellow and is dismissed.`
              : isDirectRed
              ? `KARTU MERAH LANGSUNG! ${culprit.name} (${foulTeam.club.shortCode}) diusir wasit akibat pelanggaran keras.`
              : `KARTU MERAH! ${culprit.name} (${foulTeam.club.shortCode}) menerima kartu kuning kedua dan harus meninggalkan lapangan.`,
          };
          state.events.push(ev);
          minuteEvents.push(ev);
        } else {
          foulTeam.yellowCards[culprit.id] = 1;
          state.stats.yellowCards[foulIdx] += 1;
          const ev: MatchEvent = {
            minute: state.minute,
            type: 'YELLOW_CARD',
            team: foulSide,
            playerId: culprit.id,
            playerName: culprit.name,
            isKeyHighlight: false,
            commentary: isEn
              ? `Yellow card shown to ${culprit.name} (${foulTeam.club.shortCode}) for a tactical foul.`
              : `Kartu kuning untuk ${culprit.name} (${foulTeam.club.shortCode}) setelah melakukan pelanggaran taktis.`,
          };
          state.events.push(ev);
          minuteEvents.push(ev);
        }
      }
    }
  }

  // 4) Fatigue-driven injury check (higher risk after minute 70, reduced by Pitch Quality & Head Physio!)
  const baseInjuryRisk = state.minute >= 70 ? 0.0045 : 0.0018;
  const avgPhysioMult =
    ((options.homeStaffBonus?.injuryRiskMult ?? 1.0) +
      (options.awayStaffBonus?.injuryRiskMult ?? 1.0)) /
    2;
  const injuryRisk = baseInjuryRisk * homePitchMeta.injuryRiskMult * avgPhysioMult;
  if (nextRand(state) < injuryRisk) {
    const injSide: MatchSide = nextRand(state) < 0.5 ? 'HOME' : 'AWAY';
    const injTeam = injSide === 'HOME' ? state.home : state.away;
    const victim = pickWeightedPlayer(state, injTeam, 'ANY');
    if (victim && !injTeam.injured.includes(victim.id)) {
      injTeam.injured.push(victim.id);
      injTeam.liveStamina[victim.id] = Math.min(injTeam.liveStamina[victim.id] ?? 50, 35);
      const ev: MatchEvent = {
        minute: state.minute,
        type: 'INJURY',
        team: injSide,
        playerId: victim.id,
        playerName: victim.name,
        isKeyHighlight: false,
        commentary: isEn
          ? `Injury concern! ${victim.name} (${injTeam.club.shortCode}) looks in pain and may need to come off.`
          : `Cedera! ${victim.name} (${injTeam.club.shortCode}) tampak kesakitan dan perlu segera diganti.`,
      };
      state.events.push(ev);
      minuteEvents.push(ev);
    }
  }

  // 5) Half-time end (after stoppage time 1)
  if (
    state.minute === 45 &&
    !state.inExtraTime &&
    (state.stoppageTime1 ?? 0) > 0 &&
    (state.addedMinute ?? 0) >= (state.stoppageTime1 ?? 0)
  ) {
    state.justHitHalftime = true;
    const htEvent: MatchEvent = {
      minute: 45,
      addedMinute: state.addedMinute,
      type: 'HALFTIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? `Half-time! Score stands at ${state.home.club.shortCode} ${state.home.goals}–${state.away.goals} ${state.away.club.shortCode}.`
        : `Turun minum! Skor sementara ${state.home.club.shortCode} ${state.home.goals}–${state.away.goals} ${state.away.club.shortCode}.`,
    };
    state.events.push(htEvent);
    minuteEvents.push(htEvent);
  }

  // 6) End of regulation (90' + stoppage time 2): Extra Time if knockout & level, otherwise Full Time
  const finishedRegulation =
    state.minute === 90 &&
    !state.inExtraTime &&
    (state.stoppageTime2 ?? 0) > 0 &&
    (state.addedMinute ?? 0) >= (state.stoppageTime2 ?? 0);

  const tieIsLevel = isTieLevelOnAggregate(
    state.home.goals,
    state.away.goals,
    options.firstLegAggregate
  );

  if (finishedRegulation && options.allowPenalties && tieIsLevel) {
    state.inExtraTime = true;
    state.addedMinute = 0;
    const aggH = state.home.goals + (options.firstLegAggregate?.home ?? 0);
    const aggA = state.away.goals + (options.firstLegAggregate?.away ?? 0);
    const etEvent: MatchEvent = {
      minute: 90,
      addedMinute: state.stoppageTime2,
      type: 'EXTRA_TIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? options.firstLegAggregate
          ? `Aggregate tied at ${aggH}–${aggA} after regulation! We are heading into Extra Time (2×15 mins).`
          : `Level at ${state.home.goals}–${state.away.goals} after 90 minutes! We are heading into Extra Time (2×15 mins).`
        : options.firstLegAggregate
        ? `Agregat imbang ${aggH}–${aggA} di waktu normal! Pertandingan dilanjutkan ke Babak Perpanjangan Waktu (2×15 menit).`
        : `Skor imbang ${state.home.goals}–${state.away.goals} di waktu normal! Pertandingan dilanjutkan ke Babak Perpanjangan Waktu (2×15 menit).`,
    };
    state.events.push(etEvent);
    minuteEvents.push(etEvent);
    return minuteEvents;
  }

  if (finishedRegulation || (state.inExtraTime && state.minute >= 120)) {
    if (options.allowPenalties && tieIsLevel) {
      const homePenProb = Math.max(0.66, Math.min(0.84, 0.75 + (homeR.atk - awayR.gk) * 0.0025));
      const awayPenProb = Math.max(0.66, Math.min(0.84, 0.75 + (awayR.atk - homeR.gk) * 0.0025));
      let hPen = 0;
      let aPen = 0;
      for (let round = 0; round < 5; round++) {
        if (nextRand(state) < homePenProb) hPen += 1;
        if (nextRand(state) < awayPenProb) aPen += 1;
      }
      while (hPen === aPen) {
        if (nextRand(state) < homePenProb) hPen += 1;
        if (nextRand(state) < awayPenProb) aPen += 1;
      }
      state.penalties = { home: hPen, away: aPen };
    }

    state.finished = true;
    const penText = state.penalties
      ? isEn
        ? ` (${state.penalties.home}–${state.penalties.away} on penalties)`
        : ` (Adu Penalti ${state.penalties.home}–${state.penalties.away})`
      : state.inExtraTime
      ? isEn
        ? ' (After Extra Time)'
        : ' (Setelah Perpanjangan Waktu)'
      : '';
    const ftEvent: MatchEvent = {
      minute: state.inExtraTime ? 120 : 90,
      addedMinute: state.inExtraTime ? undefined : state.stoppageTime2,
      type: 'FULLTIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: isEn
        ? `Full-time whistle! Final score: ${state.home.club.name} ${state.home.goals}–${state.away.goals} ${state.away.club.name}${penText}.`
        : `Peluit panjang berbunyi! Hasil akhir: ${state.home.club.name} ${state.home.goals}–${state.away.goals} ${state.away.club.name}${penText}.`,
    };
    state.events.push(ftEvent);
    minuteEvents.push(ftEvent);
  }

  return minuteEvents;
}

function playerMatchVariance(seed: number, playerId: string): number {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < playerId.length; i++) {
    h = Math.imul(h ^ playerId.charCodeAt(i), 0x85ebca6b);
  }
  h ^= h >>> 13;
  // Two-sample triangular distribution in [-0.85, +0.95] so standout games & off-days happen naturally
  const u1 = ((h >>> 0) % 1000) / 1000;
  const u2 = (((h >>> 10) ^ (h << 5)) >>> 0) % 1000 / 1000;
  return Number(((u1 + u2 - 1) * 0.92).toFixed(2));
}

export function extractMatchSummary(state: LiveMatchState): MatchResultSummary {
  const playerDeltas: Record<string, PlayerMatchDelta> = {};

  // Compute match average OVR so elite players dominating weaker opposition earn elite ratings
  const allActiveOvrs: number[] = [];
  for (const t of [state.home, state.away]) {
    for (const pid of Object.values(t.lineup)) {
      const pl = t.playersById[pid];
      if (pl) allActiveOvrs.push(pl.overall);
    }
  }
  const matchAvgOvr =
    allActiveOvrs.length > 0
      ? allActiveOvrs.reduce((s, v) => s + v, 0) / allActiveOvrs.length
      : 68;

  const collectTeam = (team: LiveTeamState, side: MatchSide, scored: number, conceded: number) => {
    const activeSet = new Set(Object.values(team.lineup));
    const subbedInIds = new Set<string>();
    for (const ev of state.events) {
      if (ev.team === side && ev.type === 'SUBSTITUTION' && ev.playerId) {
        subbedInIds.add(ev.playerId);
      }
      if (ev.team === side && ev.subOutPlayerId) activeSet.add(ev.subOutPlayerId);
      if (ev.team === side && ev.playerId) activeSet.add(ev.playerId);
    }
    const poss = side === 'HOME' ? state.stats.possession[0] : state.stats.possession[1];
    const teamWon = scored > conceded;
    const teamLost = scored < conceded;

    for (const pid of activeSet) {
      const p = team.playersById[pid];
      if (!p) continue;
      const goals = state.events.filter((e) => e.type === 'GOAL' && e.playerId === pid).length;
      const assists = state.events.filter((e) => e.type === 'GOAL' && e.assistPlayerId === pid).length;
      const yellows = team.yellowCards[pid] ?? 0;
      const reds = team.sentOff.includes(pid) ? 1 : 0;
      const injured = team.injured.includes(pid) ? 1 + (Math.abs(state._rngState) % 4) : 0;

      // Smooth OVR quality scaling + relative match dominance so 85+ OVR stars consistently average 7.3-8.2+
      // even when facing other top clubs, while matchday variance still lets lower-OVR players shine on great days
      const ovrQualityBonus = Math.max(-0.2, Math.min(1.25, (p.overall - 67) * 0.045));
      const classEdge = Math.max(-0.3, Math.min(0.65, (p.overall - matchAvgOvr) * 0.035));
      const formEdge = ((p.form - 70) / 30) * 0.22;
      const matchDayRoll = playerMatchVariance(state._rngState, pid);
      const resultBonus = teamWon ? 0.34 : teamLost ? -0.22 : 0.08;
      const possBonus =
        poss >= 56 && (POSITION_ZONE[p.position] === 'MID' || POSITION_ZONE[p.position] === 'ATK')
          ? 0.16
          : 0;

      let rating =
        6.35 +
        ovrQualityBonus +
        classEdge +
        formEdge +
        matchDayRoll +
        resultBonus +
        possBonus +
        goals * 1.05 +
        assists * 0.65 -
        yellows * 0.28 -
        reds * 1.5;
      if ((p.position === 'GK' || POSITION_ZONE[p.position] === 'DEF') && conceded === 0) {
        rating += p.position === 'GK' ? 0.7 : 0.32;
      }
      if (conceded >= 3 && (p.position === 'GK' || POSITION_ZONE[p.position] === 'DEF')) {
        rating -= 0.45;
      }
      rating = Math.max(4.0, Math.min(10.0, Number(rating.toFixed(1))));

      playerDeltas[pid] = {
        playerId: pid,
        played: true,
        started: !subbedInIds.has(pid),
        staminaAfter: Math.round(team.liveStamina[pid] ?? p.stamina),
        goals,
        assists,
        yellowCards: yellows,
        redCards: reds,
        injuryWeeksAdded: injured,
        rating,
      };
    }
  };

  collectTeam(state.home, 'HOME', state.home.goals, state.away.goals);
  collectTeam(state.away, 'AWAY', state.away.goals, state.home.goals);

  return {
    homeGoals: state.home.goals,
    awayGoals: state.away.goals,
    penalties: state.penalties,
    stats: state.stats,
    events: state.events,
    momentumHistory: state.momentumHistory,
    playerDeltas,
  };
}

export function simulateMatchInstant(
  homeClub: Club,
  awayClub: Club,
  homeSquad: Player[],
  awaySquad: Player[],
  options: MatchSimulationOptions = {}
): MatchResultSummary {
  const autoAI = options.autoPickAILineup !== false;
  const effHome =
    autoAI && homeClub.id !== options.userClubId
      ? buildMatchdayClubForAI(
          homeClub,
          homeSquad,
          awaySquad,
          !options.neutralVenue,
          Boolean(options.unlimitedForeign)
        )
      : homeClub;
  const effAway =
    autoAI && awayClub.id !== options.userClubId
      ? buildMatchdayClubForAI(
          awayClub,
          awaySquad,
          homeSquad,
          false,
          Boolean(options.unlimitedForeign)
        )
      : awayClub;

  const state = createLiveMatch(effHome, effAway, homeSquad, awaySquad, options);
  const fullOptions: MatchSimulationOptions = {
    aiAutoSubsHome: homeClub.id !== options.userClubId,
    aiAutoSubsAway: awayClub.id !== options.userClubId,
    ...options,
  };
  while (!state.finished) {
    stepMatchMinute(state, fullOptions);
  }
  return extractMatchSummary(state);
}

// ---------------------------------------------------------------------------
// Fast Weighted Simulation Engine for Background AI Matches (100x+ faster)
// Uses the exact same evaluateTeamRatings (OVR, form, morale, stamina, fit,
// formation, mentality), dynamic home advantage, and tactical counter-weights,
// without 90-minute tick loops or commentary/event string allocations.
// ---------------------------------------------------------------------------

function nextRandSeeded(rng: { s: number }): number {
  rng.s = (rng.s + 0x6d2b79f5) | 0;
  let t = Math.imul(rng.s ^ (rng.s >>> 15), 1 | rng.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function samplePoisson(lambda: number, rng: { s: number }): number {
  const clamped = Math.max(0.05, Math.min(6.5, lambda));
  const L = Math.exp(-clamped);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= nextRandSeeded(rng);
  } while (p > L && k < 10);
  return k - 1;
}

function dampenRatingDiffFast(diff: number): number {
  const abs = Math.abs(diff);
  const sign = Math.sign(diff);
  if (abs <= 4) return sign * (abs * 0.32);
  if (abs <= 10) return sign * (4 * 0.32 + (abs - 4) * 0.85);
  return sign * (4 * 0.32 + 6 * 0.85 + (abs - 10) * 1.15);
}

function buildFastMatchdayTeamState(
  club: Club,
  squad: Player[],
  mentalityOverride?: Mentality
): { team: LiveTeamState; starters: Player[]; subs: Player[] } {
  const playersById: Record<string, Player> = {};
  const liveStamina: Record<string, number> = {};
  for (let i = 0; i < squad.length; i++) {
    const p = squad[i];
    playersById[p.id] = p;
    liveStamina[p.id] = p.stamina;
  }

  const formation = club.tactics.formation;
  const slots = FORMATIONS[formation].slots;
  const lineup: Record<string, string> = {};
  const used = new Set<string>();
  const starters: Player[] = [];

  // Fast path: reuse stored Best XI slots when player is healthy & reasonably fresh
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const storedId = club.tactics.lineup[slot.slotKey];
    const stored = storedId ? playersById[storedId] : undefined;
    if (
      stored &&
      stored.injuryWeeks === 0 &&
      stored.suspendedMatches === 0 &&
      stored.stamina >= 60 &&
      !used.has(stored.id)
    ) {
      lineup[slot.slotKey] = stored.id;
      used.add(stored.id);
      starters.push(stored);
    }
  }

  // Fill any missing/injured/exhausted slots from remaining available squad
  if (starters.length < slots.length) {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      if (lineup[slot.slotKey]) continue;
      let best: Player | undefined;
      let bestScore = -Infinity;
      for (let j = 0; j < squad.length; j++) {
        const p = squad[j];
        if (used.has(p.id)) continue;
        const unavailablePenalty = p.injuryWeeks > 0 || p.suspendedMatches > 0 ? 1000 : 0;
        const fit = getPositionFit(p, slot.position).multiplier;
        const fatiguePenalty = p.stamina >= 65 ? 0 : (65 - p.stamina) * 0.9;
        const score = p.overall * fit - fatiguePenalty - unavailablePenalty;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (best) {
        lineup[slot.slotKey] = best.id;
        used.add(best.id);
        starters.push(best);
      }
    }
  }

  // Pick 3 realistic outfield bench subs
  const benchIds: string[] = [];
  const subs: Player[] = [];
  for (let i = 0; i < club.tactics.bench.length && subs.length < 3; i++) {
    const bid = club.tactics.bench[i];
    const p = playersById[bid];
    if (
      p &&
      !used.has(p.id) &&
      p.position !== 'GK' &&
      p.injuryWeeks === 0 &&
      p.suspendedMatches === 0
    ) {
      benchIds.push(p.id);
      subs.push(p);
      used.add(p.id);
    }
  }
  if (subs.length < 3) {
    for (let i = 0; i < squad.length && subs.length < 3; i++) {
      const p = squad[i];
      if (
        !used.has(p.id) &&
        p.position !== 'GK' &&
        p.injuryWeeks === 0 &&
        p.suspendedMatches === 0
      ) {
        benchIds.push(p.id);
        subs.push(p);
        used.add(p.id);
      }
    }
  }

  const team: LiveTeamState = {
    club,
    formation,
    mentality: mentalityOverride ?? club.tactics.mentality,
    instruction: club.tactics.instruction ?? 'BALANCED',
    setPieceTakers: club.tactics.setPieceTakers,
    lineup,
    bench: benchIds,
    playersById,
    liveStamina,
    yellowCards: {},
    sentOff: [],
    injured: [],
    subsUsed: subs.length,
    goals: 0,
  };

  return { team, starters, subs };
}

function pickWeightedFromList(
  players: Player[],
  zoneBias: 'ATK' | 'MID' | 'ANY',
  rng: { s: number },
  excludeId?: string
): Player | undefined {
  let total = 0;
  const weights: number[] = new Array(players.length);
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (p.id === excludeId) {
      weights[i] = 0;
      continue;
    }
    const zone = POSITION_ZONE[p.position];
    if (zone === 'GK' && zoneBias !== 'ANY') {
      weights[i] = 0;
      continue;
    }
    const zW =
      zoneBias === 'ATK'
        ? zone === 'ATK'
          ? 6
          : zone === 'MID'
          ? 2.5
          : 0.6
        : zoneBias === 'MID'
        ? zone === 'MID'
          ? 5
          : zone === 'ATK'
          ? 2.5
          : 1.5
        : zone === 'GK'
        ? 0.25
        : 1;
    const ovrBoost = Math.pow(Math.max(0.6, (p.overall - 45) / 22), 1.35);
    const w = zW * ovrBoost;
    weights[i] = w;
    total += w;
  }
  if (total <= 0) return undefined;
  let r = nextRandSeeded(rng) * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[players.length - 1];
}

/**
 * Ultra-fast weighted match simulator for background AI-vs-AI fixtures.
 * Preserves full statistical parity with the 90-minute match engine (team sector ratings,
 * mentality rock-paper-scissors, form, morale, stamina, positional chemistry, stadium home advantage)
 * while running 100x+ faster by skipping minute-by-minute event & commentary generation.
 */
export function simulateMatchWeightedFast(
  homeClub: Club,
  awayClub: Club,
  homeSquad: Player[],
  awaySquad: Player[],
  options: MatchSimulationOptions = {}
): MatchResultSummary {
  const rng = { s: options.seed ?? Math.floor(Math.random() * 2_000_000_000) };

  // Lightweight adaptive mentality based on club reputation/venue (no full-squad re-sort)
  const repDiff = homeClub.reputation - awayClub.reputation + (options.neutralVenue ? 0 : 3);
  const homeMentality: Mentality =
    repDiff >= 6 ? 'ATT' : repDiff <= -6 ? 'DEF' : homeClub.tactics.mentality;
  const awayMentality: Mentality =
    repDiff <= -5 ? 'ATT' : repDiff >= 5 ? 'DEF' : awayClub.tactics.mentality;

  const hBuilt = buildFastMatchdayTeamState(homeClub, homeSquad, homeMentality);
  const aBuilt = buildFastMatchdayTeamState(awayClub, awaySquad, awayMentality);

  const homeR = evaluateTeamRatings(hBuilt.team);
  const awayR = evaluateTeamRatings(aBuilt.team);

  // Dynamic Home Advantage Match Weight (+2.4 .. +4.6)
  const homeStadLevel = homeClub.facilities?.stadium ?? 1;
  const homeStadCap = homeClub.stadiumCapacity ?? 15_000;
  const homeAdv = options.neutralVenue
    ? 0
    : 2.4 +
      Math.min(1.4, Math.max(0, homeStadLevel - 1) * 0.14) +
      Math.min(0.8, (homeStadCap / 60_000) * 0.8);

  // Tactical counter-mentality rock-paper-scissors weight
  const tacticalMatchupEdge =
    homeMentality === 'ATT' && awayMentality === 'BAL'
      ? 0.85
      : homeMentality === 'BAL' && awayMentality === 'DEF'
      ? 0.75
      : homeMentality === 'DEF' && awayMentality === 'ATT'
      ? 0.75
      : awayMentality === 'ATT' && homeMentality === 'BAL'
      ? -0.85
      : awayMentality === 'BAL' && homeMentality === 'DEF'
      ? -0.75
      : awayMentality === 'DEF' && homeMentality === 'ATT'
      ? -0.75
      : 0;

  const homeOvr = (homeR.atk + homeR.mid + homeR.def + homeR.gk * 0.6) / 3.6;
  const awayOvr = (awayR.atk + awayR.mid + awayR.def + awayR.gk * 0.6) / 3.6;

  const homeMidPow = homeR.mid * 0.7 + homeOvr * 0.3 + homeAdv + tacticalMatchupEdge;
  const awayMidPow = awayR.mid * 0.7 + awayOvr * 0.3;
  const midDiff = dampenRatingDiffFast(homeMidPow - awayMidPow);

  const homeAttVsDef = dampenRatingDiffFast(
    homeR.atk * 0.62 + homeR.mid * 0.38 + homeAdv * 0.65 + tacticalMatchupEdge * 0.5 -
      (awayR.def * 0.68 + awayR.gk * 0.32)
  );
  const awayAttVsDef = dampenRatingDiffFast(
    awayR.atk * 0.62 + awayR.mid * 0.38 - homeAdv * 0.45 - tacticalMatchupEdge * 0.5 -
      (homeR.def * 0.68 + homeR.gk * 0.32)
  );

  // Mentality tempo adjustment (ATT creates & concedes slightly more; DEF tightens both ends)
  const tempoMult =
    (homeMentality === 'ATT' ? 1.07 : homeMentality === 'DEF' ? 0.92 : 1.0) *
    (awayMentality === 'ATT' ? 1.07 : awayMentality === 'DEF' ? 0.92 : 1.0);

  // Calibrated expected goals (~2.65 total goals/match average, realistic upsets & blowouts)
  const homeLambda = Math.max(
    0.2,
    Math.min(4.5, (1.32 + homeAttVsDef * 0.062 + midDiff * 0.022) * tempoMult)
  );
  const awayLambda = Math.max(
    0.18,
    Math.min(4.3, (1.16 + awayAttVsDef * 0.062 - midDiff * 0.022) * tempoMult)
  );

  const homeGoals = samplePoisson(homeLambda, rng);
  const awayGoals = samplePoisson(awayLambda, rng);

  let penalties: { home: number; away: number } | undefined;
  if (
    options.allowPenalties &&
    isTieLevelOnAggregate(homeGoals, awayGoals, options.firstLegAggregate)
  ) {
    let hPen = 0;
    let aPen = 0;
    const hConv = Math.max(0.65, Math.min(0.86, 0.75 + (homeR.atk - awayR.gk) * 0.004));
    const aConv = Math.max(0.65, Math.min(0.86, 0.75 + (awayR.atk - homeR.gk) * 0.004));
    for (let k = 0; k < 5; k++) {
      if (nextRandSeeded(rng) < hConv) hPen += 1;
      if (nextRandSeeded(rng) < aConv) aPen += 1;
    }
    let sd = 0;
    while (hPen === aPen && sd < 10) {
      sd += 1;
      const hs = nextRandSeeded(rng) < hConv;
      const as = nextRandSeeded(rng) < aConv;
      if (hs) hPen += 1;
      if (as) aPen += 1;
    }
    if (hPen === aPen) {
      if (nextRandSeeded(rng) < 0.5) hPen += 1;
      else aPen += 1;
    }
    penalties = { home: hPen, away: aPen };
  }

  const playerDeltas: Record<string, PlayerMatchDelta> = {};

  if (!options.skipPlayerDeltas) {
    const buildSideDeltas = (
      starters: Player[],
      subs: Player[],
      mentality: Mentality,
      goalsFor: number,
      goalsAgainst: number
    ) => {
      const participants = [...starters, ...subs];
      const starterSet = new Set(starters.map((p) => p.id));
      const goalMap: Record<string, number> = {};
      const assistMap: Record<string, number> = {};
      const yellowMap: Record<string, number> = {};
      const redMap: Record<string, number> = {};
      const injMap: Record<string, number> = {};

      // Distribute goals & assists weighted by position + OVR
      for (let g = 0; g < goalsFor; g++) {
        const scorer = pickWeightedFromList(participants, 'ATK', rng);
        if (scorer) {
          goalMap[scorer.id] = (goalMap[scorer.id] ?? 0) + 1;
          if (nextRandSeeded(rng) < 0.76) {
            const assister = pickWeightedFromList(participants, 'MID', rng, scorer.id);
            if (assister) assistMap[assister.id] = (assistMap[assister.id] ?? 0) + 1;
          }
        }
      }

      // Realistic yellow cards (~1.45/team), red cards (~0.05/team), injuries (~0.032/team)
      const yellows = samplePoisson(1.45, rng);
      for (let y = 0; y < yellows; y++) {
        const p = pickWeightedFromList(participants, 'ANY', rng);
        if (p) {
          yellowMap[p.id] = (yellowMap[p.id] ?? 0) + 1;
          if (yellowMap[p.id] >= 2) {
            redMap[p.id] = 1;
          }
        }
      }
      if (nextRandSeeded(rng) < 0.045) {
        const p = pickWeightedFromList(participants, 'ANY', rng);
        if (p) redMap[p.id] = 1;
      }
      if (nextRandSeeded(rng) < 0.032) {
        const p = pickWeightedFromList(participants, 'ANY', rng);
        if (p) injMap[p.id] = 1 + Math.floor(nextRandSeeded(rng) * 3);
      }

      const baseDrain = mentality === 'ATT' ? 24 : mentality === 'DEF' ? 18 : 21;
      const resultMod = goalsFor > goalsAgainst ? 0.35 : goalsFor < goalsAgainst ? -0.35 : 0;

      for (let i = 0; i < participants.length; i++) {
        const p = participants[i];
        const isStarter = starterSet.has(p.id);
        const isGk = p.position === 'GK';
        const drainBase = isGk ? 8 : isStarter ? baseDrain : Math.round(baseDrain * 0.45);
        const ageExtra = p.age >= 33 ? 3 : p.age <= 22 ? -2 : 0;
        const drain = Math.max(4, drainBase + ageExtra + Math.round((nextRandSeeded(rng) - 0.5) * 6));
        const staminaAfter = Math.max(25, Math.min(100, p.stamina - drain));

        const g = goalMap[p.id] ?? 0;
        const a = assistMap[p.id] ?? 0;
        const yc = yellowMap[p.id] ?? 0;
        const rc = redMap[p.id] ?? 0;
        const inj = injMap[p.id] ?? 0;

        const cleanSheetBonus =
          goalsAgainst === 0 && (isGk || POSITION_ZONE[p.position] === 'DEF') ? 0.45 : 0;
        const noise = (nextRandSeeded(rng) - 0.5) * 0.7;
        const rawRating =
          6.4 +
          resultMod +
          g * 0.85 +
          a * 0.5 +
          cleanSheetBonus -
          yc * 0.25 -
          rc * 1.1 +
          noise;
        const rating = Number(Math.max(4.5, Math.min(9.8, rawRating)).toFixed(1));

        playerDeltas[p.id] = {
          playerId: p.id,
          played: true,
          started: isStarter,
          staminaAfter,
          goals: g,
          assists: a,
          yellowCards: yc,
          redCards: rc,
          injuryWeeksAdded: inj,
          rating,
        };
      }
    };

    buildSideDeltas(hBuilt.starters, hBuilt.subs, homeMentality, homeGoals, awayGoals);
    buildSideDeltas(aBuilt.starters, aBuilt.subs, awayMentality, awayGoals, homeGoals);
  }

  const homePoss = Math.max(30, Math.min(70, Math.round(50 + midDiff * 1.3)));
  return {
    homeGoals,
    awayGoals,
    penalties,
    stats: {
      possession: [homePoss, 100 - homePoss],
      shots: [Math.max(homeGoals + 2, Math.round(homeLambda * 6.5)), Math.max(awayGoals + 2, Math.round(awayLambda * 6.5))],
      shotsOnTarget: [Math.max(homeGoals, Math.round(homeLambda * 2.7)), Math.max(awayGoals, Math.round(awayLambda * 2.7))],
      xg: [Number(homeLambda.toFixed(2)), Number(awayLambda.toFixed(2))],
      fouls: [10, 10],
      yellowCards: [0, 0],
      redCards: [0, 0],
    },
    events: [],
    momentumHistory: [],
    playerDeltas,
  };
}

// ---------------------------------------------------------------------------
// Transparent Penalty Telemetry, Live Ratings & Match Rewards
// ---------------------------------------------------------------------------

export interface TeamPenaltyReport {
  activePlayers: number;
  avgStamina: number;
  fatiguePenaltyPct: number;
  redCardPenaltyPct: number;
  outOfPosCount: number;
  outOfPosPenaltyPct: number;
  totalPenaltyPct: number;
}

export function getTeamLivePenalties(team: LiveTeamState): TeamPenaltyReport {
  const formDef = FORMATIONS[team.formation];
  let stamSum = 0;
  let active = 0;
  let outOfPosCount = 0;
  let fitLossSum = 0;

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    if (!p) continue;
    active += 1;
    stamSum += team.liveStamina[pid] ?? p.stamina;
    const fit = getPositionFit(p, slot.position);
    if (fit.fit === 'OUT_OF_POSITION' || fit.fit === 'EMERGENCY_GK') {
      outOfPosCount += 1;
    }
    fitLossSum += 1 - fit.multiplier;
  }

  const avgStamina = active > 0 ? Math.round(stamSum / active) : 0;
  const fatiguePenaltyPct =
    avgStamina < 65 ? Math.min(25, Math.round(((65 - avgStamina) / 65) * 28)) : 0;
  const missing = Math.max(0, 11 - active);
  const redCardPenaltyPct = Math.round(missing * 8.5);
  const outOfPosPenaltyPct = active > 0 ? Math.round((fitLossSum / active) * 100) : 0;

  return {
    activePlayers: active,
    avgStamina,
    fatiguePenaltyPct,
    redCardPenaltyPct,
    outOfPosCount,
    outOfPosPenaltyPct,
    totalPenaltyPct: fatiguePenaltyPct + redCardPenaltyPct + outOfPosPenaltyPct,
  };
}

export interface LivePlayerRatingRow {
  playerId: string;
  name: string;
  nationality: string;
  position: Position;
  stamina: number;
  goals: number;
  penaltyGoals: number;
  assists: number;
  yellowCards: number;
  redCard: boolean;
  injured: boolean;
  rating: number;
  isOnPitch: boolean;
}

export function getLivePlayerRatings(state: LiveMatchState, side: MatchSide): LivePlayerRatingRow[] {
  const team = side === 'HOME' ? state.home : state.away;
  const conceded = side === 'HOME' ? state.away.goals : state.home.goals;
  const scored = side === 'HOME' ? state.home.goals : state.away.goals;
  const onPitchSet = new Set(
    Object.values(team.lineup).filter((id) => !team.sentOff.includes(id))
  );
  const involvedSet = new Set<string>(Object.values(team.lineup));
  for (const ev of state.events) {
    if (ev.team === side && ev.subOutPlayerId) involvedSet.add(ev.subOutPlayerId);
    if (ev.team === side && ev.playerId) involvedSet.add(ev.playerId);
  }

  const allActiveOvrs: number[] = [];
  for (const t of [state.home, state.away]) {
    for (const pid of Object.values(t.lineup)) {
      const pl = t.playersById[pid];
      if (pl) allActiveOvrs.push(pl.overall);
    }
  }
  const matchAvgOvr =
    allActiveOvrs.length > 0
      ? allActiveOvrs.reduce((s, v) => s + v, 0) / allActiveOvrs.length
      : 68;

  const rows: LivePlayerRatingRow[] = [];
  const progress = Math.min(1, state.minute / 60);

  for (const pid of involvedSet) {
    const p = team.playersById[pid];
    if (!p) continue;
    const goalEvents = state.events.filter((e) => e.type === 'GOAL' && e.playerId === pid);
    const goals = goalEvents.length;
    const penaltyGoals = goalEvents.filter((e) => e.isPenalty).length;
    const assists = state.events.filter((e) => e.type === 'GOAL' && e.assistPlayerId === pid).length;
    const yellows = team.yellowCards[pid] ?? 0;
    const redCard = team.sentOff.includes(pid);
    const injured = team.injured.includes(pid);
    const stam = Math.round(team.liveStamina[pid] ?? p.stamina);

    let rating = 6.0;
    if (state.minute > 0) {
      const ovrQualityBonus = Math.max(-0.2, Math.min(1.25, (p.overall - 67) * 0.045));
      const classEdge = Math.max(-0.3, Math.min(0.65, (p.overall - matchAvgOvr) * 0.035));
      const formEdge = ((p.form - 70) / 30) * 0.22;
      const matchDayRoll = playerMatchVariance(state._rngState, pid);

      rating =
        6.0 +
        (0.35 + ovrQualityBonus + classEdge + formEdge + matchDayRoll) * progress +
        goals * 1.05 +
        assists * 0.65 -
        yellows * 0.28 -
        (redCard ? 1.5 : 0);
      if ((p.position === 'GK' || POSITION_ZONE[p.position] === 'DEF') && conceded === 0 && state.minute >= 30) {
        rating += p.position === 'GK' ? 0.65 : 0.28;
      }
      if (scored > conceded && state.minute >= 30) rating += 0.28;
      else if (scored < conceded && state.minute >= 45) rating -= 0.2;
      if (conceded >= 3 && (p.position === 'GK' || POSITION_ZONE[p.position] === 'DEF')) rating -= 0.45;
      rating = Math.max(4.0, Math.min(10.0, Number(rating.toFixed(1))));
    }

    rows.push({
      playerId: pid,
      name: p.name,
      nationality: p.nationality,
      position: p.position,
      stamina: stam,
      goals,
      penaltyGoals,
      assists,
      yellowCards: yellows,
      redCard,
      injured,
      rating,
      isOnPitch: onPitchSet.has(pid),
    });
  }

  return rows.sort((a, b) => b.rating - a.rating);
}

export interface MatchRewardBreakdown {
  outcome: 'W' | 'D' | 'L';
  points: number;
  winBonusEur: number;
  cleanSheetBonusEur: number;
  ticketIncomeEur: number;
  redCardFineEur: number;
  netCashEur: number;
  moraleDelta: number;
}

export function computeMatchRewards(
  club: Club,
  isHome: boolean,
  goalsFor: number,
  goalsAgainst: number,
  redCards: number,
  leagueTier: number
): MatchRewardBreakdown {
  const outcome: 'W' | 'D' | 'L' =
    goalsFor > goalsAgainst ? 'W' : goalsFor === goalsAgainst ? 'D' : 'L';
  const points = outcome === 'W' ? 3 : outcome === 'D' ? 1 : 0;

  const isTopTier = leagueTier === 1;
  const mr = ECONOMY_BALANCE.matchRewards;
  // Scale matchday bonus smoothly by club reputation so Liga 1/2 clubs don't get European-sized windfalls
  const repFactor = Math.max(0.65, Math.min(2.2, 0.55 + ((club.reputation - 50) / 40) * 1.45));
  const rawWin = isTopTier ? mr.tier1WinBaseEur : mr.tier2WinBaseEur;
  const rawDraw = isTopTier ? mr.tier1DrawBaseEur : mr.tier2DrawBaseEur;
  const rawCs = isTopTier ? mr.tier1CleanSheetEur : mr.tier2CleanSheetEur;
  const winBonusEur =
    outcome === 'W'
      ? Math.round((rawWin * repFactor) / 500) * 500
      : outcome === 'D'
      ? Math.round((rawDraw * repFactor) / 500) * 500
      : 0;
  const cleanSheetBonusEur =
    goalsAgainst === 0 ? Math.round((rawCs * repFactor) / 500) * 500 : 0;
  const ticketIncomeEur = isHome
    ? Math.round((club.stadiumCapacity ?? 15000) * (0.45 + club.facilities.stadium * 0.1) * 1.4)
    : 0;
  const redCardFineEur = redCards * (isTopTier ? 3000 : 1500);
  const netCashEur = winBonusEur + cleanSheetBonusEur + ticketIncomeEur - redCardFineEur;
  const moraleDelta = outcome === 'W' ? 4 : outcome === 'L' ? -4 : 0;

  return {
    outcome,
    points,
    winBonusEur,
    cleanSheetBonusEur,
    ticketIncomeEur,
    redCardFineEur,
    netCashEur,
    moraleDelta,
  };
}

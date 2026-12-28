import { FORMATIONS } from '@/lib/constants/formations';
import { getForeignQuotaRules, isForeignPlayer } from '@/lib/engine/managementEngine';
import type {
  Club,
  FormationId,
  MatchEvent,
  MatchStats,
  Mentality,
  Player,
  Position,
} from '@/lib/types/game';
import { getEffectiveSlotRating, getPositionFit, POSITION_ZONE } from '@/lib/utils/positions';

export type MatchSide = 'HOME' | 'AWAY';

export interface LiveTeamState {
  club: Club;
  formation: FormationId;
  mentality: Mentality;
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
  /** Seeded or Math.random RNG */
  _rngState: number;
}

export interface MatchSimulationOptions {
  seed?: number;
  neutralVenue?: boolean;
  allowPenalties?: boolean;
  unlimitedForeign?: boolean;
  aiAutoSubsHome?: boolean;
  aiAutoSubsAway?: boolean;
}

export interface PlayerMatchDelta {
  playerId: string;
  played: boolean;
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
        commentary: `Kick-off! ${homeClub.name} menjamu ${awayClub.name} di ${homeClub.stadiumName ?? 'stadion utama'}.`,
      },
    ],
    unlimitedForeign: Boolean(options.unlimitedForeign),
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
  activePlayerIds: string[];
}

function evaluateTeamRatings(team: LiveTeamState): TeamSectorRatings {
  const formDef = FORMATIONS[team.formation];
  let atkSum = 0;
  let atkCnt = 0;
  let midSum = 0;
  let midCnt = 0;
  let defSum = 0;
  let defCnt = 0;
  let gkRating = 45;
  const activePlayerIds: string[] = [];

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const p = team.playersById[pid];
    if (!p) continue;

    activePlayerIds.push(pid);
    const eff = getEffectiveSlotRating(p, slot.position, team.liveStamina[pid]);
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

  // Mentality modifiers
  const mentalityMod =
    team.mentality === 'ATT'
      ? { atk: 1.07, mid: 1.01, def: 0.93 }
      : team.mentality === 'DEF'
      ? { atk: 0.92, mid: 0.98, def: 1.08 }
      : { atk: 1.0, mid: 1.0, def: 1.0 };

  return {
    atk: (atkCnt > 0 ? atkSum / atkCnt : 45) * mentalityMod.atk * manPenalty,
    mid: (midCnt > 0 ? midSum / midCnt : 45) * mentalityMod.mid * manPenalty,
    def: (defCnt > 0 ? defSum / defCnt : 45) * mentalityMod.def * manPenalty,
    gk: gkRating,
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
    candidates.push({ player: p, weight });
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

  state.events.push({
    minute: state.minute,
    type: 'SUBSTITUTION',
    team: side,
    playerId: inPlayerId,
    playerName: inP?.name,
    subOutPlayerId: outPlayerId,
    subOutPlayerName: outP?.name,
    isKeyHighlight: false,
    commentary: `Pergantian pemain ${team.club.shortCode}: ${inP?.name ?? 'Pemain'} masuk menggantikan ${outP?.name ?? 'Pemain'}.`,
  });
  return true;
}

export function applyTacticChange(
  state: LiveMatchState,
  side: MatchSide,
  formation: FormationId,
  mentality: Mentality
): void {
  const team = side === 'HOME' ? state.home : state.away;
  const oldFormation = team.formation;
  team.mentality = mentality;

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

  const mentalityLabel = mentality === 'ATT' ? 'Menyerang' : mentality === 'DEF' ? 'Bertahan' : 'Seimbang';
  state.events.push({
    minute: state.minute,
    type: 'TACTIC_CHANGE',
    team: side,
    isKeyHighlight: false,
    commentary: `Perubahan taktik ${team.club.shortCode}: formasi ${formation}, mentalitas ${mentalityLabel}.`,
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

    if (isInjured || (state.minute >= 58 && stamina < 58)) {
      let bestSubId: string | undefined;
      let bestScore = -1;
      for (const bid of team.bench) {
        const bp = team.playersById[bid];
        if (!bp || bp.position === 'GK') continue;
        const fit = getPositionFit(bp, slot.position).multiplier;
        const score = bp.overall * fit;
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
  const drainMult = isAttackingMentality ? 1.18 : team.mentality === 'DEF' ? 0.92 : 1.0;

  for (const slot of formDef.slots) {
    const pid = team.lineup[slot.slotKey];
    if (!pid || team.sentOff.includes(pid)) continue;
    const baseDrain = slot.position === 'GK' ? 0.08 : 0.42;
    const current = team.liveStamina[pid] ?? 80;
    team.liveStamina[pid] = Math.max(15, Number((current - baseDrain * drainMult).toFixed(2)));
  }
}

export function stepMatchMinute(
  state: LiveMatchState,
  options: MatchSimulationOptions = {}
): MatchEvent[] {
  if (state.finished) return [];

  state.minute += 1;
  const minuteEvents: MatchEvent[] = [];

  if (state.minute === 45) {
    const htEvent: MatchEvent = {
      minute: 45,
      type: 'HALFTIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: `Turun minum! Skor sementara ${state.home.club.shortCode} ${state.home.goals}–${state.away.goals} ${state.away.club.shortCode}.`,
    };
    state.events.push(htEvent);
    minuteEvents.push(htEvent);
  }

  // Drain stamina
  drainStamina(state.home, state.home.mentality === 'ATT');
  drainStamina(state.away, state.away.mentality === 'ATT');

  // Optional AI auto-subs
  if (options.aiAutoSubsHome && (state.minute % 5 === 0 || state.home.injured.length > 0)) {
    runAISubstitutions(state, 'HOME');
  }
  if (options.aiAutoSubsAway && (state.minute % 5 === 0 || state.away.injured.length > 0)) {
    runAISubstitutions(state, 'AWAY');
  }

  const homeR = evaluateTeamRatings(state.home);
  const awayR = evaluateTeamRatings(state.away);
  const homeAdv = options.neutralVenue ? 0 : 2.8;

  // 1) Possession & momentum
  const homeMidPow = homeR.mid + homeAdv;
  const awayMidPow = awayR.mid;
  const homePossProb = Math.max(0.28, Math.min(0.72, 0.5 + (homeMidPow - awayMidPow) * 0.015));

  const homeHasBall = nextRand(state) < homePossProb;
  if (homeHasBall) state._homePossTicks += 1;
  else state._awayPossTicks += 1;

  const totalTicks = state._homePossTicks + state._awayPossTicks;
  const homePossPct = Math.round((state._homePossTicks / totalTicks) * 100);
  state.stats.possession = [homePossPct, 100 - homePossPct];

  const prevMom = state.momentumHistory[state.momentumHistory.length - 1] ?? 0;
  const targetMom = (homeHasBall ? 1 : -1) * (18 + nextRand(state) * 25) + (homeMidPow - awayMidPow) * 1.4;
  const nextMom = Math.max(-100, Math.min(100, Math.round(prevMom * 0.72 + targetMom * 0.28)));
  state.momentumHistory.push(nextMom);

  // 2) Attacking chance creation (~16-22 total shots per match)
  const attackingSide: MatchSide = homeHasBall ? 'HOME' : 'AWAY';
  const attTeam = homeHasBall ? state.home : state.away;
  const defTeam = homeHasBall ? state.away : state.home;
  const attR = homeHasBall ? homeR : awayR;
  const defR = homeHasBall ? awayR : homeR;
  const sideIdx = homeHasBall ? 0 : 1;

  const baseChanceProb = 0.22 + (attR.atk + attR.mid * 0.5 - (defR.def + defR.mid * 0.5)) * 0.0022;
  const clampedChanceProb = Math.max(0.09, Math.min(0.34, baseChanceProb));

  if (nextRand(state) < clampedChanceProb) {
    const shooter = pickWeightedPlayer(state, attTeam, 'ATK');
    const assister = pickWeightedPlayer(state, attTeam, 'MID');
    const keeper = getGoalkeeper(defTeam);

    state.stats.shots[sideIdx] += 1;

    // Shot quality (xG) depends on ATK vs DEF+GK with enough variance for occasional upsets
    const duelEdge = (attR.atk + (homeHasBall ? homeAdv * 0.45 : 0) - (defR.def * 0.65 + defR.gk * 0.35)) * 0.0038;
    const xg = Math.max(0.04, Math.min(0.38, 0.115 + duelEdge + (nextRand(state) - 0.5) * 0.1));
    state.stats.xg[sideIdx] = Number((state.stats.xg[sideIdx] + xg).toFixed(2));

    const onTargetProb = Math.max(0.28, Math.min(0.64, 0.42 + duelEdge * 1.1));
    const isOnTarget = nextRand(state) < onTargetProb;

    const originX = homeHasBall ? 66 + Math.round(nextRand(state) * 20) : 14 + Math.round(nextRand(state) * 20);
    const originY = 24 + Math.round(nextRand(state) * 52);
    const targetX = homeHasBall ? 98 : 2;
    const targetY = 44 + Math.round(nextRand(state) * 12);

    if (isOnTarget) {
      state.stats.shotsOnTarget[sideIdx] += 1;
      const goalProb = Math.max(0.14, Math.min(0.55, xg / onTargetProb));

      if (nextRand(state) < goalProb) {
        attTeam.goals += 1;
        const isPenalty = nextRand(state) < 0.14;
        const validAssister =
          !isPenalty && assister && assister.id !== shooter?.id ? assister : undefined;
        const ev: MatchEvent = {
          minute: state.minute,
          type: 'GOAL',
          team: attackingSide,
          playerId: shooter?.id,
          playerName: shooter?.name ?? 'Penyerang',
          assistPlayerId: validAssister?.id,
          assistPlayerName: validAssister?.name,
          isPenalty,
          isKeyHighlight: true,
          pitchOrigin: { x: originX, y: originY },
          pitchTarget: { x: targetX, y: targetY },
          commentary: isPenalty
            ? `GOL PENALTI! ${shooter?.name ?? 'Penyerang'} mengeksekusi penalti dengan tenang untuk ${attTeam.club.shortCode}!`
            : validAssister
            ? `GOL! ${shooter?.name ?? 'Penyerang'} menuntaskan umpan matang ${validAssister.name} untuk membawa ${attTeam.club.shortCode} mencetak gol!`
            : `GOL! Tembakan keras ${shooter?.name ?? 'Penyerang'} gagal dibendung ${keeper?.name ?? 'kiper lawan'}!`,
        };
        state.events.push(ev);
        minuteEvents.push(ev);
      } else {
        const ev: MatchEvent = {
          minute: state.minute,
          type: 'SAVE',
          team: attackingSide,
          playerId: shooter?.id,
          playerName: shooter?.name,
          isKeyHighlight: xg >= 0.16,
          pitchOrigin: { x: originX, y: originY },
          pitchTarget: { x: targetX, y: targetY },
          commentary: `Penyelamatan gemilang ${keeper?.name ?? 'kiper'}! Sepakan ${shooter?.name ?? 'pemain'} masih bisa ditepis.`,
        };
        state.events.push(ev);
        minuteEvents.push(ev);
      }
    } else if (xg >= 0.17) {
      const ev: MatchEvent = {
        minute: state.minute,
        type: 'CHANCE',
        team: attackingSide,
        playerId: shooter?.id,
        playerName: shooter?.name,
        isKeyHighlight: false,
        pitchOrigin: { x: originX, y: originY },
        pitchTarget: { x: targetX, y: targetY },
        commentary: `Peluang emas ${attTeam.club.shortCode}! Tembakan ${shooter?.name ?? 'pemain'} melenceng tipis dari tiang gawang.`,
      };
      state.events.push(ev);
      minuteEvents.push(ev);
    }
  }

  // 3) Fouls & discipline (~3-4 yellows per match, rare red)
  if (nextRand(state) < 0.14) {
    const foulSide: MatchSide = nextRand(state) < 0.5 ? 'HOME' : 'AWAY';
    const foulIdx = foulSide === 'HOME' ? 0 : 1;
    const foulTeam = foulSide === 'HOME' ? state.home : state.away;
    state.stats.fouls[foulIdx] += 1;

    const cardRoll = nextRand(state);
    if (cardRoll < 0.22) {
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
            commentary: isDirectRed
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
            commentary: `Kartu kuning untuk ${culprit.name} (${foulTeam.club.shortCode}) setelah melakukan pelanggaran taktis.`,
          };
          state.events.push(ev);
          minuteEvents.push(ev);
        }
      }
    }
  }

  // 4) Fatigue-driven injury check (higher risk after minute 70)
  const injuryRisk = state.minute >= 70 ? 0.0045 : 0.0018;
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
        commentary: `Cedera! ${victim.name} (${injTeam.club.shortCode}) tampak kesakitan dan perlu segera diganti.`,
      };
      state.events.push(ev);
      minuteEvents.push(ev);
    }
  }

  // 5) Full-time at minute 90
  if (state.minute >= 90) {
    if (options.allowPenalties && state.home.goals === state.away.goals) {
      let hPen = 0;
      let aPen = 0;
      for (let round = 0; round < 5; round++) {
        if (nextRand(state) < 0.76) hPen += 1;
        if (nextRand(state) < 0.76) aPen += 1;
      }
      while (hPen === aPen) {
        if (nextRand(state) < 0.76) hPen += 1;
        if (nextRand(state) < 0.76) aPen += 1;
      }
      state.penalties = { home: hPen, away: aPen };
    }

    state.finished = true;
    const penText = state.penalties
      ? ` (Adu Penalti ${state.penalties.home}–${state.penalties.away})`
      : '';
    const ftEvent: MatchEvent = {
      minute: 90,
      type: 'FULLTIME',
      team: 'NEUTRAL',
      isKeyHighlight: false,
      commentary: `Peluit panjang berbunyi! Hasil akhir: ${state.home.club.name} ${state.home.goals}–${state.away.goals} ${state.away.club.name}${penText}.`,
    };
    state.events.push(ftEvent);
    minuteEvents.push(ftEvent);
  }

  return minuteEvents;
}

export function extractMatchSummary(state: LiveMatchState): MatchResultSummary {
  const playerDeltas: Record<string, PlayerMatchDelta> = {};

  const collectTeam = (team: LiveTeamState, side: MatchSide, conceded: number) => {
    const activeSet = new Set(Object.values(team.lineup));
    // Also include anyone subbed off or sent off
    for (const ev of state.events) {
      if (ev.team === side && ev.subOutPlayerId) activeSet.add(ev.subOutPlayerId);
      if (ev.team === side && ev.playerId) activeSet.add(ev.playerId);
    }

    for (const pid of activeSet) {
      const p = team.playersById[pid];
      if (!p) continue;
      const goals = state.events.filter((e) => e.type === 'GOAL' && e.playerId === pid).length;
      const assists = state.events.filter((e) => e.type === 'GOAL' && e.assistPlayerId === pid).length;
      const yellows = team.yellowCards[pid] ?? 0;
      const reds = team.sentOff.includes(pid) ? 1 : 0;
      const injured = team.injured.includes(pid) ? 1 + (Math.abs(state._rngState) % 4) : 0;

      let rating = 6.4 + goals * 1.1 + assists * 0.6 - yellows * 0.3 - reds * 1.5;
      if (p.position === 'GK' && conceded === 0) rating += 0.8;
      rating = Math.max(4.0, Math.min(10.0, Number(rating.toFixed(1))));

      playerDeltas[pid] = {
        playerId: pid,
        played: true,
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

  collectTeam(state.home, 'HOME', state.away.goals);
  collectTeam(state.away, 'AWAY', state.home.goals);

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
  const state = createLiveMatch(homeClub, awayClub, homeSquad, awaySquad, options);
  const fullOptions: MatchSimulationOptions = {
    aiAutoSubsHome: true,
    aiAutoSubsAway: true,
    ...options,
  };
  while (!state.finished) {
    stepMatchMinute(state, fullOptions);
  }
  return extractMatchSummary(state);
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

  const rows: LivePlayerRatingRow[] = [];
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

    let rating = 6.3 + goals * 1.15 + assists * 0.6 - yellows * 0.3 - (redCard ? 1.6 : 0);
    if (p.position === 'GK' && conceded === 0 && state.minute >= 30) rating += 0.7;
    if (scored > conceded && state.minute >= 45) rating += 0.2;
    if (conceded >= 3 && (p.position === 'GK' || p.position === 'CB')) rating -= 0.4;
    rating = Math.max(4.0, Math.min(10.0, Number(rating.toFixed(1))));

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
  const winBonusEur =
    outcome === 'W' ? (isTopTier ? 25000 : 12000) : outcome === 'D' ? (isTopTier ? 8000 : 4000) : 0;
  const cleanSheetBonusEur = goalsAgainst === 0 ? (isTopTier ? 5000 : 2500) : 0;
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

import type { Club, League } from '@/lib/types/game';
import type { JobOffer, ManagerProfile } from './economyEngine';
import { ensureClubFanState } from './fanEngine';
import {
  computeManagerModifiers,
  generateEmergencyRescueOffers,
} from './managerCareerEngine';

export type BoardExpectationTier =
  | 'TITLE'
  | 'CONTINENTAL'
  | 'PROMOTION'
  | 'UPPER_HALF'
  | 'MID_TABLE'
  | 'AVOID_RELEGATION';

export type BoardNegotiationChoice = 'STANDARD' | 'AMBITIOUS';

export interface BoardPillarScores {
  league: number; // 0..100 (50% weight)
  finance: number; // 0..100 (20% weight)
  fans: number; // 0..100 (15% weight)
  cups: number; // 0..100 (15% weight)
}

export interface BoardUltimatum {
  active: boolean;
  matchesRemaining: number;
  pointsRequired: number;
  pointsEarned: number;
  issuedMatchday: number;
}

export interface BoardHistoryPoint {
  matchday: number;
  confidence: number;
  noteId: string;
  noteEn: string;
}

export interface BoardState {
  season: string;
  confidence: number; // 0..100
  pillars: BoardPillarScores;
  baseTarget: BoardExpectationTier;
  activeTarget: BoardExpectationTier;
  negotiationChoice: BoardNegotiationChoice;
  /** Season string when user has already confirmed Standard vs Ambitious */
  expectationDecidedSeason: string | null;
  /** Protected matchdays before sacking/ultimatum can trigger */
  graceMatchesRemaining: number;
  ultimatum: BoardUltimatum | null;
  sacked: boolean;
  rescueOffers: JobOffer[];
  history: BoardHistoryPoint[];
}

export function getBoardTargetLabel(
  tier: BoardExpectationTier,
  lang: 'id' | 'en'
): string {
  const map: Record<BoardExpectationTier, { id: string; en: string }> = {
    TITLE: { id: 'Juara Liga', en: 'Win the League' },
    CONTINENTAL: { id: 'Zona Kontinental (Top 4)', en: 'Continental Zone (Top 4)' },
    PROMOTION: { id: 'Promosi ke Kasta Atas', en: 'Win Promotion' },
    UPPER_HALF: { id: 'Papan Atas (Paruh Atas)', en: 'Top Half Finish' },
    MID_TABLE: { id: 'Papan Tengah Stabil', en: 'Mid-Table Stability' },
    AVOID_RELEGATION: { id: 'Hindari Degradasi', en: 'Avoid Relegation' },
  };
  return map[tier][lang];
}

export function getBoardStatusMeta(confidence: number): {
  tier: 'UNTOUCHABLE' | 'SECURE' | 'STABLE' | 'UNDER_PRESSURE' | 'CRITICAL';
  labelId: string;
  labelEn: string;
} {
  if (confidence >= 85) {
    return { tier: 'UNTOUCHABLE', labelId: 'Tak Tersentuh', labelEn: 'Untouchable' };
  }
  if (confidence >= 65) {
    return { tier: 'SECURE', labelId: 'Aman', labelEn: 'Secure' };
  }
  if (confidence >= 45) {
    return { tier: 'STABLE', labelId: 'Stabil', labelEn: 'Stable' };
  }
  if (confidence >= 25) {
    return { tier: 'UNDER_PRESSURE', labelId: 'Dalam Tekanan', labelEn: 'Under Pressure' };
  }
  return { tier: 'CRITICAL', labelId: 'Kritis / Ultimatum', labelEn: 'Critical / Ultimatum' };
}

/**
 * Computes realistic baseline board target from club reputation relative to its league.
 */
export function computeBaseBoardTarget(
  club: Club,
  league: League | undefined,
  leagueClubs: Club[]
): BoardExpectationTier {
  const sorted = [...leagueClubs]
    .filter((c) => !c.isReserveTeam)
    .sort((a, b) => b.reputation - a.reputation);
  const total = Math.max(1, sorted.length);
  const repIdx = sorted.findIndex((c) => c.id === club.id);
  const relPos = repIdx >= 0 ? (repIdx + 1) / total : 0.5;
  const isLowerTier = (league?.tier ?? 1) > 1 && (league?.promotionSpots ?? 0) > 0;

  if (relPos <= 0.14) return isLowerTier ? 'PROMOTION' : 'TITLE';
  if (relPos <= 0.30) return isLowerTier ? 'PROMOTION' : 'CONTINENTAL';
  if (relPos <= 0.52) return 'UPPER_HALF';
  if (relPos <= 0.78) return 'MID_TABLE';
  return 'AVOID_RELEGATION';
}

export function elevateBoardTarget(base: BoardExpectationTier, league?: League): BoardExpectationTier {
  const isLowerTier = (league?.tier ?? 1) > 1 && (league?.promotionSpots ?? 0) > 0;
  switch (base) {
    case 'AVOID_RELEGATION':
      return 'MID_TABLE';
    case 'MID_TABLE':
      return 'UPPER_HALF';
    case 'UPPER_HALF':
      return isLowerTier ? 'PROMOTION' : 'CONTINENTAL';
    case 'CONTINENTAL':
      return 'TITLE';
    case 'PROMOTION':
      return 'TITLE';
    case 'TITLE':
    default:
      return 'TITLE';
  }
}

export function computeAmbitiousBudgetBonusEur(club: Club, league?: League): number {
  const tier = league?.tier ?? 1;
  const floorByTier = tier === 1 ? 450_000 : tier === 2 ? 220_000 : 120_000;
  const pctBonus = Math.round(Math.max(0, club.budget) * 0.12);
  return Math.max(floorByTier, Math.min(8_000_000, pctBonus));
}

export function createInitialBoardState(
  club: Club,
  league: League | undefined,
  leagueClubs: Club[],
  season: string,
  options?: { graceMatches?: number; decided?: boolean }
): BoardState {
  const baseTarget = computeBaseBoardTarget(club, league, leagueClubs);
  const { fanHappiness } = ensureClubFanState(club);
  const confidence = 68;
  return {
    season,
    confidence,
    pillars: {
      league: 68,
      finance: club.budget >= 0 ? 74 : 42,
      fans: fanHappiness,
      cups: 65,
    },
    baseTarget,
    activeTarget: baseTarget,
    negotiationChoice: 'STANDARD',
    expectationDecidedSeason: options?.decided ? season : null,
    graceMatchesRemaining: options?.graceMatches ?? 6,
    ultimatum: null,
    sacked: false,
    rescueOffers: [],
    history: [
      {
        matchday: 1,
        confidence,
        noteId: 'Awal musim baru bersama direksi.',
        noteEn: 'Start of a new season with the board.',
      },
    ],
  };
}

/**
 * Save-safe normalizer for BoardState on legacy saves.
 */
export function ensureBoardState(
  existing: BoardState | null | undefined,
  club: Club | undefined,
  league: League | undefined,
  leagueClubs: Club[],
  season: string,
  currentMatchday: number
): BoardState | null {
  if (!club) return null;
  if (!existing) {
    // If loading an existing mid-season save, skip negotiation modal for current season
    return createInitialBoardState(club, league, leagueClubs, season, {
      graceMatches: currentMatchday <= 6 ? Math.max(1, 7 - currentMatchday) : 3,
      decided: currentMatchday > 2,
    });
  }
  return {
    ...existing,
    pillars: existing.pillars ?? { league: 65, finance: 70, fans: 65, cups: 65 },
    history: Array.isArray(existing.history) ? existing.history : [],
    rescueOffers: Array.isArray(existing.rescueOffers) ? existing.rescueOffers : [],
  };
}

export function applySeasonExpectationChoice(
  board: BoardState,
  choice: BoardNegotiationChoice,
  club: Club,
  league: League | undefined
): { nextBoard: BoardState; budgetBonusEur: number } {
  const activeTarget =
    choice === 'AMBITIOUS' ? elevateBoardTarget(board.baseTarget, league) : board.baseTarget;
  const budgetBonusEur =
    choice === 'AMBITIOUS' ? computeAmbitiousBudgetBonusEur(club, league) : 0;

  return {
    nextBoard: {
      ...board,
      activeTarget,
      negotiationChoice: choice,
      expectationDecidedSeason: board.season,
      confidence: choice === 'AMBITIOUS' ? Math.min(80, board.confidence + 4) : board.confidence,
    },
    budgetBonusEur,
  };
}

export function getTargetRankCutoff(
  target: BoardExpectationTier,
  totalTeams: number,
  league?: League
): number {
  const n = Math.max(4, totalTeams);
  switch (target) {
    case 'TITLE':
      return 1;
    case 'PROMOTION':
      return Math.max(1, (league?.promotionSpots ?? 2) + (league?.promotionPlayoffSpots ?? 0));
    case 'CONTINENTAL':
      return Math.min(4, Math.max(2, Math.round(n * 0.25)));
    case 'UPPER_HALF':
      return Math.ceil(n * 0.5);
    case 'MID_TABLE':
      return Math.ceil(n * 0.72);
    case 'AVOID_RELEGATION':
    default:
      return Math.max(1, n - Math.max(1, league?.relegationSpots ?? 2));
  }
}

export function isBoardTargetMet(
  target: BoardExpectationTier,
  rank: number,
  totalTeams: number,
  league?: League
): boolean {
  const relSpots = Math.max(1, league?.relegationSpots ?? 2);
  if (target === 'AVOID_RELEGATION') {
    return rank <= Math.max(1, totalTeams - relSpots);
  }
  const cutoff = getTargetRankCutoff(target, totalTeams, league);
  return rank <= cutoff;
}

export interface WeeklyBoardEvalInput {
  board: BoardState;
  club: Club;
  league: League | undefined;
  allClubs: Club[];
  allLeagues: League[];
  managerProfile: ManagerProfile;
  matchday: number;
  rank: number;
  totalTeams: number;
  matchOutcome?: 'W' | 'D' | 'L';
  isDerby?: boolean;
  derbyBoardMult?: number;
  cupScoreOverride?: number;
  ffpBreachCount: number;
  consecutiveDeficitSeasons: number;
}

export interface WeeklyBoardEvalResult {
  nextBoard: BoardState;
  ultimatumJustIssued: boolean;
  ultimatumSurvived: boolean;
  justSacked: boolean;
  confidenceDelta: number;
}

/**
 * Evaluates weekly Board Confidence across 4 transparent pillars:
 * League (50%), Finance (20%), Fan Mood (15%), Cups (15%).
 * Handles grace period, derby amplification, ultimatum 3-match countdown, and sacking.
 */
export function evaluateWeeklyBoardConfidence(
  input: WeeklyBoardEvalInput
): WeeklyBoardEvalResult {
  const {
    board,
    club,
    league,
    allClubs,
    allLeagues,
    managerProfile,
    matchday,
    rank,
    totalTeams,
    matchOutcome,
    isDerby,
    derbyBoardMult = 1.6,
    cupScoreOverride,
    ffpBreachCount,
    consecutiveDeficitSeasons,
  } = input;

  const mods = computeManagerModifiers(managerProfile);
  const { fanHappiness } = ensureClubFanState(club);

  // 1. League Pillar (50%)
  const relSpots = Math.max(1, league?.relegationSpots ?? 2);
  const cutoff =
    board.activeTarget === 'AVOID_RELEGATION'
      ? Math.max(1, totalTeams - relSpots)
      : getTargetRankCutoff(board.activeTarget, totalTeams, league);

  const rankDiff = cutoff - rank; // positive = beating target, negative = below target
  let leagueScore = 66 + rankDiff * 7;
  if (matchOutcome === 'W') leagueScore += 6;
  else if (matchOutcome === 'L') leagueScore -= 7;
  leagueScore = Math.max(5, Math.min(100, Math.round(leagueScore)));

  // 2. Finance Pillar (20%)
  let financeScore = 76 + mods.boardFinanceBonus;
  if (club.budget < 0) financeScore -= 28;
  if (club.budget < -1_500_000) financeScore -= 18;
  if (ffpBreachCount > 0) financeScore -= ffpBreachCount * 15;
  if (consecutiveDeficitSeasons > 0) financeScore -= consecutiveDeficitSeasons * 12;
  financeScore = Math.max(5, Math.min(100, Math.round(financeScore)));

  // 3. Fans Pillar (15%)
  const fansScore = Math.max(5, Math.min(100, Math.round(fanHappiness)));

  // 4. Cups Pillar (15%)
  const cupsScore =
    typeof cupScoreOverride === 'number'
      ? Math.max(10, Math.min(100, Math.round(cupScoreOverride)))
      : board.pillars.cups;

  const rawComposite =
    leagueScore * 0.5 + financeScore * 0.2 + fansScore * 0.15 + cupsScore * 0.15;

  // Smooth step toward target composite + ambition/pressure scaling
  let delta = (rawComposite - board.confidence) * 0.32;
  if (delta < 0) {
    if (board.negotiationChoice === 'AMBITIOUS') delta *= 1.35;
    delta *= mods.boardPressureDampener;
  }
  if (isDerby && matchOutcome) {
    if (matchOutcome === 'W') delta = Math.max(delta, 3) * derbyBoardMult;
    else if (matchOutcome === 'L') delta = Math.min(delta, -3) * derbyBoardMult;
  }

  const clampedDelta = Math.max(-14, Math.min(12, Math.round(delta)));
  let nextConfidence = Math.max(0, Math.min(100, board.confidence + clampedDelta));

  const nextGrace = Math.max(0, board.graceMatchesRemaining - 1);
  let nextUltimatum = board.ultimatum ? { ...board.ultimatum } : null;
  let ultimatumJustIssued = false;
  let ultimatumSurvived = false;
  let justSacked = false;
  let nextSacked = board.sacked;
  let nextRescueOffers = board.rescueOffers;

  // Ultimatum tick if active
  if (nextUltimatum && nextUltimatum.active && matchOutcome) {
    const pts = matchOutcome === 'W' ? 3 : matchOutcome === 'D' ? 1 : 0;
    nextUltimatum.pointsEarned += pts;
    nextUltimatum.matchesRemaining = Math.max(0, nextUltimatum.matchesRemaining - 1);

    if (nextUltimatum.pointsEarned >= nextUltimatum.pointsRequired) {
      // Survived ultimatum!
      ultimatumSurvived = true;
      nextUltimatum = null;
      nextConfidence = Math.max(nextConfidence, 38);
    } else if (nextUltimatum.matchesRemaining <= 0) {
      // Failed ultimatum -> Sacked!
      justSacked = true;
      nextSacked = true;
      nextUltimatum = null;
      nextConfidence = Math.min(nextConfidence, 10);
      nextRescueOffers = generateEmergencyRescueOffers(
        allClubs,
        allLeagues,
        club.id,
        managerProfile,
        league?.id
      );
    }
  } else if (!nextUltimatum && !nextSacked && nextGrace === 0 && nextConfidence < 25) {
    // Trigger 3-match ultimatum
    const ptsReq =
      board.activeTarget === 'TITLE' || board.activeTarget === 'PROMOTION'
        ? 6
        : board.activeTarget === 'AVOID_RELEGATION'
        ? 4
        : 5;
    nextUltimatum = {
      active: true,
      matchesRemaining: 3,
      pointsRequired: ptsReq,
      pointsEarned: 0,
      issuedMatchday: matchday,
    };
    ultimatumJustIssued = true;
  }

  let noteId = 'Evaluasi rutin direksi.';
  let noteEn = 'Routine board evaluation.';
  if (justSacked) {
    noteId = 'Direksi memutus kontrak Anda setelah gagal memenuhi ultimatum.';
    noteEn = 'The board terminated your contract after failing the ultimatum.';
  } else if (ultimatumSurvived) {
    noteId = 'Anda selamat dari ultimatum direksi!';
    noteEn = 'You survived the board ultimatum!';
  } else if (ultimatumJustIssued) {
    noteId = 'ULTIMATUM: Direksi memberi kesempatan terakhir dalam 3 laga.';
    noteEn = 'ULTIMATUM: The board gave you 3 matches to save your job.';
  } else if (isDerby && matchOutcome === 'W') {
    noteId = 'Kemenangan Derbi melambungkan kepercayaan direksi!';
    noteEn = 'Derby victory sent board confidence soaring!';
  } else if (isDerby && matchOutcome === 'L') {
    noteId = 'Kekalahan Derbi memicu kekecewaan besar di ruang direksi.';
    noteEn = 'Derby defeat sparked major frustration in the boardroom.';
  } else if (clampedDelta >= 3) {
    noteId = 'Direksi puas dengan tren positif tim.';
    noteEn = 'Board is pleased with the club’s positive momentum.';
  } else if (clampedDelta <= -3) {
    noteId = 'Direksi menyoroti penurunan performa tim.';
    noteEn = 'Board is concerned by the recent dip in form.';
  }

  const nextHistory: BoardHistoryPoint[] = [
    ...board.history.filter((h) => h.matchday !== matchday),
    { matchday, confidence: nextConfidence, noteId, noteEn },
  ].slice(-40);

  return {
    nextBoard: {
      ...board,
      confidence: nextConfidence,
      pillars: {
        league: leagueScore,
        finance: financeScore,
        fans: fansScore,
        cups: cupsScore,
      },
      graceMatchesRemaining: nextGrace,
      ultimatum: nextUltimatum,
      sacked: nextSacked,
      rescueOffers: nextRescueOffers,
      history: nextHistory,
    },
    ultimatumJustIssued,
    ultimatumSurvived,
    justSacked,
    confidenceDelta: clampedDelta,
  };
}

/**
 * Computes end-of-season board reward/penalty for meeting or missing expectations.
 */
export function evaluateSeasonEndBoardOutcome(
  board: BoardState,
  finalRank: number,
  totalTeams: number,
  league: League | undefined
): { met: boolean; xpBonus: number; repDelta: number; summaryId: string; summaryEn: string } {
  const met = isBoardTargetMet(board.activeTarget, finalRank, totalTeams, league);
  const ambitious = board.negotiationChoice === 'AMBITIOUS';
  if (met) {
    const xpBonus = ambitious ? 160 : 100;
    const repDelta = ambitious ? 4 : 2;
    return {
      met: true,
      xpBonus,
      repDelta,
      summaryId: ambitious
        ? `Target Ambisius Direksi (${getBoardTargetLabel(board.activeTarget, 'id')}) TERCAPAI! Reputasi & XP melonjak.`
        : `Target Direksi (${getBoardTargetLabel(board.activeTarget, 'id')}) tercapai di peringkat #${finalRank}.`,
      summaryEn: ambitious
        ? `Ambitious Board Target (${getBoardTargetLabel(board.activeTarget, 'en')}) ACHIEVED! Major Reputation & XP boost.`
        : `Board Target (${getBoardTargetLabel(board.activeTarget, 'en')}) achieved finishing #${finalRank}.`,
    };
  }
  return {
    met: false,
    xpBonus: 0,
    repDelta: ambitious ? -3 : -2,
    summaryId: `Target Direksi (${getBoardTargetLabel(board.activeTarget, 'id')}) gagal tercapai (finis #${finalRank}).`,
    summaryEn: `Board Target (${getBoardTargetLabel(board.activeTarget, 'en')}) missed (finished #${finalRank}).`,
  };
}

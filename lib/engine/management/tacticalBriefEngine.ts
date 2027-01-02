import { getCountryByLeagueId } from '@/lib/constants/countries';
import type {
  Club,
  ClubStaffMember,
  FormationId,
  Mentality,
  Player,
  SetPieceTakers,
  StaffRole,
  TacticalInstruction,
} from '@/lib/types/game';
import { ensureClubCampusBuildings } from './campusEngine';
import { ensureClubPitchQuality, getPitchQualityMeta } from './stadiumEngine';

export interface TacticalInstructionMeta {
  id: TacticalInstruction;
  labelId: string;
  labelEn: string;
  shortId: string;
  shortEn: string;
  proId: string;
  proEn: string;
  conId: string;
  conEn: string;
}

export const TACTICAL_INSTRUCTION_META: Record<TacticalInstruction, TacticalInstructionMeta> = {
  BALANCED: {
    id: 'BALANCED',
    labelId: 'Seimbang',
    labelEn: 'Balanced',
    shortId: 'Normal',
    shortEn: 'Balanced',
    proId: 'Stabil di semua lini tanpa beban stamina tambahan.',
    proEn: 'Balanced across all lines with no extra stamina drain.',
    conId: 'Tidak ada bonus taktik khusus.',
    conEn: 'No specialized tactical bonus.',
  },
  HIGH_PRESS: {
    id: 'HIGH_PRESS',
    labelId: 'High Press',
    labelEn: 'High Press',
    shortId: 'High Press',
    shortEn: 'High Press',
    proId: '+Dominasi bola & peluang gol cepat; kuat lawan Play Through Wings.',
    proEn: '+Possession & early chances; strong vs Play Through Wings.',
    conId: 'Stamina terkuras +25% & rawan kena Counter-Attack.',
    conEn: '+25% faster stamina drain & vulnerable to Counter-Attack.',
  },
  COUNTER_ATTACK: {
    id: 'COUNTER_ATTACK',
    labelId: 'Serangan Balik',
    labelEn: 'Counter-Attack',
    shortId: 'Counter',
    shortEn: 'Counter',
    proId: 'Mematikan melawan High Press & mentalitas ATT.',
    proEn: 'Lethal against High Press & Attacking setups.',
    conId: 'Kalah penguasaan bola & tumpul melawan Park the Bus.',
    conEn: 'Lower possession & blunted against Park the Bus.',
  },
  PLAY_THROUGH_WINGS: {
    id: 'PLAY_THROUGH_WINGS',
    labelId: 'Serang Sayap',
    labelEn: 'Play Through Wings',
    shortId: 'Wings',
    shortEn: 'Wings',
    proId: 'Bongkar Park the Bus + naikkan peluang crossing & corner.',
    proEn: 'Unlocks Park the Bus + boosts crossing & corner chances.',
    conId: 'Melemah saat cuaca berangin atau formasi tanpa winger.',
    conEn: 'Weakened in windy weather or narrow formations.',
  },
  PARK_THE_BUS: {
    id: 'PARK_THE_BUS',
    labelId: 'Parkir Bus',
    labelEn: 'Park the Bus',
    shortId: 'Park Bus',
    shortEn: 'Park Bus',
    proId: 'Pertahanan sangat rapat & hemat stamina (-15%).',
    proEn: 'Ultra-compact defense & saves stamina (-15%).',
    conId: 'Serangan minim & rentan crossing/set-piece.',
    conEn: 'Minimal attack & vulnerable to crosses/set-pieces.',
  },
};

export type MatchWeatherType = 'CLEAR' | 'RAIN' | 'HEAVY_RAIN' | 'WINDY' | 'HOT';

export interface MatchWeatherReport {
  type: MatchWeatherType;
  labelId: string;
  labelEn: string;
  pitchTier: number;
  pitchLabelId: string;
  pitchLabelEn: string;
  summaryId: string;
  summaryEn: string;
  /** Applied to technical/passing control (-1.2 .. +0.5) */
  passingMod: number;
  /** Applied to Play Through Wings & Free Kicks (-0.8 .. 0) */
  wingsMod: number;
  /** Multiplier on stamina drain (1.0 .. 1.15) */
  staminaDrainMult: number;
  /** Multiplier on fouls/slips (1.0 .. 1.18) */
  foulMult: number;
}

/**
 * Deterministically computes matchday weather & its interaction with the home club's Pitch Quality (Tier 1–5).
 */
export function computeMatchWeather(
  season: string,
  matchday: number,
  homeClub: Club
): MatchWeatherReport {
  const pitchTier = ensureClubPitchQuality(homeClub);
  const pitchMeta = getPitchQualityMeta(pitchTier);
  const country = getCountryByLeagueId(homeClub.leagueId);
  const isHotRegion = ['idn', 'ksa', 'uae', 'qat', 'tha', 'mys', 'aus', 'irn'].includes(
    country.code
  );

  let hash = matchday * 97;
  for (let i = 0; i < homeClub.id.length; i++) {
    hash = (hash * 31 + homeClub.id.charCodeAt(i)) | 0;
  }
  for (let i = 0; i < season.length; i++) {
    hash = (hash * 17 + season.charCodeAt(i)) | 0;
  }
  const roll = Math.abs(hash) % 100;

  let type: MatchWeatherType = 'CLEAR';
  if (isHotRegion) {
    if (roll < 42) type = 'CLEAR';
    else if (roll < 68) type = 'HOT';
    else if (roll < 84) type = 'RAIN';
    else if (roll < 93) type = 'HEAVY_RAIN';
    else type = 'WINDY';
  } else {
    if (roll < 46) type = 'CLEAR';
    else if (roll < 68) type = 'RAIN';
    else if (roll < 80) type = 'HEAVY_RAIN';
    else if (roll < 93) type = 'WINDY';
    else type = 'HOT';
  }

  if (type === 'CLEAR') {
    return {
      type,
      labelId: 'Cerah',
      labelEn: 'Clear',
      pitchTier,
      pitchLabelId: pitchMeta.labelId,
      pitchLabelEn: pitchMeta.labelEn,
      summaryId: 'Kondisi ideal di atas lapangan — tidak ada gangguan cuaca.',
      summaryEn: 'Ideal match conditions — no weather disruption.',
      passingMod: pitchTier >= 4 ? 0.25 : 0,
      wingsMod: 0,
      staminaDrainMult: 1.0,
      foulMult: 1.0,
    };
  }

  if (type === 'RAIN' || type === 'HEAVY_RAIN') {
    const isHeavy = type === 'HEAVY_RAIN';
    if (pitchTier >= 4) {
      return {
        type,
        labelId: isHeavy ? 'Hujan Deras' : 'Hujan',
        labelEn: isHeavy ? 'Heavy Rain' : 'Rain',
        pitchTier,
        pitchLabelId: pitchMeta.labelId,
        pitchLabelEn: pitchMeta.labelEn,
        summaryId: `Lapangan Hybrid Tier ${pitchTier} kebal hujan! Drainase elite justru menguntungkan tim teknikal.`,
        summaryEn: `Tier ${pitchTier} Hybrid pitch shrugs off rain — slick surface favors technical passing!`,
        passingMod: 0.45,
        wingsMod: 0,
        staminaDrainMult: isHeavy ? 1.06 : 1.03,
        foulMult: isHeavy ? 1.08 : 1.04,
      };
    }
    if (pitchTier === 3) {
      return {
        type,
        labelId: isHeavy ? 'Hujan Deras' : 'Hujan',
        labelEn: isHeavy ? 'Heavy Rain' : 'Rain',
        pitchTier,
        pitchLabelId: pitchMeta.labelId,
        pitchLabelEn: pitchMeta.labelEn,
        summaryId: 'Permukaan sedikit licin saat hujan; akurasi umpan pendek sedikit menurun.',
        summaryEn: 'Slightly slick surface in the rain; minor dip in short passing sharpness.',
        passingMod: isHeavy ? -0.45 : -0.25,
        wingsMod: 0,
        staminaDrainMult: isHeavy ? 1.08 : 1.04,
        foulMult: isHeavy ? 1.12 : 1.06,
      };
    }
    return {
      type,
      labelId: isHeavy ? 'Hujan Deras' : 'Hujan',
      labelEn: isHeavy ? 'Heavy Rain' : 'Rain',
      pitchTier,
      pitchLabelId: pitchMeta.labelId,
      pitchLabelEn: pitchMeta.labelEn,
      summaryId: `Lapangan Tier ${pitchTier} becek saat hujan! Umpan pendek terganggu & pelanggaran lebih sering terjadi.`,
      summaryEn: `Tier ${pitchTier} pitch gets heavy in the rain! Short passing suffers & tackles get mistimed.`,
      passingMod: isHeavy ? -1.15 : -0.75,
      wingsMod: -0.2,
      staminaDrainMult: isHeavy ? 1.1 : 1.05,
      foulMult: isHeavy ? 1.18 : 1.12,
    };
  }

  if (type === 'WINDY') {
    return {
      type,
      labelId: 'Berangin Kencang',
      labelEn: 'Windy',
      pitchTier,
      pitchLabelId: pitchMeta.labelId,
      pitchLabelEn: pitchMeta.labelEn,
      summaryId: 'Angin kencang mengganggu umpan silang (Play Through Wings) & akurasi tendangan bebas.',
      summaryEn: 'Strong gusts disrupt crosses (Play Through Wings) & long free kicks.',
      passingMod: -0.15,
      wingsMod: -0.85,
      staminaDrainMult: 1.02,
      foulMult: 1.03,
    };
  }

  // HOT
  return {
    type: 'HOT',
    labelId: 'Panas Terik',
    labelEn: 'Hot & Humid',
    pitchTier,
    pitchLabelId: pitchMeta.labelId,
    pitchLabelEn: pitchMeta.labelEn,
    summaryId: 'Suhu terik menguras stamina +15% lebih cepat — rotasi & substitusi sangat krusial!',
    summaryEn: 'Scorching heat drains stamina +15% faster — smart rotation & subs are crucial!',
    passingMod: 0,
    wingsMod: 0,
    staminaDrainMult: 1.15,
    foulMult: 1.0,
  };
}

/**
 * Picks optimal set-piece takers (Penalty, Free Kick, Corner) from a squad/lineup.
 */
export function autoPickBestSetPieceTakers(
  squad: Player[],
  lineup?: Record<string, string>
): SetPieceTakers {
  const starterIds = lineup ? new Set(Object.values(lineup)) : null;
  const outfield = squad.filter((p) => p.position !== 'GK' && p.injuryWeeks === 0 && p.suspendedMatches === 0);
  const pool =
    starterIds && starterIds.size > 0
      ? outfield.filter((p) => starterIds.has(p.id))
      : outfield;
  const candidates = pool.length > 0 ? pool : outfield;
  if (candidates.length === 0) return {};

  const pen = [...candidates].sort(
    (a, b) => b.stats.atk * 0.65 + b.overall * 0.35 - (a.stats.atk * 0.65 + a.overall * 0.35)
  )[0];
  const fk = [...candidates].sort(
    (a, b) =>
      b.stats.atk * 0.45 + b.stats.mid * 0.45 + b.overall * 0.1 -
      (a.stats.atk * 0.45 + a.stats.mid * 0.45 + a.overall * 0.1)
  )[0];
  const corner = [...candidates].sort(
    (a, b) => b.stats.mid * 0.65 + b.overall * 0.35 - (a.stats.mid * 0.65 + a.overall * 0.35)
  )[0];

  return {
    penaltyTakerId: pen?.id,
    freeKickTakerId: fk?.id,
    cornerTakerId: corner?.id,
  };
}

/**
 * Resolves the active on-pitch taker for Penalty / Free Kick / Corner,
 * automatically falling back to the best active player if the preferred taker is off the pitch.
 */
export function resolveEffectiveSetPieceTaker(
  preferredId: string | undefined,
  role: 'PENALTY' | 'FREE_KICK' | 'CORNER',
  activePlayers: Player[]
): Player | undefined {
  const outfield = activePlayers.filter((p) => p.position !== 'GK');
  if (outfield.length === 0) return activePlayers[0];

  if (preferredId) {
    const found = outfield.find((p) => p.id === preferredId);
    if (found) return found;
  }

  if (role === 'PENALTY') {
    return [...outfield].sort(
      (a, b) => b.stats.atk * 0.65 + b.overall * 0.35 - (a.stats.atk * 0.65 + a.overall * 0.35)
    )[0];
  }
  if (role === 'FREE_KICK') {
    return [...outfield].sort(
      (a, b) =>
        b.stats.atk * 0.45 + b.stats.mid * 0.45 + b.overall * 0.1 -
        (a.stats.atk * 0.45 + a.stats.mid * 0.45 + a.overall * 0.1)
    )[0];
  }
  return [...outfield].sort(
    (a, b) => b.stats.mid * 0.65 + b.overall * 0.35 - (a.stats.mid * 0.65 + a.overall * 0.35)
  )[0];
}

/**
 * Deterministically infers an AI club's Tactical Instruction based on mentality, formation & club profile.
 */
export function inferAITacticalInstruction(
  aiClub: Club,
  mentality: Mentality,
  formation: FormationId,
  weather?: MatchWeatherReport
): TacticalInstruction {
  if (aiClub.tactics?.instruction && aiClub.tactics.instruction !== 'BALANCED') {
    return aiClub.tactics.instruction;
  }
  if (mentality === 'DEF') {
    return aiClub.reputation <= 66 || formation === '5-3-2' ? 'PARK_THE_BUS' : 'COUNTER_ATTACK';
  }
  if (mentality === 'ATT') {
    if (weather?.type === 'HOT') return 'PLAY_THROUGH_WINGS';
    if ((formation === '4-3-3' || formation === '4-4-2') && weather?.type !== 'WINDY' && aiClub.reputation % 2 === 0) {
      return 'PLAY_THROUGH_WINGS';
    }
    return 'HIGH_PRESS';
  }
  // Balanced mentality: slight variety by formation
  if (formation === '4-3-3' && weather?.type !== 'WINDY') return 'PLAY_THROUGH_WINGS';
  if (formation === '4-1-4-1' || formation === '5-3-2') return 'COUNTER_ATTACK';
  return 'BALANCED';
}

export interface TacticalBriefInsight {
  id: string;
  tagId: string;
  tagEn: string;
  textId: string;
  textEn: string;
  tone: 'WARN' | 'OPPORTUNITY' | 'INFO';
}

export interface PreMatchTacticalBrief {
  analystTier: number; // 1..5
  predictedOppFormation: FormationId;
  predictedOppMentality: Mentality;
  predictedOppInstruction: TacticalInstruction;
  insights: TacticalBriefInsight[];
  recommendedInstruction: TacticalInstruction;
  recommendedReasonId: string;
  recommendedReasonEn: string;
}

/**
 * Generates Pre-Match Tactical Brief from real opponent squad/form/stamina data
 * and scales insight depth with Video Analysis Hub (TR_ANALYTICS) & Assistant Manager OVR.
 */
export function generatePreMatchTacticalBrief(params: {
  userClub: Club;
  oppClub: Club;
  oppSquad: Player[];
  oppFormation: FormationId;
  oppMentality: Mentality;
  weather: MatchWeatherReport;
  clubStaff?: Partial<Record<StaffRole, ClubStaffMember>>;
}): PreMatchTacticalBrief {
  const { userClub, oppClub, oppSquad, oppFormation, oppMentality, weather, clubStaff } = params;

  const buildings = ensureClubCampusBuildings(userClub);
  const analyticsTier = buildings.TR_ANALYTICS ?? 1;
  const assistantOvr = clubStaff?.ASSISTANT_MANAGER?.ovr ?? 60;
  const analystTier = Math.min(5, analyticsTier + (assistantOvr >= 78 ? 1 : 0));

  const oppInstruction = inferAITacticalInstruction(oppClub, oppMentality, oppFormation, weather);
  const oppInstMeta = TACTICAL_INSTRUCTION_META[oppInstruction];

  const insights: TacticalBriefInsight[] = [];

  // Insight 1 (Always unlocked): Predicted Opponent Setup
  insights.push({
    id: 'opp-setup',
    tagId: 'Gaya Lawan',
    tagEn: 'Opponent Setup',
    tone: 'INFO',
    textId: `${oppClub.name} diprediksi memakai ${oppFormation} (${oppMentality}) dengan gaya ${oppInstMeta.labelId}.`,
    textEn: `${oppClub.name} expected to line up ${oppFormation} (${oppMentality}) using ${oppInstMeta.labelEn}.`,
  });

  // Insight 2 (Always unlocked): On-Fire Threat Player
  const fitOpp = oppSquad.filter((p) => p.injuryWeeks === 0 && p.suspendedMatches === 0);
  const starThreat = [...fitOpp].sort(
    (a, b) =>
      b.overall + b.form * 0.25 + b.seasonStats.goals * 0.8 -
      (a.overall + a.form * 0.25 + a.seasonStats.goals * 0.8)
  )[0];
  if (starThreat) {
    insights.push({
      id: 'opp-threat',
      tagId: 'Waspada Bintang',
      tagEn: 'Key Threat',
      tone: 'WARN',
      textId: `${starThreat.name} (${starThreat.position}, OVR ${starThreat.overall}) adalah ancaman utama (${starThreat.seasonStats.goals}G, ${starThreat.seasonStats.assists}A).`,
      textEn: `${starThreat.name} (${starThreat.position}, OVR ${starThreat.overall}) is their biggest threat (${starThreat.seasonStats.goals}G, ${starThreat.seasonStats.assists}A).`,
    });
  }

  // Insight 3 (Unlocked at Analyst Tier 2+): Exploitable Weakness (Fatigue, Weak Backline, or Weather)
  if (analystTier >= 2 && fitOpp.length >= 11) {
    const top11 = [...fitOpp].sort((a, b) => b.overall - a.overall).slice(0, 11);
    const avgOppStamina = Math.round(top11.reduce((s, p) => s + p.stamina, 0) / top11.length);
    const oppDefenders = top11.filter((p) => ['LB', 'RB', 'CB'].includes(p.position));
    const oppDefAvg =
      oppDefenders.length > 0
        ? oppDefenders.reduce((s, p) => s + p.overall, 0) / oppDefenders.length
        : 70;
    const oppMidAvg =
      top11.filter((p) => ['CDM', 'CM', 'CAM'].includes(p.position)).reduce((s, p) => s + p.overall, 0) /
      Math.max(1, top11.filter((p) => ['CDM', 'CM', 'CAM'].includes(p.position)).length);

    if (avgOppStamina < 76) {
      insights.push({
        id: 'opp-fatigue',
        tagId: 'Lawan Kelelahan',
        tagEn: 'Fatigued Squad',
        tone: 'OPPORTUNITY',
        textId: `Stamina rata-rata starter ${oppClub.shortCode} hanya ${avgOppStamina}% — rawan kebobolan di menit 70+!`,
        textEn: `${oppClub.shortCode} starters average only ${avgOppStamina}% stamina — vulnerable after 70'!`,
      });
    } else if (oppDefAvg + 2 < oppMidAvg) {
      insights.push({
        id: 'opp-weak-def',
        tagId: 'Celah Pertahanan',
        tagEn: 'Defensive Gap',
        tone: 'OPPORTUNITY',
        textId: `Lini belakang ${oppClub.shortCode} lebih lemah dibanding lini tengahnya — serang cepat atau lewat sisi sayap!`,
        textEn: `${oppClub.shortCode}'s backline trails their midfield — exploit space behind or out wide!`,
      });
    } else {
      insights.push({
        id: 'opp-weather',
        tagId: 'Faktor Cuaca',
        tagEn: 'Weather Edge',
        tone: 'OPPORTUNITY',
        textId: weather.summaryId,
        textEn: weather.summaryEn,
      });
    }
  }

  // Counter recommendation
  let recommendedInstruction: TacticalInstruction = 'BALANCED';
  let recommendedReasonId = 'Gaya seimbang cocok menghadapi pendekatan netral lawan.';
  let recommendedReasonEn = 'Balanced approach fits their neutral tactical setup.';

  if (oppInstruction === 'HIGH_PRESS' || oppMentality === 'ATT') {
    recommendedInstruction = 'COUNTER_ATTACK';
    recommendedReasonId = 'Lawan menekan tinggi — Counter-Attack akan menghukum ruang di belakang bek mereka!';
    recommendedReasonEn = 'They press high — Counter-Attack punishes the space behind their backline!';
  } else if (oppInstruction === 'PARK_THE_BUS' || oppMentality === 'DEF') {
    recommendedInstruction = weather.type === 'WINDY' ? 'HIGH_PRESS' : 'PLAY_THROUGH_WINGS';
    recommendedReasonId =
      weather.type === 'WINDY'
        ? 'Lawan parkir bus tapi cuaca berangin — gunakan High Press untuk menekan kotak penalti.'
        : 'Lawan bertahan rapat — Play Through Wings akan membongkar blok rendah lewat umpan silang & corner!';
    recommendedReasonEn =
      weather.type === 'WINDY'
        ? 'Opponent parks the bus in windy weather — use High Press to pin them back.'
        : 'Opponent sits deep — Play Through Wings breaks down low blocks via crosses & corners!';
  } else if (oppInstruction === 'PLAY_THROUGH_WINGS') {
    recommendedInstruction = weather.type === 'HOT' ? 'COUNTER_ATTACK' : 'HIGH_PRESS';
    recommendedReasonId =
      weather.type === 'HOT'
        ? 'Cuaca terik membuat High Press berisiko — pakai Counter-Attack untuk mencuri gol transisi.'
        : 'Lawan fokus sayap — High Press memutus suplai bola sebelum sampai ke winger mereka!';
    recommendedReasonEn =
      weather.type === 'HOT'
        ? 'Hot weather makes High Press risky — use Counter-Attack to strike in transition.'
        : 'They play wide — High Press cuts off supply before it reaches their wingers!';
  } else if (oppInstruction === 'COUNTER_ATTACK') {
    recommendedInstruction = 'PLAY_THROUGH_WINGS';
    recommendedReasonId = 'Lawan menunggu serangan balik — Play Through Wings menjaga keseimbangan sambil membongkar pertahanan.';
    recommendedReasonEn = 'They sit for counters — Play Through Wings stretches them safely without overcommitting.';
  }

  return {
    analystTier,
    predictedOppFormation: oppFormation,
    predictedOppMentality: oppMentality,
    predictedOppInstruction: oppInstruction,
    insights,
    recommendedInstruction,
    recommendedReasonId,
    recommendedReasonEn: recommendedReasonEn,
  };
}

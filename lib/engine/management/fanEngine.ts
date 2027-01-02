import type { Club, Player } from '@/lib/types/game';
import { getClubCampusEffects } from './campusEngine';

export interface ClubFanSummary {
  fanbase: number;
  fanHappiness: number; // 0..100
  moodLabelId: string;
  moodLabelEn: string;
  moodTier: 'ECSTATIC' | 'HAPPY' | 'CONTENT' | 'RESTLESS' | 'ANGRY';
  attendanceMult: number;
  merchMult: number;
  homeAdvBonus: number;
}

/**
 * Save-safe initializer for loyal fanbase size derived from club reputation & stadium capacity.
 */
export function computeInitialFanbase(club: Pick<Club, 'reputation' | 'stadiumCapacity'>): number {
  const rep = Math.max(40, Math.min(99, club.reputation));
  const cap = club.stadiumCapacity ?? 15_000;
  // Exponential reputation curve: Rep 55 (~12K), Rep 68 (~55K), Rep 78 (~220K), Rep 88 (~1.1M), Rep 95 (~3.5M)
  const repBase = Math.round(8_000 * Math.pow(1.148, Math.max(0, rep - 50)));
  const capFloor = Math.round(cap * 1.4);
  return Math.max(capFloor, repBase);
}

export function ensureClubFanState(club: Club): { fanbase: number; fanHappiness: number } {
  const fanbase =
    typeof club.fanbase === 'number' && Number.isFinite(club.fanbase) && club.fanbase > 0
      ? Math.round(club.fanbase)
      : computeInitialFanbase(club);
  const fanHappiness =
    typeof club.fanHappiness === 'number' && Number.isFinite(club.fanHappiness)
      ? Math.max(0, Math.min(100, Math.round(club.fanHappiness)))
      : 68;
  return { fanbase, fanHappiness };
}

export function getClubFanSummary(club: Club): ClubFanSummary {
  const { fanbase, fanHappiness } = ensureClubFanState(club);

  let moodTier: ClubFanSummary['moodTier'];
  let moodLabelId: string;
  let moodLabelEn: string;

  if (fanHappiness >= 84) {
    moodTier = 'ECSTATIC';
    moodLabelId = 'Euforia Total';
    moodLabelEn = 'Ecstatic';
  } else if (fanHappiness >= 68) {
    moodTier = 'HAPPY';
    moodLabelId = 'Antusias';
    moodLabelEn = 'Enthusiastic';
  } else if (fanHappiness >= 50) {
    moodTier = 'CONTENT';
    moodLabelId = 'Stabil';
    moodLabelEn = 'Content';
  } else if (fanHappiness >= 32) {
    moodTier = 'RESTLESS';
    moodLabelId = 'Gelisah';
    moodLabelEn = 'Restless';
  } else {
    moodTier = 'ANGRY';
    moodLabelId = 'Protes / Boikot';
    moodLabelEn = 'Protesting';
  }

  // Attendance multiplier: 0.72x when angry/protesting up to 1.18x when ecstatic
  const attendanceMult = Number((0.72 + (fanHappiness / 100) * 0.46).toFixed(2));
  // Merchandise multiplier: combines mood + loyal fanbase depth
  const moodMerch = 0.78 + (fanHappiness / 100) * 0.36; // 0.78 .. 1.14
  const fanbaseScale = Math.min(1.25, 0.92 + Math.log10(Math.max(10_000, fanbase) / 10_000) * 0.13);
  const merchMult = Number((moodMerch * fanbaseScale).toFixed(2));
  // Home Advantage 12th-Man modifier (-0.85 when fans protest up to +1.15 when ecstatic)
  const homeAdvBonus = Number((((fanHappiness - 55) / 45) * 1.1).toFixed(2));

  return {
    fanbase,
    fanHappiness,
    moodLabelId,
    moodLabelEn,
    moodTier,
    attendanceMult,
    merchMult,
    homeAdvBonus,
  };
}

/**
 * Updates a club's fanbase & fanHappiness after a league/cup/continental match.
 */
export function applyPostMatchFanUpdate(
  club: Club,
  outcome: 'W' | 'D' | 'L',
  isHome: boolean,
  goalsFor: number,
  goalsAgainst: number,
  ticketPriceRatio = 1.0,
  options?: {
    derbyMult?: number;
    fanMoodWinBonus?: number;
    fanMoodLossBuffer?: number;
  }
): { moodDelta: number; fanbaseDelta: number; note: string } {
  const { fanbase, fanHappiness } = ensureClubFanState(club);
  const goalDiff = goalsFor - goalsAgainst;

  let moodDelta = 0;
  let note = '';

  if (outcome === 'W') {
    moodDelta = isHome ? 4 : 3;
    if (goalDiff >= 3) moodDelta += 2;
    note =
      goalDiff >= 3
        ? 'Kemenangan telak memicu euforia suporter!'
        : isHome
        ? 'Kemenangan kandang membuat tribun bergemuruh.'
        : 'Kemenangan tandang disambut hangat suporter.';
  } else if (outcome === 'D') {
    moodDelta = isHome ? -1 : 1;
    note = isHome
      ? 'Suporter berharap lebih dari hasil imbang di kandang.'
      : 'Satu poin tandang diterima positif oleh suporter.';
  } else {
    moodDelta = isHome ? -5 : -3;
    if (goalDiff <= -3) moodDelta -= 3;
    note =
      goalDiff <= -3
        ? 'Kekalahan telak membuat suporter kecewa berat!'
        : isHome
        ? 'Kekalahan di kandang menurunkan suasana hati tribun.'
        : 'Suporter kecewa dengan kekalahan tandang.';
  }

  // Ticket price fairness feedback on home matchdays
  if (isHome) {
    if (ticketPriceRatio >= 1.35) {
      moodDelta -= 4;
      note = 'Suporter memprotes harga tiket kandang yang terlalu mahal!';
    } else if (ticketPriceRatio >= 1.18) {
      moodDelta -= 2;
    } else if (ticketPriceRatio <= 0.85) {
      moodDelta += 2;
    }
  }

  // Gentle mean reversion toward 60 when extreme so mood stays dynamic
  if (fanHappiness > 88 && outcome !== 'W') moodDelta -= 1;
  if (fanHappiness < 28 && outcome === 'W') moodDelta += 2;

  // Motivator Fan Favorite perk & Derby 2x multiplier
  if (outcome === 'W' && options?.fanMoodWinBonus) {
    moodDelta += options.fanMoodWinBonus;
  } else if (outcome === 'L' && options?.fanMoodLossBuffer) {
    moodDelta = Math.min(-1, moodDelta + options.fanMoodLossBuffer);
  }
  if (options?.derbyMult && options.derbyMult > 1) {
    moodDelta = Math.round(moodDelta * options.derbyMult);
    if (outcome === 'W') {
      note = 'Kemenangan Derbi memicu euforia luar biasa di tribun!';
    } else if (outcome === 'L') {
      note = 'Kekalahan Derbi membuat suporter sangat kecewa!';
    }
  }

  const campusFx = getClubCampusEffects(club);
  const moodFloor = 5 + campusFx.fanHappinessFloorBonus;
  const nextHappiness = Math.max(moodFloor, Math.min(100, fanHappiness + moodDelta));

  // Fanbase grows organically when winning & happy (amplified by Media & Broadcast Studio!)
  let fanbaseDelta = 0;
  if (outcome === 'W' && nextHappiness >= 60) {
    fanbaseDelta = Math.max(
      50,
      Math.round(fanbase * (goalDiff >= 3 ? 0.008 : 0.004) * campusFx.fanGrowthMult)
    );
  } else if (outcome === 'L' && nextHappiness <= 38) {
    fanbaseDelta = -Math.max(30, Math.round(fanbase * 0.003));
  }

  club.fanHappiness = nextHappiness;
  club.fanbase = Math.max(2_000, fanbase + fanbaseDelta);
  club.lastFanMoodNote = note;

  return { moodDelta, fanbaseDelta, note };
}

/**
 * Fan reaction when a club sells a key/star player.
 */
export function applyStarSaleFanImpact(club: Club, player: Player, isTopStarter: boolean): number {
  const { fanHappiness } = ensureClubFanState(club);
  if (!isTopStarter && player.overall < club.reputation) return 0;
  const drop = player.overall >= club.reputation + 3 ? -7 : -4;
  club.fanHappiness = Math.max(5, fanHappiness + drop);
  club.lastFanMoodNote = `Sebagian suporter kecewa atas penjualan ${player.name}.`;
  return drop;
}

/**
 * Fan celebration when a stadium stand or major facility construction project finishes!
 */
export function applyConstructionCompleteFanBoost(
  club: Club,
  isStadiumSector: boolean,
  projectLabel: string
): void {
  const { fanbase, fanHappiness } = ensureClubFanState(club);
  const moodBoost = isStadiumSector ? 8 : 4;
  const fanGrowth = isStadiumSector
    ? Math.max(400, Math.round(fanbase * 0.025))
    : Math.max(150, Math.round(fanbase * 0.008));
  club.fanHappiness = Math.min(100, fanHappiness + moodBoost);
  club.fanbase = fanbase + fanGrowth;
  club.lastFanMoodNote = `Suporter menyambut antusias rampungnya proyek ${projectLabel}!`;
}

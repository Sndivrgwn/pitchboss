/**
 * Centralized Economy & Transfer Balance Configuration for PitchBoss.
 *
 * Design target (verified via `npx tsx scripts/sim_economy_balance.ts`):
 * - Healthy clubs spend ~40%–65% of revenue on wages + operations.
 * - Operating net profit margin sits around ~12%–28% (tight enough that every
 *   transfer, contract renewal, or facility upgrade is a meaningful trade-off).
 * - User and AI clubs operate under fair, symmetric market rules.
 */
export const ECONOMY_BALANCE = {
  sponsors: {
    /** Base weekly EUR per 1.0 slot weight (12 slots sum to 5.82 weight) */
    afcTier1BaseWeeklyEur: 7_500,
    afcTier2BaseWeeklyEur: 2_600,
    uefaTier1BaseFloorEur: 3_000,
    uefaTier1EconScaleEur: 62_000,
    uefaTierMultipliers: {
      1: 1.0,
      2: 0.16,
      3: 0.05,
      4: 0.022,
      5: 0.011,
      6: 0.006,
    } as Record<number, number>,
    /** End-of-season target bonus as multiple of weekly slot income */
    seasonBonusMultSafe: 1.5,
    seasonBonusMultBalanced: 4.0,
    seasonBonusMultAmbitious: 7.5,
  },
  broadcast: {
    afcTier1BaseWeeklyEur: 15_000,
    afcTier2BaseWeeklyEur: 4_500,
    /** UEFA TV/Merit split: 35% paid weekly, remaining 65% paid as end-of-season merit */
    uefaWeeklyShare: 0.35,
    uefaMeritEndOfSeasonShare: 0.65,
  },
  tickets: {
    /** Net gate retention after matchday policing, stewards, VAT & ticketing fees */
    netGateRetention: 0.72,
  },
  merchandise: {
    /** Scales base fan, commercial retail, and star jersey sales to realistic proportions */
    globalMultiplier: 0.42,
  },
  matchRewards: {
    /** Base win/draw/clean-sheet match bonus scaled by club reputation & tier */
    tier1WinBaseEur: 12_000,
    tier2WinBaseEur: 4_500,
    tier1DrawBaseEur: 4_000,
    tier2DrawBaseEur: 1_500,
    tier1CleanSheetEur: 3_500,
    tier2CleanSheetEur: 1_500,
  },
  transfers: {
    /** Fair seller asking price multipliers (user) */
    squadPlayerMult: 1.08,
    starterMult: 1.55,
    keyStarMult: 1.95,
    superstarMult: 2.2,
    maxCombinedMult: 2.55,
    /** AI-to-AI market transfer multiplier (aligned closer to user market) */
    aiToAiTransferMult: 1.2,
  },
  matchBonusPresets: {
    LOW: { preset: 'LOW' as const, winBonusPct: 5, drawBonusPct: 0, cleanSheetBonusPct: 0 },
    NORMAL: { preset: 'NORMAL' as const, winBonusPct: 14, drawBonusPct: 5, cleanSheetBonusPct: 3 },
    HIGH: { preset: 'HIGH' as const, winBonusPct: 28, drawBonusPct: 10, cleanSheetBonusPct: 6 },
  },
} as const;

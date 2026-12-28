import type { Player, Position } from '@/lib/types/game';

export type PositionZone = 'GK' | 'DEF' | 'MID' | 'ATK';

export const POSITION_ZONE: Record<Position, PositionZone> = {
  GK: 'GK',
  LB: 'DEF',
  RB: 'DEF',
  CB: 'DEF',
  CDM: 'MID',
  CM: 'MID',
  CAM: 'MID',
  LM: 'MID',
  RM: 'MID',
  LW: 'ATK',
  RW: 'ATK',
  CF: 'ATK',
  ST: 'ATK',
};

/** Closely related positions across zone boundaries (e.g. LB <-> LM, LW <-> LM) */
const ADJACENT_POSITIONS: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LM', 'CB', 'RB', 'LW'],
  RB: ['RM', 'CB', 'LB', 'RW'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'CF', 'LW', 'RW', 'LM', 'RM'],
  LM: ['LW', 'LB', 'CM', 'RM'],
  RM: ['RW', 'RB', 'CM', 'LM'],
  LW: ['LM', 'RW', 'CF', 'ST', 'CAM'],
  RW: ['RM', 'LW', 'CF', 'ST', 'CAM'],
  CF: ['ST', 'CAM', 'LW', 'RW'],
  ST: ['CF', 'LW', 'RW'],
};

export interface PositionFitResult {
  /** Multiplier from 0.35 to 1.0 */
  multiplier: number;
  /** Fit tier for UI badges */
  fit: 'NATURAL' | 'SECONDARY' | 'ADEQUATE' | 'OUT_OF_POSITION' | 'EMERGENCY_GK';
}

/**
 * Calculates how effectively a player performs in a target tactical slot,
 * taking into account primary position, variable secondaryPositions, and
 * individual adaptability (1-100).
 */
export function getPositionFit(player: Pick<Player, 'position' | 'secondaryPositions' | 'adaptability'>, targetPos: Position): PositionFitResult {
  if (player.position === targetPos) {
    return { multiplier: 1.0, fit: 'NATURAL' };
  }

  // Goalkeeper mismatch is always severe
  if (player.position === 'GK' || targetPos === 'GK') {
    return { multiplier: 0.35, fit: 'EMERGENCY_GK' };
  }

  // Normalize adaptability 1..100 -> 0..1
  const adaptNorm = Math.max(0, Math.min(1, (player.adaptability - 1) / 99));

  // Explicit secondary position: 0.88 .. 0.97 based on adaptability
  if (player.secondaryPositions.includes(targetPos)) {
    const mult = 0.88 + adaptNorm * 0.09;
    return { multiplier: Number(mult.toFixed(3)), fit: 'SECONDARY' };
  }

  // Same zone OR directly adjacent role (e.g. LB in LM): 0.78 .. 0.86
  const sameZone = POSITION_ZONE[player.position] === POSITION_ZONE[targetPos];
  const isAdjacent = ADJACENT_POSITIONS[player.position].includes(targetPos);
  if (sameZone || isAdjacent) {
    const mult = 0.78 + adaptNorm * 0.08;
    return { multiplier: Number(mult.toFixed(3)), fit: 'ADEQUATE' };
  }

  // Out of position across lines (e.g. ST at CB): 0.52 .. 0.64
  const mult = 0.52 + adaptNorm * 0.12;
  return { multiplier: Number(mult.toFixed(3)), fit: 'OUT_OF_POSITION' };
}

/**
 * Computes a player's effective match rating in a given slot, factoring in:
 * - Position fit & adaptability
 * - Current stamina (sharp drop below 60)
 * - Morale & recent form
 */
export function getEffectiveSlotRating(
  player: Player,
  targetPos: Position,
  liveStamina?: number
): number {
  const { multiplier } = getPositionFit(player, targetPos);
  const stamina = liveStamina ?? player.stamina;

  // Stamina factor: 100..65 => 1.00..0.95, below 65 drops noticeably
  const staminaFactor =
    stamina >= 65
      ? 0.95 + ((stamina - 65) / 35) * 0.05
      : Math.max(0.62, 0.95 - ((65 - stamina) / 65) * 0.33);

  // Morale & form give a gentle +/- 4% swing
  const mentalFactor = 0.96 + ((player.morale + player.form) / 200) * 0.08;

  return player.overall * multiplier * staminaFactor * mentalFactor;
}

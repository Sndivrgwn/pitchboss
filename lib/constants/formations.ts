import type { FormationId, Position } from '@/lib/types/game';

export interface FormationSlot {
  slotKey: string;
  position: Position;
  /** Coordinates on vertical/horizontal pitch (0-100) for UI & 2D mini-pitch */
  x: number;
  y: number;
}

export interface FormationDefinition {
  id: FormationId;
  label: string;
  slots: FormationSlot[];
}

export const FORMATIONS: Record<FormationId, FormationDefinition> = {
  '4-3-3': {
    id: '4-3-3',
    label: '4-3-3',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'LB', position: 'LB', x: 16, y: 74 },
      { slotKey: 'CB1', position: 'CB', x: 38, y: 76 },
      { slotKey: 'CB2', position: 'CB', x: 62, y: 76 },
      { slotKey: 'RB', position: 'RB', x: 84, y: 74 },
      { slotKey: 'CDM', position: 'CDM', x: 50, y: 58 },
      { slotKey: 'CM1', position: 'CM', x: 32, y: 46 },
      { slotKey: 'CM2', position: 'CM', x: 68, y: 46 },
      { slotKey: 'LW', position: 'LW', x: 18, y: 24 },
      { slotKey: 'ST', position: 'ST', x: 50, y: 16 },
      { slotKey: 'RW', position: 'RW', x: 82, y: 24 },
    ],
  },
  '4-4-2': {
    id: '4-4-2',
    label: '4-4-2',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'LB', position: 'LB', x: 16, y: 74 },
      { slotKey: 'CB1', position: 'CB', x: 38, y: 76 },
      { slotKey: 'CB2', position: 'CB', x: 62, y: 76 },
      { slotKey: 'RB', position: 'RB', x: 84, y: 74 },
      { slotKey: 'LM', position: 'LM', x: 16, y: 48 },
      { slotKey: 'CM1', position: 'CM', x: 38, y: 50 },
      { slotKey: 'CM2', position: 'CM', x: 62, y: 50 },
      { slotKey: 'RM', position: 'RM', x: 84, y: 48 },
      { slotKey: 'ST1', position: 'ST', x: 38, y: 18 },
      { slotKey: 'ST2', position: 'CF', x: 62, y: 20 },
    ],
  },
  '4-2-3-1': {
    id: '4-2-3-1',
    label: '4-2-3-1',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'LB', position: 'LB', x: 16, y: 74 },
      { slotKey: 'CB1', position: 'CB', x: 38, y: 76 },
      { slotKey: 'CB2', position: 'CB', x: 62, y: 76 },
      { slotKey: 'RB', position: 'RB', x: 84, y: 74 },
      { slotKey: 'CDM1', position: 'CDM', x: 38, y: 57 },
      { slotKey: 'CDM2', position: 'CDM', x: 62, y: 57 },
      { slotKey: 'LW', position: 'LW', x: 18, y: 34 },
      { slotKey: 'CAM', position: 'CAM', x: 50, y: 35 },
      { slotKey: 'RW', position: 'RW', x: 82, y: 34 },
      { slotKey: 'ST', position: 'ST', x: 50, y: 16 },
    ],
  },
  '3-5-2': {
    id: '3-5-2',
    label: '3-5-2',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'CB1', position: 'CB', x: 26, y: 75 },
      { slotKey: 'CB2', position: 'CB', x: 50, y: 77 },
      { slotKey: 'CB3', position: 'CB', x: 74, y: 75 },
      { slotKey: 'LM', position: 'LM', x: 14, y: 48 },
      { slotKey: 'CDM', position: 'CDM', x: 50, y: 58 },
      { slotKey: 'CM1', position: 'CM', x: 34, y: 45 },
      { slotKey: 'CM2', position: 'CM', x: 66, y: 45 },
      { slotKey: 'RM', position: 'RM', x: 86, y: 48 },
      { slotKey: 'ST1', position: 'ST', x: 38, y: 18 },
      { slotKey: 'ST2', position: 'CF', x: 62, y: 20 },
    ],
  },
  '5-3-2': {
    id: '5-3-2',
    label: '5-3-2',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'LB', position: 'LB', x: 14, y: 68 },
      { slotKey: 'CB1', position: 'CB', x: 32, y: 76 },
      { slotKey: 'CB2', position: 'CB', x: 50, y: 78 },
      { slotKey: 'CB3', position: 'CB', x: 68, y: 76 },
      { slotKey: 'RB', position: 'RB', x: 86, y: 68 },
      { slotKey: 'CM1', position: 'CM', x: 32, y: 48 },
      { slotKey: 'CDM', position: 'CDM', x: 50, y: 54 },
      { slotKey: 'CM2', position: 'CM', x: 68, y: 48 },
      { slotKey: 'ST1', position: 'ST', x: 38, y: 18 },
      { slotKey: 'ST2', position: 'CF', x: 62, y: 20 },
    ],
  },
  '4-1-4-1': {
    id: '4-1-4-1',
    label: '4-1-4-1',
    slots: [
      { slotKey: 'GK', position: 'GK', x: 50, y: 92 },
      { slotKey: 'LB', position: 'LB', x: 16, y: 74 },
      { slotKey: 'CB1', position: 'CB', x: 38, y: 76 },
      { slotKey: 'CB2', position: 'CB', x: 62, y: 76 },
      { slotKey: 'RB', position: 'RB', x: 84, y: 74 },
      { slotKey: 'CDM', position: 'CDM', x: 50, y: 60 },
      { slotKey: 'LM', position: 'LM', x: 16, y: 42 },
      { slotKey: 'CM1', position: 'CM', x: 38, y: 44 },
      { slotKey: 'CM2', position: 'CM', x: 62, y: 44 },
      { slotKey: 'RM', position: 'RM', x: 84, y: 42 },
      { slotKey: 'ST', position: 'ST', x: 50, y: 16 },
    ],
  },
};

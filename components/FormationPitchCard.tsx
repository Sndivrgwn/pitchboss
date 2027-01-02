'use client';

import type { DragEvent, ReactNode } from 'react';
import { FORMATIONS } from '@/lib/constants/formations';
import { getT } from '@/lib/i18n/translations';
import type { FormationId, LanguageCode, Player, Position } from '@/lib/types/game';
import type { PositionFitResult } from '@/lib/utils/positions';

const NAME_PARTICLES = new Set([
  'de',
  'van',
  'von',
  'al',
  'el',
  'bin',
  'da',
  'di',
  'du',
  'le',
  'la',
  'dos',
  'das',
  'del',
  'st',
  'st.',
]);

/**
 * Formats a compact surname/display name (e.g. "Maxim De Cuyper" -> "De Cuyper",
 * "Salem Al-Dawsari" -> "Al-Dawsari", "Bart Verbruggen" -> "Verbruggen").
 */
export function getCompactPitchName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '—';
  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  if (prev && NAME_PARTICLES.has(prev.toLowerCase())) {
    const combined = `${prev} ${last}`;
    if (combined.length <= 14) return combined;
  }
  return last;
}

/**
 * Assigns realistic, collision-free squad numbers (1 for GK, 2-5 DEF, 6/8/10 MID, 7/9/11 ATK, 12-39 others)
 * deterministically from slot + player ID so the pitch matches broadcast/FotMob aesthetics.
 */
function assignSquadNumbers(
  slots: { slotKey: string; position: Position }[],
  playersBySlot: Record<string, Player | undefined>
): Record<string, number> {
  const preferredBySlot: Record<string, number[]> = {
    GK: [1, 13, 23],
    RB: [2, 22, 24],
    LB: [3, 21, 12],
    CB1: [4, 15, 5],
    CB2: [5, 6, 44],
    CB3: [15, 26, 28],
    CDM: [6, 16, 4],
    CDM1: [6, 13, 18],
    CDM2: [14, 8, 25],
    CM1: [8, 14, 17],
    CM2: [10, 18, 20],
    CAM: [10, 8, 20],
    LM: [11, 29, 17],
    RM: [7, 25, 19],
    LW: [11, 7, 29],
    RW: [7, 25, 17],
    ST: [9, 19, 10],
    ST1: [9, 19, 18],
    ST2: [10, 11, 27],
  };

  const taken = new Set<number>();
  const result: Record<string, number> = {};

  for (const slot of slots) {
    const p = playersBySlot[slot.slotKey];
    let hash = 0;
    if (p) {
      for (let i = 0; i < p.id.length; i++) {
        hash = (hash * 31 + p.id.charCodeAt(i)) >>> 0;
      }
    }
    const candidates = preferredBySlot[slot.slotKey] ?? [12, 14, 19];
    // Pick deterministically among preferred candidates, else 12..39
    let chosen: number | undefined;
    const rotated =
      slot.slotKey === 'GK'
        ? candidates
        : candidates.slice(hash % candidates.length).concat(candidates.slice(0, hash % candidates.length));
    for (const num of rotated) {
      if (!taken.has(num)) {
        chosen = num;
        break;
      }
    }
    if (chosen === undefined) {
      for (let offset = 0; offset < 32; offset++) {
        const num = 12 + ((hash + offset) % 32);
        if (!taken.has(num)) {
          chosen = num;
          break;
        }
      }
    }
    const finalNum = chosen ?? 99;
    taken.add(finalNum);
    result[slot.slotKey] = finalNum;
  }

  return result;
}

function BootAssistIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-2.5 h-2.5 shrink-0 fill-current" aria-hidden="true">
      <path d="M5.6 3.5L7.8 4.8L6.5 7.4C7.9 8.4 9.8 9.1 12.6 9.3C13.7 9.4 14.5 10.2 14.5 11.2V12H2.2C1.8 12 1.5 11.7 1.5 11.2V9.8C1.5 8.6 2.3 7.7 3.4 7.2L5.6 3.5ZM3.2 13.1H5.1V14.2H3.2V13.1ZM7.4 13.1H9.3V14.2H7.4V13.1ZM11.5 13.1H13.4V14.2H11.5V13.1Z" />
    </svg>
  );
}

function BallGoalIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-2.5 h-2.5 shrink-0" aria-hidden="true">
      <circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <polygon points="8,4.7 10.5,6.5 9.5,9.4 6.5,9.4 5.5,6.5" fill="currentColor" />
    </svg>
  );
}

export type PitchBadgeMode = 'rating' | 'ovr' | 'stamina' | 'country' | 'age';

export interface PitchNodeRenderInfo {
  player?: Player;
  /** Value displayed in top-right badge (e.g. "7,39" or "78") */
  badgeText: string;
  /** Optional rich content for top-right badge (e.g. country flag + FIFA code) */
  badgeContent?: ReactNode;
  /** Visual tone of top-right badge */
  badgeTone: 'green' | 'orange' | 'red' | 'sky' | 'neutral' | 'dark';
  goals?: number;
  penaltyGoals?: number;
  assists?: number;
  yellowCards?: number;
  redCard?: boolean;
  lowStamina?: boolean;
  fit?: PositionFitResult['fit'];
  dimmed?: boolean;
}

export interface FormationPitchCardProps {
  formation: FormationId;
  language?: LanguageCode;
  headerIcon?: ReactNode;
  headerTitle?: string;
  headerRight?: ReactNode;
  clubColor?: string;
  getSlotInfo: (slotKey: string, position: Position) => PitchNodeRenderInfo;
  selectedSlotKey?: string | null;
  dragOverSlotKey?: string | null;
  interactive?: boolean;
  draggableNodes?: boolean;
  showCaptain?: boolean;
  showPositionSubtag?: boolean;
  showGoalAssistPills?: boolean;
  onClickSlot?: (slotKey: string, position: Position, player?: Player) => void;
  onDragStartSlot?: (e: DragEvent<HTMLDivElement>, slotKey: string, player: Player) => void;
  onDragOverSlot?: (e: DragEvent<HTMLDivElement>, slotKey: string) => void;
  onDragLeaveSlot?: (slotKey: string) => void;
  onDropSlot?: (e: DragEvent<HTMLDivElement>, slotKey: string) => void;
}

function getBadgeToneClasses(tone: PitchNodeRenderInfo['badgeTone']): string {
  switch (tone) {
    case 'green':
      return 'bg-[#22C55E] text-zinc-950';
    case 'sky':
      return 'bg-[#38BDF8] text-zinc-950';
    case 'orange':
      return 'bg-[#F59E0B] text-zinc-950';
    case 'red':
      return 'bg-[#EF4444] text-white';
    case 'dark':
      return 'bg-[#15171B] text-white border border-white/20';
    case 'neutral':
    default:
      return 'bg-zinc-600 text-white';
  }
}

function getFitRingClasses(fit?: PositionFitResult['fit']): string {
  switch (fit) {
    case 'NATURAL':
      return 'border-emerald-400/75';
    case 'SECONDARY':
      return 'border-sky-400/80';
    case 'ADEQUATE':
      return 'border-amber-400/85';
    case 'OUT_OF_POSITION':
    case 'EMERGENCY_GK':
      return 'border-red-500';
    default:
      return 'border-white/15';
  }
}

/**
 * Compact FotMob-inspired portrait formation pitch card.
 * Keeps width tight (`max-w-[380px]`) so player avatars, top-right rating/OVR pills,
 * bottom boot/ball stat pills, and squad-number surname labels stay crisp and balanced.
 */
export function FormationPitchCard({
  formation,
  language = 'id',
  headerIcon,
  headerTitle,
  headerRight,
  clubColor = '#3B82F6',
  getSlotInfo,
  selectedSlotKey,
  dragOverSlotKey,
  interactive = false,
  draggableNodes = false,
  showCaptain = true,
  showPositionSubtag = false,
  showGoalAssistPills = true,
  onClickSlot,
  onDragStartSlot,
  onDragOverSlot,
  onDragLeaveSlot,
  onDropSlot,
}: FormationPitchCardProps) {
  const t = getT(language);
  const formDef = FORMATIONS[formation];

  const slotInfos: Record<string, PitchNodeRenderInfo> = {};
  const playersBySlot: Record<string, Player | undefined> = {};
  for (const s of formDef.slots) {
    const info = getSlotInfo(s.slotKey, s.position);
    slotInfos[s.slotKey] = info;
    playersBySlot[s.slotKey] = info.player;
  }

  const squadNumbers = assignSquadNumbers(formDef.slots, playersBySlot);

  // Pick captain deterministically: highest OVR + experience among starters
  let captainSlotKey: string | null = null;
  if (showCaptain) {
    let bestCapScore = -1;
    for (const s of formDef.slots) {
      const p = playersBySlot[s.slotKey];
      if (!p) continue;
      const score = p.overall * 1.4 + Math.min(34, p.age) * 0.9;
      if (score > bestCapScore) {
        bestCapScore = score;
        captainSlotKey = s.slotKey;
      }
    }
  }

  return (
    <div className="w-full max-w-[380px] mx-auto rounded-2xl overflow-hidden bg-[#1D1F23] text-white border border-zinc-800 shadow-lg select-none">
      {(headerTitle || headerRight) && (
        <div className="bg-[#16181C] px-4 py-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {headerIcon && <span className="shrink-0 flex items-center">{headerIcon}</span>}
            {headerTitle && (
              <span className="text-[13px] font-bold tracking-tight text-white truncate">
                {headerTitle}
              </span>
            )}
          </div>
          {headerRight && (
            <div className="text-xs text-[#9CA3AF] font-medium shrink-0">{headerRight}</div>
          )}
        </div>
      )}

      {/* Compact Portrait Pitch Surface (extra vertical breathing room so CB & GK never crowd) */}
      <div className="relative w-full aspect-[10/13.6] bg-[#202227] overflow-hidden">
        {/* Subtle Editorial Pitch Markings (matching FotMob dark card) */}
        <svg
          viewBox="0 0 380 486"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Top Halfway Line & Center Semi-Circle */}
          <line x1="0" y1="2" x2="380" y2="2" stroke="rgba(255,255,255,0.055)" strokeWidth="2" />
          <path
            d="M 134 2 A 56 56 0 0 0 246 2"
            fill="none"
            stroke="rgba(255,255,255,0.055)"
            strokeWidth="2"
          />

          {/* Bottom Penalty Arc (D-box arc) */}
          <path
            d="M 148 378 A 46 46 0 0 1 232 378"
            fill="none"
            stroke="rgba(255,255,255,0.065)"
            strokeWidth="2.5"
          />
          {/* Bottom 18-yard Penalty Box */}
          <rect
            x="78"
            y="378"
            width="224"
            height="110"
            rx="6"
            fill="rgba(0,0,0,0.12)"
            stroke="rgba(255,255,255,0.065)"
            strokeWidth="2.5"
          />
          {/* Bottom 6-yard Goal Area */}
          <rect
            x="136"
            y="436"
            width="108"
            height="52"
            rx="4"
            fill="rgba(0,0,0,0.14)"
            stroke="rgba(255,255,255,0.065)"
            strokeWidth="2.2"
          />
        </svg>

        {/* 11 Player Nodes */}
        {(() => {
          const seenKeys = new Set<string>();
          return formDef.slots.map((slot) => {
            const info = slotInfos[slot.slotKey];
            const p = info.player;
            const isSelected = selectedSlotKey === slot.slotKey;
            const isDragOver = dragOverSlotKey === slot.slotKey;
            const isCaptain = captainSlotKey === slot.slotKey;
            const shirtNum = squadNumbers[slot.slotKey];

            // Remap coordinates subtly so side fullbacks/wingers, CBs & GK have clean breathing room
            const mappedX = 50 + (slot.x - 50) * 0.94;
            const mappedY =
              slot.position === 'GK'
                ? 90.5
                : 10.5 + ((slot.y - 16) / (92 - 16)) * 74;

            const initials = p
              ? p.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() ?? '')
                  .join('')
              : slot.position;

            // Key by player ID when present so switching formations or swapping players glides smoothly
            const rawKey = p ? `p-${p.id}` : `empty-${slot.slotKey}`;
            const nodeKey = seenKeys.has(rawKey) ? `${rawKey}-${slot.slotKey}` : rawKey;
            seenKeys.add(nodeKey);

            return (
              <div
                key={nodeKey}
                draggable={Boolean(draggableNodes && p)}
                onDragStart={(e) => p && onDragStartSlot?.(e, slot.slotKey, p)}
                onDragOver={(e) => {
                  if (!onDragOverSlot) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  onDragOverSlot(e, slot.slotKey);
                }}
                onDragLeave={() => onDragLeaveSlot?.(slot.slotKey)}
                onDrop={(e) => onDropSlot?.(e, slot.slotKey)}
                onClick={() => onClickSlot?.(slot.slotKey, slot.position, p)}
                style={{ left: `${mappedX}%`, top: `${mappedY}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-[left,top,transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                  info.dimmed ? 'opacity-45' : ''
                } ${
                  draggableNodes
                    ? 'cursor-grab active:cursor-grabbing'
                    : interactive || onClickSlot
                    ? 'cursor-pointer'
                    : ''
                } ${
                  isSelected || isDragOver
                    ? 'scale-110 z-20'
                    : interactive || onClickSlot
                    ? 'z-10 hover:scale-105'
                    : 'z-10'
                }`}
              >
              {/* Avatar Circle + Overlapping Pills */}
              <div className="relative">
                <div
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#32363F] border-[1.5px] overflow-hidden flex items-center justify-center relative shadow-md ${
                    isDragOver
                      ? 'ring-3 ring-emerald-400 border-white'
                      : isSelected
                      ? 'ring-3 ring-amber-400 border-amber-300'
                      : getFitRingClasses(info.fit)
                  }`}
                >
                  {/* Stylized Player Bust Silhouette */}
                  <svg
                    viewBox="0 0 48 48"
                    className="w-full h-full"
                    aria-hidden="true"
                  >
                    <circle cx="24" cy="17.5" r="8.2" fill="rgba(255,255,255,0.22)" />
                    <path
                      d="M10 45 C10 34.5 16 30 24 30 C32 30 38 34.5 38 45 Z"
                      fill={slot.position === 'GK' ? '#CA8A04' : clubColor}
                      fillOpacity="0.72"
                    />
                  </svg>
                  <span className="absolute bottom-1 text-[9px] font-mono font-black tracking-tight text-white/95 drop-shadow">
                    {showPositionSubtag ? slot.position : initials}
                  </span>
                </div>

                {/* Top-Right Rating / OVR / Country / Age Pill */}
                <span
                  className={`absolute -top-1.5 -right-2.5 px-1.5 py-[1px] rounded-full text-[10px] font-extrabold leading-tight shadow tabular-nums inline-flex items-center gap-1 z-10 ${getBadgeToneClasses(
                    info.badgeTone
                  )}`}
                >
                  {info.badgeContent ?? info.badgeText}
                </span>

                {/* Top-Left Discipline / Stamina Warning Indicator */}
                {info.redCard ? (
                  <span
                    className="absolute -top-1 -left-1.5 w-2.5 h-3.5 rounded-[2px] bg-red-600 border border-white shadow z-10"
                    title={t.squad.redCardTitle}
                  />
                ) : (info.yellowCards ?? 0) > 0 ? (
                  <span
                    className="absolute -top-1 -left-1.5 w-2.5 h-3.5 rounded-[2px] bg-amber-400 border border-zinc-900 shadow z-10"
                    title={t.squad.yellowCardTitle}
                  />
                ) : info.lowStamina ? (
                  <span
                    className="absolute -top-1 -left-1.5 px-1 py-[0.5px] rounded-full bg-red-600 text-white text-[8px] font-black leading-tight shadow z-10"
                    title={t.squad.lowStaminaTitle}
                  >
                    !
                  </span>
                ) : null}

                {/* Bottom-Left Assist Pill (Boot Icon — shown only when showGoalAssistPills is true) */}
                {showGoalAssistPills && (info.assists ?? 0) > 0 && (
                  <span
                    className="absolute -bottom-1 -left-2.5 px-1.5 py-[1px] rounded-full bg-[#15171B] border border-white/15 text-white text-[9.5px] font-bold leading-tight inline-flex items-center gap-[3px] shadow z-10 tabular-nums"
                    title={`${info.assists} Assist`}
                  >
                    <BootAssistIcon />
                    <span>{info.assists}</span>
                  </span>
                )}

                {/* Bottom-Right Goal Pill (Ball Icon — shown only when showGoalAssistPills is true) */}
                {showGoalAssistPills && (info.goals ?? 0) > 0 && (
                  <span
                    className="absolute -bottom-1 -right-2.5 px-1.5 py-[1px] rounded-full bg-[#15171B] border border-white/15 text-white text-[9.5px] font-bold leading-tight inline-flex items-center gap-[3px] shadow z-10 tabular-nums"
                    title={`${info.goals} ${language === 'en' ? 'Goals' : 'Gol'}`}
                  >
                    <BallGoalIcon />
                    <span>
                      {info.goals}
                      {(info.penaltyGoals ?? 0) > 0 ? 'p' : ''}
                    </span>
                  </span>
                )}
              </div>

              {/* Compact Label Row Below Avatar: [©] [Number] [Short Surname] */}
              <div className="mt-1.5 flex items-center justify-center gap-1 max-w-[88px] sm:max-w-[96px] text-[10.5px] sm:text-[11px] leading-tight">
                {isCaptain && p && (
                  <span
                    className="w-3.5 h-3.5 rounded-full bg-zinc-400/90 text-zinc-950 text-[8px] font-black inline-flex items-center justify-center shrink-0"
                    title={t.squad.captainTitle}
                  >
                    C
                  </span>
                )}
                {p && (
                  <span className="text-[#8E95A2] font-semibold tabular-nums shrink-0">
                    {shirtNum}
                  </span>
                )}
                <span className="text-white font-semibold truncate">
                  {p ? getCompactPitchName(p.name) : t.squad.emptySlot}
                </span>
              </div>
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
}

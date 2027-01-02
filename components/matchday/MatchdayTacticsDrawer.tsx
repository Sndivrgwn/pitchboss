'use client';

import { RefreshCw, X } from 'lucide-react';
import { m } from 'motion/react';
import type { LiveTeamState } from '@/lib/engine/matchEngine';
import { getT } from '@/lib/i18n/translations';
import { BROADCAST_EASE, BROADCAST_EXIT_EASE } from '@/lib/motion';
import {
  TACTICAL_INSTRUCTION_META,
} from '@/lib/engine/managementEngine';
import {
  FORMATION_IDS,
  TACTICAL_INSTRUCTIONS,
  type FormationId,
  type LanguageCode,
  type Mentality,
  type Position,
  type TacticalInstruction,
} from '@/lib/types/game';
import { POSITION_ZONE } from '@/lib/utils/positions';

const ZONE_BADGE_CLASS: Record<'GK' | 'DEF' | 'MID' | 'ATK', string> = {
  GK: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
  DEF: 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300',
  MID: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300',
  ATK: 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-300',
};

interface MatchdayTacticsDrawerProps {
  language: LanguageCode;
  userTeam: LiveTeamState;
  activeStarterIds: string[];
  showForeignQuota: boolean;
  userForeignOnPitch: number;
  maxForeignOnPitch: number;
  subOutId: string;
  subInId: string;
  subError: string | null;
  onSelectOut: (id: string) => void;
  onSelectIn: (id: string) => void;
  onChangeTactic: (
    formation: FormationId,
    mentality: Mentality,
    instruction?: TacticalInstruction
  ) => void;
  onMakeSub: () => void;
  onClose: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

export function MatchdayTacticsDrawer({
  language,
  userTeam,
  activeStarterIds,
  showForeignQuota,
  userForeignOnPitch,
  maxForeignOnPitch,
  subOutId,
  subInId,
  subError,
  onSelectOut,
  onSelectIn,
  onChangeTactic,
  onMakeSub,
  onClose,
}: MatchdayTacticsDrawerProps) {
  const t = getT(language);
  const md = t.matchday;

  const selectedOutPlayer = subOutId ? userTeam.playersById[subOutId] : undefined;
  const targetPos: Position | undefined = selectedOutPlayer?.position;

  // Sort starters so injured & most fatigued players are easy to spot, keeping GK at bottom or top
  const sortedStarters = [...activeStarterIds].sort((a, b) => {
    const aInj = userTeam.injured.includes(a) ? 0 : 1;
    const bInj = userTeam.injured.includes(b) ? 0 : 1;
    if (aInj !== bInj) return aInj - bInj;
    return (userTeam.liveStamina[a] ?? 100) - (userTeam.liveStamina[b] ?? 100);
  });

  // Sort bench so natural/secondary fits for the selected outgoing player float to the top
  const sortedBench = [...userTeam.bench].sort((a, b) => {
    const pa = userTeam.playersById[a];
    const pb = userTeam.playersById[b];
    if (!pa || !pb) return 0;
    if (targetPos) {
      const fitRank = (p: typeof pa) =>
        p.position === targetPos ? 0 : p.secondaryPositions?.includes(targetPos) ? 1 : 2;
      const diff = fitRank(pa) - fitRank(pb);
      if (diff !== 0) return diff;
    }
    return pb.overall - pa.overall;
  });

  return (
    <m.section
      key="live-tactics-drawer"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: BROADCAST_EXIT_EASE } }}
      transition={{ duration: 0.2, ease: BROADCAST_EASE }}
      className="bg-white dark:bg-[#13161B] border-2 border-[#0F172A] dark:border-emerald-500 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-white">
            {md.liveTactics} — {userTeam.club.name}
          </h3>
          <span className="text-xs font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
            {md.subsUsed}: <strong className="text-[#0F172A] dark:text-white">{userTeam.subsUsed}/5</strong>
            {showForeignQuota && (
              <>
                {' '}
                • {md.foreignOnPitch}:{' '}
                <strong
                  className={
                    userForeignOnPitch >= maxForeignOnPitch
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-[#0F172A] dark:text-white'
                  }
                >
                  {userForeignOnPitch}/{maxForeignOnPitch}
                </strong>
              </>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={language === 'en' ? 'Close tactics' : 'Tutup taktik'}
          className={`p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Row 1: Formation & Mentality */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 mb-1.5">
            {t.squad.formation}
          </div>
          <div className="flex flex-wrap gap-1">
            {FORMATION_IDS.map((fid) => (
              <button
                key={fid}
                type="button"
                onClick={() => onChangeTactic(fid, userTeam.mentality, userTeam.instruction)}
                className={`px-2.5 py-1.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  userTeam.formation === fid
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                {fid}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 mb-1.5">
            {t.squad.mentality}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['DEF', 'BAL', 'ATT'] as Mentality[]).map((ment) => (
              <button
                key={ment}
                type="button"
                onClick={() => onChangeTactic(userTeam.formation, ment, userTeam.instruction)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  userTeam.mentality === ment
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                {ment === 'DEF'
                  ? t.squad.mentalityDef
                  : ment === 'ATT'
                  ? t.squad.mentalityAtt
                  : t.squad.mentalityBal}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 1.5: Tactical Instruction (Live Counter-Play) */}
      <div className="pt-2 border-t border-[#E2E8F0] dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400">
            {language === 'en' ? 'Tactical Instruction' : 'Instruksi Taktik Cepat'}
          </span>
          <span className="text-[10px] text-[#64748B] dark:text-zinc-400">
            {language === 'en'
              ? TACTICAL_INSTRUCTION_META[userTeam.instruction ?? 'BALANCED'].proEn
              : TACTICAL_INSTRUCTION_META[userTeam.instruction ?? 'BALANCED'].proId}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TACTICAL_INSTRUCTIONS.map((inst) => {
            const meta = TACTICAL_INSTRUCTION_META[inst];
            const active = (userTeam.instruction ?? 'BALANCED') === inst;
            return (
              <button
                key={inst}
                type="button"
                onClick={() => onChangeTactic(userTeam.formation, userTeam.mentality, inst)}
                className={`px-2.5 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  active
                    ? 'bg-amber-500 text-zinc-950 border-amber-500'
                    : 'border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                {language === 'en' ? meta.labelEn : meta.labelId}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Visual 2-Column Quick Substitution Picker */}
      <div className="pt-3 border-t border-[#E2E8F0] dark:border-zinc-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#475569] dark:text-zinc-400">{md.subPromptHint}</span>
          <button
            type="button"
            onClick={onMakeSub}
            disabled={!subOutId || !subInId || userTeam.subsUsed >= 5}
            className={`px-4 py-1.5 bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING}`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{md.makeSub}</span>
          </button>
        </div>

        {subError && (
          <div className="px-3 py-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-mono text-red-700 dark:text-red-300 font-bold">
            {subError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Sub Off (On Pitch) */}
          <div className="border border-[#E2E8F0] dark:border-zinc-800">
            <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400 flex items-center justify-between">
              <span>{md.selectOut} (XI)</span>
              <span>{md.colStamina}</span>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800/70">
              {sortedStarters.map((pid) => {
                const p = userTeam.playersById[pid];
                if (!p) return null;
                const stam = Math.round(userTeam.liveStamina[pid] ?? 0);
                const isInj = userTeam.injured.includes(pid);
                const hasYellow = (userTeam.yellowCards[pid] ?? 0) > 0;
                const selected = subOutId === pid;
                const stamColor =
                  stam < 50
                    ? 'text-red-600 dark:text-red-400'
                    : stam < 65
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400';
                const barColor =
                  stam < 50 ? 'bg-red-500' : stam < 65 ? 'bg-amber-500' : 'bg-emerald-500';

                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectOut(selected ? '' : pid)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                      selected
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-zinc-800/60 text-[#0F172A] dark:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${ZONE_BADGE_CLASS[POSITION_ZONE[p.position]]}`}
                      >
                        {p.position}
                      </span>
                      <span className="truncate">{p.name}</span>
                      {isInj && (
                        <span className="px-1 py-0.5 bg-red-600 text-white text-[9px] font-mono font-black shrink-0">
                          {md.injuredTag}
                        </span>
                      )}
                      {hasYellow && (
                        <span
                          className="w-2 h-3 bg-amber-400 inline-block shrink-0"
                          title={md.yellowCardTitle}
                        />
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-10 h-1.5 bg-slate-200 dark:bg-zinc-700 overflow-hidden">
                        <div className={`h-full ${barColor}`} style={{ width: `${stam}%` }} />
                      </div>
                      <span className={`font-mono font-bold tabular-nums w-8 text-right ${stamColor}`}>
                        {stam}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub On (Bench) */}
          <div className="border border-[#E2E8F0] dark:border-zinc-800">
            <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400 flex items-center justify-between">
              <span>{md.selectIn} (SUB)</span>
              <span>OVR</span>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800/70">
              {sortedBench.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#475569] dark:text-zinc-400">
                  {md.noBenchLeft}
                </div>
              ) : (
                sortedBench.map((pid) => {
                  const p = userTeam.playersById[pid];
                  if (!p) return null;
                  const selected = subInId === pid;
                  const fitType = !targetPos
                    ? null
                    : p.position === targetPos
                    ? 'natural'
                    : p.secondaryPositions?.includes(targetPos)
                    ? 'secondary'
                    : 'out';

                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onSelectIn(selected ? '' : pid)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                        selected
                          ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#065F46] dark:text-emerald-300 font-semibold'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-800/60 text-[#0F172A] dark:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 ${ZONE_BADGE_CLASS[POSITION_ZONE[p.position]]}`}
                        >
                          {p.position}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {fitType === 'natural' && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {md.naturalFit}
                          </span>
                        )}
                        {fitType === 'secondary' && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                            {md.secondaryFit}
                          </span>
                        )}
                        <span className="font-mono font-black tabular-nums w-6 text-right">
                          {p.overall}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </m.section>
  );
}

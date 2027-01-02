'use client';

import { Sparkles } from 'lucide-react';
import type { AutoPickMode } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import {
  FORMATION_IDS,
  type FormationId,
  type LanguageCode,
  type Mentality,
} from '@/lib/types/game';

interface SquadTacticsBarProps {
  language: LanguageCode;
  formation: FormationId;
  mentality: Mentality;
  autoPickMode: AutoPickMode;
  onSelectFormation: (fid: FormationId) => void;
  onSelectMentality: (m: Mentality) => void;
  onChangeAutoPickMode: (mode: AutoPickMode) => void;
  onApplyAutoPick: () => void;
}

export function SquadTacticsBar({
  language,
  formation,
  mentality,
  autoPickMode,
  onSelectFormation,
  onSelectMentality,
  onChangeAutoPickMode,
  onApplyAutoPick,
}: SquadTacticsBarProps) {
  const t = getT(language);
  const sq = t.squad;
  const d = t.dashboard;

  const mentalities: { id: Mentality; label: string }[] = [
    { id: 'DEF', label: sq.mentalityDef },
    { id: 'BAL', label: sq.mentalityBal },
    { id: 'ATT', label: sq.mentalityAtt },
  ];

  const autoPickOptions: { id: AutoPickMode; label: string }[] = [
    { id: 'OVR', label: d.autoOvr },
    { id: 'FRESHNESS', label: d.autoFresh },
    { id: 'YOUTH', label: d.autoYouth },
    { id: 'FORM', label: d.autoForm },
    { id: 'LEAST_PLAYED', label: d.autoLeastPlayed },
    { id: 'BALANCED', label: d.autoBalanced },
  ];

  const activeMentalityHint =
    mentality === 'DEF'
      ? sq.mentalityHintDef
      : mentality === 'ATT'
      ? sq.mentalityHintAtt
      : sq.mentalityHintBal;

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3.5">
        <div className="flex flex-col md:flex-row md:items-end gap-3.5 min-w-0">
          {/* Formation Selector */}
          <div className="min-w-0">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400 mb-1.5">
              {sq.formation}
            </div>
            <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {FORMATION_IDS.map((fid: FormationId) => {
                const active = formation === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectFormation(fid)}
                    className={`min-h-[38px] px-2.5 py-1.5 text-xs font-mono font-bold border shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                        : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {fid}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mentality Selector */}
          <div>
            <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#475569] dark:text-zinc-400 mb-1.5">
              {sq.mentality}
            </div>
            <div className="grid grid-cols-3 sm:flex gap-1">
              {mentalities.map((m) => {
                const active = mentality === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectMentality(m.id)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#059669] text-white border-[#059669]'
                        : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Auto-Pick Best XI Controls */}
        <div className="flex items-stretch gap-1.5 pt-2.5 border-t border-[#E2E8F0] dark:border-zinc-800 xl:border-t-0 xl:pt-0">
          <select
            value={autoPickMode}
            onChange={(e) => onChangeAutoPickMode(e.target.value as AutoPickMode)}
            aria-label={sq.autoPick}
            className="flex-1 xl:flex-none min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 cursor-pointer"
          >
            {autoPickOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onApplyAutoPick}
            className="min-h-[38px] px-3.5 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{sq.apply}</span>
          </button>
        </div>
      </div>

      {/* Concise Tactical Trade-Off Hint */}
      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 text-xs font-mono text-[#475569] dark:text-zinc-400">
        {activeMentalityHint}
      </div>
    </section>
  );
}

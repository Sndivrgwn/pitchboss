'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { LanguageCode, Position } from '@/lib/types/game';
import { POSITION_ZONE } from '@/lib/utils/positions';

interface PositionOption {
  value: 'ALL' | Position;
  code?: Position;
  labelEn: string;
  labelId: string;
}

interface PositionGroup {
  id: string;
  headerEn: string;
  headerId: string;
  options: PositionOption[];
}

const POSITION_GROUPS: PositionGroup[] = [
  {
    id: 'GK',
    headerEn: 'GOALKEEPER',
    headerId: 'KIPER',
    options: [{ value: 'GK', code: 'GK', labelEn: 'Goalkeeper', labelId: 'Kiper' }],
  },
  {
    id: 'DEF',
    headerEn: 'DEFENSE',
    headerId: 'PERTAHANAN',
    options: [
      { value: 'CB', code: 'CB', labelEn: 'Center Back', labelId: 'Bek Tengah' },
      { value: 'LB', code: 'LB', labelEn: 'Left Back', labelId: 'Bek Kiri' },
      { value: 'RB', code: 'RB', labelEn: 'Right Back', labelId: 'Bek Kanan' },
    ],
  },
  {
    id: 'MID',
    headerEn: 'MIDFIELD',
    headerId: 'GELANDANG',
    options: [
      { value: 'CDM', code: 'CDM', labelEn: 'Def. Midfielder', labelId: 'Gelandang Bertahan' },
      { value: 'CM', code: 'CM', labelEn: 'Central Midfielder', labelId: 'Gelandang Tengah' },
      { value: 'CAM', code: 'CAM', labelEn: 'Attacking Midfielder', labelId: 'Gelandang Serang' },
      { value: 'LM', code: 'LM', labelEn: 'Left Midfielder', labelId: 'Gelandang Kiri' },
      { value: 'RM', code: 'RM', labelEn: 'Right Midfielder', labelId: 'Gelandang Kanan' },
    ],
  },
  {
    id: 'ATK',
    headerEn: 'ATTACK',
    headerId: 'PENYERANG',
    options: [
      { value: 'LW', code: 'LW', labelEn: 'Left Winger', labelId: 'Sayap Kiri' },
      { value: 'RW', code: 'RW', labelEn: 'Right Winger', labelId: 'Sayap Kanan' },
      { value: 'CF', code: 'CF', labelEn: 'Center Forward', labelId: 'Penyerang Lubang' },
      { value: 'ST', code: 'ST', labelEn: 'Striker', labelId: 'Penyerang Tengah' },
    ],
  },
];

const ALL_OPTION: PositionOption = {
  value: 'ALL',
  labelEn: 'All Positions',
  labelId: 'Semua Posisi',
};

const FLAT_OPTIONS: PositionOption[] = [
  ALL_OPTION,
  ...POSITION_GROUPS.flatMap((g) => g.options),
];

function posZoneBadge(pos: Position) {
  const z = POSITION_ZONE[pos];
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
}

export type PositionMatchMode = 'primary' | 'include_secondary';

interface PositionFilterSelectProps {
  value: string;
  matchMode: PositionMatchMode;
  language: LanguageCode;
  ariaLabel: string;
  onChange: (value: string) => void;
  onMatchModeChange: (mode: PositionMatchMode) => void;
}

export function PositionFilterSelect({
  value,
  matchMode,
  language,
  ariaLabel,
  onChange,
  onMatchModeChange,
}: PositionFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      FLAT_OPTIONS.findIndex((o) => o.value === value)
    )
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const selectedOption = FLAT_OPTIONS.find((o) => o.value === value) ?? ALL_OPTION;
  const getLabel = (opt: PositionOption) => (language === 'en' ? opt.labelEn : opt.labelId);

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  // Keep active option visible when navigating by keyboard
  useEffect(() => {
    if (!open || !listboxRef.current) return;
    const activeEl = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const openDropdown = () => {
    const idx = Math.max(
      0,
      FLAT_OPTIONS.findIndex((o) => o.value === value)
    );
    setActiveIndex(idx);
    setOpen(true);
  };

  const selectOption = (opt: PositionOption) => {
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement | HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % FLAT_OPTIONS.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + FLAT_OPTIONS.length) % FLAT_OPTIONS.length);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(FLAT_OPTIONS.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (FLAT_OPTIONS[activeIndex]) {
          selectOption(FLAT_OPTIONS[activeIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  let runningIndex = 1; // 0 is ALL_OPTION

  return (
    <div ref={containerRef} className="relative w-full" onKeyDown={handleKeyDown}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => (open ? setOpen(false) : openDropdown())}
        className="w-full min-h-[34px] px-2.5 py-2 bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-zinc-700 hover:border-slate-300 dark:hover:border-zinc-600 text-xs text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedOption.code && (
            <span
              className={`text-[10px] font-mono font-black px-1.5 py-0.5 shrink-0 ${posZoneBadge(
                selectedOption.code
              )}`}
            >
              {selectedOption.code}
            </span>
          )}
          <span className="truncate font-medium text-slate-900 dark:text-zinc-100">
            {getLabel(selectedOption)}
          </span>
          {selectedOption.code && matchMode === 'include_secondary' && (
            <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300 shrink-0">
              +Alt
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Dropdown Popover */}
      {open && (
        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          aria-activedescendant={`${listboxId}-opt-${activeIndex}`}
          className="absolute left-0 right-0 mt-1 z-40 bg-white dark:bg-[#13161B] border border-slate-200 dark:border-zinc-700 shadow-lg max-h-80 overflow-y-auto"
        >
          {/* Mode Switcher: Primary Position Only vs Include Alternative Positions */}
          <div
            className="sticky top-0 z-10 p-2 bg-slate-50 dark:bg-[#0F1319] border-b border-slate-200 dark:border-zinc-800 grid grid-cols-2 gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-pressed={matchMode === 'primary'}
              onClick={() => onMatchModeChange('primary')}
              className={`py-1.5 px-2 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                matchMode === 'primary'
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-white dark:bg-[#13161B] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {language === 'en' ? 'Primary Only' : 'Posisi Utama'}
            </button>
            <button
              type="button"
              aria-pressed={matchMode === 'include_secondary'}
              onClick={() => onMatchModeChange('include_secondary')}
              className={`py-1.5 px-2 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                matchMode === 'include_secondary'
                  ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-white dark:bg-[#13161B] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {language === 'en' ? '+ Alternative' : '+ Alternatif'}
            </button>
          </div>

          {/* Top Option: All Positions */}
          {(() => {
            const isSelected = value === 'ALL';
            const isActive = activeIndex === 0;
            return (
              <div
                id={`${listboxId}-opt-0`}
                role="option"
                aria-selected={isSelected}
                data-option-index={0}
                onMouseEnter={() => setActiveIndex(0)}
                onClick={() => selectOption(ALL_OPTION)}
                className={`px-3 py-2 flex items-center justify-between gap-2 text-sm cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-emerald-50 text-emerald-700 font-medium dark:bg-emerald-950/50 dark:text-emerald-300'
                    : isActive
                    ? 'bg-slate-50 text-slate-900 dark:bg-zinc-800/70 dark:text-white'
                    : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                }`}
              >
                <span className="truncate">{getLabel(ALL_OPTION)}</span>
                {isSelected && <Check className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />}
              </div>
            );
          })()}

          {/* 4 Grouped Position Sections */}
          {POSITION_GROUPS.map((group) => (
            <div key={group.id} role="group" aria-label={language === 'en' ? group.headerEn : group.headerId}>
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 bg-slate-50 dark:bg-[#0F1319] border-y border-slate-100 dark:border-zinc-800">
                {language === 'en' ? group.headerEn : group.headerId}
              </div>
              {group.options.map((opt) => {
                const idx = runningIndex++;
                const isSelected = value === opt.value;
                const isActive = activeIndex === idx;
                return (
                  <div
                    key={opt.value}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    data-option-index={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`px-3 py-2 flex items-center justify-between gap-2 text-sm cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-700 font-medium dark:bg-emerald-950/50 dark:text-emerald-300'
                        : isActive
                        ? 'bg-slate-50 text-slate-900 dark:bg-zinc-800/70 dark:text-white'
                        : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {opt.code && (
                        <span
                          className={`w-10 text-center text-[10px] font-mono font-black px-1.5 py-0.5 shrink-0 ${posZoneBadge(
                            opt.code
                          )}`}
                        >
                          {opt.code}
                        </span>
                      )}
                      <span className="truncate">{getLabel(opt)}</span>
                    </span>
                    {isSelected && (
                      <Check className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

'use client';

import { AlertTriangle, Lock } from 'lucide-react';
import {
  COMPETITION_PRESETS,
  describeFormatSpec,
  getDefaultFormatSpecForType,
} from '@/lib/competition/universalCompetitionEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import type {
  CompetitionFormatSpec,
  UniversalCompetitionFormat,
} from '@/lib/types/game';

interface CompetitionFormatBuilderProps {
  value: CompetitionFormatSpec;
  onChange: (next: CompetitionFormatSpec) => void;
  category: 'LEAGUE' | 'CONTINENTAL' | 'CUP';
  disabled?: boolean;
  /** Hide teamCount stepper when team count is governed by the live club roster */
  lockTeamCount?: boolean;
}

const FORMAT_CARDS: {
  id: UniversalCompetitionFormat;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
}[] = [
  {
    id: 'KNOCKOUT',
    titleId: 'KNOCKOUT',
    titleEn: 'KNOCKOUT',
    descId: 'Bagan fase gugur modular 4–48 tim, 1 atau 2 Leg, otomatis BYE.',
    descEn: 'Modular knockout bracket for 4–48 teams, 1 or 2 legs, automatic BYEs.',
  },
  {
    id: 'GROUP_KNOCKOUT',
    titleId: 'FASE GRUP + GUGUR',
    titleEn: 'GROUP + KNOCKOUT',
    descId: 'Ala ACL2 / Piala Dunia: 2–12 grup, Top 1–2 + Peringkat 3 Terbaik → Bracket.',
    descEn: 'World Cup / ACL2 style: 2–12 groups, Top 1–2 + Best 3rd-place → Bracket.',
  },
  {
    id: 'LEAGUE_ROUND_ROBIN',
    titleId: 'LIGA PENUH',
    titleEn: 'FULL LEAGUE',
    descId: 'Ala Liga 1 / Premier League: klasemen round-robin penuh (1 atau 2 putaran).',
    descEn: 'Premier League / Liga 1 style: full round-robin table (1 or 2 rounds).',
  },
  {
    id: 'SWISS_LEAGUE_STAGE',
    titleId: 'SWISS / LEAGUE STAGE',
    titleEn: 'SWISS / LEAGUE STAGE',
    descId: 'Ala UCL 36 / ACLE 24: klasemen liga 6–8 laga lalu fase gugur.',
    descEn: 'UCL 36 / ACLE 24 style: single league table (6–8 matches) into knockouts.',
  },
];

const TEAM_CHIPS = [8, 12, 16, 18, 20, 24, 32, 36];

export function CompetitionFormatBuilder({
  value,
  onChange,
  category,
  disabled = false,
  lockTeamCount = false,
}: CompetitionFormatBuilderProps) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const desc = describeFormatSpec(value);
  const presets = COMPETITION_PRESETS.filter(
    (p) => p.category === category || category === 'CONTINENTAL'
  );
  const hasKnockout = value.format !== 'LEAGUE_ROUND_ROBIN';

  const patch = (partial: Partial<CompetitionFormatSpec>) => {
    if (disabled) return;
    onChange({ ...value, ...partial });
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Preset Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold flex items-center gap-1">
          {disabled && <Lock className="w-3 h-3 text-zinc-400" />}
          {isEn ? 'Modular Tournament Format & Rules' : 'Format & Aturan Turnamen Modular'}
        </span>
        <select
          disabled={disabled}
          value=""
          onChange={(e) => {
            const preset = COMPETITION_PRESETS.find((p) => p.id === e.target.value);
            if (preset) {
              onChange({
                ...preset.spec,
                teamCount: lockTeamCount ? value.teamCount : preset.spec.teamCount,
              });
            }
          }}
          className="px-2 py-1 text-[11px] font-mono bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <option value="">
            {isEn ? 'Apply Preset (AFC / Europe)...' : 'Terapkan Preset (AFC / Eropa)...'}
          </option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.regionTag}] {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* Format Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {FORMAT_CARDS.map((card) => {
          const active = value.format === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                const next = getDefaultFormatSpecForType(card.id, value.teamCount);
                onChange({
                  ...next,
                  regionSplit: value.regionSplit ?? next.regionSplit,
                });
              }}
              className={`p-2.5 text-left border transition-colors ${
                active
                  ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 dark:border-amber-500'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0B0D10] hover:border-zinc-400'
              } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <div className="font-mono font-black text-[11px] tracking-tight">
                {isEn ? card.titleEn : card.titleId}
              </div>
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                {isEn ? card.descEn : card.descId}
              </div>
            </button>
          );
        })}
      </div>

      {/* Modular Rules Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Left: Team Count + Live Broadcast Formula Preview */}
        <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold">
              {isEn ? 'Team Count (Max 48)' : 'Jumlah Tim (Maks 48)'}
            </span>
            {lockTeamCount && (
              <span className="text-[10px] font-mono text-zinc-400">
                {isEn ? 'Synced with League Roster' : 'Sesuai Kontestan Liga'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={disabled || lockTeamCount || value.teamCount <= 4}
              onClick={() => patch({ teamCount: Math.max(4, value.teamCount - 2) })}
              className="w-8 h-8 border border-zinc-300 dark:border-zinc-700 font-mono font-black hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              −
            </button>
            <input
              type="number"
              min={4}
              max={48}
              disabled={disabled || lockTeamCount}
              value={value.teamCount}
              onChange={(e) =>
                patch({ teamCount: Math.max(4, Math.min(48, Number(e.target.value) || 16)) })
              }
              className="w-16 h-8 text-center font-mono font-black text-sm bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 disabled:opacity-50"
            />
            <button
              type="button"
              disabled={disabled || lockTeamCount || value.teamCount >= 48}
              onClick={() => patch({ teamCount: Math.min(48, value.teamCount + 2) })}
              className="w-8 h-8 border border-zinc-300 dark:border-zinc-700 font-mono font-black hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              +
            </button>
          </div>

          {!lockTeamCount && (
            <div className="flex flex-wrap gap-1">
              {TEAM_CHIPS.map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={disabled}
                  onClick={() => patch({ teamCount: n })}
                  className={`px-2 py-0.5 text-[10px] font-mono font-bold border ${
                    value.teamCount === n
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-500'
                      : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-500'
                  } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}

          {/* Live Broadcast Formula Preview */}
          <div
            className={`p-2 border text-[11px] font-mono font-bold leading-snug ${
              desc.valid
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            <div>{desc.summary}</div>
            {desc.warning && (
              <div className="flex items-center gap-1 mt-1 text-[10px] font-normal">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{desc.warning}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Format Leg, Group, & Tie-Breaker Rules */}
        <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold block">
            {isEn ? 'Legs, Groups & Tie-Breakers' : 'Format Leg, Grup & Penentuan'}
          </span>

          {value.format === 'GROUP_KNOCKOUT' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                  {isEn ? 'Groups (2–12)' : 'Jumlah Grup (2–12)'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled || (value.groupCount ?? 4) <= 2}
                    onClick={() =>
                      patch({ groupCount: Math.max(2, (value.groupCount ?? 4) - 1) })
                    }
                    className="w-6 h-6 border border-zinc-300 dark:border-zinc-700 font-mono font-bold cursor-pointer disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="px-2 font-mono font-bold min-w-[60px] text-center">
                    {value.groupCount ?? 4} {isEn ? 'GROUPS' : 'GRUP'}
                  </span>
                  <button
                    type="button"
                    disabled={disabled || (value.groupCount ?? 4) >= 12}
                    onClick={() =>
                      patch({ groupCount: Math.min(12, (value.groupCount ?? 4) + 1) })
                    }
                    className="w-6 h-6 border border-zinc-300 dark:border-zinc-700 font-mono font-bold cursor-pointer disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                  {isEn ? 'Auto-Qualify / Group' : 'Lolos Otomatis / Grup'}
                </span>
                <div className="inline-flex border border-zinc-300 dark:border-zinc-700">
                  {([1, 2] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={disabled}
                      onClick={() => patch({ qualifyPerGroup: q })}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold ${
                        (value.qualifyPerGroup ?? 2) === q
                          ? 'bg-sky-600 text-white'
                          : 'bg-white dark:bg-[#13161B] text-zinc-500'
                      } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {q === 1 ? (isEn ? '1ST ONLY' : 'POS 1') : 'TOP 2'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                  {isEn ? 'Best 3rd-Place' : 'Peringkat 3 Terbaik'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled || (value.bestThirdCount ?? 0) <= 0}
                    onClick={() =>
                      patch({ bestThirdCount: Math.max(0, (value.bestThirdCount ?? 0) - 1) })
                    }
                    className="w-6 h-6 border border-zinc-300 dark:border-zinc-700 font-mono font-bold cursor-pointer disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="px-2 font-mono font-bold min-w-[60px] text-center">
                    {value.bestThirdCount ?? 0} {isEn ? 'TEAMS' : 'TIM'}
                  </span>
                  <button
                    type="button"
                    disabled={disabled || (value.bestThirdCount ?? 0) >= (value.groupCount ?? 4)}
                    onClick={() =>
                      patch({
                        bestThirdCount: Math.min(
                          value.groupCount ?? 4,
                          (value.bestThirdCount ?? 0) + 1
                        ),
                      })
                    }
                    className="w-6 h-6 border border-zinc-300 dark:border-zinc-700 font-mono font-bold cursor-pointer disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          {value.format === 'SWISS_LEAGUE_STAGE' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Matches / Team' : 'Laga / Tim'}
                </span>
                <select
                  disabled={disabled}
                  value={value.swissMatchesPerTeam ?? 8}
                  onChange={(e) => patch({ swissMatchesPerTeam: Number(e.target.value) })}
                  className="w-full px-2 py-1 bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 font-mono disabled:opacity-50"
                >
                  {[4, 6, 8, 10].map((m) => (
                    <option key={m} value={m}>
                      {m} {isEn ? 'Matches' : 'Laga'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Knockout Qualifiers' : 'Lolos Gugur'}
                </span>
                <select
                  disabled={disabled}
                  value={value.swissQualifyCount ?? 16}
                  onChange={(e) => patch({ swissQualifyCount: Number(e.target.value) })}
                  className="w-full px-2 py-1 bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 font-mono disabled:opacity-50"
                >
                  {[8, 16, 24].map((q) => (
                    <option key={q} value={q}>
                      Top {q} {isEn ? 'Teams' : 'Tim'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {/* Toggle Checkboxes */}
          <div className="space-y-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
            {hasKnockout && (
              <label className="flex items-center gap-2 font-mono text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={value.knockoutTwoLegs}
                  onChange={(e) => patch({ knockoutTwoLegs: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>
                  {isEn
                    ? '2-LEG KNOCKOUT (HOME & AWAY + AGGREGATE)'
                    : 'KNOCKOUT 2 LEG (HOME & AWAY + AGREGAT)'}
                </span>
              </label>
            )}

            {(value.format === 'LEAGUE_ROUND_ROBIN' || value.format === 'GROUP_KNOCKOUT') && (
              <label className="flex items-center gap-2 font-mono text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={value.rounds === 2}
                  onChange={(e) => patch({ rounds: e.target.checked ? 2 : 1 })}
                  className="accent-amber-500"
                />
                <span>{isEn ? '2 ROUNDS (HOME & AWAY)' : '2 PUTARAN (HOME & AWAY)'}</span>
              </label>
            )}

            {hasKnockout && (
              <>
                <label className="flex items-center gap-2 font-mono text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={value.extraTime}
                    onChange={(e) => patch({ extraTime: e.target.checked })}
                    className="accent-amber-500"
                  />
                  <span>
                    {isEn
                      ? "EXTRA TIME (15'+15') BEFORE PENALTIES"
                      : "EXTRA TIME (15'+15') SEBELUM ADU PENALTI"}
                  </span>
                </label>
                <label className="flex items-center gap-2 font-mono text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={value.thirdPlaceMatch}
                    onChange={(e) => patch({ thirdPlaceMatch: e.target.checked })}
                    className="accent-amber-500"
                  />
                  <span>
                    {isEn ? '3RD PLACE PLAYOFF MATCH' : 'PEREBUTAN JUARA 3 (3RD PLACE)'}
                  </span>
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-mono uppercase text-zinc-500">
                    {isEn ? 'Regular Penalty Kicks' : 'Tendangan Penalti Reguler'}
                  </span>
                  <div className="inline-flex border border-zinc-300 dark:border-zinc-700">
                    {([3, 5] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        disabled={disabled}
                        onClick={() => patch({ penaltyKicks: k })}
                        className={`px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                          (value.penaltyKicks ?? 5) === k
                            ? 'bg-sky-600 text-white'
                            : 'bg-white dark:bg-[#13161B] text-zinc-500'
                        } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

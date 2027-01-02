'use client';

import {
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  UserSearch,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { VisualLeaguePicker, WorldNationalityPicker } from '@/components/DbEditorPickers';
import {
  PositionFilterSelect,
  type PositionMatchMode,
} from '@/components/transfers/PositionFilterSelect';
import type { PendingTransfer, ScoutReport } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type {
  Club,
  CurrencyCode,
  LanguageCode,
  League,
  Player,
} from '@/lib/types/game';
import { CURRENCY_RATES, formatMoney } from '@/lib/utils/currency';
import { POSITION_ZONE } from '@/lib/utils/positions';

export type MarketSortField =
  | 'name'
  | 'club'
  | 'position'
  | 'age'
  | 'overall'
  | 'potential'
  | 'marketValue'
  | 'wage';

function posZoneBadge(pos: Player['position']) {
  const z = POSITION_ZONE[pos];
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
}

interface TransferMarketTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userClubBudgetEur: number;
  windowOpen: boolean;
  leagues: League[];
  allNationalities: { code: string; name: string; count: number }[];
  localFifaCode: string;
  clubMap: Map<string, Club>;
  scoutReports: Record<string, ScoutReport>;
  pendingTransfers: PendingTransfer[];
  pagedPlayers: Player[];
  totalFilteredCount: number;
  safePage: number;
  totalPages: number;
  pageSize: number;
  search: string;
  zoneFilter: string;
  exactPos: string;
  posMatchMode: PositionMatchMode;
  leagueFilter: string;
  natFilter: string;
  minOvr: string;
  maxOvr: string;
  minAge: string;
  maxAge: string;
  minMvInput: string;
  maxMvInput: string;
  mvUnitLabel: string;
  sortBy: MarketSortField;
  sortDir: 'asc' | 'desc';
  showMobileFilters: boolean;
  onSearchChange: (val: string) => void;
  onZoneChange: (val: string) => void;
  onExactPosChange: (val: string) => void;
  onPosMatchModeChange: (mode: PositionMatchMode) => void;
  onLeagueChange: (val: string) => void;
  onNatChange: (val: string) => void;
  onMinOvrChange: (val: string) => void;
  onMaxOvrChange: (val: string) => void;
  onMinAgeChange: (val: string) => void;
  onMaxAgeChange: (val: string) => void;
  onMinMvChange: (val: string) => void;
  onMaxMvChange: (val: string) => void;
  onToggleMobileFilters: () => void;
  onResetFilters: () => void;
  onToggleSort: (field: MarketSortField) => void;
  onPageChange: (nextPage: number) => void;
  onInspectPlayer: (playerId: string) => void;
  onNegotiateBuy: (playerId: string) => void;
}

export function TransferMarketTab({
  language,
  currency,
  userClubBudgetEur,
  windowOpen,
  leagues,
  allNationalities,
  localFifaCode,
  clubMap,
  scoutReports,
  pendingTransfers,
  pagedPlayers,
  totalFilteredCount,
  safePage,
  totalPages,
  pageSize,
  search,
  zoneFilter,
  exactPos,
  posMatchMode,
  leagueFilter,
  natFilter,
  minOvr,
  maxOvr,
  minAge,
  maxAge,
  minMvInput,
  maxMvInput,
  mvUnitLabel,
  sortBy,
  sortDir,
  showMobileFilters,
  onSearchChange,
  onZoneChange,
  onExactPosChange,
  onPosMatchModeChange,
  onLeagueChange,
  onNatChange,
  onMinOvrChange,
  onMaxOvrChange,
  onMinAgeChange,
  onMaxAgeChange,
  onMinMvChange,
  onMaxMvChange,
  onToggleMobileFilters,
  onResetFilters,
  onToggleSort,
  onPageChange,
  onInspectPlayer,
  onNegotiateBuy,
}: TransferMarketTabProps) {
  const tr = getT(language).transfers;

  const activeFilterCount = [
    search.trim() !== '',
    zoneFilter !== 'ALL',
    exactPos !== 'ALL',
    leagueFilter !== 'ALL',
    natFilter !== 'ALL',
    minOvr.trim() !== '',
    maxOvr.trim() !== '',
    minAge.trim() !== '',
    maxAge.trim() !== '',
    minMvInput.trim() !== '',
    maxMvInput.trim() !== '',
  ].filter(Boolean).length;

  const applyBudgetPreset = () => {
    const budgetInDisplay = Math.max(0, userClubBudgetEur) * CURRENCY_RATES[currency];
    const scaled =
      currency === 'IDR'
        ? Math.floor((budgetInDisplay / 1_000_000_000) * 10) / 10
        : Math.floor(budgetInDisplay / 1_000);
    onMaxMvChange(scaled > 0 ? String(scaled) : '0');
  };

  return (
    <div className="space-y-4">
      {/* Structured Filter Panel */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{tr.filterTitle}</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {activeFilterCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-mono font-semibold text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white underline cursor-pointer"
              >
                {tr.resetFilters}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMobileFilters}
              className="sm:hidden px-2.5 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{tr.filterBtn}</span>
            </button>
          </div>
        </div>

        {/* Always-visible Search + Pickers on Desktop; Search always visible on Mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569] dark:text-zinc-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={tr.searchPlaceholder}
              aria-label={tr.searchPlaceholder}
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 placeholder:text-[#64748B]"
            />
          </div>

          <div className={`${showMobileFilters ? 'block' : 'hidden'} sm:block`}>
            <VisualLeaguePicker
              leagues={leagues}
              value={leagueFilter}
              onChange={onLeagueChange}
              allowAll
              allLabel={tr.allLeaguesAndFree}
              allowFreeAgent
              title={tr.leaguePickerTitle}
            />
          </div>

          <div className={`${showMobileFilters ? 'block' : 'hidden'} sm:block`}>
            <WorldNationalityPicker
              value={natFilter}
              onChange={onNatChange}
              allowAll
              allLabel={tr.allCountries.replace('{count}', String(allNationalities.length))}
              allowLocalForeign
              localFifaCode={localFifaCode}
              options={allNationalities}
              title={tr.countryPickerTitle}
            />
          </div>

          <div className={`${showMobileFilters ? 'block' : 'hidden'} sm:block`}>
            <PositionFilterSelect
              value={exactPos}
              matchMode={posMatchMode}
              language={language}
              ariaLabel={tr.colPos}
              onChange={onExactPosChange}
              onMatchModeChange={onPosMatchModeChange}
            />
          </div>
        </div>

        {/* Row 2: Zone Pills + Quick Presets + Min/Max Ranges */}
        <div
          className={`${
            showMobileFilters ? 'flex' : 'hidden'
          } sm:flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800/80`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'GK', 'DEF', 'MID', 'ATK'].map((z) => (
              <button
                key={z}
                type="button"
                aria-pressed={zoneFilter === z && exactPos === 'ALL'}
                onClick={() => onZoneChange(z)}
                className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                  zoneFilter === z && exactPos === 'ALL'
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A] dark:border-white'
                    : 'border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {z === 'ALL' ? tr.allLabel : z}
              </button>
            ))}

            <span className="text-slate-300 dark:text-zinc-700 mx-0.5" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={() => onLeagueChange(leagueFilter === 'FREE' ? 'ALL' : 'FREE')}
              className={`px-2 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                leagueFilter === 'FREE'
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : 'border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {tr.presetFreeAgents}
            </button>
            <button
              type="button"
              onClick={() => onMaxAgeChange(maxAge === '21' ? '' : '21')}
              className={`px-2 py-1 text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                maxAge === '21'
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : 'border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {tr.presetWonderkids}
            </button>
            <button
              type="button"
              onClick={applyBudgetPreset}
              className="px-2 py-1 text-[11px] font-mono font-bold border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {tr.presetAffordable}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#475569] dark:text-zinc-400">
            <label className="flex items-center gap-1">
              <span className="font-semibold">OVR</span>
              <input
                type="number"
                min={40}
                max={99}
                placeholder="Min"
                value={minOvr}
                onChange={(e) => onMinOvrChange(e.target.value)}
                className="w-12 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
              <span>–</span>
              <input
                type="number"
                min={40}
                max={99}
                placeholder="Max"
                value={maxOvr}
                onChange={(e) => onMaxOvrChange(e.target.value)}
                className="w-12 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
            </label>

            <label className="flex items-center gap-1">
              <span className="font-semibold">{tr.ageLabel}</span>
              <input
                type="number"
                min={16}
                max={45}
                placeholder="Min"
                value={minAge}
                onChange={(e) => onMinAgeChange(e.target.value)}
                className="w-12 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
              <span>–</span>
              <input
                type="number"
                min={16}
                max={45}
                placeholder="Max"
                value={maxAge}
                onChange={(e) => onMaxAgeChange(e.target.value)}
                className="w-12 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
            </label>

            <label className="flex items-center gap-1">
              <span className="font-semibold">
                {tr.mvLabel} ({mvUnitLabel})
              </span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="Min"
                value={minMvInput}
                onChange={(e) => onMinMvChange(e.target.value)}
                className="w-16 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
              <span>–</span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="Max"
                value={maxMvInput}
                onChange={(e) => onMaxMvChange(e.target.value)}
                className="w-16 px-1.5 py-1 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Player Results Table & Mobile Cards */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800/80">
          {pagedPlayers.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <UserSearch className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700" />
              <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
                {tr.emptyMarketTitle}
              </div>
              <p className="text-xs text-[#475569] dark:text-zinc-400">{tr.emptyMarketSub}</p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="mt-2 px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-zinc-100 cursor-pointer"
                >
                  {tr.resetFilters}
                </button>
              )}
            </div>
          ) : (
            pagedPlayers.map((p) => {
              const club = p.clubId ? clubMap.get(p.clubId) : undefined;
              const hasPending = pendingTransfers.some((pt) => pt.playerId === p.id);
              const isDirectSign = p.clubId === null || windowOpen;
              return (
                <div
                  key={p.id}
                  onClick={() => onInspectPlayer(p.id)}
                  className="p-3.5 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 bg-[#0F172A] dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-mono font-black leading-none tabular-nums">
                        {p.overall}
                      </span>
                      <span className="text-[9px] font-mono text-zinc-300 mt-0.5 tabular-nums">
                        {scoutReports[p.id]
                          ? `${scoutReports[p.id].estimatedPotMin}-${scoutReports[p.id].estimatedPotMax}`
                          : 'POT ?'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate max-w-[140px]">
                          {p.name}
                        </span>
                        <span
                          className={`text-[9px] font-mono font-black px-1.5 py-0.5 shrink-0 ${posZoneBadge(
                            p.position
                          )}`}
                        >
                          {p.position}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5 truncate">
                        {club ? club.name : tr.freeAgent} • {p.age}
                        {tr.yrShort} •{' '}
                        <strong className="font-mono text-[#0F172A] dark:text-zinc-200">
                          {p.clubId === null ? tr.freeFee : formatMoney(p.marketValue, currency)}
                        </strong>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNegotiateBuy(p.id);
                    }}
                    disabled={hasPending}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-bold border transition-colors shrink-0 cursor-pointer disabled:opacity-40 ${
                      hasPending
                        ? 'border-[#CBD5E1] text-[#475569] bg-slate-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400'
                        : isDirectSign
                        ? 'border-emerald-600 text-emerald-700 hover:bg-[#059669] hover:text-white dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white'
                        : 'border-[#CBD5E1] text-[#0F172A] hover:bg-[#0F172A] hover:text-white dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-white dark:hover:text-[#0F172A]'
                    }`}
                  >
                    {hasPending
                      ? tr.actionPreContractDone
                      : p.clubId === null
                      ? tr.actionSign
                      : windowOpen
                      ? tr.actionNegotiate
                      : tr.actionPreContract}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400 select-none">
                <th
                  onClick={() => onToggleSort('name')}
                  className="py-2.5 pl-4 pr-1 text-left cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colPlayer} {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('club')}
                  className="py-2.5 px-1.5 text-left cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colClub} {sortBy === 'club' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('position')}
                  className="py-2.5 px-1.5 text-left cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colPos} {sortBy === 'position' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('age')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colAge} {sortBy === 'age' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('overall')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colOvrPot} {sortBy === 'overall' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('marketValue')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colMarketValue}{' '}
                  {sortBy === 'marketValue' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  onClick={() => onToggleSort('wage')}
                  className="py-2.5 px-1.5 text-right cursor-pointer hover:text-[#0F172A] dark:hover:text-white"
                >
                  {tr.colWage} {sortBy === 'wage' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="py-2.5 pl-1.5 pr-4 text-right">{tr.colAction}</th>
              </tr>
            </thead>
            <tbody>
              {pagedPlayers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <UserSearch className="w-7 h-7 mx-auto text-slate-300 dark:text-zinc-700 mb-2" />
                    <div className="text-xs font-bold text-[#0F172A] dark:text-zinc-100">
                      {tr.emptyMarketTitle}
                    </div>
                    <p className="text-xs text-[#475569] dark:text-zinc-400 mt-0.5">
                      {tr.emptyMarketSub}
                    </p>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="mt-3 px-3 py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-xs font-bold text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        {tr.resetFilters}
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pagedPlayers.map((p) => {
                  const club = p.clubId ? clubMap.get(p.clubId) : undefined;
                  const hasPending = pendingTransfers.some((pt) => pt.playerId === p.id);
                  const isDirectSign = p.clubId === null || windowOpen;
                  const report = scoutReports[p.id];

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onInspectPlayer(p.id)}
                      className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 pl-4 pr-1">
                        <div className="flex items-center gap-2">
                          <CountryFlag code={p.nationality} size="sm" />
                          <span className="font-bold text-[#0F172A] dark:text-white hover:underline">
                            {p.name}
                          </span>
                        </div>
                        {p.secondaryPositions.length > 0 && (
                          <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5">
                            {tr.secondaryPrefix}: {p.secondaryPositions.join(', ')} • {tr.adpShort}{' '}
                            {p.adaptability}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5">
                        {club ? (
                          <div className="flex items-center gap-1.5">
                            <ClubBadge club={club} size="xs" />
                            <span className="truncate max-w-[135px] text-[#0F172A] dark:text-zinc-200">
                              {club.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold uppercase">
                            {tr.freeAgent}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5">
                        <span
                          className={`text-[10px] font-mono font-black px-1.5 py-0.5 ${posZoneBadge(
                            p.position
                          )}`}
                        >
                          {p.position}
                        </span>
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                        {p.age}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                        <strong className="text-sm text-[#0F172A] dark:text-white">
                          {p.overall}
                        </strong>
                        <span className="text-[#475569] dark:text-zinc-400"> / </span>
                        {report ? (
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {report.estimatedPotMin}–{report.estimatedPotMax}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#475569] dark:text-zinc-400">?</span>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                        {p.clubId === null ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            {tr.freeFee}
                          </span>
                        ) : (
                          <span className="text-[#0F172A] dark:text-zinc-100 font-semibold">
                            {formatMoney(p.marketValue, currency)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                        {formatMoney(p.wage, currency)}
                      </td>
                      <td className="py-2.5 pl-1.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNegotiateBuy(p.id);
                          }}
                          disabled={hasPending}
                          className={`px-3 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            hasPending
                              ? 'border-[#CBD5E1] text-[#475569] bg-slate-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400'
                              : isDirectSign
                              ? 'border-emerald-600 text-emerald-700 hover:bg-[#059669] hover:text-white dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white'
                              : 'border-[#CBD5E1] text-[#0F172A] hover:bg-[#0F172A] hover:text-white dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-white dark:hover:text-[#0F172A]'
                          }`}
                        >
                          {hasPending
                            ? tr.actionPreContractDone
                            : p.clubId === null
                            ? tr.actionSign
                            : windowOpen
                            ? tr.actionNegotiate
                            : tr.actionPreContract}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="text-[#475569] dark:text-zinc-400 tabular-nums">
            {tr.showingRange
              .replace('{start}', String(totalFilteredCount === 0 ? 0 : (safePage - 1) * pageSize + 1))
              .replace('{end}', String(Math.min(safePage * pageSize, totalFilteredCount)))
              .replace('{total}', String(totalFilteredCount))
              .replace('{unit}', tr.unitPlayers)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{tr.prev}</span>
            </button>
            <span className="px-2 font-bold text-[#0F172A] dark:text-white tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{tr.next}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

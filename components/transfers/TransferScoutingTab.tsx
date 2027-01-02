'use client';

import { Binoculars, Info, Lock, Star, UserPlus } from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import { WorldNationalityPicker } from '@/components/DbEditorPickers';
import {
  getScoutRemainingSeasons,
  type Scout,
  type ScoutAssignment,
  type ScoutMissionRecord,
  type ScoutReport,
} from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { Club, CurrencyCode, LanguageCode, Player } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface TransferScoutingTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  season: string;
  userClubBudgetEur: number;
  windowOpen: boolean;
  hiredScouts: Scout[];
  availableScouts: Scout[];
  scoutAssignments: ScoutAssignment[];
  scoutReports: Record<string, ScoutReport>;
  scoutHistory: ScoutMissionRecord[];
  players: Player[];
  clubMap: Map<string, Club>;
  allNationalities: { code: string; name: string; count: number }[];
  scoutZone: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK';
  scoutMinAge: number;
  scoutMaxAge: number;
  scoutMinOvr: number;
  scoutMaxOvr: number;
  scoutNationality: string;
  scoutMaxMvEur: number;
  scoutFeedback: string | null;
  onScoutZoneChange: (z: 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK') => void;
  onScoutMinAgeChange: (v: number) => void;
  onScoutMaxAgeChange: (v: number) => void;
  onScoutMinOvrChange: (v: number) => void;
  onScoutMaxOvrChange: (v: number) => void;
  onScoutNationalityChange: (v: string) => void;
  onScoutMaxMvEurChange: (v: number) => void;
  onDispatchScout: (scoutId: string) => void;
  onFireScout: (scoutId: string) => void;
  onHireScout: (scout: Scout) => void;
  onInspectPlayer: (playerId: string) => void;
  onNegotiateBuy: (playerId: string) => void;
}

export function TransferScoutingTab({
  language,
  currency,
  season,
  userClubBudgetEur,
  windowOpen,
  hiredScouts,
  availableScouts,
  scoutAssignments,
  scoutReports,
  scoutHistory,
  players,
  clubMap,
  allNationalities,
  scoutZone,
  scoutMinAge,
  scoutMaxAge,
  scoutMinOvr,
  scoutMaxOvr,
  scoutNationality,
  scoutMaxMvEur,
  scoutFeedback,
  onScoutZoneChange,
  onScoutMinAgeChange,
  onScoutMaxAgeChange,
  onScoutMinOvrChange,
  onScoutMaxOvrChange,
  onScoutNationalityChange,
  onScoutMaxMvEurChange,
  onDispatchScout,
  onFireScout,
  onHireScout,
  onInspectPlayer,
  onNegotiateBuy,
}: TransferScoutingTabProps) {
  const t = getT(language);
  const tr = t.transfers;

  const emptySlotCount = Math.max(0, 3 - hiredScouts.length);
  const totalScoutWages = hiredScouts.reduce((s, sc) => s + sc.weeklyWageEur, 0);

  return (
    <div className="space-y-4">
      {scoutFeedback && (
        <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-950 dark:text-emerald-200">
          {scoutFeedback}
        </div>
      )}

      {/* Hired Scouts & Mission Dispatch */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
            {tr.scoutTeamTitle} ({hiredScouts.length}/3)
          </h2>
          <div className="text-xs font-mono text-[#475569] dark:text-zinc-400">
            {tr.scoutTotalWage}:{' '}
            <strong className="text-[#0F172A] dark:text-white tabular-nums">
              {formatMoney(totalScoutWages, currency)}/{tr.wkShort}
            </strong>
          </div>
        </div>

        {/* Search Criteria Bar (with explicit helper linking to Send Scout below) */}
        {hiredScouts.length > 0 && (
          <div className="p-3.5 bg-[#F8FAFC] dark:bg-[#0F1319] border border-[#E2E8F0] dark:border-zinc-800 space-y-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
                {tr.criteriaTitle}
              </div>
              <p className="text-xs text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{tr.criteriaHelper}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.zoneLabel}
                </span>
                <select
                  value={scoutZone}
                  onChange={(e) =>
                    onScoutZoneChange(e.target.value as 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATK')
                  }
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                >
                  <option value="ALL">{tr.allLabel}</option>
                  <option value="GK">GK</option>
                  <option value="DEF">DEF</option>
                  <option value="MID">MID</option>
                  <option value="ATK">ATK</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.minAgeShort}
                </span>
                <input
                  type="number"
                  min={15}
                  max={40}
                  value={scoutMinAge}
                  onChange={(e) => onScoutMinAgeChange(Number(e.target.value))}
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxAgeShort}
                </span>
                <select
                  value={scoutMaxAge}
                  onChange={(e) => onScoutMaxAgeChange(Number(e.target.value))}
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                >
                  <option value={19}>≤ 19 {tr.yrShort}</option>
                  <option value={21}>≤ 21 {tr.yrShort}</option>
                  <option value={23}>≤ 23 {tr.yrShort}</option>
                  <option value={26}>≤ 26 {tr.yrShort}</option>
                  <option value={35}>{tr.anyLabel}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.minOvrShort}
                </span>
                <input
                  type="number"
                  min={45}
                  max={95}
                  value={scoutMinOvr}
                  onChange={(e) => onScoutMinOvrChange(Number(e.target.value))}
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxOvrShort}
                </span>
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={scoutMaxOvr}
                  onChange={(e) => onScoutMaxOvrChange(Number(e.target.value))}
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>

              <div className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.nationLabel}
                </span>
                <WorldNationalityPicker
                  value={scoutNationality}
                  onChange={onScoutNationalityChange}
                  allowAll
                  allLabel={tr.allLabel}
                  options={allNationalities}
                  title={tr.countryPickerTitle}
                />
              </div>

              <label className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxPriceLabel}
                </span>
                <select
                  value={scoutMaxMvEur}
                  onChange={(e) => onScoutMaxMvEurChange(Number(e.target.value))}
                  className="w-full p-1.5 bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                >
                  <option value={0}>{tr.anyLabel}</option>
                  <option value={500_000}>≤ {formatMoney(500_000, currency)}</option>
                  <option value={1_500_000}>≤ {formatMoney(1_500_000, currency)}</option>
                  <option value={5_000_000}>≤ {formatMoney(5_000_000, currency)}</option>
                  <option value={15_000_000}>≤ {formatMoney(15_000_000, currency)}</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Balanced 3-Column Grid: Hired Scouts + Dashed Empty Slots */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {hiredScouts.map((sc) => {
            const activeTask = scoutAssignments.find((a) => a.scoutId === sc.id);
            return (
              <div
                key={sc.id}
                className="border border-[#E2E8F0] dark:border-zinc-800 bg-white dark:bg-[#13161B] p-3.5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-[#0F172A] dark:text-white min-w-0">
                      <CountryFlag code={sc.nationality} size="xs" />
                      <span className="truncate">{sc.name}</span>
                    </div>
                    <span className="text-xs font-mono font-black text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5 shrink-0">
                      {sc.stars}
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    </span>
                  </div>

                  {/* Standardized Accuracy (%) format */}
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                    {tr.accuracyLabel}: <strong className="text-[#0F172A] dark:text-zinc-200">{sc.judgingPotential}%</strong> •{' '}
                    {tr.wageShort} {formatMoney(sc.weeklyWageEur, currency)}/{tr.wkShort}
                  </div>

                  {activeTask ? (
                    <div className="inline-block px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-300 font-semibold">
                      {activeTask.type === 'PLAYER'
                        ? tr.scoutTrackingPlayer
                            .replace('{name}', activeTask.targetPlayerName ?? '')
                            .replace('{md}', String(activeTask.completesMatchday))
                        : tr.scoutSearchingZone
                            .replace('{zone}', activeTask.searchZone ?? 'ALL')
                            .replace('{md}', String(activeTask.completesMatchday))}
                    </div>
                  ) : (
                    <div className="inline-block px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                      {tr.scoutReady}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onDispatchScout(sc.id)}
                    disabled={sc.status !== 'IDLE'}
                    className="flex-1 min-h-[36px] py-1.5 bg-[#059669] hover:bg-[#047857] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                  >
                    {tr.btnSendScout}
                  </button>
                  <button
                    type="button"
                    onClick={() => onFireScout(sc.id)}
                    className="px-3 py-1.5 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {tr.btnFire}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Dashed Empty Scout Slots so the 3-col grid stays balanced */}
          {Array.from({ length: emptySlotCount }).map((_, idx) => {
            const slotNumber = hiredScouts.length + idx + 1;
            return (
              <div
                key={`empty-slot-${slotNumber}`}
                className="border border-dashed border-[#CBD5E1] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-[#0F1319] p-4 flex flex-col items-center justify-center text-center gap-1.5 min-h-[128px]"
              >
                <UserPlus className="w-5 h-5 text-slate-400 dark:text-zinc-600" />
                <div className="text-xs font-mono font-bold text-[#0F172A] dark:text-zinc-200">
                  {tr.emptyScoutSlotTitle.replace('{slot}', String(slotNumber))}
                </div>
                <p className="text-[11px] text-[#475569] dark:text-zinc-400 max-w-[220px]">
                  {tr.emptyScoutSlotSub}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recruit Available Scouts */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
          {tr.recruitScoutsTitle} ({season})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {availableScouts
            .filter((sc) => !hiredScouts.some((h) => h.id === sc.id))
            .map((sc) => (
              <div
                key={sc.id}
                className="border border-[#E2E8F0] dark:border-zinc-800 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-white">
                    <CountryFlag code={sc.nationality} size="xs" />
                    <span className="truncate">{sc.name}</span>
                    <span className="text-[11px] font-mono font-black text-amber-600 dark:text-amber-400 shrink-0">
                      {sc.stars}★
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5 tabular-nums">
                    {tr.accuracyLabel} {sc.judgingPotential}% • {tr.wageShort}{' '}
                    {formatMoney(sc.weeklyWageEur, currency)}/{tr.wkShort}
                  </div>
                  <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                    {tr.hiringFeeLabel}:{' '}
                    <strong className="text-[#0F172A] dark:text-zinc-200">
                      {formatMoney(sc.hiringFeeEur, currency)}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onHireScout(sc)}
                  disabled={hiredScouts.length >= 3 || userClubBudgetEur < sc.hiringFeeEur}
                  className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold shrink-0 cursor-pointer"
                >
                  {tr.btnRecruit}
                </button>
              </div>
            ))}
        </div>
      </section>

      {/* Per-Mission Scout History Archive */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100">
          {tr.scoutHistoryTitle.replace('{count}', String(scoutHistory.length))}
        </h2>

        {scoutHistory.length === 0 && Object.keys(scoutReports).length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <Binoculars className="w-6 h-6 mx-auto text-slate-300 dark:text-zinc-700" />
            <p className="text-xs text-[#475569] dark:text-zinc-400">{tr.noScoutReports}</p>
          </div>
        ) : scoutHistory.length > 0 ? (
          <div className="space-y-3">
            {scoutHistory.map((mission) => {
              const remSeasons = getScoutRemainingSeasons(mission.season, season);
              return (
                <div
                  key={mission.id}
                  className="border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-b border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-[#0F172A] dark:text-white flex flex-wrap items-center gap-1.5">
                        <span>{mission.criteriaLabel}</span>
                        <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 font-normal">
                          • {mission.scoutName} ({mission.scoutStars}★)
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400">
                        {t.common.season} {mission.season} • {t.common.matchday} {mission.matchday}{' '}
                        • {mission.reports.length} {tr.unitPlayers}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold shrink-0 ${
                        remSeasons >= 2
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {tr.validSeasonsBadge
                        .replace('{count}', String(remSeasons))
                        .replace('{season}', mission.expiresAfterSeason)}
                    </span>
                  </div>

                  {mission.reports.length === 0 ? (
                    <div className="p-3.5 text-xs text-[#475569] dark:text-zinc-400">
                      {tr.noPlayersFoundMission}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 px-3.5">
                      {[...mission.reports]
                        .sort((a, b) => b.estimatedPotMid - a.estimatedPotMid)
                        .map((rep) => {
                          const pl = players.find((x) => x.id === rep.playerId);
                          if (!pl) return null;
                          const c = pl.clubId ? clubMap.get(pl.clubId) : undefined;
                          const blockedByWindow = !windowOpen && pl.clubId !== null;
                          return (
                            <div
                              key={`${mission.id}-${rep.playerId}`}
                              onClick={() => onInspectPlayer(pl.id)}
                              className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-7 h-7 bg-[#059669] text-white font-mono font-black flex items-center justify-center shrink-0">
                                  {rep.grade}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-white">
                                    <CountryFlag code={pl.nationality} size="xs" />
                                    <span className="truncate">{pl.name}</span>
                                    <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400 font-semibold">
                                      {pl.position} • {pl.age}
                                      {tr.yrShort} • OVR {pl.overall}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                                    {c ? c.name : tr.freeAgent} • {tr.estPotLabel}{' '}
                                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                                      {rep.estimatedPotMin}–{rep.estimatedPotMax}
                                    </strong>
                                  </div>
                                </div>
                              </div>

                              {blockedByWindow ? (
                                <span
                                  title={tr.windowClosedTooltip}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[11px] font-mono font-semibold shrink-0"
                                >
                                  <Lock className="w-3 h-3" />
                                  <span>{tr.windowClosedBadge}</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onNegotiateBuy(pl.id);
                                  }}
                                  className="px-3 py-1 border border-emerald-600 text-emerald-700 hover:bg-[#059669] hover:text-white dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                                >
                                  {pl.clubId === null ? tr.actionSign : tr.actionNegotiate}
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
            {Object.values(scoutReports)
              .sort((a, b) => b.estimatedPotMid - a.estimatedPotMid)
              .map((rep) => {
                const pl = players.find((x) => x.id === rep.playerId);
                if (!pl) return null;
                const c = pl.clubId ? clubMap.get(pl.clubId) : undefined;
                const blockedByWindow = !windowOpen && pl.clubId !== null;
                return (
                  <div
                    key={rep.playerId}
                    onClick={() => onInspectPlayer(pl.id)}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 bg-[#059669] text-white font-mono font-black flex items-center justify-center shrink-0">
                        {rep.grade}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-white">
                          <CountryFlag code={pl.nationality} size="xs" />
                          <span className="truncate">{pl.name}</span>
                          <span className="font-mono text-[11px] text-[#475569] dark:text-zinc-400">
                            {pl.position} • {pl.age}
                            {tr.yrShort} • OVR {pl.overall}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#475569] dark:text-zinc-400 truncate">
                          {c ? c.name : tr.freeAgent} • {tr.estPotLabel}{' '}
                          <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                            {rep.estimatedPotMin}–{rep.estimatedPotMax}
                          </strong>
                        </div>
                      </div>
                    </div>
                    {blockedByWindow ? (
                      <span
                        title={tr.windowClosedTooltip}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[11px] font-mono font-semibold shrink-0"
                      >
                        <Lock className="w-3 h-3" />
                        <span>{tr.windowClosedBadge}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNegotiateBuy(pl.id);
                        }}
                        className="px-3 py-1 border border-emerald-600 text-emerald-700 hover:bg-[#059669] hover:text-white dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                      >
                        {pl.clubId === null ? tr.actionSign : tr.actionNegotiate}
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}

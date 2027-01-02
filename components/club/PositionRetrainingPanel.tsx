'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Compass, PlusCircle, X } from 'lucide-react';
import {
  getClubCampusEffects,
  getEligibleRetrainPositions,
  getRetrainDurationWeeks,
} from '@/lib/engine/managementEngine';
import type {
  Club,
  LanguageCode,
  Player,
  Position,
  PositionTrainingProgram,
} from '@/lib/types/game';

interface PositionRetrainingPanelProps {
  language: LanguageCode;
  userClub: Club;
  squad: Player[];
  programs: PositionTrainingProgram[];
  onStartRetrain: (playerId: string, targetPos: Position) => void;
  onCancelRetrain: (programId: string) => void;
}

export function PositionRetrainingPanel({
  language,
  userClub,
  squad,
  programs,
  onStartRetrain,
  onCancelRetrain,
}: PositionRetrainingPanelProps) {
  const isEn = language === 'en';
  const campusFx = getClubCampusEffects(userClub);
  const activePlayerIds = useMemo(() => new Set(programs.map((p) => p.playerId)), [programs]);

  const trainablePlayers = useMemo(
    () =>
      squad
        .filter((p) => !activePlayerIds.has(p.id) && getEligibleRetrainPositions(p).length > 0)
        .sort((a, b) => b.overall - a.overall),
    [squad, activePlayerIds]
  );

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const activeSelectedId =
    selectedPlayerId && trainablePlayers.some((p) => p.id === selectedPlayerId)
      ? selectedPlayerId
      : trainablePlayers[0]?.id ?? '';

  const selectedPlayer = trainablePlayers.find((p) => p.id === activeSelectedId);
  const eligiblePositions = selectedPlayer ? getEligibleRetrainPositions(selectedPlayer) : [];
  const [selectedPos, setSelectedPos] = useState<Position | ''>('');
  const activeTargetPos: Position | '' =
    selectedPos && eligiblePositions.includes(selectedPos)
      ? selectedPos
      : eligiblePositions[0] ?? '';

  const estWeeks =
    selectedPlayer && activeTargetPos
      ? getRetrainDurationWeeks(selectedPlayer, activeTargetPos, userClub)
      : 0;
  const slotsFull = programs.length >= campusFx.retrainMaxSlots;

  return (
    <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isEn
                ? 'Position Retraining Program (Tactical Hub)'
                : 'Program Latihan Posisi Alternatif (Pusat Analitik)'}
            </span>
          </h2>
          <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
            {isEn
              ? 'Train players into new stat-compatible secondary positions. Upgrade Tactical & Video Hub for more slots & faster completion.'
              : 'Latih pemain menguasai posisi sekunder baru sesuai stat mereka. Upgrade Pusat Analitik & Taktik untuk slot ekstra & durasi lebih cepat.'}
          </p>
        </div>
        <span className="text-xs font-mono font-bold px-2.5 py-1 bg-slate-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 tabular-nums">
          {programs.length}/{campusFx.retrainMaxSlots} {isEn ? 'slots active' : 'slot aktif'}
        </span>
      </div>

      {/* Active Retraining Programs */}
      {programs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {programs.map((pr) => {
            const pct = Math.max(
              8,
              Math.round(((pr.totalWeeks - pr.remainingWeeks) / Math.max(1, pr.totalWeeks)) * 100)
            );
            return (
              <div
                key={pr.id}
                className="border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {pr.playerName}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      → {pr.targetPosition}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCancelRetrain(pr.id)}
                    title={isEn ? 'Cancel program' : 'Batalkan program'}
                    className="p-1 text-[#64748B] hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="h-1.5 w-full bg-emerald-100 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-[#059669]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
                  <span>
                    {pr.remainingWeeks}/{pr.totalWeeks} {isEn ? 'wks' : 'pekan'}
                  </span>
                  <span className="flex items-center gap-1">
                    <CalendarClock className="w-3 h-3" />
                    {pr.estimatedCompletionLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Start New Position Training Form */}
      {trainablePlayers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end pt-1 border-t border-slate-100 dark:border-zinc-800">
          <div className="md:col-span-5 space-y-1">
            <label className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400 block">
              {isEn ? 'Select Player' : 'Pilih Pemain'}
            </label>
            <select
              value={activeSelectedId}
              onChange={(e) => {
                setSelectedPlayerId(e.target.value);
                setSelectedPos('');
              }}
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-[#0B0E12] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
            >
              {trainablePlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.position}, OVR {p.overall}, ADP {p.adaptability})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[10px] font-mono uppercase text-[#64748B] dark:text-zinc-400 block">
              {isEn ? 'Target Position (Stat-Matched)' : 'Posisi Target (Sesuai Stat)'}
            </label>
            <select
              value={activeTargetPos}
              onChange={(e) => setSelectedPos(e.target.value as Position)}
              className="w-full h-9 px-2.5 text-xs font-mono font-bold bg-white dark:bg-[#0B0E12] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100"
            >
              {eligiblePositions.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <button
              type="button"
              disabled={slotsFull || !selectedPlayer || !activeTargetPos}
              onClick={() => {
                if (selectedPlayer && activeTargetPos) {
                  onStartRetrain(selectedPlayer.id, activeTargetPos);
                }
              }}
              className="w-full h-9 px-3 bg-[#059669] hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-zinc-800 disabled:text-slate-400 text-white text-xs font-mono font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {slotsFull
                ? isEn
                  ? 'Slots Full'
                  : 'Slot Penuh'
                : isEn
                ? `Start (${estWeeks} wks)`
                : `Mulai (${estWeeks} pekan)`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

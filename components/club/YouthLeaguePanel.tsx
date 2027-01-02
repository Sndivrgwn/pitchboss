'use client';

import { useMemo, useState } from 'react';
import { ArrowDownCircle, Calendar, ListOrdered, Trophy, Users } from 'lucide-react';
import {
  buildU21AutoLineup,
  computeYouthLeagueStandings,
  type YouthProspect,
} from '@/lib/engine/managementEngine';
import type {
  Club,
  ClubStaffMember,
  LanguageCode,
  Player,
  YouthLeagueState,
} from '@/lib/types/game';

interface YouthLeaguePanelProps {
  language: LanguageCode;
  userClub: Club;
  clubs: Club[];
  squad: Player[];
  youthProspects: YouthProspect[];
  youthLeague: YouthLeagueState | null;
  u21AssignedPlayerIds: string[];
  headOfYouth?: ClubStaffMember;
  onToggleU21Assign: (playerId: string) => void;
}

function shortSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  const last = parts[parts.length - 1];
  return last.length <= 11 ? last : `${last.slice(0, 10)}.`;
}

export function YouthLeaguePanel({
  language,
  userClub,
  clubs,
  squad,
  youthProspects,
  youthLeague,
  u21AssignedPlayerIds,
  headOfYouth,
  onToggleU21Assign,
}: YouthLeaguePanelProps) {
  const isEn = language === 'en';
  const [rightTab, setRightTab] = useState<'standings' | 'schedule'>('standings');
  const clubById = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const standings = useMemo(
    () => (youthLeague ? computeYouthLeagueStandings(youthLeague) : []),
    [youthLeague]
  );

  const userSchedule = useMemo(
    () =>
      youthLeague
        ? youthLeague.fixtures
            .filter((f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id)
            .sort((a, b) => a.round - b.round)
        : [],
    [youthLeague, userClub.id]
  );
  const nextMatchId = userSchedule.find((f) => !f.played)?.id;

  const u21EligibleSeniors = useMemo(
    () => squad.filter((p) => p.age <= 21).sort((a, b) => b.overall - a.overall),
    [squad]
  );
  const assignedSet = useMemo(() => new Set(u21AssignedPlayerIds), [u21AssignedPlayerIds]);
  const assignedSeniors = useMemo(
    () => u21EligibleSeniors.filter((p) => assignedSet.has(p.id)),
    [u21EligibleSeniors, assignedSet]
  );

  const totalU21Players = youthProspects.length + assignedSeniors.length;
  const trialistsNeeded = Math.max(0, 11 - totalU21Players);

  const autoXI = useMemo(
    () => buildU21AutoLineup(youthProspects, assignedSeniors, headOfYouth),
    [youthProspects, assignedSeniors, headOfYouth]
  );

  return (
    <div className="space-y-4">
      {youthLeague && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-zinc-800 pb-3">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>{youthLeague.leagueName}</span>
              </h2>
              <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
                {isEn
                  ? 'Auto-simulated alongside your domestic league. Formation & Starting XI managed by your U-21 Coach.'
                  : 'Disimulasikan otomatis mengikuti jadwal ligamu. Formasi & Starting XI dikelola otomatis oleh Pelatih U-21.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span
                className={`font-bold px-2.5 py-1 border tabular-nums ${
                  trialistsNeeded > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                {isEn
                  ? `U-21 Squad: ${totalU21Players} players`
                  : `Skuad U-21: ${totalU21Players} pemain`}
                {trialistsNeeded > 0
                  ? isEn
                    ? ` (+${trialistsNeeded} U-18 trialists)`
                    : ` (+${trialistsNeeded} magang U-18)`
                  : ''}
              </span>
              <span className="font-bold px-2.5 py-1 bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-100">
                {headOfYouth
                  ? `${isEn ? 'U-21 Coach' : 'Pelatih U-21'}: ${headOfYouth.name} (${headOfYouth.ovr})`
                  : isEn
                  ? 'Caretaker U-21 Coach (54)'
                  : 'Pelatih Interim U-21 (54)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT: Visual U-21 Starting XI Formation Pitch */}
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="font-bold uppercase text-[#0F172A] dark:text-zinc-100">
                  {isEn ? 'U-21 Starting XI' : 'Starting XI U-21'} ({autoXI.formation})
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                  Avg OVR {autoXI.avgXiOvr.toFixed(1)}
                </span>
              </div>

              <div
                className="relative w-full h-[395px] border border-emerald-900/50 dark:border-zinc-700 overflow-hidden select-none"
                style={{
                  height: 395,
                  background:
                    'linear-gradient(180deg, #065f46 0%, #047857 25%, #059669 50%, #047857 75%, #065f46 100%)',
                }}
              >
                {/* Mowed Stripes */}
                <div
                  className="absolute inset-0 opacity-15 pointer-events-none"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(180deg, #ffffff 0px, #ffffff 30px, transparent 30px, transparent 60px)',
                  }}
                />
                {/* Pitch Lines */}
                <div className="absolute inset-3 border border-white/45 pointer-events-none">
                  {/* Halfway Line */}
                  <div className="absolute inset-x-0 top-1/2 border-t border-white/45" />
                  {/* Center Circle */}
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/45" />
                  {/* Center Spot */}
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/70" />
                  {/* Top Penalty Box */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-11 border-b border-x border-white/45" />
                  {/* Bottom Penalty Box */}
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-32 h-11 border-t border-x border-white/45" />
                </div>

                {/* 11 Player Nodes */}
                {autoXI.slots.map((slot) => {
                  const p = slot.player;
                  const safeTop = Math.max(10, Math.min(89, 5 + slot.y * 0.89));
                  return (
                    <div
                      key={slot.slotKey}
                      style={{ left: `${slot.x}%`, top: `${safeTop}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
                      title={`${p.name} (${p.position}, OVR ${p.overall}, POT ${p.potential})`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-mono font-black shadow-md border-2 tabular-nums ${
                          p.isTrialist
                            ? 'bg-slate-600 text-slate-200 border-slate-300'
                            : p.isSeniorU21
                            ? 'bg-sky-600 text-white border-sky-200'
                            : 'bg-[#0F172A] text-white border-emerald-300'
                        }`}
                      >
                        {p.overall}
                      </div>
                      <div className="mt-0.5 px-1.5 py-0.5 bg-[#0F172A]/85 text-white text-[9px] font-mono font-bold leading-none whitespace-nowrap max-w-[78px] truncate">
                        {p.isTrialist ? 'Trialist' : shortSurname(p.name)}
                      </div>
                      <div className="text-[8px] font-mono font-bold text-emerald-100 leading-tight drop-shadow">
                        {slot.slotPosition}
                        {p.goals > 0 ? ` • ⚽${p.goals}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-[#64748B] dark:text-zinc-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F172A] border border-emerald-400 inline-block" />
                  {isEn ? 'Academy Prospect' : 'Prospek Akademi'}
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-600 border border-sky-200 inline-block" />
                  {isEn ? 'Senior U-21' : 'Tim Utama U-21'}
                </span>
                {trialistsNeeded > 0 && (
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-600 border border-slate-300 inline-block" />
                    {isEn ? 'U-18 Trialist' : 'Magang U-18'}
                  </span>
                )}
              </div>
            </div>

            {/* RIGHT: Switchable Standings & Full Season U-21 Schedule */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRightTab('standings')}
                  className={`px-3 py-1.5 text-xs font-mono font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    rightTab === 'standings'
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                      : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Standings' : 'Klasemen U-21'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('schedule')}
                  className={`px-3 py-1.5 text-xs font-mono font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    rightTab === 'schedule'
                      ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-emerald-600 dark:border-emerald-500'
                      : 'bg-white dark:bg-[#13161B] border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `Schedule & Results (${userSchedule.length})`
                      : `Jadwal & Hasil (${userSchedule.length})`}
                  </span>
                </button>
              </div>

              {rightTab === 'standings' ? (
                <div className="border border-[#E2E8F0] dark:border-zinc-800 overflow-x-auto max-h-[365px] overflow-y-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-slate-50 dark:bg-zinc-900 text-[10px] uppercase text-[#64748B] dark:text-zinc-400 sticky top-0">
                      <tr>
                        <th className="py-2 px-2.5 text-left">#</th>
                        <th className="py-2 px-2.5 text-left">
                          {isEn ? 'Club U-21' : 'Klub U-21'}
                        </th>
                        <th className="py-2 px-2 text-center">P</th>
                        <th className="py-2 px-2 text-center">W</th>
                        <th className="py-2 px-2 text-center">D</th>
                        <th className="py-2 px-2 text-center">L</th>
                        <th className="py-2 px-2 text-center">GD</th>
                        <th className="py-2 px-2.5 text-right">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                      {standings.map((row, idx) => {
                        const c = clubById.get(row.clubId);
                        const isUser = row.clubId === userClub.id;
                        return (
                          <tr
                            key={row.clubId}
                            className={
                              isUser
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-[#0F172A] dark:text-white'
                                : 'text-[#334155] dark:text-zinc-300'
                            }
                          >
                            <td className="py-1.5 px-2.5 tabular-nums">{idx + 1}</td>
                            <td className="py-1.5 px-2.5 truncate max-w-[180px]">
                              {c?.name ?? row.clubId} U-21
                            </td>
                            <td className="py-1.5 px-2 text-center tabular-nums">{row.played}</td>
                            <td className="py-1.5 px-2 text-center tabular-nums">{row.won}</td>
                            <td className="py-1.5 px-2 text-center tabular-nums">{row.drawn}</td>
                            <td className="py-1.5 px-2 text-center tabular-nums">{row.lost}</td>
                            <td className="py-1.5 px-2 text-center tabular-nums">
                              {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-black tabular-nums">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="border border-[#E2E8F0] dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800/80 max-h-[365px] overflow-y-auto">
                  {userSchedule.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#64748B] dark:text-zinc-400">
                      {isEn ? 'No U-21 fixtures scheduled.' : 'Belum ada jadwal Liga U-21.'}
                    </div>
                  ) : (
                    userSchedule.map((m) => {
                      const isH = m.homeClubId === userClub.id;
                      const oppClub = clubById.get(isH ? m.awayClubId : m.homeClubId);
                      const isNext = m.id === nextMatchId;
                      const ug = isH ? m.homeGoals ?? 0 : m.awayGoals ?? 0;
                      const og = isH ? m.awayGoals ?? 0 : m.homeGoals ?? 0;
                      const resBadge = !m.played
                        ? isNext
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-slate-100 text-[#64748B] dark:bg-zinc-800 dark:text-zinc-400'
                        : ug > og
                        ? 'bg-emerald-600 text-white'
                        : ug < og
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-500 text-white';

                      return (
                        <div
                          key={m.id}
                          className={`px-3 py-2.5 text-xs space-y-1 ${
                            isNext ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[10px] text-[#64748B] dark:text-zinc-400 w-16 shrink-0 tabular-nums">
                                R{m.round} • {isEn ? 'MD' : 'P'}
                                {m.seniorMatchdayTrigger}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 shrink-0 ${
                                  isH
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                                }`}
                              >
                                {isH ? 'H' : 'A'}
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-white truncate">
                                vs {oppClub?.name ?? 'Club'} U-21
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {m.played ? (
                                <span className="font-black text-[#0F172A] dark:text-white tabular-nums">
                                  {m.homeGoals}–{m.awayGoals}
                                </span>
                              ) : (
                                <span className="text-[10px] text-[#64748B] dark:text-zinc-400">
                                  {isNext
                                    ? isEn
                                      ? 'NEXT'
                                      : 'BERIKUT'
                                    : isEn
                                    ? 'Upcoming'
                                    : 'Jadwal'}
                                </span>
                              )}
                              <span className={`px-1.5 py-0.5 text-[9px] font-black ${resBadge}`}>
                                {m.played ? (ug > og ? 'W' : ug < og ? 'L' : 'D') : '—'}
                              </span>
                            </div>
                          </div>

                          {m.played && m.userScorers && m.userScorers.length > 0 && (
                            <div className="text-[10px] font-mono text-[#64748B] dark:text-zinc-400 pl-16 truncate">
                              ⚽{' '}
                              {m.userScorers
                                .map((s) => (s.goals > 1 ? `${s.name} (${s.goals})` : s.name))
                                .join(', ')}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Send Senior U-21 Players to U-21 League */}
      {u21EligibleSeniors.length > 0 && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isEn
                  ? 'Make Senior U-21 Players Available for Youth League'
                  : 'Ikutkan Pemain Muda Tim Utama (≤21 Thn) ke Liga U-21'}
              </span>
            </h3>
            <p className="text-[11px] text-[#475569] dark:text-zinc-400 mt-0.5">
              {isEn
                ? 'Toggle players below to immediately include them in the U-21 Starting XI formation above.'
                : 'Klik pemain di bawah untuk langsung memasukkannya ke formasi Starting XI U-21 di atas.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {u21EligibleSeniors.map((p) => {
              const active = assignedSet.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onToggleU21Assign(p.id)}
                  className={`px-2.5 py-1.5 text-xs font-mono border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-slate-50 dark:bg-zinc-900 border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <ArrowDownCircle className="w-3.5 h-3.5" />
                  <span className="font-bold">{p.name}</span>
                  <span className="opacity-80">
                    ({p.position} • {p.overall})
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

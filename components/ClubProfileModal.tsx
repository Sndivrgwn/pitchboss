'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import { PlayerProfileModal } from '@/components/PlayerProfileModal';
import { computeStandings } from '@/lib/competition/competitionEngine';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { FORMATIONS } from '@/lib/constants/formations';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Position } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import { getEffectiveSlotRating, POSITION_ZONE } from '@/lib/utils/positions';

const POSITION_ORDER: Record<Position, number> = {
  GK: 1,
  LB: 2,
  CB: 3,
  RB: 4,
  CDM: 5,
  CM: 6,
  LM: 7,
  RM: 8,
  CAM: 9,
  LW: 10,
  RW: 11,
  CF: 12,
  ST: 13,
};

interface ClubProfileModalProps {
  clubId: string | null;
  onClose: () => void;
}

export function ClubProfileModal({ clubId, onClose }: ClubProfileModalProps) {
  const { currency, leagues, clubs, players, fixtures } = useGameStore();
  const [tab, setTab] = useState<'overview' | 'xi' | 'squad'>('overview');
  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);

  const club = clubs.find((c) => c.id === clubId);
  const league = leagues.find((l) => l.id === club?.leagueId);
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const squad = useMemo(
    () =>
      players
        .filter((p) => p.clubId === clubId)
        .sort(
          (a, b) => POSITION_ORDER[a.position] - POSITION_ORDER[b.position] || b.overall - a.overall
        ),
    [players, clubId]
  );

  const playersById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  const standingInfo = useMemo(() => {
    if (!club || !league) return { rank: 0, row: undefined };
    if (league.format === 'REGIONAL_GROUPS_PLAYOFF' && club.groupId) {
      const grp = league.groups?.find((g) => g.id === club.groupId);
      if (!grp) return { rank: 0, row: undefined };
      const table = computeStandings(
        grp.clubIds,
        fixtures.filter((f) => f.leagueId === league.id && f.groupId === grp.id && f.stage === 'GROUP')
      );
      const idx = table.findIndex((r) => r.clubId === club.id);
      return { rank: idx + 1, row: table[idx] };
    }
    const ids = clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
    const table = computeStandings(
      ids,
      fixtures.filter((f) => f.leagueId === league.id)
    );
    const idx = table.findIndex((r) => r.clubId === club.id);
    return { rank: idx + 1, row: table[idx] };
  }, [club, league, clubs, fixtures]);

  const clubFixtures = useMemo(() => {
    if (!clubId) return { recent: [], upcoming: [] };
    const all = fixtures
      .filter((f) => f.homeClubId === clubId || f.awayClubId === clubId)
      .sort((a, b) => a.matchday - b.matchday);
    return {
      recent: all.filter((f) => f.played).slice(-5).reverse(),
      upcoming: all.filter((f) => !f.played).slice(0, 5),
    };
  }, [fixtures, clubId]);

  const metrics = useMemo(() => {
    if (!club) return { xiOvr: 0, atk: 0, mid: 0, def: 0, gk: 0, totalMV: 0, avgAge: 0 };
    const formDef = FORMATIONS[club.tactics.formation];
    let xiS = 0, xiC = 0, aS = 0, aC = 0, mS = 0, mC = 0, dS = 0, dC = 0, gk = 0;
    for (const slot of formDef.slots) {
      const pid = club.tactics.lineup[slot.slotKey];
      const p = pid ? playersById.get(pid) : undefined;
      if (!p) continue;
      const eff = getEffectiveSlotRating(p, slot.position);
      xiS += eff;
      xiC += 1;
      const z = POSITION_ZONE[slot.position];
      if (z === 'GK') gk = Math.round(eff);
      else if (z === 'DEF') { dS += eff; dC += 1; }
      else if (z === 'MID') { mS += eff; mC += 1; }
      else { aS += eff; aC += 1; }
    }
    const totalMV = squad.reduce((s, p) => s + p.marketValue, 0);
    const avgAge = squad.length
      ? Number((squad.reduce((s, p) => s + p.age, 0) / squad.length).toFixed(1))
      : 0;
    return {
      xiOvr: xiC ? Math.round(xiS / xiC) : 0,
      atk: aC ? Math.round(aS / aC) : 0,
      mid: mC ? Math.round(mS / mC) : 0,
      def: dC ? Math.round(dS / dC) : 0,
      gk,
      totalMV,
      avgAge,
    };
  }, [club, playersById, squad]);

  if (!clubId || !club || !league) return null;

  const formDef = FORMATIONS[club.tactics.formation];
  const starterIds = new Set(Object.values(club.tactics.lineup));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <PlayerProfileModal playerId={inspectPlayerId} onClose={() => setInspectPlayerId(null)} />
      <div
        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Team Color Bar */}
        <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: club.primaryColor }} />

        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <ClubBadge club={club} size="lg" />
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase text-zinc-500 flex items-center gap-1.5">
                <CountryFlag code={getCountryByLeagueId(club.leagueId).fifaCode} size="xs" />
                <span>
                  {league.name}
                  {club.groupId
                    ? ` • ${league.groups?.find((g) => g.id === club.groupId)?.name ?? ''}`
                    : ''}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">{club.name}</h2>
              <div className="text-xs text-zinc-500 truncate">
                {club.city} • {club.stadiumName} (
                {(club.stadiumCapacity ?? 15000).toLocaleString('id-ID')})
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            aria-label="Tutup profil klub"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="px-5 border-b border-zinc-200 dark:border-zinc-800 flex gap-1 shrink-0 bg-zinc-50 dark:bg-[#0F1216]">
          {[
            { id: 'overview', label: 'Ringkasan & Jadwal' },
            { id: 'xi', label: `XI Terakhir (${club.tactics.formation})` },
            { id: 'squad', label: `Skuad Lengkap (${squad.length})` },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as 'overview' | 'xi' | 'squad')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'border-zinc-950 dark:border-emerald-400 text-zinc-950 dark:text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {tab === 'overview' && (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Klasemen</div>
                  <div className="text-xl font-mono font-black mt-0.5">
                    #{standingInfo.rank || '-'}{' '}
                    <span className="text-xs font-normal text-zinc-500">
                      ({standingInfo.row?.points ?? 0} pts)
                    </span>
                  </div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">OVR Starting XI</div>
                  <div className="text-xl font-mono font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {metrics.xiOvr}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    ATK {metrics.atk} · MID {metrics.mid} · DEF {metrics.def}
                  </div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Total Market Value</div>
                  <div className="text-lg font-mono font-black mt-0.5">
                    {formatMoney(metrics.totalMV, currency)}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    Rata-rata usia: {metrics.avgAge} th
                  </div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">5 Laga Terakhir</div>
                  <div className="flex gap-1 mt-1.5">
                    {(standingInfo.row?.form ?? []).length === 0 ? (
                      <span className="text-xs font-mono text-zinc-400">—</span>
                    ) : (
                      standingInfo.row?.form.map((res, i) => (
                        <span
                          key={i}
                          className={`w-5 h-5 text-[10px] font-mono font-black inline-flex items-center justify-center ${
                            res === 'W'
                              ? 'bg-emerald-600 text-white'
                              : res === 'D'
                              ? 'bg-zinc-400 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {res}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Facilities & Budget */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Anggaran Klub</div>
                  <div className="font-mono font-bold mt-0.5">{formatMoney(club.budget, currency)}</div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Stadion</div>
                  <div className="font-mono font-bold mt-0.5">Level {club.facilities.stadium} / 5</div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Training Ground</div>
                  <div className="font-mono font-bold mt-0.5">Level {club.facilities.training} / 5</div>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Youth Academy</div>
                  <div className="font-mono font-bold mt-0.5">Level {club.facilities.academy} / 5</div>
                </div>
              </div>

              {/* Recent Results & Upcoming Fixtures */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase text-zinc-500">
                    Hasil Terakhir
                  </div>
                  {clubFixtures.recent.length === 0 ? (
                    <p className="text-xs text-zinc-400">Belum ada pertandingan.</p>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                      {clubFixtures.recent.map((f) => {
                        const h = clubMap.get(f.homeClubId);
                        const a = clubMap.get(f.awayClubId);
                        return (
                          <div key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-zinc-400 w-9">P{f.matchday}</span>
                            <span className="flex-1 truncate text-right">{h?.shortCode}</span>
                            <span className="font-mono font-black px-2 bg-zinc-100 dark:bg-zinc-800">
                              {f.homeGoals}–{f.awayGoals}
                            </span>
                            <span className="flex-1 truncate">{a?.shortCode}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase text-zinc-500">
                    Jadwal Berikutnya
                  </div>
                  {clubFixtures.upcoming.length === 0 ? (
                    <p className="text-xs text-zinc-400">Tidak ada jadwal tersisa.</p>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                      {clubFixtures.upcoming.map((f) => {
                        const isHome = f.homeClubId === club.id;
                        const opp = clubMap.get(isHome ? f.awayClubId : f.homeClubId);
                        return (
                          <div key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-zinc-400">Pekan {f.matchday}</span>
                            <span className="font-semibold truncate flex-1 text-center">
                              {opp?.name}
                            </span>
                            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800">
                              {isHome ? 'Kandang' : 'Tandang'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'xi' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Mini Pitch */}
              <div className="md:col-span-6 relative w-full aspect-[3/4] bg-[#166534] dark:bg-[#114826] border-2 border-emerald-900/40 overflow-hidden select-none">
                <div className="absolute inset-3 border border-white/25 pointer-events-none" />
                <div className="absolute left-3 right-3 top-1/2 h-px bg-white/25 pointer-events-none" />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/25 pointer-events-none" />
                {formDef.slots.map((slot) => {
                  const pid = club.tactics.lineup[slot.slotKey];
                  const p = pid ? playersById.get(pid) : undefined;
                  return (
                    <div
                      key={slot.slotKey}
                      style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    >
                      <div className="w-9 h-9 rounded-full bg-zinc-950/90 text-white border-2 border-white flex flex-col items-center justify-center">
                        <span className="text-[10px] font-mono font-black leading-none">
                          {p?.overall ?? '-'}
                        </span>
                        <span className="text-[7px] font-mono leading-none mt-0.5">
                          {slot.position}
                        </span>
                      </div>
                      <span className="mt-0.5 px-1.5 py-0.5 bg-zinc-950/85 text-white text-[9px] font-semibold leading-none max-w-[86px] inline-flex items-center gap-1">
                        {p && <CountryFlag code={p.nationality} size="xs" />}
                        <span className="truncate">{p ? p.name.split(' ').slice(-1)[0] : '—'}</span>
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Starting XI & Bench Lists */}
              <div className="md:col-span-6 space-y-4">
                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-zinc-500 mb-2">
                    Starting XI • {club.tactics.formation} ({club.tactics.mentality})
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs">
                    {formDef.slots.map((slot) => {
                      const p = playersById.get(club.tactics.lineup[slot.slotKey] ?? '');
                      if (!p) return null;
                      return (
                        <div key={slot.slotKey} className="px-3 py-1.5 flex items-center justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-emerald-600 w-8">
                              {slot.position}
                            </span>
                            <CountryFlag code={p.nationality} size="xs" />
                            <span className="truncate font-medium">{p.name}</span>
                            <span className="text-[10px] font-mono text-zinc-400">{p.age}th</span>
                          </div>
                          <span className="font-mono font-black">{p.overall}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-zinc-500 mb-2">
                    Pemain Cadangan
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {club.tactics.bench.map((bid) => {
                      const bp = playersById.get(bid);
                      if (!bp) return null;
                      return (
                        <span
                          key={bid}
                          className="text-[11px] px-2 py-1 border border-zinc-200 dark:border-zinc-700 font-mono"
                        >
                          <strong>{bp.position}</strong> {bp.name} ({bp.overall})
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'squad' && (
            <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                    <th className="py-2 pl-3 pr-1 text-left">Pemain</th>
                    <th className="py-2 px-1.5 text-left">Pos</th>
                    <th className="py-2 px-1.5 text-right">Usia</th>
                    <th className="py-2 px-1.5 text-right">OVR</th>
                    <th className="py-2 px-1.5 text-right">Stamina</th>
                    <th className="py-2 px-1.5 text-right">Market Value</th>
                    <th className="py-2 pl-1.5 pr-3 text-right">Stat (G/A/Rtg)</th>
                  </tr>
                </thead>
                <tbody>
                  {squad.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setInspectPlayerId(p.id)}
                      className={`border-b border-zinc-100 dark:border-zinc-800/70 last:border-b-0 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                        starterIds.has(p.id) ? 'bg-emerald-50/40 dark:bg-emerald-950/15' : ''
                      }`}
                    >
                      <td className="py-2 pl-3 pr-1 font-semibold">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag code={p.nationality} size="sm" />
                          <span className="hover:underline">{p.name}</span>
                          {starterIds.has(p.id) && (
                            <span className="text-[9px] font-mono px-1 bg-emerald-600 text-white">
                              XI
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-1.5 font-mono font-bold">
                        {p.position}
                        {p.secondaryPositions.length > 0 && (
                          <span className="text-[10px] font-normal text-zinc-400 ml-1">
                            ({p.secondaryPositions.join(',')})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums">{p.age}</td>
                      <td className="py-2 px-1.5 text-right font-mono font-black tabular-nums">
                        {p.overall}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                        {Math.round(p.stamina)}%
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                        {formatMoney(p.marketValue, currency)}
                      </td>
                      <td className="py-2 pl-1.5 pr-3 text-right font-mono tabular-nums text-zinc-500">
                        {p.seasonStats.goals}G / {p.seasonStats.assists}A /{' '}
                        {p.seasonStats.avgRating > 0 ? p.seasonStats.avgRating.toFixed(1) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

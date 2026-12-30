'use client';

import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Globe2, Play, Trophy } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { isTransferWindowOpen } from '@/lib/engine/managementEngine';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import {
  formatShortDateId,
  getAfcMatchDate,
  getCupMatchDate,
  getMatchdayDate,
  getSeasonMonths,
  toDateKey,
} from '@/lib/utils/calendar';

interface CalendarEventItem {
  dateKey: string;
  date: Date;
  kind: 'LEAGUE' | 'CUP' | 'AFC';
  matchday: number;
  label: string;
  opponentId: string;
  isHome: boolean;
  played: boolean;
  scoreText?: string;
  outcome?: 'W' | 'D' | 'L';
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function CalendarView() {
  const {
    season,
    currentMatchday,
    userClubId,
    clubs,
    fixtures,
    cupMatches,
    afcTournaments,
    setActiveTab,
    openClubProfile,
  } = useGameStore(
    useShallow((s) => ({
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      fixtures: s.fixtures,
      cupMatches: s.cupMatches,
      afcTournaments: s.afcTournaments,
      setActiveTab: s.setActiveTab,
      openClubProfile: s.openClubProfile,
    }))
  );

  const userClub = clubs.find((c) => c.id === userClubId);
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const country = userClub ? getCountryByLeagueId(userClub.leagueId) : null;

  const months = useMemo(() => getSeasonMonths(season), [season]);
  const currentDate = useMemo(
    () => getMatchdayDate(season, currentMatchday),
    [season, currentMatchday]
  );

  const initialMonthIdx = useMemo(() => {
    const idx = months.findIndex(
      (m) => m.year === currentDate.getFullYear() && m.month === currentDate.getMonth()
    );
    return idx >= 0 ? idx : 0;
  }, [months, currentDate]);

  const [monthIdx, setMonthIdx] = useState<number>(initialMonthIdx);
  const setInspectClubId = (cid: string | null) => {
    if (cid) openClubProfile(cid);
  };

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    if (!userClubId) return map;

    const pushEv = (ev: CalendarEventItem) => {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    };

    // League fixtures for user's club
    for (const f of fixtures) {
      if (f.homeClubId !== userClubId && f.awayClubId !== userClubId) continue;
      const isHome = f.homeClubId === userClubId;
      const oppId = isHome ? f.awayClubId : f.homeClubId;
      const d = getMatchdayDate(season, f.matchday);
      let outcome: 'W' | 'D' | 'L' | undefined;
      let scoreText: string | undefined;
      if (f.played) {
        const gf = isHome ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
        const ga = isHome ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
        outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        scoreText = `${f.homeGoals}–${f.awayGoals}`;
      }
      pushEv({
        dateKey: toDateKey(d),
        date: d,
        kind: 'LEAGUE',
        matchday: f.matchday,
        label: `Pekan ${f.matchday}`,
        opponentId: oppId,
        isHome,
        played: f.played,
        scoreText,
        outcome,
      });
    }

    // Domestic Cup matches for user's club
    for (const cm of cupMatches) {
      if (cm.homeClubId !== userClubId && cm.awayClubId !== userClubId) continue;
      const isHome = cm.homeClubId === userClubId;
      const oppId = isHome ? cm.awayClubId : cm.homeClubId;
      const d = getCupMatchDate(season, cm.matchdayTrigger);
      let outcome: 'W' | 'D' | 'L' | undefined;
      let scoreText: string | undefined;
      if (cm.played) {
        outcome = cm.winnerId === userClubId ? 'W' : 'L';
        scoreText = `${cm.homeGoals}–${cm.awayGoals}${
          cm.penalties ? ` (${cm.penalties.home}-${cm.penalties.away}p)` : ''
        }`;
      }
      pushEv({
        dateKey: toDateKey(d),
        date: d,
        kind: 'CUP',
        matchday: cm.matchdayTrigger,
        label: `${country?.domesticCupName ?? 'Piala'} • ${cm.roundName}`,
        opponentId: oppId,
        isHome,
        played: cm.played,
        scoreText,
        outcome,
      });
    }

    // AFC Continental matches (ACLE, ACL2, ACGL) for user's club
    for (const tourn of afcTournaments) {
      for (const am of tourn.matches) {
        if (am.homeClubId !== userClubId && am.awayClubId !== userClubId) continue;
        const isHome = am.homeClubId === userClubId;
        const oppId = isHome ? am.awayClubId : am.homeClubId;
        const d = getAfcMatchDate(season, am.matchdayTrigger);
        let outcome: 'W' | 'D' | 'L' | undefined;
        let scoreText: string | undefined;
        if (am.played) {
          if (am.stage !== 'GROUP' && am.stage !== 'LEAGUE' && am.winnerId) {
            outcome = am.winnerId === userClubId ? 'W' : 'L';
          } else {
            const gf = isHome ? am.homeGoals ?? 0 : am.awayGoals ?? 0;
            const ga = isHome ? am.awayGoals ?? 0 : am.homeGoals ?? 0;
            outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
          }
          scoreText = `${am.homeGoals}–${am.awayGoals}${
            am.penalties ? ` (${am.penalties.home}-${am.penalties.away}p)` : ''
          }`;
        }
        pushEv({
          dateKey: toDateKey(d),
          date: d,
          kind: 'AFC',
          matchday: am.matchdayTrigger,
          label: `${tourn.shortName} • ${am.roundName}`,
          opponentId: oppId,
          isHome,
          played: am.played,
          scoreText,
          outcome,
        });
      }
    }

    return map;
  }, [fixtures, cupMatches, afcTournaments, userClubId, season, country]);

  const activeMonth = months[Math.min(monthIdx, months.length - 1)];
  const firstDayOfMonth = new Date(activeMonth.year, activeMonth.month, 1);
  const startWeekday = firstDayOfMonth.getDay();
  const daysInMonth = new Date(activeMonth.year, activeMonth.month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(activeMonth.year, activeMonth.month, d));
  }

  const currentKey = toDateKey(currentDate);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CalendarIcon className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Kalender Pertandingan • Musim {season}
            </h2>
            <p className="text-xs text-zinc-500">
              Pekan aktif: <strong>Pekan {currentMatchday}</strong> ({formatShortDateId(currentDate)})
              {isTransferWindowOpen(currentMatchday) ? ' • Bursa Transfer Dibuka' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
            disabled={monthIdx <= 0}
            className="p-2 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono font-bold text-xs w-36 text-center uppercase">
            {activeMonth.label}
          </span>
          <button
            onClick={() => setMonthIdx((i) => Math.min(months.length - 1, i + 1))}
            disabled={monthIdx >= months.length - 1}
            className="p-2 border border-zinc-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Monthly Calendar Grid */}
      <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0F1216]">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="py-2 text-center text-[10px] font-mono font-bold uppercase text-zinc-500"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {cells.map((cellDate, idx) => {
              if (!cellDate) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[96px] bg-zinc-50/50 dark:bg-[#0C0E12]"
                  />
                );
              }

              const key = toDateKey(cellDate);
              const dayEvents = eventsByDate.get(key) ?? [];
              const isCurrent = key === currentKey;

              return (
                <div
                  key={key}
                  className={`min-h-[96px] p-2 flex flex-col gap-1.5 ${
                    isCurrent ? 'bg-emerald-50/60 dark:bg-emerald-950/25 ring-1 ring-inset ring-emerald-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        isCurrent ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {cellDate.getDate()}
                    </span>
                    {isCurrent && (
                      <span className="text-[9px] font-mono font-black px-1 bg-emerald-600 text-white">
                        HARI INI
                      </span>
                    )}
                  </div>

                  {dayEvents.map((ev, eIdx) => {
                    const opp = clubMap.get(ev.opponentId);
                    if (!opp) return null;
                    const isCup = ev.kind === 'CUP';
                    const isAfc = ev.kind === 'AFC';
                    return (
                      <div
                        key={`${key}-${eIdx}`}
                        onClick={() => setInspectClubId(opp.id)}
                        className={`p-1.5 text-[10px] border cursor-pointer transition-colors ${
                          isAfc
                            ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700'
                            : isCup
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                            : ev.played
                            ? ev.outcome === 'W'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                              : ev.outcome === 'L'
                              ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800'
                              : 'bg-zinc-100 dark:bg-zinc-800/70 border-zinc-300 dark:border-zinc-700'
                            : 'bg-white dark:bg-[#181C22] border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-emerald-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[9px] text-zinc-500">
                          <span className="truncate font-bold flex items-center gap-0.5">
                            {isAfc && <Globe2 className="w-2.5 h-2.5 text-sky-600 shrink-0" />}
                            {isCup && <Trophy className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                            {ev.label}
                          </span>
                          <span>{ev.isHome ? 'KDG' : 'TDG'}</span>
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <ClubBadge club={opp} size="xs" />
                          <span className="font-bold truncate">{opp.shortCode}</span>
                          {ev.scoreText && (
                            <span className="ml-auto font-mono font-black">{ev.scoreText}</span>
                          )}
                        </div>
                        {isCurrent && !ev.played && !isCup && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveTab('matchday');
                            }}
                            className="mt-1.5 w-full py-0.5 bg-emerald-600 text-white font-bold text-[9px] flex items-center justify-center gap-0.5 cursor-pointer"
                          >
                            <Play className="w-2.5 h-2.5" /> Main
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

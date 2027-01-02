'use client';

import {
  useMemo,
  useState,
} from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/lib/store/useGameStore';
import {
  formatMatchDateLabel,
  formatShortDateId,
  getAfcMatchDate,
  getCupMatchDate,
  getFriendlyMatchDate,
  getMatchdayDate,
  getSeasonMonths,
  getTransferWindowStatusForLeague,
  getUefaMatchDate,
  toDateKey,
} from '@/lib/utils/calendar';

interface CalendarEventItem {
  dateKey: string;
  date: Date;
  kind: 'FRIENDLY' | 'LEAGUE' | 'CUP' | 'AFC' | 'UEFA';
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
    language,
    season,
    currentMatchday,
    userClubId,
    clubs,
    fixtures,
    cupMatches,
    friendlyMatches,
    afcTournaments,
    uefaTournaments,
    setActiveTab,
    openClubProfile,
  } = useGameStore(
    useShallow((s) => ({
      language: s.language,
      season: s.season,
      currentMatchday: s.currentMatchday,
      userClubId: s.userClubId,
      clubs: s.clubs,
      fixtures: s.fixtures,
      cupMatches: s.cupMatches,
      friendlyMatches: s.friendlyMatches,
      afcTournaments: s.afcTournaments,
      uefaTournaments: s.uefaTournaments,
      setActiveTab: s.setActiveTab,
      openClubProfile: s.openClubProfile,
    }))
  );

  const userClub = clubs.find((c) => c.id === userClubId);
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const country = userClub ? getCountryByLeagueId(userClub.leagueId) : null;

  const userLeagueTotalMatchdays = useMemo(() => {
    if (!userClub) return 38;
    const maxMd = fixtures
      .filter((f) => f.leagueId === userClub.leagueId)
      .reduce((m, f) => Math.max(m, f.matchday), 0);
    return maxMd > 0 ? maxMd : 38;
  }, [fixtures, userClub]);

  const months = useMemo(() => getSeasonMonths(season), [season]);

  // If pre-season friendlies are still pending on Matchday 1, focus currentDate on the next unplayed friendly
  const activeFriendly = useMemo(
    () => (currentMatchday === 1 ? friendlyMatches.find((m) => !m.played) : undefined),
    [currentMatchday, friendlyMatches]
  );

  const currentDate = useMemo(() => {
    if (activeFriendly) {
      return getFriendlyMatchDate(season, activeFriendly.matchIndex);
    }
    return getMatchdayDate(season, currentMatchday, userLeagueTotalMatchdays);
  }, [season, currentMatchday, userLeagueTotalMatchdays, activeFriendly]);

  const initialMonthIdx = useMemo(() => {
    const idx = months.findIndex(
      (m) => m.year === currentDate.getFullYear() && m.month === currentDate.getMonth()
    );
    return idx >= 0 ? idx : 0;
  }, [months, currentDate]);

  const [monthSel, setMonthSel] = useState<{ base: number; idx: number }>({
    base: initialMonthIdx,
    idx: initialMonthIdx,
  });
  const monthIdx = monthSel.base === initialMonthIdx ? monthSel.idx : initialMonthIdx;
  const setMonthIdx = (updater: number | ((prev: number) => number)) => {
    setMonthSel((prev) => {
      const cur = prev.base === initialMonthIdx ? prev.idx : initialMonthIdx;
      const next = typeof updater === 'function' ? updater(cur) : updater;
      return { base: initialMonthIdx, idx: next };
    });
  };

  const setInspectClubId = (cid: string | null) => {
    if (cid) openClubProfile(cid);
  };

  const { eventsByDate, allEvents } = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    const listAll: CalendarEventItem[] = [];
    if (!userClubId) return { eventsByDate: map, allEvents: listAll };

    const pushEv = (ev: CalendarEventItem) => {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
      listAll.push(ev);
    };

    // Pre-Season Friendlies
    for (const fm of friendlyMatches) {
      if (fm.homeClubId !== userClubId && fm.awayClubId !== userClubId) continue;
      const isHome = fm.homeClubId === userClubId;
      const oppId = isHome ? fm.awayClubId : fm.homeClubId;
      const d = getFriendlyMatchDate(season, fm.matchIndex);
      let outcome: 'W' | 'D' | 'L' | undefined;
      let scoreText: string | undefined;
      if (fm.played) {
        const gf = isHome ? fm.homeGoals ?? 0 : fm.awayGoals ?? 0;
        const ga = isHome ? fm.awayGoals ?? 0 : fm.homeGoals ?? 0;
        outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        scoreText = `${fm.homeGoals}–${fm.awayGoals}`;
      }
      pushEv({
        dateKey: toDateKey(d),
        date: d,
        kind: 'FRIENDLY',
        matchday: 1,
        label: `Uji Coba • ${fm.roundName}`,
        opponentId: oppId,
        isHome,
        played: fm.played,
        scoreText,
        outcome,
      });
    }

    // League fixtures for user's club
    for (const f of fixtures) {
      if (f.homeClubId !== userClubId && f.awayClubId !== userClubId) continue;
      const isHome = f.homeClubId === userClubId;
      const oppId = isHome ? f.awayClubId : f.homeClubId;
      const d = getMatchdayDate(season, f.matchday, userLeagueTotalMatchdays);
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
      const d = getCupMatchDate(season, cm.matchdayTrigger, userLeagueTotalMatchdays);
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
        label: `${cm.cupName ?? country?.domesticCupName ?? 'Piala'} • ${cm.roundName}`,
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
        const d = getAfcMatchDate(season, am.matchdayTrigger, userLeagueTotalMatchdays);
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

    // UEFA Continental matches (UCL, UEL, UECL) for user's club
    for (const tourn of uefaTournaments) {
      for (const um of tourn.matches) {
        if (um.homeClubId !== userClubId && um.awayClubId !== userClubId) continue;
        const isHome = um.homeClubId === userClubId;
        const oppId = isHome ? um.awayClubId : um.homeClubId;
        const d = getUefaMatchDate(
          season,
          um.matchdayTrigger,
          tourn.id === 'UEFA_SUPER_CUP' ? 'UCL' : tourn.id,
          userLeagueTotalMatchdays,
          um.stage,
          um.leg
        );
        let outcome: 'W' | 'D' | 'L' | undefined;
        let scoreText: string | undefined;
        if (um.played) {
          if (um.stage !== 'LEAGUE_PHASE' && um.winnerId) {
            outcome = um.winnerId === userClubId ? 'W' : 'L';
          } else {
            const gf = isHome ? um.homeGoals ?? 0 : um.awayGoals ?? 0;
            const ga = isHome ? um.awayGoals ?? 0 : um.homeGoals ?? 0;
            outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
          }
          scoreText = `${um.homeGoals}–${um.awayGoals}${
            um.penalties ? ` (${um.penalties.home}-${um.penalties.away}p)` : ''
          }`;
        }
        pushEv({
          dateKey: toDateKey(d),
          date: d,
          kind: 'UEFA',
          matchday: um.matchdayTrigger,
          label: `${tourn.shortName} • ${um.roundName}`,
          opponentId: oppId,
          isHome,
          played: um.played,
          scoreText,
          outcome,
        });
      }
    }

    listAll.sort((a, b) => a.date.getTime() - b.date.getTime());
    return { eventsByDate: map, allEvents: listAll };
  }, [
    friendlyMatches,
    fixtures,
    cupMatches,
    afcTournaments,
    uefaTournaments,
    userClubId,
    season,
    country,
    userLeagueTotalMatchdays,
  ]);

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
  const transferWindow = getTransferWindowStatusForLeague(
    season,
    currentMatchday,
    userLeagueTotalMatchdays,
    userClub?.leagueId
  );

  const monthEventCount = useMemo(
    () =>
      allEvents.filter(
        (ev) =>
          ev.date.getFullYear() === activeMonth.year &&
          ev.date.getMonth() === activeMonth.month
      ).length,
    [allEvents, activeMonth]
  );

  const upcomingEvents = useMemo(
    () => allEvents.filter((ev) => !ev.played).slice(0, 6),
    [allEvents]
  );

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
              {' • '}
              <strong>{monthEventCount}</strong> laga di {activeMonth.label}
              {transferWindow.open ? ' • Bursa Transfer Dibuka' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {monthIdx !== initialMonthIdx && (
            <button
              onClick={() => setMonthIdx(initialMonthIdx)}
              className="px-2.5 py-1.5 text-[11px] font-mono font-bold border border-emerald-500 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
            >
              Hari Ini
            </button>
          )}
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
                    isCurrent
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/25 ring-1 ring-inset ring-emerald-500'
                      : ''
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
                    const isContinental = ev.kind === 'AFC' || ev.kind === 'UEFA';
                    const isFriendly = ev.kind === 'FRIENDLY';
                    return (
                      <div
                        key={`${key}-${eIdx}`}
                        onClick={() => setInspectClubId(opp.id)}
                        className={`p-1.5 text-[10px] border cursor-pointer transition-colors ${
                          isContinental
                            ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700'
                            : isCup
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                            : isFriendly
                            ? 'bg-violet-50 dark:bg-violet-950/35 border-violet-300 dark:border-violet-700'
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
                            {isContinental && <Globe2 className="w-2.5 h-2.5 text-sky-600 shrink-0" />}
                            {isCup && <Trophy className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                            {isFriendly && <Sparkles className="w-2.5 h-2.5 text-violet-500 shrink-0" />}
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
                        {isCurrent && !ev.played && (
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

      {/* Upcoming Matches Strip (always gives immediate visibility even when browsing empty months) */}
      {upcomingEvents.length > 0 && (
        <section className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
              Jadwal Pertandingan Berikutnya
            </h3>
            <span className="text-[10px] font-mono text-zinc-400">
              Total {allEvents.length} laga terjadwal musim ini
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {upcomingEvents.map((ev, idx) => {
              const opp = clubMap.get(ev.opponentId);
              if (!opp) return null;
              return (
                <button
                  key={`${ev.dateKey}-${idx}`}
                  type="button"
                  onClick={() => {
                    const targetMonth = months.findIndex(
                      (m) =>
                        m.year === ev.date.getFullYear() && m.month === ev.date.getMonth()
                    );
                    if (targetMonth >= 0) setMonthIdx(targetMonth);
                  }}
                  className="p-2.5 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      {formatMatchDateLabel(ev.date, language)}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      {ev.label} • {ev.isHome ? 'Kandang' : 'Tandang'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 font-bold">
                      <ClubBadge club={opp} size="xs" />
                      <span className="truncate">{opp.name}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

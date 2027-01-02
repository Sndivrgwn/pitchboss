'use client';

import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LayoutGrid,
  List,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { ClubBadge } from '@/components/ClubBadge';
import { getCountryByLeagueId } from '@/lib/constants/countries';
import { getT } from '@/lib/i18n/translations';
import { useGameStore } from '@/lib/store/useGameStore';
import {
  formatMatchDateLabel,
  formatShortDate,
  getAfcMatchDate,
  getCupMatchDate,
  getFriendlyMatchDate,
  getMatchdayDate,
  getSeasonMonths,
  getTransferWindowStatusForLeague,
  getUefaMatchDate,
  toDateKey,
} from '@/lib/utils/calendar';

type CalendarKind = 'FRIENDLY' | 'LEAGUE' | 'CUP' | 'AFC' | 'UEFA';
type CalendarFilter = 'ALL' | 'LEAGUE' | 'CUP' | 'CONTINENTAL' | 'FRIENDLY';

interface CalendarEventItem {
  dateKey: string;
  date: Date;
  kind: CalendarKind;
  matchday: number;
  label: string;
  opponentId: string;
  isHome: boolean;
  played: boolean;
  scoreText?: string;
  outcome?: 'W' | 'D' | 'L';
}

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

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

  const t = getT(language);
  const cal = t.calendar;
  const weekdays = language === 'en' ? WEEKDAYS_EN : WEEKDAYS_ID;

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

  const months = useMemo(() => getSeasonMonths(season, language), [season, language]);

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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [compFilter, setCompFilter] = useState<CalendarFilter>('ALL');

  const monthIdx = monthSel.base === initialMonthIdx ? monthSel.idx : initialMonthIdx;
  const setMonthIdx = (updater: number | ((prev: number) => number)) => {
    setMonthSel((prev) => {
      const cur = prev.base === initialMonthIdx ? prev.idx : initialMonthIdx;
      const next = typeof updater === 'function' ? updater(cur) : updater;
      return { base: initialMonthIdx, idx: next };
    });
  };

  const allEvents = useMemo(() => {
    const tr = getT(language);
    const listAll: CalendarEventItem[] = [];
    if (!userClubId) return listAll;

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
      listAll.push({
        dateKey: toDateKey(d),
        date: d,
        kind: 'FRIENDLY',
        matchday: 1,
        label: `${tr.matchday.friendlyPrefix} • #${fm.matchIndex}`,
        opponentId: oppId,
        isHome,
        played: fm.played,
        scoreText,
        outcome,
      });
    }

    // League fixtures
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
      listAll.push({
        dateKey: toDateKey(d),
        date: d,
        kind: 'LEAGUE',
        matchday: f.matchday,
        label: `${tr.nav.matchdayShortPrefix}${f.matchday}`,
        opponentId: oppId,
        isHome,
        played: f.played,
        scoreText,
        outcome,
      });
    }

    // Domestic Cup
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
      listAll.push({
        dateKey: toDateKey(d),
        date: d,
        kind: 'CUP',
        matchday: cm.matchdayTrigger,
        label: `${cm.cupName ?? country?.domesticCupName ?? tr.matchday.domesticCupFallback} • ${cm.roundName}`,
        opponentId: oppId,
        isHome,
        played: cm.played,
        scoreText,
        outcome,
      });
    }

    // AFC Continental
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
        listAll.push({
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

    // UEFA Continental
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
        listAll.push({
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
    return listAll;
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
    language,
  ]);

  const filteredEvents = useMemo(() => {
    if (compFilter === 'ALL') return allEvents;
    if (compFilter === 'CONTINENTAL') {
      return allEvents.filter((ev) => ev.kind === 'AFC' || ev.kind === 'UEFA');
    }
    return allEvents.filter((ev) => ev.kind === compFilter);
  }, [allEvents, compFilter]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [filteredEvents]);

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

  const monthEvents = useMemo(
    () =>
      filteredEvents.filter(
        (ev) =>
          ev.date.getFullYear() === activeMonth.year &&
          ev.date.getMonth() === activeMonth.month
      ),
    [filteredEvents, activeMonth]
  );

  const monthRecord = useMemo(() => {
    let w = 0;
    let d = 0;
    let l = 0;
    for (const ev of monthEvents) {
      if (!ev.played) continue;
      if (ev.outcome === 'W') w++;
      else if (ev.outcome === 'D') d++;
      else if (ev.outcome === 'L') l++;
    }
    return { w, d, l, played: w + d + l };
  }, [monthEvents]);

  const totalPlayed = useMemo(
    () => allEvents.reduce((acc, ev) => acc + (ev.played ? 1 : 0), 0),
    [allEvents]
  );

  const upcomingEvents = useMemo(
    () => allEvents.filter((ev) => !ev.played).slice(0, 6),
    [allEvents]
  );

  return (
    <div className="space-y-5">
      {/* Header & Navigation Bar */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#0F172A] dark:bg-[#059669] text-white flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A] dark:text-white">
                {cal.title} • {cal.seasonPrefix} {season}
              </h1>
              <p className="text-xs text-[#475569] dark:text-zinc-400">
                {cal.activeMdPrefix}:{' '}
                <strong className="text-[#0F172A] dark:text-white">
                  {t.common.matchday} {currentMatchday}
                </strong>{' '}
                ({formatShortDate(currentDate, language)}) •{' '}
                <span className="font-mono tabular-nums">
                  {cal.playedProgress
                    .replace('{played}', String(totalPlayed))
                    .replace('{total}', String(allEvents.length))}
                </span>
                {transferWindow.open && (
                  <span className="ml-2 px-1.5 py-0.5 bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300 text-[10px] font-mono font-bold uppercase">
                    {cal.windowOpenBadge}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Grid / Agenda Toggle */}
            <div className="flex border border-[#CBD5E1] dark:border-zinc-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${FOCUS_RING} ${
                  viewMode === 'grid'
                    ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                    : 'bg-white dark:bg-[#13161B] text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{cal.viewGrid}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${FOCUS_RING} ${
                  viewMode === 'list'
                    ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                    : 'bg-white dark:bg-[#13161B] text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>{cal.viewList}</span>
              </button>
            </div>

            {monthIdx !== initialMonthIdx && (
              <button
                type="button"
                onClick={() => setMonthIdx(initialMonthIdx)}
                className={`px-2.5 py-1.5 text-xs font-mono font-bold border border-[#059669] text-[#059669] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                {cal.todayBtn}
              </button>
            )}

            <div className="flex items-center border border-[#CBD5E1] dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
                disabled={monthIdx <= 0}
                aria-label={language === 'en' ? 'Previous month' : 'Bulan sebelumnya'}
                className={`p-2 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer ${FOCUS_RING}`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono font-bold text-xs w-36 text-center uppercase text-[#0F172A] dark:text-white">
                {activeMonth.label}
              </span>
              <button
                type="button"
                onClick={() => setMonthIdx((i) => Math.min(months.length - 1, i + 1))}
                disabled={monthIdx >= months.length - 1}
                aria-label={language === 'en' ? 'Next month' : 'Bulan berikutnya'}
                className={`p-2 text-[#0F172A] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer ${FOCUS_RING}`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Bar + Month Summary */}
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: cal.filterAll },
                { id: 'LEAGUE', label: cal.filterLeague },
                { id: 'CUP', label: cal.filterCup },
                { id: 'CONTINENTAL', label: cal.filterContinental },
                { id: 'FRIENDLY', label: cal.filterFriendly },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCompFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  compFilter === f.id
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:border-[#CBD5E1] dark:hover:border-zinc-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
            <span>
              {cal.matchesInMonth
                .replace('{count}', String(monthEvents.length))
                .replace('{month}', activeMonth.label)}
            </span>
            {monthRecord.played > 0 && (
              <span className="font-bold text-[#0F172A] dark:text-white">
                {cal.monthRecord}:{' '}
                <span className="text-emerald-700 dark:text-emerald-400">{monthRecord.w}W</span>–
                <span>{monthRecord.d}D</span>–
                <span className="text-red-600 dark:text-red-400">{monthRecord.l}L</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Calendar Body: Grid or Agenda List */}
      {viewMode === 'grid' ? (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-7 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319]">
              {weekdays.map((wd) => (
                <div
                  key={wd}
                  className="py-2 text-center text-[10px] font-mono font-bold uppercase text-[#475569] dark:text-zinc-400"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-zinc-800/80">
              {cells.map((cellDate, idx) => {
                if (!cellDate) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[98px] bg-[#F8FAFC]/60 dark:bg-[#0C0E12]"
                    />
                  );
                }

                const key = toDateKey(cellDate);
                const dayEvents = eventsByDate.get(key) ?? [];
                const isCurrent = key === currentKey;

                return (
                  <div
                    key={key}
                    className={`min-h-[98px] p-2 flex flex-col gap-1.5 ${
                      isCurrent
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/25 ring-1 ring-inset ring-[#059669]'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums ${
                          isCurrent
                            ? 'text-[#059669] dark:text-emerald-400'
                            : 'text-[#475569] dark:text-zinc-400'
                        }`}
                      >
                        {cellDate.getDate()}
                      </span>
                      {isCurrent && (
                        <span className="text-[9px] font-mono font-black px-1 bg-[#059669] text-white">
                          {cal.todayBadge}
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
                          onClick={() => openClubProfile(opp.id)}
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
                                : 'bg-slate-100 dark:bg-zinc-800/70 border-slate-300 dark:border-zinc-700'
                              : 'bg-white dark:bg-[#181C22] border-[#E2E8F0] dark:border-zinc-700 hover:border-[#0F172A] dark:hover:border-emerald-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-mono text-[9px] text-[#475569] dark:text-zinc-300">
                            <span className="truncate font-bold flex items-center gap-0.5">
                              {isContinental && (
                                <Globe2 className="w-2.5 h-2.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                              {isCup && (
                                <Trophy className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              )}
                              {isFriendly && (
                                <Sparkles className="w-2.5 h-2.5 text-violet-600 dark:text-violet-400 shrink-0" />
                              )}
                              {ev.label}
                            </span>
                            <span className="font-bold shrink-0">
                              {ev.isHome ? cal.homeShort : cal.awayShort}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 mt-1 text-[#0F172A] dark:text-white">
                            <ClubBadge club={opp} size="xs" />
                            <span className="font-bold truncate">{opp.shortCode}</span>
                            {ev.scoreText && (
                              <span className="ml-auto font-mono font-black tabular-nums">
                                {ev.scoreText}
                              </span>
                            )}
                          </div>
                          {isCurrent && !ev.played && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTab('matchday');
                              }}
                              className={`mt-1.5 w-full py-0.5 bg-[#059669] hover:bg-[#047857] text-white font-bold text-[9px] flex items-center justify-center gap-0.5 cursor-pointer ${FOCUS_RING}`}
                            >
                              <Play className="w-2.5 h-2.5" /> {cal.playBtn}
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

          {/* Color Legend Strip */}
          <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] font-mono text-[#475569] dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-white dark:bg-[#181C22] border border-[#CBD5E1] dark:border-zinc-600 inline-block" />
              {cal.legendLeague}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-100 dark:bg-amber-950 border border-amber-400 inline-block" />
              {cal.legendCup}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-sky-100 dark:bg-sky-950 border border-sky-400 inline-block" />
              {cal.legendContinental}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-violet-100 dark:bg-violet-950 border border-violet-400 inline-block" />
              {cal.legendFriendly}
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-zinc-700">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-500 inline-block" />
              {cal.legendWin}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-400 inline-block" />
              {cal.legendDraw}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-red-500 inline-block" />
              {cal.legendLoss}
            </span>
          </div>
        </section>
      ) : (
        /* Monthly Agenda List View (Mobile-friendly & fast scanning) */
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800">
          {monthEvents.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#475569] dark:text-zinc-400">
              {cal.noEventsMonth}
            </div>
          ) : (
            monthEvents.map((ev, idx) => {
              const opp = clubMap.get(ev.opponentId);
              if (!opp) return null;
              const isCurrent = ev.dateKey === currentKey;
              return (
                <div
                  key={`${ev.dateKey}-${idx}`}
                  onClick={() => openClubProfile(opp.id)}
                  className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-zinc-800/40 cursor-pointer transition-colors ${
                    isCurrent ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-l-4 border-l-[#059669]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-28 shrink-0">
                      <div className="text-xs font-mono font-bold text-[#0F172A] dark:text-white">
                        {formatMatchDateLabel(ev.date, language)}
                      </div>
                      <div className="text-[10px] font-mono text-[#475569] dark:text-zinc-400 truncate">
                        {ev.label}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#F8FAFC] dark:bg-zinc-800 border border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300">
                        {ev.isHome ? cal.homeShort : cal.awayShort}
                      </span>
                      <ClubBadge club={opp} size="xs" />
                      <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                        {opp.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ev.played && ev.scoreText ? (
                      <span
                        className={`px-2 py-0.5 text-xs font-mono font-black tabular-nums ${
                          ev.outcome === 'W'
                            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                            : ev.outcome === 'L'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : 'bg-slate-100 text-[#475569] dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {ev.outcome} {ev.scoreText}
                      </span>
                    ) : isCurrent ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('matchday');
                        }}
                        className={`px-3 py-1 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${FOCUS_RING}`}
                      >
                        <Play className="w-3 h-3" /> {cal.playBtn}
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-[#475569] dark:text-zinc-400">
                        {ev.isHome ? t.common.home : t.common.away}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* Upcoming Matches Strip */}
      {upcomingEvents.length > 0 && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
              {cal.upcomingTitle}
            </h2>
            <span className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 tabular-nums">
              {cal.totalScheduled.replace('{count}', String(allEvents.length))}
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
                  className={`p-3 border border-[#E2E8F0] dark:border-zinc-800 hover:border-[#059669] bg-[#F8FAFC]/60 dark:bg-[#0F1319] text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${FOCUS_RING}`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[#059669] dark:text-emerald-400 font-bold">
                      {formatMatchDateLabel(ev.date, language)}
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 truncate">
                      {ev.label} • {ev.isHome ? t.common.home : t.common.away}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 font-bold text-[#0F172A] dark:text-white">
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

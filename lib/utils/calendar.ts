/**
 * Maps a season label (e.g. "2025/2026") and matchday (1..46+) to realistic
 * calendar dates (August -> May) with automatic midweek rounds for 42-46 matchday
 * leagues (e.g. England Tiers 2-6, Spain Segunda División).
 */

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface MatchdayCalendarSlot {
  matchday: number;
  date: Date;
  dateKey: string;
  isMidweek: boolean;
}

export function getSeasonStartYear(season: string): number {
  const y = parseInt(season.split('/')[0], 10);
  return Number.isNaN(y) ? 2025 : y;
}

/**
 * Returns the 2nd Saturday of August of the season start year (e.g., Aug 9, 2025).
 */
export function getSeasonKickoffSaturday(season: string): Date {
  const startYear = getSeasonStartYear(season);
  const aug1 = new Date(startYear, 7, 1);
  const dayOfWeek = aug1.getDay(); // 0=Sun..6=Sat
  const daysToFirstSat = (6 - dayOfWeek + 7) % 7;
  // 2nd Saturday of August (or 1st Saturday if Aug 1-2 is Sat/Fri for 46-matchday leagues)
  return new Date(startYear, 7, 1 + daysToFirstSat + 7);
}

/**
 * Generates a realistic August -> early May matchday schedule for any league length (14..46+ matchdays).
 * - Leagues with <= 38 matchdays play on Saturdays across the ~39-week August-May window.
 * - Leagues with > 38 matchdays (e.g. 42 or 46 in England Tiers 2-6) automatically insert
 *   evenly distributed Tuesday/Wednesday midweek league rounds so the regular season still
 *   finishes in early May before Promotion/Relegation Playoffs and Cup Finals.
 */
export function getSeasonMatchdayCalendar(
  season: string,
  totalMatchdays = 38
): MatchdayCalendarSlot[] {
  const safeTotal = Math.max(1, totalMatchdays);
  const kickoffSat = getSeasonKickoffSaturday(season);

  // Standard 38-weekend span from early August to early May (~266 days)
  const MAX_WEEKEND_SLOTS = 38;
  const slots: MatchdayCalendarSlot[] = [];

  if (safeTotal <= MAX_WEEKEND_SLOTS) {
    // Spread evenly across weekends (e.g. 34 matchdays across 37 weekends, or 1-to-1 for 38)
    for (let md = 1; md <= safeTotal; md++) {
      const d = new Date(kickoffSat);
      d.setDate(kickoffSat.getDate() + (md - 1) * 7);
      slots.push({
        matchday: md,
        date: d,
        dateKey: toDateKey(d),
        isMidweek: false,
      });
    }
    return slots;
  }

  // > 38 matchdays (e.g., 42 in Segunda or 46 in EFL/National League):
  // Run across 39 weekend slots from 2nd Saturday of August to 1st Saturday of May (~May 2),
  // and place the remaining (safeTotal - 39) matchdays as Tuesday midweek rounds!
  const earlyKickoff = new Date(kickoffSat);

  const weekendCount = Math.min(safeTotal, 39);
  const midweekNeeded = Math.max(0, safeTotal - weekendCount);

  // Choose evenly spaced weekend indices (avoiding week 0 and final weekend) to attach a midweek round
  const midweekAfterWeekendIdx = new Set<number>();
  if (midweekNeeded > 0) {
    const step = (weekendCount - 2) / midweekNeeded;
    for (let i = 0; i < midweekNeeded; i++) {
      const idx = Math.max(1, Math.min(weekendCount - 2, Math.round(1 + i * step)));
      // Prevent collision
      let target = idx;
      while (midweekAfterWeekendIdx.has(target) && target < weekendCount - 2) {
        target++;
      }
      midweekAfterWeekendIdx.add(target);
    }
  }

  let md = 1;
  for (let wk = 0; wk < weekendCount && md <= safeTotal; wk++) {
    const sat = new Date(earlyKickoff);
    sat.setDate(earlyKickoff.getDate() + wk * 7);
    slots.push({
      matchday: md++,
      date: sat,
      dateKey: toDateKey(sat),
      isMidweek: false,
    });

    if (midweekAfterWeekendIdx.has(wk) && md <= safeTotal) {
      const tue = new Date(sat);
      tue.setDate(sat.getDate() + 3); // Tuesday midweek league round
      slots.push({
        matchday: md++,
        date: tue,
        dateKey: toDateKey(tue),
        isMidweek: true,
      });
    }
  }

  return slots;
}

/**
 * Returns the exact calendar slot (date + isMidweek flag) for a league matchday.
 */
export function getLeagueMatchdaySlot(
  season: string,
  matchday: number,
  totalMatchdays = 38
): MatchdayCalendarSlot {
  const safeMd = Math.max(1, matchday);
  if (safeMd <= totalMatchdays) {
    const cal = getSeasonMatchdayCalendar(season, totalMatchdays);
    return cal[safeMd - 1];
  }
  // Post-season playoff matchdays (late May)
  const cal = getSeasonMatchdayCalendar(season, totalMatchdays);
  const last = cal[cal.length - 1];
  const extraDays = (safeMd - totalMatchdays) * 4;
  const d = new Date(last.date);
  d.setDate(last.date.getDate() + extraDays);
  return {
    matchday: safeMd,
    date: d,
    dateKey: toDateKey(d),
    isMidweek: d.getDay() >= 2 && d.getDay() <= 4,
  };
}

/**
 * Returns the Saturday Date for a given league matchday (1-indexed).
 * Backward-compatible signature; optionally accepts totalMatchdays for 42-46 matchday leagues.
 */
export function getMatchdayDate(season: string, matchday: number, totalMatchdays = 38): Date {
  return getLeagueMatchdaySlot(season, matchday, totalMatchdays).date;
}

/**
 * Returns the midweek Wednesday Date for a Domestic Cup round triggered on a matchday.
 */
export function getCupMatchDate(season: string, matchdayTrigger: number, totalMatchdays = 38): Date {
  const base = getMatchdayDate(season, matchdayTrigger, totalMatchdays);
  const wed = new Date(base);
  wed.setDate(base.getDate() - 3);
  return wed;
}

/**
 * Returns the midweek Tuesday Date for an AFC Continental match triggered on a matchday.
 */
export function getAfcMatchDate(season: string, matchdayTrigger: number, totalMatchdays = 38): Date {
  const base = getMatchdayDate(season, matchdayTrigger, totalMatchdays);
  const tue = new Date(base);
  tue.setDate(base.getDate() - 4);
  return tue;
}

/**
 * Returns the realistic midweek Date for a UEFA Continental match:
 * - Qualifying Rounds (Q1–PLAYOFF): fixed July–August schedule before the September League Phase draw.
 *   - Q1: Jul 10 / Jul 17
 *   - Q2: Jul 24 / Jul 31
 *   - Q3: Aug 7 / Aug 14
 *   - PLAYOFF: Aug 21 / Aug 28
 * - League Phase & Knockouts (Sep–May): Tue for UCL, Thu for UEL/UECL.
 */
export function getUefaMatchDate(
  season: string,
  matchdayTrigger: number,
  competition: 'UCL' | 'UEL' | 'UECL',
  totalMatchdays = 38,
  stage?: string,
  leg?: 1 | 2
): Date {
  const startYear = getSeasonStartYear(season);
  const compDayOffset = competition === 'UCL' ? 0 : 2; // Tue for UCL, Thu for UEL/UECL
  if (stage === 'Q1') {
    return new Date(startYear, 6, (leg === 2 ? 15 : 8) + compDayOffset); // Jul 8-10 / Jul 15-17
  }
  if (stage === 'Q2') {
    return new Date(startYear, 6, (leg === 2 ? 29 : 22) + compDayOffset); // Jul 22-24 / Jul 29-31
  }
  if (stage === 'Q3') {
    return new Date(startYear, 7, (leg === 2 ? 12 : 5) + compDayOffset); // Aug 5-7 / Aug 12-14
  }
  if (stage === 'PLAYOFF') {
    return new Date(startYear, 7, (leg === 2 ? 26 : 19) + compDayOffset); // Aug 19-21 / Aug 26-28
  }
  const base = getMatchdayDate(season, matchdayTrigger, totalMatchdays);
  const d = new Date(base);
  d.setDate(base.getDate() - (competition === 'UCL' ? 4 : 2)); // Tue for UCL, Thu for UEL/UECL
  return d;
}

export type TransferWindowStatus = 'SUMMER' | 'WINTER' | 'OPEN_NON_LEAGUE' | 'CLOSED';

/**
 * Checks whether a specific calendar date falls inside the official transfer windows:
 * - First window (Summer): 1 July – 1 September (inclusive)
 * - Second window (Winter): 1 January – 1 February (inclusive)
 */
export function isDateInTransferWindow(date: Date): {
  open: boolean;
  status: TransferWindowStatus;
} {
  const month = date.getMonth(); // 0=Jan, 1=Feb, ..., 6=Jul, 7=Aug, 8=Sep
  const day = date.getDate();

  // Window 1: 1 July – 1 September (inclusive)
  if (month === 6 || month === 7 || (month === 8 && day === 1)) {
    return { open: true, status: 'SUMMER' };
  }
  // Window 2: 1 January – 1 February (inclusive)
  if (month === 0 || (month === 1 && day === 1)) {
    return { open: true, status: 'WINTER' };
  }
  return { open: false, status: 'CLOSED' };
}

/**
 * Determines whether the transfer window is open for a given league & matchday
 * using the calendar dates:
 * - Window 1 (Summer): 1 July – 1 September
 * - Window 2 (Winter): 1 January – 1 February
 */
export function getTransferWindowStatusForLeague(
  season: string,
  matchday: number,
  totalMatchdays = 38,
  _leagueId?: string
): { open: boolean; status: TransferWindowStatus } {
  const slot = getLeagueMatchdaySlot(season, matchday, totalMatchdays);
  return isDateInTransferWindow(slot.date);
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatShortDateId(d: Date): string {
  return `${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

export function formatShortDate(d: Date, language: 'id' | 'en' = 'id'): string {
  if (language === 'en') {
    return `${d.getDate()} ${MONTH_SHORT_EN[d.getMonth()]} ${d.getFullYear()}`;
  }
  return formatShortDateId(d);
}

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const WEEKDAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Formats a match date with weekday for Dashboard & Matchday headers (e.g. "Sab, 9 Agt 2025").
 */
export function formatMatchDateLabel(d: Date, language: 'id' | 'en' = 'id'): string {
  if (language === 'en') {
    return `${WEEKDAY_SHORT_EN[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT_EN[d.getMonth()]} ${d.getFullYear()}`;
  }
  return `${WEEKDAY_SHORT_ID[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

/**
 * Returns the pre-season date for a friendly match (matchIndex 1..3)
 * spaced 14, 10, and 6 days before the August league kickoff Saturday.
 */
export function getFriendlyMatchDate(season: string, matchIndex: number): Date {
  const kickoff = getSeasonKickoffSaturday(season);
  const idx = Math.max(1, Math.min(3, matchIndex));
  const daysBefore = (4 - idx) * 4 + 2; // #1: -14d, #2: -10d, #3: -6d
  const d = new Date(kickoff);
  d.setDate(kickoff.getDate() - daysBefore);
  return d;
}

/**
 * Returns list of { year, month } spanning July(startYear) through May(startYear + 1)
 * to accommodate UEFA Qualifying Rounds (July) through Playoffs & Finals (May).
 */
export function getSeasonMonths(
  season: string,
  language: 'id' | 'en' = 'id'
): { year: number; month: number; label: string }[] {
  const startYear = getSeasonStartYear(season);
  const monthNames = language === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_ID;
  const months: { year: number; month: number; label: string }[] = [];
  for (let offset = 0; offset < 11; offset++) {
    const totalM = 6 + offset; // 6 = July -> May
    const year = startYear + Math.floor(totalM / 12);
    const month = totalM % 12;
    months.push({
      year,
      month,
      label: `${monthNames[month]} ${year}`,
    });
  }
  return months;
}

/**
 * Maps a season label (e.g. "2025/2026") and matchday (1..38) to realistic
 * calendar dates (August -> May) so users can browse fixtures & cups in a monthly calendar.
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

export function getSeasonStartYear(season: string): number {
  const y = parseInt(season.split('/')[0], 10);
  return Number.isNaN(y) ? 2025 : y;
}

/**
 * Returns the Saturday Date for a given league matchday (1-indexed).
 * Matchday 1 starts on the 2nd Saturday of August of the season start year.
 */
export function getMatchdayDate(season: string, matchday: number): Date {
  const startYear = getSeasonStartYear(season);
  // Start around Aug 9 of startYear
  const base = new Date(startYear, 7, 9); // Month 7 = August
  const d = new Date(base);
  d.setDate(base.getDate() + (Math.max(1, matchday) - 1) * 7);
  return d;
}

/**
 * Returns the midweek Wednesday Date for a Domestic Cup round triggered on a matchday.
 */
export function getCupMatchDate(season: string, matchdayTrigger: number): Date {
  const sat = getMatchdayDate(season, matchdayTrigger);
  const wed = new Date(sat);
  wed.setDate(sat.getDate() - 3); // Wednesday before Saturday
  return wed;
}

/**
 * Returns the midweek Tuesday Date for an AFC Continental match triggered on a matchday.
 */
export function getAfcMatchDate(season: string, matchdayTrigger: number): Date {
  const sat = getMatchdayDate(season, matchdayTrigger);
  const tue = new Date(sat);
  tue.setDate(sat.getDate() - 4); // Tuesday before Saturday
  return tue;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDateId(d: Date): string {
  return `${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

/**
 * Returns list of { year, month } spanning August(startYear) through May(startYear + 1).
 */
export function getSeasonMonths(season: string): { year: number; month: number; label: string }[] {
  const startYear = getSeasonStartYear(season);
  const months: { year: number; month: number; label: string }[] = [];
  for (let offset = 0; offset < 10; offset++) {
    const totalM = 7 + offset; // 7 = August
    const year = startYear + Math.floor(totalM / 12);
    const month = totalM % 12;
    months.push({
      year,
      month,
      label: `${MONTH_NAMES_ID[month]} ${year}`,
    });
  }
  return months;
}

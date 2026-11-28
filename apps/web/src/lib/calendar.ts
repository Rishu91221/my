/**
 * Month grid for the project calendar view (blueprint section 9).
 * Pure functions with no imports, so the date maths can be checked without a browser.
 * Weeks start on Monday. Dates are YYYY-MM-DD, read as UTC days.
 */

const DAY_MS = 86_400_000;

export type CalendarItem = {
  kind: 'task' | 'milestone';
  id: number;
  title: string;
  start: string;
  end: string;
  status: string;
  overdue: boolean;
};

export type CalendarCell = {
  iso: string;
  dayOfMonth: number;
  inMonth: boolean;
  isToday: boolean;
  items: CalendarItem[];
};

export function dayNumber(iso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new RangeError(`Not a YYYY-MM-DD date: ${iso}`);
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) {
    throw new RangeError(`Not a real calendar date: ${iso}`);
  }
  return Math.floor(ms / DAY_MS);
}

export function isoFromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** An item covers every day from its start to its end, inclusive. A reversed span covers its start day only. */
function covers(item: CalendarItem, day: number): boolean {
  const startDay = dayNumber(item.start);
  const endDay = Math.max(startDay, dayNumber(item.end));
  return day >= startDay && day <= endDay;
}

/** Milestones first, then tasks by title, so the most important item in a busy cell shows first. */
function compare(a: CalendarItem, b: CalendarItem): number {
  if (a.kind !== b.kind) return a.kind === 'milestone' ? -1 : 1;
  return a.title.localeCompare(b.title) || a.id - b.id;
}

/**
 * Weeks for one calendar month, Monday first. Each week has seven cells.
 * Leading and trailing cells from neighbouring months are included so every row is full.
 * `month` is 0-based, matching Date.
 */
export function monthGrid(year: number, month: number, items: CalendarItem[], today: string): CalendarCell[][] {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 0 || month > 11) {
    throw new RangeError('Year and 0-based month are required');
  }
  const firstOfMonth = Date.UTC(year, month, 1);
  const leading = (new Date(firstOfMonth).getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const weekCount = Math.ceil((leading + daysInMonth) / 7);
  const gridStart = Math.floor(firstOfMonth / DAY_MS) - leading;
  const todayDay = dayNumber(today);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < weekCount; w++) {
    const row: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const day = gridStart + w * 7 + d;
      const iso = isoFromDay(day);
      row.push({
        iso,
        dayOfMonth: Number(iso.slice(8, 10)),
        inMonth: iso.startsWith(monthPrefix),
        isToday: day === todayDay,
        items: items.filter((it) => covers(it, day)).sort(compare),
      });
    }
    weeks.push(row);
  }
  return weeks;
}

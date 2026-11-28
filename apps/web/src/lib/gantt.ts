/**
 * Layout for the project Gantt view (blueprint section 9).
 * Pure functions with no imports, so the maths can be checked without a browser.
 * Dates are YYYY-MM-DD strings, read as UTC days so time zones cannot shift a bar.
 */

const DAY_MS = 86_400_000;

export type GanttTask = {
  id: number;
  title: string;
  status: string;
  start: string | null;
  end: string | null;
  dependsOn: number[];
  overdue: boolean;
};

export type GanttMilestone = {
  id: number;
  title: string;
  dueDate: string | null;
  status: string;
};

export type GanttBar = {
  id: number;
  title: string;
  status: string;
  start: string;
  end: string;
  overdue: boolean;
  leftPct: number;
  widthPct: number;
};

export type GanttMarker = {
  id: number;
  title: string;
  dueDate: string;
  approved: boolean;
  leftPct: number;
};

export type GanttLayout = {
  rangeStart: string | null;
  rangeEnd: string | null;
  days: number;
  bars: GanttBar[];
  unscheduled: GanttTask[];
  milestones: GanttMarker[];
  todayPct: number | null;
};

/** Day number since the Unix epoch for a YYYY-MM-DD string. Throws on anything that is not a real date. */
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

/**
 * Turn timeline rows into percentage positions across the project's full range.
 * The range covers every scheduled task and every dated milestone, both ends inclusive.
 * A task that ends before it starts is drawn as a single day rather than rejected.
 */
export function layoutGantt(tasks: GanttTask[], milestones: GanttMilestone[], today: string): GanttLayout {
  const scheduled = tasks.filter((t): t is GanttTask & { start: string; end: string } => t.start !== null && t.end !== null);
  const unscheduled = tasks.filter((t) => t.start === null || t.end === null);
  const datedMilestones = milestones.filter((m): m is GanttMilestone & { dueDate: string } => m.dueDate !== null);

  const points: number[] = [];
  for (const t of scheduled) {
    points.push(dayNumber(t.start), dayNumber(t.end));
  }
  for (const m of datedMilestones) points.push(dayNumber(m.dueDate));

  if (points.length === 0) {
    return { rangeStart: null, rangeEnd: null, days: 0, bars: [], unscheduled, milestones: [], todayPct: null };
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const days = max - min + 1;
  const pct = (day: number) => ((day - min) / days) * 100;

  const bars: GanttBar[] = scheduled
    .map((t) => {
      const startDay = dayNumber(t.start);
      const endDay = Math.max(startDay, dayNumber(t.end));
      return {
        id: t.id,
        title: t.title,
        status: t.status,
        start: t.start,
        end: isoFromDay(endDay),
        overdue: t.overdue,
        leftPct: pct(startDay),
        widthPct: ((endDay - startDay + 1) / days) * 100,
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);

  const markers: GanttMarker[] = datedMilestones
    .map((m) => ({
      id: m.id,
      title: m.title,
      dueDate: m.dueDate,
      approved: m.status === 'approved',
      leftPct: pct(dayNumber(m.dueDate)),
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id);

  const todayDay = dayNumber(today);
  const todayPct = todayDay >= min && todayDay <= max ? pct(todayDay) : null;

  return {
    rangeStart: isoFromDay(min),
    rangeEnd: isoFromDay(max),
    days,
    bars,
    unscheduled,
    milestones: markers,
    todayPct,
  };
}

/** Timeline for the Gantt-style view (blueprint section 9). Pure rules: spans, overdue tasks, dependency warnings. */

export interface TimelineTask {
  id: number;
  title: string;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  milestoneId: number | null;
  parentTaskId: number | null;
}
export interface TimelineDependency {
  taskId: number;
  dependsOnId: number;
}
export interface TimelineMilestone {
  id: number;
  title: string;
  dueDate: string | null;
  status: string;
}
export interface TimelineRow extends TimelineTask {
  start: string | null;
  end: string | null;
  dependsOn: number[];
  overdue: boolean;
}
export interface Timeline {
  rows: TimelineRow[];
  milestones: TimelineMilestone[];
  warnings: string[];
}

/** Dates are YYYY-MM-DD, so plain string comparison orders them correctly. */
export function spanOf(t: Pick<TimelineTask, 'startDate' | 'dueDate'>): { start: string | null; end: string | null } {
  return { start: t.startDate ?? t.dueDate, end: t.dueDate ?? t.startDate };
}

export function buildTimeline(input: {
  today: string;
  tasks: TimelineTask[];
  dependencies: TimelineDependency[];
  milestones: TimelineMilestone[];
}): Timeline {
  const { today, tasks, dependencies, milestones } = input;
  const byId = new Map<number, TimelineTask>(tasks.map((t): [number, TimelineTask] => [t.id, t]));

  const rows: TimelineRow[] = tasks.map((t) => {
    const { start, end } = spanOf(t);
    return {
      ...t,
      start,
      end,
      dependsOn: dependencies.filter((d) => d.taskId === t.id).map((d) => d.dependsOnId),
      overdue: t.status !== 'done' && end !== null && end < today,
    };
  });

  const warnings: string[] = [];
  for (const t of tasks) {
    const { start } = spanOf(t);
    if (!start) {
      warnings.push(`"${t.title}" has no dates`);
      continue;
    }
    for (const d of dependencies.filter((x) => x.taskId === t.id)) {
      const dep = byId.get(d.dependsOnId);
      if (!dep) continue;
      const depEnd = spanOf(dep).end;
      if (depEnd !== null && start < depEnd) warnings.push(`"${t.title}" starts before "${dep.title}" ends`);
    }
  }

  return { rows, milestones, warnings };
}

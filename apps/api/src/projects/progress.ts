/** Task and project progress rules. Pure, so they can be tested without a database. */

export const TASK_STATUSES = ['todo', 'doing', 'blocked', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

export type TaskLike = { id: number; status: string; dueDate: string | null };

/** A task cannot be completed while any task it depends on is still open. */
export function canComplete(unfinishedDependencies: number): { ok: boolean; reason?: string } {
  if (unfinishedDependencies > 0) {
    return { ok: false, reason: `${unfinishedDependencies} dependency task${unfinishedDependencies === 1 ? ' is' : 's are'} not done yet` };
  }
  return { ok: true };
}

/** Whole-number percentage of done tasks. Zero tasks is 0%, not a division error. */
export function progressPct(tasks: TaskLike[]): number {
  if (tasks.length === 0) return 0;
  const done = tasks.filter((t) => t.status === 'done').length;
  return Math.round((done / tasks.length) * 100);
}

/** Open task whose due date (YYYY-MM-DD) is before today. Compared as strings, which orders dates correctly. */
export function isOverdue(task: TaskLike, today: string): boolean {
  return task.status !== 'done' && task.dueDate !== null && task.dueDate < today;
}

/** Dependencies form a graph. Adding `dependsOn` to `taskId` is refused if it would close a loop. */
export function wouldCreateCycle(edges: { taskId: number; dependsOnId: number }[], taskId: number, dependsOnId: number): boolean {
  if (taskId === dependsOnId) return true;
  // Walk forward from dependsOnId. If we reach taskId, adding the edge closes a loop.
  const next = new Map<number, number[]>();
  for (const e of edges) {
    const list = next.get(e.taskId) ?? [];
    list.push(e.dependsOnId);
    next.set(e.taskId, list);
  }
  const seen = new Set<number>();
  const stack = [dependsOnId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const n of next.get(cur) ?? []) stack.push(n);
  }
  return false;
}

/**
 * Project archiving rules (blueprint section 9). Pure: no I/O, no framework imports.
 * A project can be archived only once it is finished or paused, so live work cannot disappear from the active list.
 */

export const ARCHIVABLE_STATUSES = ['done', 'on_hold'] as const;

export type ArchiveCheck = { ok: true } | { ok: false; error: string };

export function canArchive(project: { status: string; archivedAt: Date | null }): ArchiveCheck {
  if (project.archivedAt) return { ok: false, error: 'This project is already archived' };
  if (!(ARCHIVABLE_STATUSES as readonly string[]).includes(project.status)) {
    return { ok: false, error: 'Only done or on-hold projects can be archived. Set the project status first.' };
  }
  return { ok: true };
}

export function canUnarchive(project: { archivedAt: Date | null }): ArchiveCheck {
  if (!project.archivedAt) return { ok: false, error: 'This project is not archived' };
  return { ok: true };
}

/** Archived projects are read-only. Every write path checks this before it changes a row. */
export function assertProjectWritable(project: { archivedAt: Date | null }): ArchiveCheck {
  if (project.archivedAt) return { ok: false, error: 'This project is archived and read-only. Unarchive it to make changes.' };
  return { ok: true };
}

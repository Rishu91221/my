import { ConflictException, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/db.module';
import { projects } from '../db/schema';
import { assertProjectWritable } from './archive.rules';

/**
 * Server-side read-only lock for archived projects. Every write path that touches a project, its
 * milestones, deliverables or messages calls this first. The row is locked while it is checked, so an
 * archive that runs at the same moment cannot slip a write through.
 */
export async function lockWritableProject(executor: Pick<Db, 'select'>, projectId: number) {
  const [project] = await executor
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
    .for('update');
  if (!project) throw new NotFoundException('Project not found');
  const check = assertProjectWritable(project);
  if (!check.ok) throw new ConflictException(check.error);
  return project;
}

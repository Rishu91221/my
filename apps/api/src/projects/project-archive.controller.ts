import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { AdminGuard } from '../auth/admin.guard';
import { DB, Db } from '../db/db.module';
import { projects } from '../db/schema';
import { requestTenant } from '../common/request-tenant';

/**
 * Lists archived projects for the archive screen (blueprint section 9). Read-only: restoring a project
 * uses POST /v1/admin/projects/:id/unarchive, which requires a second factor.
 */
@Controller('admin/project-archive')
@UseGuards(AdminGuard)
export class ProjectArchiveController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  list(@Req() req: Request & { adminUser?: string }) {
    return this.db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        dueDate: projects.dueDate,
        archivedAt: projects.archivedAt,
      })
      .from(projects)
      .where(and(isNotNull(projects.archivedAt), eq(projects.tenantId, requestTenant(req))))
      .orderBy(desc(projects.archivedAt))
      .limit(200);
  }
}

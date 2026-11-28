import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LifecycleModule } from '../lifecycle/lifecycle.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ProjectsController } from './projects.controller';
import { ProjectArchiveController } from './project-archive.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [AuthModule, LifecycleModule, WorkflowsModule, WebhooksModule],
  controllers: [ProjectsController, ProjectArchiveController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}

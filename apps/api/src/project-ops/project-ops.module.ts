import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkforceModule } from '../workforce/workforce.module';
import { LifecycleModule } from '../lifecycle/lifecycle.module';
import { ProjectOpsController } from './project-ops.controller';
import { ProjectOpsService } from './project-ops.service';

@Module({
  imports: [AuthModule, WorkforceModule, LifecycleModule],
  controllers: [ProjectOpsController],
  providers: [ProjectOpsService],
})
export class ProjectOpsModule {}

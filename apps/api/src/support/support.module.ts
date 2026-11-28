import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { LifecycleModule } from '../lifecycle/lifecycle.module';
import { SupportController } from './support.controller';
import { SupportPublicController } from './support.public.controller';
import { SupportService } from './support.service';

@Module({
  imports: [AuthModule, WorkflowsModule, LifecycleModule],
  controllers: [SupportController, SupportPublicController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}

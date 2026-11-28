import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { LifecycleModule } from '../lifecycle/lifecycle.module';

@Module({
  imports: [AuthModule, LifecycleModule],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [CrmService],
})
export class CrmModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CrmAnalyticsController } from './crm-analytics.controller';
import { CrmAnalyticsService } from './crm-analytics.service';

@Module({
  imports: [AuthModule],
  controllers: [CrmAnalyticsController],
  providers: [CrmAnalyticsService],
  exports: [CrmAnalyticsService],
})
export class CrmAnalyticsModule {}

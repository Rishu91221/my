import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChannelPerformanceController } from './channel-performance.controller';
import { ChannelPerformanceService } from './channel-performance.service';
import { MarketingController } from './marketing.controller';
import { MarketingPublicController } from './marketing-public.controller';
import { MarketingService } from './marketing.service';
import { NurtureModule } from './nurture.module';
import { VisitsPublicController } from './visits.controller';

@Module({
  imports: [AuthModule, NurtureModule],
  controllers: [MarketingController, MarketingPublicController, ChannelPerformanceController, VisitsPublicController],
  providers: [MarketingService, ChannelPerformanceService],
  exports: [MarketingService],
})
export class MarketingModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SupportModule } from '../support/support.module';
import { FeedbackPublicController, SupportAnalyticsController } from './feedback.controller';
import { FeedbackService } from './feedback.service';

@Module({
  imports: [AuthModule, SupportModule],
  controllers: [FeedbackPublicController, SupportAnalyticsController],
  providers: [FeedbackService],
})
export class FeedbackModule {}

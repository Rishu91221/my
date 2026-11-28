import { Module } from '@nestjs/common';
import { CmsModule } from '../cms/cms.module';
import { FollowUpsModule } from '../followups/followups.module';
import { TelemetryModule } from '../telemetry/telemetry.module';
import { OutboxModule } from '../outbox/outbox.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { EnquiryDraftsModule } from '../enquiry-drafts/enquiry-drafts.module';
import { NurtureModule } from '../marketing/nurture.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { ExternalSyncModule } from '../integrations/external-sync/external-sync.module';
import { WorkerService } from './worker.service';

@Module({
  imports: [WorkflowsModule, OutboxModule, CmsModule, FollowUpsModule, TelemetryModule, WebhooksModule, MeetingsModule, EnquiryDraftsModule, NurtureModule, SubscriptionsModule, ExternalSyncModule],
  providers: [WorkerService],
})
export class WorkerModule {}

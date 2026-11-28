import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { NurtureService } from '../marketing/nurture.service';
import { CmsService } from '../cms/cms.service';
import { CmsDocumentsService } from '../cms/cms-documents.service';
import { FollowUpsService } from '../followups/followups.service';
import { TelemetryService } from '../telemetry/telemetry.service';
import { OutboxService } from '../outbox/outbox.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { MeetingsService } from '../meetings/meetings.service';
import { WorkflowsService } from '../workflows/workflows.service';
import { EnquiryDraftsService } from '../enquiry-drafts/enquiry-drafts.service';
import { ExternalSyncService } from '../integrations/external-sync/external-sync.service';

const INTERVAL_MS = 60_000;
const PRUNE_EVERY_MS = 60 * 60_000; // raw web vitals are pruned hourly, not every minute

/**
 * Runs due workflow steps and outbox deliveries. Off unless WORKER_ENABLED=true, so a second
 * instance does not run them by accident. Safe with several instances anyway: rows are locked
 * with skip-locked, so no run or message is taken twice.
 */
@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastPrune = 0;

  constructor(
    private readonly workflows: WorkflowsService,
    private readonly outbox: OutboxService,
    private readonly cms: CmsService,
    private readonly cmsDocs: CmsDocumentsService,
    private readonly followUps: FollowUpsService,
    private readonly telemetry: TelemetryService,
    private readonly webhooks: WebhooksService,
    private readonly meetings: MeetingsService,
    private readonly drafts: EnquiryDraftsService,
    private readonly nurture: NurtureService,
    private readonly subscriptions: SubscriptionsService,
    private readonly externalSync: ExternalSyncService,
  ) {}

  onModuleInit() {
    if (process.env.WORKER_ENABLED !== 'true') return;
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.workflows.processDue();
      await this.nurture.processDue();
      await this.subscriptions.processReminders();
      await this.outbox.deliverDue();
      await this.externalSync.syncDue();
      await this.webhooks.deliverDue();
      await this.drafts.runDue();
      await this.meetings.syncPending();
      await this.cms.publishDue();
      await this.cmsDocs.publishDue();
      await this.followUps.runReminders();
      if (Date.now() - this.lastPrune >= PRUNE_EVERY_MS) {
        this.lastPrune = Date.now();
        await this.telemetry.pruneVitals();
      }
    } catch (e) {
      console.error('worker tick failed:', e instanceof Error ? e.message : e);
    } finally {
      this.running = false;
    }
  }
}

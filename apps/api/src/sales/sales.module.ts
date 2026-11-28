import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CrmModule } from '../crm/crm.module';
import { LifecycleModule } from '../lifecycle/lifecycle.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { SalesDocumentsController } from './sales-documents.controller';
import { SalesDocumentsService } from './sales-documents.service';
import { ProposalTemplatesController } from '../proposals/proposal-templates.controller';
import { ProposalTemplatesService } from '../proposals/proposal-templates.service';

@Module({
  imports: [AuthModule, CrmModule, LifecycleModule, WorkflowsModule],
  controllers: [SalesController, SalesDocumentsController, ProposalTemplatesController],
  providers: [SalesService, SalesDocumentsService, ProposalTemplatesService],
  exports: [SalesService],
})
export class SalesModule {}

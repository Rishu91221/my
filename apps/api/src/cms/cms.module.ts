import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CmsController } from './cms.controller';
import { CmsService } from './cms.service';
import { CmsDocumentsController } from './cms-documents.controller';
import { CmsDocumentsService } from './cms-documents.service';
import { CmsPublicPagesController, CmsPublicSiteController } from './cms-public.controller';

@Module({
  imports: [AuthModule],
  controllers: [CmsController, CmsDocumentsController, CmsPublicPagesController, CmsPublicSiteController],
  providers: [CmsService, CmsDocumentsService],
  exports: [CmsService, CmsDocumentsService],
})
export class CmsModule {}

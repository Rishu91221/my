import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EnquiryDraftsAdminController, EnquiryDraftsPublicController } from './enquiry-drafts.controller';
import { EnquiryDraftsService } from './enquiry-drafts.service';

@Module({
  imports: [AuthModule],
  controllers: [EnquiryDraftsPublicController, EnquiryDraftsAdminController],
  providers: [EnquiryDraftsService],
  exports: [EnquiryDraftsService],
})
export class EnquiryDraftsModule {}

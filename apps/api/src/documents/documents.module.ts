import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DocumentsRetentionService } from './documents-retention.service';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentsRetentionService],
  exports: [DocumentsService, DocumentsRetentionService],
})
export class DocumentsModule {}

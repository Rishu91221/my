import { Controller, Post, UploadedFile, UseGuards, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminGuard } from '../auth/admin.guard';
import { MAX_DOCUMENT_BYTES, MAX_UPLOAD_BYTES, UploadsService } from './uploads.service';

@Controller('admin/uploads')
@UseGuards(AdminGuard)
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@UploadedFile() file?: { buffer: Buffer; size: number; mimetype: string }) {
    if (!file) throw new BadRequestException('No file provided');
    return this.uploads.storeImage(file);
  }

  /** Staff documents: returns the storage metadata that POST /admin/documents expects. */
  @Post('document')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 } }))
  uploadDocument(@UploadedFile() file?: { buffer: Buffer; size: number; mimetype: string }) {
    if (!file) throw new BadRequestException('No file provided');
    return this.uploads.storeDocument(file);
  }
}

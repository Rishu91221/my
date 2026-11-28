import { BadRequestException, Body, Controller, Delete, Get, Ip, Param, Post, Put, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { createHash } from 'crypto';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { idParam, parse } from '../common/validate';
import { MAX_UPLOAD_BYTES, UploadsService } from '../uploads/uploads.service';
import { MediaService } from './media.service';

type AdminReq = Request & { adminUser?: string };
const stepUpSchema = z.object({ totpCode: z.string().min(6).max(10) });

/** Image library. Uploads go through the upload service, which checks the file's real type and size. */
@Controller('admin/media')
@UseGuards(AdminGuard)
export class MediaController {
  constructor(private readonly media: MediaService, private readonly uploads: UploadsService, private readonly auth: AuthService) {}

  @Get()
  list(@Req() req: AdminReq, @Query('folder') folder?: string) {
    const f = folder && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(folder) ? folder : null;
    return this.media.list(requestTenant(req), f);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(
    @UploadedFile() file: { buffer: Buffer; size: number; mimetype: string } | undefined,
    @Body() body: Record<string, unknown>,
    @Req() req: AdminReq,
    @Ip() ip: string,
  ) {
    if (!file) throw new BadRequestException('No file provided');
    const stored = await this.uploads.storeImage(file);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    return this.media.create(
      requestTenant(req),
      req.adminUser as string,
      ip,
      { url: stored.url, mimeType: file.mimetype, sizeBytes: file.size, sha256 },
      { alt: body?.alt, title: body?.title, folder: body?.folder, decorative: body?.decorative },
    );
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.media.update(requestTenant(req), req.adminUser as string, ip, idParam(id), body);
  }

  @Post(':id/delete')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.media.remove(requestTenant(req), actor, ip, idParam(id));
  }
}

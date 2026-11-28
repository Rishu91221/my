import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { UploadsService } from '../uploads/uploads.service';
import { DocumentsService } from './documents.service';
import { DocumentsRetentionService } from './documents-retention.service';
import { previewHeaders } from './preview.rules';
import { validateQuotaBytes } from './storage.rules';

const quotaSchema = z.object({ bytes: z.number(), totpCode: z.string() });

/** Only keys issued by POST /admin/uploads/document are accepted, so a client cannot point a version at another object. */
const uploadSchema = z.object({
  storageKey: z.string().min(3).max(300).regex(/^documents\/\d+-[0-9a-f-]{36}\.[a-z0-9]{2,5}$/),
  mimeType: z.string().max(120),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
const createSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(60),
  visibility: z.string(),
  retentionPolicy: z.string(),
  clientContactId: z.number().int().positive().optional(),
  projectId: z.number().int().positive().optional(),
  upload: uploadSchema,
});
const decisionSchema = z.object({ approve: z.boolean(), totpCode: z.string() });
const holdSchema = z.object({ hold: z.boolean(), totpCode: z.string() });
const stepUpSchema = z.object({ totpCode: z.string() });
const folderSchema = z.object({ folder: z.string().max(400) });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/documents')
@UseGuards(AdminGuard)
export class DocumentsController {
  constructor(
    private readonly docs: DocumentsService,
    private readonly auth: AuthService,
    private readonly storage: UploadsService,
    private readonly retention: DocumentsRetentionService,
  ) {}

  @Get()
  list() {
    return this.docs.list({ kind: 'staff' });
  }

  /** Staff review queue: versions waiting for a second person's decision. */
  @Get('review')
  review() {
    return this.docs.reviewQueue();
  }

  /**
   * Streams a version to staff. Always sent as an attachment with nosniff, so an uploaded
   * HTML or SVG file can never run in the admin's browser.
   */
  @Get('versions/:id/download')
  async download(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string, @Res() res: Response) {
    const target = await this.docs.downloadTarget(idOf(id), req.adminUser as string, ip);
    const file = await this.storage.openObject(target.storageKey);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${target.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (file.contentLength !== undefined) res.setHeader('Content-Length', String(file.contentLength));
    file.body.on('error', () => res.destroy());
    file.body.pipe(res);
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Document details and upload metadata are required');
    return this.docs.create(parsed.data, req.adminUser as string, ip, requestTenant(req));
  }

  @Post(':id/versions')
  addVersion(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = uploadSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Upload metadata is required');
    return this.docs.addVersion(idOf(id), parsed.data, req.adminUser as string, ip);
  }

  @Get(':id/versions')
  versions(@Param('id') id: string) {
    return this.docs.versions(idOf(id));
  }

  @Post('versions/:id/submit')
  submit(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.docs.submit(idOf(id), req.adminUser as string, ip);
  }

  @Post('versions/:id/decision')
  async decide(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('approve and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.docs.decide(idOf(id), parsed.data.approve, actor, ip);
  }

  @Post(':id/legal-hold')
  async hold(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = holdSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('hold and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.docs.setLegalHold(idOf(id), parsed.data.hold, actor, ip);
  }

  /** Folder tree with document counts. Metadata only. */
  @Get('folders')
  folders() {
    return this.docs.folderTree();
  }

  /** Moves a document to a folder. Audited. No 2FA: a move does not change the content. */
  @Post(':id/folder')
  move(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = folderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('A folder path is required');
    return this.docs.moveToFolder(idOf(id), parsed.data.folder, req.adminUser as string, ip);
  }

  /** Admin sets the storage quota. Sensitive, so it needs a fresh 2FA code. */
  @Put('quota')
  async setQuota(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = quotaSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Quota bytes and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    const v = validateQuotaBytes(parsed.data.bytes);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.docs.setQuota(requestTenant(req), v.value, actor, ip);
  }

  /** Bytes and counts by category and folder, excluding purged content. */
  @Get('storage')
  storageUsage(@Req() req: Request & { tenantId?: string }) {
    return this.docs.storageUsage(requestTenant(req));
  }

  /**
   * Inline preview for PDF and raster images only (other types get 415). The bytes are streamed through the
   * API, not a presigned link: every view is audited and no link outlives the session. Never cached publicly.
   */
  @Get('versions/:id/preview')
  async preview(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string, @Res() res: Response) {
    const target = await this.docs.previewTarget(idOf(id), req.adminUser as string, ip);
    const file = await this.storage.openObject(target.storageKey);
    for (const [name, value] of Object.entries(previewHeaders(target.mimeType, target.filename))) res.setHeader(name, value);
    if (file.contentLength !== undefined) res.setHeader('Content-Length', String(file.contentLength));
    file.body.on('error', () => res.destroy());
    file.body.pipe(res);
  }

  /** Re-computes the sha256 of a version's stored object and compares it with the stored checksum. Audited. */
  @Post('versions/:id/verify')
  verify(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.docs.verifyVersion(idOf(id), req.adminUser as string, ip);
  }

  /** Every document with its retention status and end date. Holds are shown. Metadata only. */
  @Get('retention')
  retentionOverview() {
    return this.retention.overview(new Date());
  }

  /** Dry run of the clean-up: lists what would be purged and changes nothing, so no 2FA code. */
  @Get('retention/dry-run')
  retentionDryRun() {
    return this.retention.runRetentionCleanup(new Date(), true);
  }

  /** Real clean-up: deletes stored files of documents past retention. Needs a fresh 2FA code. */
  @Post('retention/run')
  async retentionRun(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = stepUpSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.retention.runRetentionCleanup(new Date(), false, actor, ip);
  }

  @Post(':id/delete')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = stepUpSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.docs.remove(idOf(id), actor, ip);
  }
}

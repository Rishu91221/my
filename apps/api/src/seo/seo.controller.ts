import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Ip, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { SeoService } from './seo.service';
import { INTENTS, MAX_KEYWORD_LENGTH, MAX_KEYWORDS, PRIORITIES } from './keyword-coverage.rules';

const createSchema = z.object({ from: z.string(), to: z.string(), status: z.number().optional(), totpCode: z.string() });
const updateSchema = z.object({
  to: z.string().optional(),
  status: z.number().optional(),
  active: z.boolean().optional(),
  totpCode: z.string(),
});
const removeSchema = z.object({ totpCode: z.string() });
const checkSchema = z.object({ paths: z.array(z.string()).max(200) });
const keywordItem = z.object({
  keyword: z.string().trim().min(2).max(MAX_KEYWORD_LENGTH),
  targetPath: z.string().trim().max(200).optional(),
  intent: z.enum(INTENTS).optional(),
  priority: z.enum(PRIORITIES).optional(),
});
const keywordCheckSchema = z.object({
  keywords: z.array(keywordItem).max(MAX_KEYWORDS).optional(),
  useSaved: z.boolean().optional(),
});
const keywordCreateSchema = z.object({
  keyword: z.string().trim().min(2).max(MAX_KEYWORD_LENGTH),
  targetPath: z.string().trim().max(200).nullish(),
  intent: z.enum(INTENTS).default('informational'),
  priority: z.enum(PRIORITIES).default('medium'),
});
const keywordStatusSchema = z.object({ status: z.enum(['active', 'archived']) });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

/** Redirects change where visitors land, so every write needs a fresh 2FA code. Link checks are read-only and need none. */
@Controller('admin/seo')
@UseGuards(AdminGuard)
export class SeoAdminController {
  constructor(private readonly seo: SeoService, private readonly auth: AuthService) {}

  @Get('redirects')
  listRedirects() {
    return this.seo.listRedirects();
  }

  @Post('redirects')
  async create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('From, to and a 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.seo.create({ from: parsed.data.from, to: parsed.data.to, status: parsed.data.status }, actor, ip);
  }

  @Patch('redirects/:id')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('A 2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.seo.update(idOf(id), { to: parsed.data.to, status: parsed.data.status, active: parsed.data.active }, actor, ip);
  }

  @Post('redirects/:id/remove')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = removeSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('A 2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.seo.remove(idOf(id), actor, ip);
  }

  @Get('links')
  listLinks() {
    return this.seo.listLinkChecks();
  }

  @Post('links/run')
  runLinks(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Send a list of up to 200 paths');
    return this.seo.runLinkChecks(parsed.data.paths, req.adminUser as string, ip);
  }

  /** Saved keywords for this tenant. */
  @Get('keywords')
  listKeywords(@Req() req: Request & { tenantId?: string }) {
    return this.seo.listKeywords(tenantOf(req));
  }

  /** Coverage against the live pages. Takes request keywords, the saved keywords (useSaved: true), or both. Read-only, so no 2FA. */
  @Post('keywords/check')
  @HttpCode(200)
  checkKeywords(@Body() body: unknown, @Req() req: Request & { tenantId?: string }) {
    const parsed = keywordCheckSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(`Send up to ${MAX_KEYWORDS} keywords, each 2 to ${MAX_KEYWORD_LENGTH} characters`);
    const requested = parsed.data.keywords ?? [];
    const useSaved = parsed.data.useSaved === true;
    if (requested.length === 0 && !useSaved) throw new BadRequestException('Send keywords, or set useSaved to true');
    return this.seo.checkKeywords(tenantOf(req), requested, useSaved);
  }

  @Post('keywords')
  createKeyword(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string; tenantId?: string }) {
    const parsed = keywordCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Keyword is invalid. Check the length, intent and priority.');
    return this.seo.createKeyword(tenantOf(req), req.adminUser as string, ip, parsed.data);
  }

  @Patch('keywords/:id/status')
  setKeywordStatus(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string; tenantId?: string }) {
    const parsed = keywordStatusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Status must be active or archived');
    return this.seo.setKeywordStatus(tenantOf(req), req.adminUser as string, ip, idOf(id), parsed.data.status);
  }

  @Delete('keywords/:id')
  deleteKeyword(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { adminUser?: string; tenantId?: string }) {
    return this.seo.deleteKeyword(tenantOf(req), req.adminUser as string, ip, idOf(id));
  }
}

function tenantOf(req: { tenantId?: string }): string {
  return req.tenantId ?? DEFAULT_TENANT_ID;
}

/** Public and unauthenticated. The web middleware caches this list for a minute. */
@Controller('public/redirects')
export class SeoPublicController {
  constructor(private readonly seo: SeoService) {}

  @Get()
  rules() {
    return this.seo.publicRules();
  }
}

import {
  Body,
  Controller,
  Get,
  Ip,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { parse } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { PublicTenantService } from '../common/public-tenant.service';
import { CatalogueKind, isBlueprintSlug, isCatalogueKind } from './catalogue.rules';
import { CatalogueService } from './catalogue.service';

const saveSchema = z.object({
  record: z.unknown(),
  totpCode: z.string().trim().min(6).max(10),
});
const stepUpSchema = z.object({ totpCode: z.string().trim().min(6).max(10) });

function kindOf(value: string): CatalogueKind {
  if (!isCatalogueKind(value)) throw new NotFoundException('Unknown catalogue');
  return value;
}

function slugOf(kind: CatalogueKind, value: string): string {
  if (!isBlueprintSlug(kind, value)) throw new NotFoundException('Unknown entry');
  return value;
}

/** Public catalogue: published entries only. Drafts are never returned here. */
@Controller('catalogue')
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService, private readonly tenants: PublicTenantService) {}

  @Get(':kind')
  async list(@Param('kind') kind: string, @Req() req: Request) {
    const k = kindOf(kind);
    return this.catalogue.listPublic(await this.tenants.resolve(req), k);
  }

  @Get(':kind/:slug')
  async get(@Param('kind') kind: string, @Param('slug') slug: string, @Req() req: Request) {
    const k = kindOf(kind);
    const s = slugOf(k, slug);
    const entry = await this.catalogue.getPublic(await this.tenants.resolve(req), k, s);
    if (!entry) throw new NotFoundException('Not published');
    return entry;
  }
}

/** Admin catalogue: drafts and publishing. Saves and publishes need a second factor. */
@Controller('admin/catalogue')
@UseGuards(AdminGuard)
export class AdminCatalogueController {
  constructor(private readonly catalogue: CatalogueService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }): string {
    return req.adminUser as string;
  }

  @Get(':kind')
  list(@Param('kind') kind: string, @Req() req: Request & { adminUser?: string }) {
    return this.catalogue.adminList(requestTenant(req), kindOf(kind));
  }

  @Get(':kind/:slug')
  async get(@Param('kind') kind: string, @Param('slug') slug: string, @Req() req: Request & { adminUser?: string }) {
    const k = kindOf(kind);
    const s = slugOf(k, slug);
    const entry = await this.catalogue.adminGet(requestTenant(req), k, s);
    if (!entry) throw new NotFoundException('Unknown entry');
    return entry;
  }

  @Put(':kind/:slug')
  async save(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() req: Request & { adminUser?: string },
    @Ip() ip: string,
  ) {
    const k = kindOf(kind);
    const s = slugOf(k, slug);
    const parsed = parse(saveSchema, body);
    await this.auth.requireStepUp(this.actor(req), parsed.totpCode);
    return this.catalogue.adminSave(requestTenant(req), k, s, parsed.record, this.actor(req), ip);
  }

  @Post(':kind/:slug/publish')
  async publish(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() req: Request & { adminUser?: string },
    @Ip() ip: string,
  ) {
    const k = kindOf(kind);
    const s = slugOf(k, slug);
    const parsed = parse(stepUpSchema, body);
    await this.auth.requireStepUp(this.actor(req), parsed.totpCode);
    return this.catalogue.adminPublish(requestTenant(req), k, s, this.actor(req), ip);
  }

  @Post(':kind/:slug/unpublish')
  async unpublish(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() req: Request & { adminUser?: string },
    @Ip() ip: string,
  ) {
    const k = kindOf(kind);
    const s = slugOf(k, slug);
    const parsed = parse(stepUpSchema, body);
    await this.auth.requireStepUp(this.actor(req), parsed.totpCode);
    return this.catalogue.adminUnpublish(requestTenant(req), k, s, this.actor(req), ip);
  }
}

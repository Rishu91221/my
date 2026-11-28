import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PublicTenantService } from '../common/public-tenant.service';
import { normalizeLocale } from '../content/locale.rules';
import { CmsDocumentsService } from './cms-documents.service';

/** Published pages for the visitor's site. Only live versions are returned; drafts and archived pages are 404. */
@Controller('pages')
export class CmsPublicPagesController {
  constructor(private readonly docs: CmsDocumentsService, private readonly tenants: PublicTenantService) {}

  @Get(':slug')
  async page(@Param('slug') slug: string, @Query('locale') locale: string | undefined, @Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    return this.docs.livePage(tenant, slug, normalizeLocale(locale));
  }
}

/** The published site settings: name, navigation, footer and theme. */
@Controller('site')
export class CmsPublicSiteController {
  constructor(private readonly docs: CmsDocumentsService, private readonly tenants: PublicTenantService) {}

  @Get()
  async site(@Query('locale') locale: string | undefined, @Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    return this.docs.liveSite(tenant, normalizeLocale(locale));
  }
}

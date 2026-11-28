import { Controller, Get, NotFoundException, Param, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PublicTenantService } from '../common/public-tenant.service';
import { validateSlug } from '../cms/document.rules';
import { parseIntInRange } from './blog.rules';
import { BlogService } from './blog.service';

/** What visitors can read: live articles, one live article, and the categories. Drafts, scheduled and archived articles are not returned. */
@Controller('blog')
export class BlogPublicController {
  constructor(private readonly blog: BlogService, private readonly tenants: PublicTenantService) {}

  @Get('articles')
  async articles(
    @Query('category') category: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() req: Request,
  ) {
    const tenant = await this.tenants.resolve(req);
    return this.blog.listLive(tenant, {
      category: category ? validateSlug(category) : null,
      page: parseIntInRange(page, 1, 100_000, 1),
      pageSize: parseIntInRange(pageSize, 1, 50, 12),
    });
  }

  @Get('articles/:slug')
  async article(@Param('slug') slug: string, @Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    const clean = validateSlug(slug);
    if (!clean) throw new NotFoundException('Article not found');
    return this.blog.getLive(tenant, clean);
  }

  @Get('categories')
  async categories(@Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    return this.blog.listPublicCategories(tenant);
  }
}

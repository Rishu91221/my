import { Body, Controller, Get, Ip, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { idParam, parse } from '../common/validate';
import { BlogService } from './blog.service';

type AdminReq = Request & { adminUser?: string; tenantId?: unknown };

const stepUpSchema = z.object({ totpCode: z.string().min(6).max(10) });
const publishSchema = z.object({ totpCode: z.string().min(6).max(10), at: z.string().max(40).optional() });
const archiveSchema = z.object({ archived: z.boolean(), totpCode: z.string().min(6).max(10) });

/**
 * Blog administration. Writes record the actor and IP. Publishing, scheduling, unpublishing and archiving need a
 * fresh 2FA code (step-up), checked on the server, the same as the CMS publish actions.
 */
@Controller('admin/blog')
@UseGuards(AdminGuard)
export class BlogAdminController {
  constructor(private readonly blog: BlogService, private readonly auth: AuthService) {}

  private actor(req: AdminReq): string {
    return req.adminUser as string;
  }

  @Get('articles')
  listArticles(@Req() req: AdminReq, @Query('status') status?: string) {
    return this.blog.listArticles(requestTenant(req), status);
  }

  @Post('articles')
  createArticle(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.createArticle(requestTenant(req), this.actor(req), ip, body);
  }

  @Get('articles/:id')
  getArticle(@Param('id') id: string, @Req() req: AdminReq) {
    return this.blog.getArticle(requestTenant(req), idParam(id));
  }

  @Put('articles/:id')
  updateArticle(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.updateArticle(requestTenant(req), this.actor(req), ip, idParam(id), body);
  }

  @Post('articles/:id/publish')
  async publish(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(publishSchema, body);
    const actor = this.actor(req);
    await this.auth.requireStepUp(actor, input.totpCode);
    const at = input.at ? new Date(input.at) : null;
    return this.blog.publish(requestTenant(req), actor, ip, idParam(id), at);
  }

  @Post('articles/:id/unpublish')
  async unpublish(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = this.actor(req);
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.blog.unpublish(requestTenant(req), actor, ip, idParam(id));
  }

  @Post('articles/:id/archive')
  async archive(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(archiveSchema, body);
    const actor = this.actor(req);
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.blog.setArchived(requestTenant(req), actor, ip, idParam(id), input.archived);
  }

  @Get('categories')
  listCategories(@Req() req: AdminReq) {
    return this.blog.listCategories(requestTenant(req));
  }

  @Post('categories')
  createCategory(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.createCategory(requestTenant(req), this.actor(req), ip, body);
  }

  @Put('categories/:id')
  updateCategory(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.updateCategory(requestTenant(req), this.actor(req), ip, idParam(id), body);
  }

  @Get('authors')
  listAuthors(@Req() req: AdminReq) {
    return this.blog.listAuthors(requestTenant(req));
  }

  @Post('authors')
  createAuthor(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.createAuthor(requestTenant(req), this.actor(req), ip, body);
  }

  @Put('authors/:id')
  updateAuthor(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blog.updateAuthor(requestTenant(req), this.actor(req), ip, idParam(id), body);
  }
}

import { BadRequestException, Controller, Get, Ip, Param, Post, Query, Req, UseGuards, Body } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../../auth/admin.guard';
import { AuthService } from '../../auth/auth.service';
import { parse } from '../../common/validate';
import { OAuthService } from './oauth.service';

@Controller('admin/oauth')
@UseGuards(AdminGuard)
export class OAuthController {
  constructor(private readonly oauth: OAuthService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }) {
    return req.adminUser as string;
  }

  @Get(':provider/start')
  start(@Param('provider') provider: string, @Req() req: Request & { adminUser?: string }) {
    return this.oauth.start(provider, this.actor(req));
  }

  @Get('callback')
  async callback(@Query('code') code = '', @Query('state') state = '', @Query('error') error: string | undefined, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    if (error) throw new BadRequestException('The sign-in was cancelled or refused');
    if (code.length < 1 || code.length > 2048 || state.length < 10 || state.length > 200) throw new BadRequestException('Callback parameters are not valid');
    return this.oauth.callback(code, state, this.actor(req), ip);
  }

  @Get('connections')
  connections() {
    return this.oauth.connections();
  }

  @Post(':provider/disconnect')
  async disconnect(@Param('provider') provider: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(z.object({ totpCode: z.string().min(6).max(20) }), body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    await this.oauth.disconnect(provider, this.actor(req), ip);
    return { disconnected: provider };
  }
}

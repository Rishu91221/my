import { Body, Controller, ForbiddenException, Get, HttpCode, Ip, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AdminGuard } from './admin.guard';
import { readCookie, SESSION_COOKIE, SESSION_TTL_SECONDS } from './session';
import { ipAllowed, parseAllowlist } from '../security/ip.rules';

const isProd = () => process.env.NODE_ENV === 'production';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get('check')
  async check(@Query('username') username: string) {
    return { has2FA: await this.auth.has2FA((username ?? '').trim()) };
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: { username?: string; password?: string; totpCode?: string },
    @Ip() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!ipAllowed(req.ip, parseAllowlist(process.env.ADMIN_IP_ALLOWLIST))) {
      throw new ForbiddenException('Admin access is not allowed from this network');
    }
    const token = await this.auth.login(
      String(body?.username ?? '').trim(),
      String(body?.password ?? ''),
      String(body?.totpCode ?? ''),
      ip,
      req.headers['user-agent'] ?? null,
    );
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: isProd(),
      sameSite: 'strict',
      maxAge: SESSION_TTL_SECONDS * 1000,
      path: '/',
    });
    return { success: true };
  }

  /** POST, not GET: a cross-site link cannot log an admin out. */
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req.headers.cookie, SESSION_COOKIE), ip);
    res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, secure: isProd(), sameSite: 'strict' });
    return { success: true };
  }

  @Get('me')
  @UseGuards(AdminGuard)
  me(@Req() req: Request & { adminUser?: string }) {
    return { username: req.adminUser };
  }

  @Post('setup')
  @HttpCode(200)
  setup(@Body() body: { username?: string; setupKey?: string }, @Ip() ip: string) {
    return this.auth.setup2FA(String(body?.username ?? '').trim(), String(body?.setupKey ?? ''), ip);
  }
}

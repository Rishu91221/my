import { Body, Controller, Get, HttpCode, Ip, Post, Req, UseGuards, BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AdminUsersService } from './admin-users.service';

type ActionBody = {
  action?: string;
  username?: string;
  newUsername?: string;
  password?: string;
  totpCode?: string;
};

@Controller('admin/users')
@UseGuards(AdminGuard)
export class AdminUsersController {
  constructor(private readonly svc: AdminUsersService) {}

  @Get()
  list(@Req() req: Request & { adminUser?: string }) {
    return this.svc.list(req.adminUser as string);
  }

  /** One endpoint, action-based, same contract as the old route so the admin screen changes little. */
  @Post()
  @HttpCode(200)
  async act(@Body() body: ActionBody, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const username = String(body?.username ?? '').trim();
    let result: unknown;
    switch (body?.action) {
      case 'create':
        result = await this.svc.create(actor, ip, String(body.username ?? ''), String(body.password ?? ''), body.totpCode);
        break;
      case 'reset-2fa':
        result = await this.svc.resetTwoFactor(actor, ip, username, body.totpCode);
        break;
      case 'change-password':
        result = await this.svc.changePassword(actor, ip, username, String(body.password ?? ''), body.totpCode);
        break;
      case 'rename':
        result = await this.svc.rename(actor, ip, username, String(body.newUsername ?? ''), body.totpCode);
        break;
      default:
        throw new BadRequestException('Unknown action');
    }
    return { success: true, result };
  }
}

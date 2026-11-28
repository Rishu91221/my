import { BadRequestException, Body, Controller, Get, Ip, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { CLIENT_ROLES, PERMISSIONS } from '../portal/client-roles.rules';
import { PermissionsService } from './permissions.service';

const grantSchema = z.object({
  role: z.enum(CLIENT_ROLES),
  permission: z.enum(PERMISSIONS),
  granted: z.boolean().nullable(),
  totpCode: z.string(),
});

@Controller('admin/permissions')
@UseGuards(AdminGuard)
export class PermissionsController {
  constructor(private readonly permissions: PermissionsService, private readonly auth: AuthService) {}

  private tenantOf(req: Request & { adminUser?: string; tenantId?: string }): string {
    return req.tenantId ?? DEFAULT_TENANT_ID;
  }

  /** Baseline, override and effective grant for every role and permission. Read-only. */
  @Get('matrix')
  matrix(@Req() req: Request & { adminUser?: string; tenantId?: string }) {
    return this.permissions.matrix(this.tenantOf(req));
  }

  /**
   * Sets one grant, or resets it to the baseline with granted: null. Needs a fresh two-step code, because this
   * changes what client accounts can do. The change and its audit event are written together.
   */
  @Put('grants')
  async setGrant(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string; tenantId?: string }) {
    const parsed = grantSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Grant is invalid. Send role, permission, granted (true, false or null) and totpCode.');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    const { totpCode: _totp, ...input } = parsed.data;
    return this.permissions.setGrant(actor, ip, this.tenantOf(req), input);
  }
}

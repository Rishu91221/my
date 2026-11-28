import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { clientUsers } from '../db/schema';
import { ClientGrantsService } from './client-grants.service';
import { Permission } from './client-roles.rules';

export const CLIENT_PERMISSION = 'clientPermission';

/** Marks a portal route as needing a permission. Used together with ClientGuard, which runs first. */
export const RequireClientRole = (permission: Permission) => SetMetadata(CLIENT_PERMISSION, permission);

@Injectable()
export class ClientRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Db,
    private readonly grants: ClientGrantsService,
  ) {}

  /** Fail-closed: a missing account, a lookup error or an ungranted permission all deny. */
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.get<Permission | undefined>(CLIENT_PERMISSION, ctx.getHandler());
    if (!permission) return true;
    const req = ctx.switchToHttp().getRequest();
    if (!req.client) throw new UnauthorizedException('Please sign in to your client portal');
    const [row] = await this.db
      .select({ role: clientUsers.role, tenantId: clientUsers.tenantId })
      .from(clientUsers)
      .where(eq(clientUsers.id, req.client.id))
      .limit(1);
    if (!row || !(await this.grants.can(row.role, permission, row.tenantId))) {
      throw new ForbiddenException('Your role on this client account does not allow this');
    }
    return true;
  }
}

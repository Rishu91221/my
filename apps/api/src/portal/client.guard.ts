import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ClientAuthService } from './client-auth.service';
import { readCookie } from '../auth/session';

export const CLIENT_COOKIE = 'client_session';

/** Every portal data route passes through here. Sets request.client to the signed-in client. */
@Injectable()
export class ClientGuard implements CanActivate {
  constructor(private readonly clientAuth: ClientAuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const who = await this.clientAuth.resolve(readCookie(req.headers.cookie, CLIENT_COOKIE));
    if (!who) throw new UnauthorizedException('Please sign in to your client portal');
    req.client = who;
    return true;
  }
}

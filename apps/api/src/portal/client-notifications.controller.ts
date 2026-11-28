import { Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { idParam } from '../common/validate';
import type { ClientIdentity } from './client-auth.service';
import { ClientGuard } from './client.guard';
import { ClientNotificationsService } from './client-notifications.service';

@Controller('portal/notifications')
@UseGuards(ClientGuard)
export class ClientNotificationsController {
  constructor(private readonly svc: ClientNotificationsService) {}

  @Get()
  list(@Req() req: Request & { client?: ClientIdentity }) {
    return this.svc.list((req.client as ClientIdentity).contactId);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@Req() req: Request & { client?: ClientIdentity }) {
    return this.svc.markAllRead((req.client as ClientIdentity).contactId);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@Param('id') id: string, @Req() req: Request & { client?: ClientIdentity }) {
    return this.svc.markRead((req.client as ClientIdentity).contactId, idParam(id));
  }
}

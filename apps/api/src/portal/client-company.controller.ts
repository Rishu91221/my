import { Body, Controller, Get, Ip, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ClientGuard } from './client.guard';
import { ClientRoleGuard, RequireClientRole } from './client-role.guard';
import { ClientCompanyService } from './client-company.service';

type ClientReq = Request & { client: { id: number; contactId: number; email: string } };

/** Company profile for the signed-in client. Viewing is open to every role. Editing needs the commercial permission (owners). */
@Controller('portal/company')
@UseGuards(ClientGuard, ClientRoleGuard)
export class ClientCompanyController {
  constructor(private readonly company: ClientCompanyService) {}

  @Get()
  get(@Req() req: ClientReq) {
    return this.company.get(req.client);
  }

  @Get('team')
  team(@Req() req: ClientReq) {
    return this.company.team(req.client);
  }

  @Patch()
  @RequireClientRole('commercial')
  update(@Body() body: unknown, @Ip() ip: string, @Req() req: ClientReq) {
    return this.company.update(req.client, ip, body);
  }
}

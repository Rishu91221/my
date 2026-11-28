import { Body, Controller, Get, Ip, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PublicTenantService } from '../common/public-tenant.service';
import { LeadsService } from './leads.service';
import { MAX_PROPOSAL_SERVICES, PROPOSAL_SERVICE_SLUGS, PROPOSAL_TIMELINES } from './proposal.rules';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService, private readonly tenant: PublicTenantService) {}

  /** Choices for the proposal form: the services it accepts and the timelines. */
  @Get('proposal/options')
  proposalOptions() {
    return {
      services: PROPOSAL_SERVICE_SLUGS,
      timelines: Object.entries(PROPOSAL_TIMELINES).map(([value, label]) => ({ value, label })),
      maxServices: MAX_PROPOSAL_SERVICES,
    };
  }

  /** Enquiry from a public site. The tenant comes from the visitor's host, never the default tenant. */
  @Post()
  async create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const tenantId = await this.tenant.resolve(req);
    return this.leads.create(body, ip, tenantId);
  }

  /** Proposal request: an enquiry that also names services and a timeline. */
  @Post('proposal')
  async proposal(@Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const tenantId = await this.tenant.resolve(req);
    return this.leads.requestProposal(body, ip, tenantId);
  }
}

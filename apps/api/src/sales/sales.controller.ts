import { requestTenant } from '../common/request-tenant';
import { Body, Controller, Get, HttpCode, Ip, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { SalesService } from './sales.service';

const lineSchema = z.object({
  description: z.string(),
  quantity: z.number(),
  unitPriceMinor: z.number(),
});
const quoteSchema = z.object({
  contactId: z.number().int().positive(),
  opportunityId: z.number().int().positive().optional(),
  items: z.array(lineSchema).min(1),
  discountBp: z.number().int().optional(),
  taxBp: z.number().int().optional(),
  notes: z.string().max(2000).optional(),
  validDays: z.number().int().min(1).max(90).optional(),
});
const itemsSchema = z.object({
  items: z.array(lineSchema).min(1),
  discountBp: z.number().int().optional(),
  taxBp: z.number().int().optional(),
  notes: z.string().max(2000).optional(),
});
const stepUpSchema = z.object({ totpCode: z.string() });
const decisionSchema = z.object({ note: z.string().max(500).optional() });
const paymentSchema = z.object({ amountMinor: z.number(), method: z.string().max(40).optional(), reference: z.string().max(120).optional(), totpCode: z.string() });
const refundSchema = z.object({ amountMinor: z.number(), reason: z.string().min(3).max(300), totpCode: z.string() });
const taxSchema = z.object({
  taxName: z.string().trim().min(1).max(40),
  defaultTaxBp: z.number().int().min(0).max(100000),
  gstin: z.string().trim().max(15).nullable().optional(),
  legalName: z.string().trim().max(200).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
});
const signatureSchema = z.object({ name: z.string().trim().min(2).max(120), accepted: z.literal(true) });

@Controller('admin/sales')
@UseGuards(AdminGuard)
export class SalesController {
  constructor(private readonly sales: SalesService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }) {
    return req.adminUser as string;
  }

  @Post('quotes')
  create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.sales.createQuote(requestTenant(req), this.actor(req), ip, parse(quoteSchema, body));
  }

  @Get('quotes/:id')
  get(@Param('id') id: string) {
    return this.sales.getQuote(idParam(id));
  }

  @Put('quotes/:id')
  edit(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.sales.replaceItems(this.actor(req), ip, idParam(id), parse(itemsSchema, body));
  }

  @Post('quotes/:id/approve-discount')
  @HttpCode(200)
  async approve(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    await this.auth.requireStepUp(this.actor(req), parse(stepUpSchema, body).totpCode);
    return this.sales.approveDiscount(this.actor(req), ip, idParam(id));
  }

  @Post('quotes/:id/send')
  @HttpCode(200)
  send(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.sales.sendQuote(this.actor(req), ip, idParam(id));
  }

  /** Records a decision the client made outside the portal. Needs a 2FA code because it commits the business. */
  @Post('quotes/:id/accept')
  @HttpCode(200)
  async acceptOffline(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(stepUpSchema.merge(decisionSchema), body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.sales.decide(this.actor(req), ip, idParam(id), 'accepted', input.note ?? 'Accepted offline');
  }

  @Post('quotes/:id/reject')
  @HttpCode(200)
  reject(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(decisionSchema, body);
    return this.sales.decide(this.actor(req), ip, idParam(id), 'rejected', input.note ?? 'Rejected');
  }

  @Post('quotes/:id/invoice')
  @HttpCode(200)
  invoice(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    return this.sales.createInvoice(this.actor(req), ip, idParam(id));
  }

  @Get('invoices/:id')
  getInvoice(@Param('id') id: string) {
    return this.sales.getInvoice(idParam(id));
  }

  @Post('invoices/:id/payments')
  @HttpCode(200)
  async pay(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(paymentSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.sales.recordPayment(this.actor(req), ip, idParam(id), input);
  }

  @Post('invoices/:id/refunds')
  @HttpCode(200)
  async refund(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(refundSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.sales.refund(this.actor(req), ip, idParam(id), input);
  }

  @Post('invoices/:id/void')
  @HttpCode(200)
  async void(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    await this.auth.requireStepUp(this.actor(req), parse(stepUpSchema, body).totpCode);
    return this.sales.voidInvoice(this.actor(req), ip, idParam(id));
  }

  @Get('reports/revenue')
  revenue() {
    return this.sales.revenueByMonth();
  }

  @Get('tax')
  tax(@Req() req: Request & { tenantId?: string }) {
    return this.sales.tax(requestTenant(req));
  }

  @Put('tax')
  updateTax(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { tenantId?: string }) {
    return this.sales.updateTax(requestTenant(req), this.actor(req), ip, parse(taxSchema, body));
  }

  @Post('quotes/:id/sign')
  @HttpCode(200)
  sign(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { tenantId?: string }) {
    return this.sales.signQuote(requestTenant(req), this.actor(req), ip, idParam(id), parse(signatureSchema, body));
  }
}

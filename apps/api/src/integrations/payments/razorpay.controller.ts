import { Body, Controller, Headers, HttpCode, Ip, Post, Req, UseGuards, BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../../auth/admin.guard';
import { RateLimitService } from '../../common/rate-limit.service';
import { AuditService } from '../../common/audit.service';
import { parse } from '../../common/validate';
import { guardWebhook } from '../webhook-guard';
import { RazorpayService } from './razorpay.service';
import { requestTenant } from '../../common/request-tenant';

const orderSchema = z.object({ invoiceId: z.number().int().positive() });
const verifySchema = z.object({ orderId: z.string().min(5).max(64), paymentId: z.string().min(5).max(64), signature: z.string().min(32).max(128) });

@Controller()
export class RazorpayController {
  constructor(private readonly razorpay: RazorpayService, private readonly audit: AuditService, private readonly limiter: RateLimitService) {}

  @Post('admin/integrations/razorpay/orders')
  @UseGuards(AdminGuard)
  async order(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(orderSchema, body);
    const tenantId = requestTenant(req);
    const created = await this.razorpay.createOrderForInvoice(tenantId, input.invoiceId);
    await this.audit.record(req.adminUser as string, `Created Razorpay order for invoice ${input.invoiceId}`, ip, undefined, undefined, tenantId);
    return created;
  }

  /** Public, read-only: says whether a checkout signature is genuine. It changes no records. */
  @Post('public/integrations/razorpay/verify')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    const input = parse(verifySchema, body);
    return { verified: this.razorpay.verifyCheckout(input.orderId, input.paymentId, input.signature) };
  }

  @Post('public/integrations/razorpay/webhook')
  @HttpCode(200)
  async webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Ip() ip: string,
    @Headers('x-razorpay-signature') sig: string | undefined,
    @Headers('x-razorpay-event-id') eventId: string | undefined,
  ) {
    await guardWebhook(this.limiter, 'razorpay', ip);
    if (!req.rawBody) throw new BadRequestException('Raw body was not captured');
    return this.razorpay.receiveWebhook(req.rawBody, sig, eventId, req.body, ip);
  }
}

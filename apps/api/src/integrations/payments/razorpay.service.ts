import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { ConfigToken } from '../../config.token';
import type { Env } from '../../config';
import { DB, Db } from '../../db/db.module';
import { integrationEvents, invoices } from '../../db/schema';
import { SalesService } from '../../sales/sales.service';
import { buildOrderBody, parseWebhookEvent, RZP_API, shouldApplyCapture, verifyCheckoutSignature, verifyWebhookSignature, WebhookEvent } from './razorpay.rules';

@Injectable()
export class RazorpayService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env, private readonly sales: SalesService) {}

  private keys() {
    const id = process.env.RAZORPAY_KEY_ID;
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!id || !secret) throw new ServiceUnavailableException('Razorpay is not configured');
    return { id, secret };
  }

  /** Creates a payment order for an open invoice. The amount comes from the invoice, never from the caller. */
  async createOrderForInvoice(tenantId: string, invoiceId: number): Promise<{ orderId: string; amountMinor: number; keyId: string }> {
    const keys = this.keys();
    const [inv] = await this.db.select().from(invoices).where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, invoiceId))).limit(1);
    if (!inv) throw new BadRequestException('Invoice not found');
    if (inv.status !== 'open') throw new BadRequestException('Only open invoices can be paid');
    const body = buildOrderBody(inv.totalMinor, inv.number);
    if (!body.ok) throw new BadRequestException(body.error);

    let res: Response;
    try {
      res = await fetch(`${RZP_API}/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${keys.id}:${keys.secret}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body.value),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach Razorpay');
    }
    if (!res.ok) throw new BadGatewayException(`Razorpay returned HTTP ${res.status}`);
    const json = (await res.json()) as { id?: unknown };
    if (typeof json.id !== 'string') throw new BadGatewayException('Razorpay did not return an order id');
    return { orderId: json.id, amountMinor: inv.totalMinor, keyId: keys.id };
  }

  /** Checks the signature the browser gets back after checkout. Returns a boolean only. */
  verifyCheckout(orderId: string, paymentId: string, signature: string): boolean {
    return verifyCheckoutSignature(orderId, paymentId, signature, this.keys().secret);
  }

  /**
   * Checks the webhook signature, stores the event once by its Razorpay id, then applies a captured payment
   * through the same path the sales screen uses. A refusal is recorded on the event, not lost.
   */
  async receiveWebhook(raw: Buffer, signature: string | undefined, eventId: string | undefined, json: unknown, ip: string): Promise<{ stored: boolean; applied: boolean; reason: string | null }> {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException('Razorpay webhook is not configured');
    if (!verifyWebhookSignature(raw, signature, secret)) throw new ForbiddenException('Signature does not match');
    const parsed = parseWebhookEvent(json, eventId);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    const key = `razorpay:${parsed.value.id}`;
    const [invoice] = await this.db.select({ tenantId: invoices.tenantId }).from(invoices).where(eq(invoices.number, parsed.value.receipt as string)).limit(1);
    const tenantId = invoice?.tenantId ?? 'default';
    const rows = await this.db
      .insert(integrationEvents)
      .values({ tenantId, id: key, provider: 'razorpay', type: parsed.value.event, payload: parsed.value })
      .onConflictDoNothing()
      .returning({ id: integrationEvents.id });
    if (rows.length === 0) return { stored: false, applied: false, reason: 'Already received' };
    if (!shouldApplyCapture(parsed.value)) return this.finish(key, false, 'Not a captured payment, nothing to apply');
    return this.applyCapture(key, parsed.value, ip);
  }

  private async applyCapture(key: string, e: WebhookEvent, ip: string) {
    const [inv] = await this.db.select({ id: invoices.id, status: invoices.status }).from(invoices).where(eq(invoices.number, e.receipt as string)).limit(1);
    if (!inv) return this.finish(key, false, `No invoice with number ${e.receipt}`);
    try {
      await this.sales.recordPayment('razorpay-webhook', ip, inv.id, { amountMinor: e.amountMinor as number, method: 'razorpay', reference: e.paymentId as string });
      return this.finish(key, true, null);
    } catch (err) {
      return this.finish(key, false, err instanceof Error ? err.message.slice(0, 300) : 'Payment could not be recorded');
    }
  }

  private async finish(key: string, applied: boolean, reason: string | null) {
    await this.db
      .update(integrationEvents)
      .set({ processedAt: new Date(), processError: applied ? null : reason })
      .where(eq(integrationEvents.id, key));
    return { stored: true, applied, reason };
  }
}

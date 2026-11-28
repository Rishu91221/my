/** Razorpay rules (blueprint section 21, payment gateway, INR). Pure. */
import { fail, hmacHex, ok, Result, safeEqual } from '../common.rules';

export const RZP_API = 'https://api.razorpay.com/v1';
/** Razorpay takes amounts in paise. Orders are between ₹1 and ₹1 crore. */
export const MIN_AMOUNT_MINOR = 100;
export const MAX_AMOUNT_MINOR = 1_000_000_000;

export function buildOrderBody(amountMinor: number, receipt: string): Result<Record<string, unknown>> {
  if (!Number.isInteger(amountMinor)) return fail('Amount must be whole paise');
  if (amountMinor < MIN_AMOUNT_MINOR || amountMinor > MAX_AMOUNT_MINOR) return fail('Amount must be between ₹1 and ₹1 crore');
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(receipt)) return fail('Receipt may use letters, digits, dash and underscore, up to 40 characters');
  return ok({ amount: amountMinor, currency: 'INR', receipt, payment_capture: 1 });
}

/** The checkout signature: HMAC of "order_id|payment_id" with the key secret. */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  return safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC of the exact raw body with the webhook secret. */
export function verifyWebhookSignature(raw: Buffer, signature: string | undefined, webhookSecret: string): boolean {
  if (!signature) return false;
  return safeEqual(hmacHex(webhookSecret, raw), signature);
}

export type WebhookEvent = { id: string; event: string; paymentId: string | null; amountMinor: number | null; receipt: string | null };

/**
 * Razorpay sends a unique id in the X-Razorpay-Event-Id header, not in the body. That header is required,
 * so a repeated delivery is stored once.
 */
export function parseWebhookEvent(json: unknown, eventId: string | undefined): Result<WebhookEvent> {
  if (!eventId || !/^[A-Za-z0-9_-]{4,100}$/.test(eventId)) return fail('Event id header is missing or not valid');
  const event = (json as { event?: unknown } | null)?.event;
  if (typeof event !== 'string' || event.length === 0) return fail('Webhook has no event name');
  const payment = (json as { payload?: { payment?: { entity?: Record<string, unknown> } } } | null)?.payload?.payment?.entity;
  return ok({
    id: eventId,
    event,
    paymentId: typeof payment?.id === 'string' ? payment.id : null,
    amountMinor: typeof payment?.amount === 'number' ? payment.amount : null,
    receipt: typeof payment?.description === 'string' ? payment.description : null,
  });
}

/** Only a captured payment that names its invoice (in the receipt) and has an amount is applied to the books. */
export function shouldApplyCapture(e: WebhookEvent): boolean {
  return e.event === 'payment.captured' && !!e.paymentId && !!e.receipt && e.amountMinor !== null && e.amountMinor > 0;
}

/** WhatsApp Business Cloud API rules (blueprint section 5 and 15). Pure. */
import { fail, hmacHex, ok, Result, safeEqual } from '../common.rules';

export const WA_GRAPH = 'https://graph.facebook.com/v20.0';

/** A number in E.164 form, with the leading plus removed for the API. Spaces, dashes and brackets are ignored. */
export function normalisePhone(raw: string): Result<string> {
  const compact = raw.replace(/[\s\-()]/g, '');
  if (!/^\+\d{8,15}$/.test(compact)) return fail('Use the full number with country code, like +919876543210');
  return ok(compact.slice(1));
}

/** A pre-approved template message. Parameters are plain text; Meta rejects anything longer than 1024 characters. */
export function buildTemplateBody(to: string, template: string, language: string, params: string[]): Result<Record<string, unknown>> {
  if (!/^\d{8,15}$/.test(to)) return fail('Recipient must be a normalised phone number');
  if (!/^[a-z0-9_]{1,512}$/.test(template)) return fail('Template name is not valid');
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(language)) return fail('Language code is not valid, like en or en_IN');
  if (params.length > 10) return fail('At most 10 template parameters');
  if (params.some((p) => p.length === 0 || p.length > 1024)) return fail('Each parameter must be 1 to 1024 characters');
  return ok({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: language },
      components: params.length > 0 ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] : [],
    },
  });
}

/** Meta's verification handshake: returns the challenge only when the mode and token match. */
export function verifyChallenge(query: Record<string, unknown>, expectedToken: string): Result<string> {
  if (query['hub.mode'] !== 'subscribe') return fail('Not a subscribe request');
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (typeof token !== 'string' || typeof challenge !== 'string' || challenge.length > 200) return fail('Handshake fields are missing');
  if (!safeEqual(token, expectedToken)) return fail('Verify token does not match');
  return ok(challenge);
}

/** Checks Meta's X-Hub-Signature-256 header over the exact request bytes. */
export function verifyMetaSignature(raw: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header || !header.startsWith('sha256=')) return false;
  return safeEqual(hmacHex(appSecret, raw), header.slice('sha256='.length));
}

export type InboundMessage = { messageId: string; from: string; timestamp: string; text: string | null };

/** Text messages from a webhook payload. Status updates and other types are ignored, not refused. */
export function parseInbound(json: unknown): Result<InboundMessage[]> {
  const entry = (json as { entry?: unknown } | null)?.entry;
  if (!Array.isArray(entry)) return fail('Webhook payload has no entries');
  const out: InboundMessage[] = [];
  for (const e of entry as Array<{ changes?: Array<{ value?: { messages?: unknown[] } }> }>) {
    for (const change of e.changes ?? []) {
      for (const m of (change.value?.messages ?? []) as Array<Record<string, unknown>>) {
        if (typeof m.id !== 'string' || typeof m.from !== 'string') return fail('An inbound message had no id or sender');
        const text = m.type === 'text' ? String((m.text as { body?: unknown } | undefined)?.body ?? '') : null;
        out.push({ messageId: m.id, from: m.from, timestamp: String(m.timestamp ?? ''), text });
      }
    }
  }
  return ok(out);
}

/** Digits only. Stored numbers and Meta's sender ids are compared on digits, so spacing and plus signs do not matter. */
export function phoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

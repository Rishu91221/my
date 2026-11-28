import type { EmailProvider } from './email.provider';
import { resendRequest } from './email.rules';

/** Sends through Resend's HTTP API. Errors carry only the HTTP status, never the key or the response body. */
export class ResendEmailProvider implements EmailProvider {
  constructor(private readonly apiKey: string, private readonly from: string) {}

  async send(to: string, subject: string, body: string): Promise<void> {
    const req = resendRequest({ to, from: this.from, subject, text: body });
    const res = await fetch(req.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: req.body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Email provider responded ${res.status}`);
  }
}

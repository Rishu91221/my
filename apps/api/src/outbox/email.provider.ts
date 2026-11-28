export interface EmailProvider {
  send(to: string, subject: string, body: string): Promise<void>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

/** Used until an email provider is configured. Sends fail with a clear message and retry, then stop. */
export class UnconfiguredEmailProvider implements EmailProvider {
  async send(): Promise<void> {
    throw new Error('No email provider is configured');
  }
}

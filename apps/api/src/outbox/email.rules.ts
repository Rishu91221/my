/** Email delivery (blueprint section 21). Pure rules: address checks and the provider request. */

export const RESEND_URL = 'https://api.resend.com/emails';
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmailAddress(value: string): boolean {
  return value.length <= 254 && ADDRESS.test(value);
}

/** The request body for one Resend send. The API key is added by the provider and never logged here. */
export function resendRequest(input: { to: string; from: string; subject: string; text: string }): { url: string; body: string } {
  if (!isEmailAddress(input.to)) throw new Error('invalid recipient address');
  if (!isEmailAddress(input.from)) throw new Error('EMAIL_FROM is not a valid address');
  const subject = input.subject.trim();
  if (!subject || subject.length > 200) throw new Error('subject must be 1 to 200 characters');
  if (!input.text.trim()) throw new Error('body is empty');
  return { url: RESEND_URL, body: JSON.stringify({ from: input.from, to: [input.to], subject, text: input.text }) };
}

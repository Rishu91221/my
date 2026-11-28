import { z } from 'zod';

/** Public newsletter signup. Consent must be given explicitly: the literal `true` only. */
export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(2).max(100).optional(),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please tick the box to subscribe' }) }),
  turnstileToken: z.string().min(1, 'Security check failed'),
});

export type NewsletterInput = z.infer<typeof newsletterSchema>;

export const NEWSLETTER_WINDOW_MS = 15 * 60 * 1000;
export const NEWSLETTER_MAX_PER_WINDOW = 5;

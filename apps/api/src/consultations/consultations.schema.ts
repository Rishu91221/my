import { z } from 'zod';

export const consultationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(10).max(15),
  /** ISO 8601 with an explicit offset, e.g. 2026-12-01T10:30:00+05:30. */
  startsAt: z.string().datetime({ offset: true, message: 'Choose a valid date and time' }),
  topic: z.string().trim().min(3).max(300),
  turnstileToken: z.string().min(1, 'Security check failed'),
});

export const statusSchema = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled']),
});

export type ConsultationInput = z.infer<typeof consultationSchema>;

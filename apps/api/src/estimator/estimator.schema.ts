import { z } from 'zod';
import { MAX_ESTIMATE_FEATURES } from './estimator.rules';

const typeIds = ['website', 'ecommerce', 'software', 'ai'] as const;
const featureIds = ['cms', 'auth', 'payments', 'dashboard', 'ai_chat', 'api'] as const;
const budgetIds = ['15k', '30k', '50k', '1L', '3L'] as const;

export const previewSchema = z.object({
  type: z.enum(typeIds),
  features: z.array(z.enum(featureIds)).max(MAX_ESTIMATE_FEATURES).default([]),
  budget: z.enum(budgetIds).nullable().optional(),
});

export const submitSchema = previewSchema.extend({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(10).max(15),
  turnstileToken: z.string().min(1, 'Security check failed'),
});

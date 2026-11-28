import { z } from 'zod';
import { MAX_PROPOSAL_SERVICES, PROPOSAL_SERVICE_SLUGS, PROPOSAL_TIMELINES } from './proposal.rules';

export const leadSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(10).max(15),
  budget: z.string().max(100).optional(),
  message: z.string().trim().min(10).max(5000),
  source: z.string().max(200).optional(),
  turnstileToken: z.string().min(1, 'Security check failed'),
  utm: z.unknown().optional(), // sanitised by utm.rules.ts before storage
  referral: z.unknown().optional(), // referral code from ?ref=, checked by referral.rules.ts
});

export type LeadInput = z.infer<typeof leadSchema>;

/** Proposal request: the enquiry fields plus the services wanted and a rough timeline (section 5). */
export const proposalRequestSchema = leadSchema.extend({
  services: z
    .array(z.enum(PROPOSAL_SERVICE_SLUGS))
    .min(1, 'Choose at least one service')
    .max(MAX_PROPOSAL_SERVICES, `Choose up to ${MAX_PROPOSAL_SERVICES} services`),
  timeline: z.enum(Object.keys(PROPOSAL_TIMELINES) as [keyof typeof PROPOSAL_TIMELINES, ...(keyof typeof PROPOSAL_TIMELINES)[]]),
});
export type ProposalRequestInput = z.infer<typeof proposalRequestSchema>;

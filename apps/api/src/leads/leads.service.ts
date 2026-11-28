import { Inject, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { DB, Db } from '../db/db.module';
import { leads } from '../db/schema';
import { emailHash, encryptField } from '../common/crypto';
import { scoreLead } from '../crm/lead-score';
import { RateLimitService } from '../common/rate-limit.service';
import { verifyTurnstile } from './turnstile';
import { notifyTelegram } from './notify';
import { leadSchema, LeadInput, proposalRequestSchema, ProposalRequestInput } from './leads.schema';
import { proposalMessage } from './proposal.rules';
import { Env } from '../config';
import { ConfigToken } from '../config.token';
import { sanitizeUtm, utmColumns } from './utm.rules';
import { cleanReferralCode } from '../marketing/referral.rules';

const LEAD_WINDOW_MS = 15 * 60 * 1000;
const LEAD_MAX_PER_WINDOW = 5;

@Injectable()
export class LeadsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly rateLimit: RateLimitService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  async create(body: unknown, ip: string, tenantId: string): Promise<{ success: true }> {
    const parsed = leadSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(parsed.error.issues[0]?.message ?? 'Invalid input', HttpStatus.BAD_REQUEST);
    }
    const input: LeadInput = parsed.data;

    if (!(await this.rateLimit.hit(`lead:${ip}`, LEAD_MAX_PER_WINDOW, LEAD_WINDOW_MS))) {
      throw new HttpException('Too many enquiries. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Security check failed', HttpStatus.FORBIDDEN);
    }

    const key = this.env.AES_SECRET_KEY;
    await this.db.insert(leads).values({
      tenantId,
      name: input.name,
      email: encryptField(input.email, key),
      phone: encryptField(input.phone, key),
      message: encryptField(input.message, key),
      budget: input.budget ?? null,
      source: input.source ?? null,
      emailHash: emailHash(input.email),
      score: scoreLead({ budget: input.budget, message: input.message, phone: input.phone, source: input.source, email: input.email }).score,
      status: 'new',
      ...utmColumns(sanitizeUtm(input.utm)),
      referralCode: cleanReferralCode(input.referral),
    });

    await notifyTelegram(this.env.TELEGRAM_BOT_TOKEN, this.env.TELEGRAM_CHAT_ID, input);
    return { success: true };
  }

  /** A proposal request: the same checks and storage as an enquiry, plus the services wanted and a timeline. */
  async requestProposal(body: unknown, ip: string, tenantId: string): Promise<{ success: true }> {
    const parsed = proposalRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(parsed.error.issues[0]?.message ?? 'Invalid input', HttpStatus.BAD_REQUEST);
    }
    const input: ProposalRequestInput = parsed.data;

    if (!(await this.rateLimit.hit(`proposal:${ip}`, LEAD_MAX_PER_WINDOW, LEAD_WINDOW_MS))) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Security check failed', HttpStatus.FORBIDDEN);
    }

    const key = this.env.AES_SECRET_KEY;
    const message = proposalMessage(input.services, input.timeline, input.message);
    await this.db.insert(leads).values({
      tenantId,
      name: input.name,
      email: encryptField(input.email, key),
      phone: encryptField(input.phone, key),
      message: encryptField(message, key),
      budget: input.budget ?? null,
      source: 'proposal-request',
      emailHash: emailHash(input.email),
      score: scoreLead({ budget: input.budget, message, phone: input.phone, source: 'proposal-request', email: input.email }).score,
      status: 'new',
      ...utmColumns(sanitizeUtm(input.utm)),
      referralCode: cleanReferralCode(input.referral),
    });

    await notifyTelegram(this.env.TELEGRAM_BOT_TOKEN, this.env.TELEGRAM_CHAT_ID, { ...input, message, source: 'proposal-request' });
    return { success: true };
  }
}

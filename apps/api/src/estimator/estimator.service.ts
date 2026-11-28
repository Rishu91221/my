import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { DB, Db } from '../db/db.module';
import { leads } from '../db/schema';
import { emailHash, encryptField } from '../common/crypto';
import { scoreLead } from '../crm/lead-score';
import { RateLimitService } from '../common/rate-limit.service';
import { verifyTurnstile } from '../leads/turnstile';
import { notifyTelegram } from '../leads/notify';
import { Env } from '../config';
import { ConfigToken } from '../config.token';
import { BUDGETS, estimateBudget, estimateText, FEATURES, PROJECT_TYPES, Estimate } from './estimator.rules';
import { previewSchema, submitSchema } from './estimator.schema';
import { recommendServices, recommendationText, ServiceRecommendation } from './estimator.recommend.rules';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 5;

@Injectable()
export class EstimatorService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly rateLimit: RateLimitService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  /** The price tables the web page shows, so the numbers are defined once, here. */
  options() {
    return { types: PROJECT_TYPES, features: FEATURES, budgets: BUDGETS, maxFeatures: 6 };
  }

  /** Estimate and service recommendations. Nothing is stored. */
  preview(body: unknown): Estimate & { recommendations: ServiceRecommendation[] } {
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) throw new HttpException(parsed.error.issues[0]?.message ?? 'Invalid input', HttpStatus.BAD_REQUEST);
    const result = estimateBudget({ type: parsed.data.type, features: parsed.data.features, budget: parsed.data.budget ?? null });
    return { ...result, recommendations: recommendServices(parsed.data.type, parsed.data.features) };
  }

  /** Estimate, recommend services and store both as a lead for the sales team. Success means the lead was saved. */
  async submit(
    tenantId: string,
    body: unknown,
    ip: string,
  ): Promise<{ success: true; total: number; budgetFit: Estimate['budgetFit']; recommendations: ServiceRecommendation[] }> {
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) throw new HttpException(parsed.error.issues[0]?.message ?? 'Invalid input', HttpStatus.BAD_REQUEST);
    const input = parsed.data;

    if (!(await this.rateLimit.hit(`estimate:${ip}`, MAX_PER_WINDOW, WINDOW_MS))) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Security check failed', HttpStatus.FORBIDDEN);
    }

    const result = estimateBudget({ type: input.type, features: input.features, budget: input.budget ?? null });
    const recommendations = recommendServices(input.type, input.features);
    const text = `${estimateText(result)}\n${recommendationText(recommendations)}`;
    const key = this.env.AES_SECRET_KEY;
    await this.db.insert(leads).values({
      tenantId,
      name: input.name,
      email: encryptField(input.email, key),
      phone: encryptField(input.phone, key),
      message: encryptField(text, key),
      budget: result.budget?.label ?? null,
      source: 'estimator',
      emailHash: emailHash(input.email),
      score: scoreLead({ budget: result.budget?.label, message: text, phone: input.phone, source: 'estimator', email: input.email }).score,
      status: 'new',
    });

    await notifyTelegram(this.env.TELEGRAM_BOT_TOKEN, this.env.TELEGRAM_CHAT_ID, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      budget: result.budget?.label,
      message: text,
      source: 'estimator',
    });
    return { success: true, total: result.total, budgetFit: result.budgetFit, recommendations };
  }
}

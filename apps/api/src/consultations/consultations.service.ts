import { BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { consultations } from '../db/schema';
import { decryptField, emailHash, encryptField } from '../common/crypto';
import { RateLimitService } from '../common/rate-limit.service';
import { verifyTurnstile } from '../leads/turnstile';
import { notifyTelegram } from '../leads/notify';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { canTransition, validateSlot } from './consultations.rules';
import { consultationSchema, statusSchema } from './consultations.schema';

const BOOKING_WINDOW_MS = 15 * 60 * 1000;
const BOOKING_MAX_PER_WINDOW = 5;

/** Postgres unique violation, however the driver wraps it. */
function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === '23505' || err?.cause?.code === '23505';
}

@Injectable()
export class ConsultationsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly rateLimit: RateLimitService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  /** Public booking. Same checks as an enquiry: rate limit, Turnstile, then the scheduling rules. */
  async book(body: unknown, ip: string): Promise<{ success: true }> {
    const parsed = consultationSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid input');
    const input = parsed.data;

    if (!(await this.rateLimit.hit(`consult:${ip}`, BOOKING_MAX_PER_WINDOW, BOOKING_WINDOW_MS))) {
      throw new HttpException('Too many booking attempts. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Security check failed', HttpStatus.FORBIDDEN);
    }

    const startsAt = new Date(input.startsAt);
    const problem = validateSlot(startsAt, new Date());
    if (problem) throw new BadRequestException(problem);

    const key = this.env.AES_SECRET_KEY;
    try {
      await this.db.insert(consultations).values({
        name: input.name,
        email: encryptField(input.email, key),
        phone: encryptField(input.phone, key),
        emailHash: emailHash(input.email),
        topic: encryptField(input.topic, key),
        startsAt,
        status: 'requested',
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That time has just been booked. Please choose another slot.');
      }
      throw e;
    }

    await notifyTelegram(this.env.TELEGRAM_BOT_TOKEN, this.env.TELEGRAM_CHAT_ID, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      message: `Consultation requested for ${startsAt.toISOString()}: ${input.topic}`,
    });
    return { success: true };
  }

  /** Admin list. Contact fields are decrypted here only, for staff who are signed in. */
  async list(limit = 100) {
    const rows = await this.db.select().from(consultations).orderBy(desc(consultations.startsAt)).limit(limit);
    const key = this.env.AES_SECRET_KEY;
    const open = (v: string | null) => {
      if (!v) return null;
      try {
        return decryptField(v, key);
      } catch {
        return '[unreadable]';
      }
    };
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: open(r.email),
      phone: open(r.phone),
      topic: open(r.topic),
      startsAt: r.startsAt,
      status: r.status,
      createdAt: r.createdAt,
    }));
  }

  /** Moves a booking along the allowed path. Anything else is refused with the current status shown. */
  async setStatus(id: number, body: unknown) {
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Status must be confirmed, completed or cancelled');
    const [row] = await this.db.select().from(consultations).where(eq(consultations.id, id)).limit(1);
    if (!row) throw new NotFoundException('Booking not found');
    if (!canTransition(row.status, parsed.data.status)) {
      throw new BadRequestException(`A ${row.status} booking cannot become ${parsed.data.status}`);
    }
    const [updated] = await this.db
      .update(consultations)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(consultations.id, id))
      .returning({ id: consultations.id, status: consultations.status });
    return updated;
  }
}

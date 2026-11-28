import { HttpException, HttpStatus } from '@nestjs/common';
import { RateLimitService } from '../common/rate-limit.service';

/** Public webhook routes accept at most 120 calls per IP per minute. Signatures are checked after this. */
export const WEBHOOK_MAX_PER_MINUTE = 120;

export async function guardWebhook(limiter: RateLimitService, provider: string, ip: string): Promise<void> {
  const allowed = await limiter.hit(`webhook:${provider}:${ip}`, WEBHOOK_MAX_PER_MINUTE, 60_000);
  if (!allowed) throw new HttpException('Too many webhook calls from this address', HttpStatus.TOO_MANY_REQUESTS);
}

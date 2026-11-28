import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  AES_SECRET_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'AES_SECRET_KEY must be 64 hex characters'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ADMIN_SETUP_KEY: z.string().min(24, 'ADMIN_SETUP_KEY must be at least 24 characters').optional(),
  TURNSTILE_SECRET_KEY: z.string().min(1, 'TURNSTILE_SECRET_KEY is required'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_PUBLIC_URL: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  /** Public https base of this API. Marketing email links point here. Required before marketing sends. */
  API_PUBLIC_URL: z.string().url().optional(),
  /** Public https base of the website. The SEO audit fetches pages from here, so it must be reachable from this server. */
  PUBLIC_SITE_URL: z.string().url().optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
  PORT: z.coerce.number().default(4000),
});

export type Env = z.infer<typeof schema>;

/** Validates environment once at startup. A missing secret stops the process with a clear message. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${problems}`);
  }
  return parsed.data;
}

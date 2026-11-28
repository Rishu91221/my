/**
 * Integration readiness (blueprint section 21). Pure: for each integration, the settings it needs and whether they
 * are set. It reports names of missing settings only, never their values.
 */

export interface IntegrationDef {
  id: string;
  name: string;
  required: string[];
  optional: string[];
  note: string;
}

export const INTEGRATIONS: IntegrationDef[] = [
  { id: 'email', name: 'Email (Resend)', required: ['RESEND_API_KEY', 'EMAIL_FROM'], optional: [], note: 'Sends outbox emails, follow-ups and renewal reminders.' },
  { id: 'whatsapp', name: 'WhatsApp Business', required: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN'], optional: [], note: 'Enquiries and handover from WhatsApp.' },
  { id: 'payments', name: 'Payments (Razorpay)', required: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'], optional: [], note: 'Card payments and webhook confirmation.' },
  { id: 'ga4', name: 'Google Analytics (GA4)', required: ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_KEY', 'GA4_PROPERTY_ID'], optional: [], note: 'Traffic and acquisition reports.' },
  { id: 'search-console', name: 'Google Search Console', required: ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_KEY', 'GSC_SITE_URL'], optional: [], note: 'Search performance and indexing reports.' },
  { id: 'google-calendar', name: 'Google Calendar', required: ['GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_KEY', 'GOOGLE_CALENDAR_IMPERSONATE'], optional: [], note: 'Meeting sync.' },
  { id: 'microsoft-365', name: 'Microsoft 365', required: ['M365_TENANT_ID', 'M365_CLIENT_ID', 'M365_CLIENT_SECRET'], optional: [], note: 'Calendar and mail through Microsoft Graph.' },
  { id: 'storage', name: 'Object storage (Cloudflare R2)', required: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'], optional: ['R2_PUBLIC_URL'], note: 'Uploaded files and media.' },
  { id: 'github', name: 'GitHub', required: ['GITHUB_TOKEN', 'GITHUB_REPO', 'GITHUB_WEBHOOK_SECRET'], optional: [], note: 'Repository activity on projects.' },
  { id: 'gitlab', name: 'GitLab', required: ['GITLAB_TOKEN', 'GITLAB_PROJECT_ID', 'GITLAB_WEBHOOK_SECRET'], optional: ['GITLAB_BASE_URL'], note: 'Repository activity on projects.' },
  { id: 'tally', name: 'Accounting (Tally)', required: ['TALLY_COMPANY_NAME'], optional: [], note: 'Invoice export to the accounting package.' },
  { id: 'ai', name: 'AI provider (Anthropic)', required: ['ANTHROPIC_API_KEY', 'AI_MODEL'], optional: ['AI_MONTHLY_BUDGET_MICROS'], note: 'AI assistance. Off until a budget is set.' },
  { id: 'telegram', name: 'Telegram alerts', required: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'], optional: [], note: 'Operational alerts to a chat.' },
  { id: 'turnstile', name: 'Bot protection (Turnstile)', required: ['TURNSTILE_SECRET_KEY'], optional: [], note: 'Public forms and the consultant.' },
  { id: 'oauth-google', name: 'OAuth sign-in (Google)', required: ['OAUTH_REDIRECT_URI', 'OAUTH_GOOGLE_CLIENT_ID', 'OAUTH_GOOGLE_CLIENT_SECRET'], optional: [], note: 'Connecting Google accounts.' },
  { id: 'oauth-microsoft', name: 'OAuth sign-in (Microsoft)', required: ['OAUTH_REDIRECT_URI', 'OAUTH_MICROSOFT_CLIENT_ID', 'OAUTH_MICROSOFT_CLIENT_SECRET'], optional: [], note: 'Connecting Microsoft accounts.' },
];

export interface IntegrationStatus {
  id: string;
  name: string;
  note: string;
  ready: boolean;
  missingRequired: string[];
  missingOptional: string[];
}

function isSet(env: Record<string, string | undefined>, key: string): boolean {
  const v = env[key];
  return typeof v === 'string' && v.trim().length > 0;
}

/** Readiness of one integration. Names what is missing; never returns a value. */
export function integrationStatus(def: IntegrationDef, env: Record<string, string | undefined>): IntegrationStatus {
  const missingRequired = def.required.filter((k) => !isSet(env, k));
  const missingOptional = def.optional.filter((k) => !isSet(env, k));
  return { id: def.id, name: def.name, note: def.note, ready: missingRequired.length === 0, missingRequired, missingOptional };
}

export function allIntegrationStatus(env: Record<string, string | undefined>, defs: IntegrationDef[] = INTEGRATIONS): IntegrationStatus[] {
  return defs.map((d) => integrationStatus(d, env));
}

/** Every setting name the registry knows, so a configuration check can flag names that are not used. */
export function knownSettingNames(defs: IntegrationDef[] = INTEGRATIONS): string[] {
  return [...new Set(defs.flatMap((d) => [...d.required, ...d.optional]))].sort();
}

/**
 * Postgres schema (Neon). Phase 01 scope: the tables the current site already uses,
 * ported 1:1 from the Cloudflare D1 schema so no data shape changes during migration.
 *
 * Blueprint section 29 lists the full target entity set (organizations, memberships,
 * roles, clients, opportunities, proposals, invoices, projects, ...). Those tables are
 * added in their own phases, each with its ownership, validation and lifecycle rules.
 */
import { pgTable, primaryKey, index, uniqueIndex, bigserial, bigint, boolean, doublePrecision, serial, text, integer, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();

export const users = pgTable('users', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(), // pbkdf2$iterations$salt$hash
  role: text('role').notNull().default('admin'),
  totpSecret: text('totp_secret'), // base32
  createdAt: createdAt(),
});

export const backupCodes = pgTable('backup_codes', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  username: text('username').notNull(),
  codeHash: text('code_hash').notNull(), // sha256 of the code; deleted when used
});

export const rateLimits = pgTable('rate_limits', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  key: text('key').primaryKey(), // e.g. login:<ip>, stepup:<username>
  attempts: integer('attempts').notNull().default(0),
  windowStart: bigint('window_start', { mode: 'number' }).notNull(), // unix ms
});

export const auditEvents = pgTable('audit_events', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  actorUsername: text('actor_username'),
  action: text('action').notNull(),
  ipAddress: text('ip_address'),
  before: jsonb('before'), // changed fields before the change, bounded (audit-values.rules.ts); null when not recorded
  after: jsonb('after'), // the same fields after the change
  createdAt: createdAt(),
});

/** Browser-measured Core Web Vitals (blueprint section 30). No user, cookie or IP is stored. */
export const webVitals = pgTable('web_vitals', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  metric: text('metric').notNull(), // LCP | INP | CLS | FCP | TTFB
  value: doublePrecision('value').notNull(),
  rating: text('rating').notNull(), // good | needs-improvement | poor
  path: text('path').notNull(),
  createdAt: createdAt(),
});

export const contentEntries = pgTable(
  'content_entries',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    key: text('key').notNull(), // homepage, slider, announcement, services, ...
    data: jsonb('data').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.tenantId, t.key] }) }),
);

export const leads = pgTable('leads', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email'), // AES-256-GCM, format iv:ciphertext||tag (hex)
  phone: text('phone'), // AES-256-GCM
  budget: text('budget'),
  message: text('message'), // AES-256-GCM
  source: text('source'), // page the enquiry came from
  utmSource: text('utm_source'), // UTM parameters from the first visit, blueprint section 5
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  utmTerm: text('utm_term'),
  utmContent: text('utm_content'),
  referralCode: text('referral_code'), // code of the contact who referred this lead, blueprint section 15
  contactId: integer('contact_id').references(() => contacts.id), // set when the lead is converted, for revenue attribution
  emailHash: text('email_hash'), // sha256 of lower-cased email, for duplicate checks
  score: integer('score').notNull().default(0),
  status: text('status').notNull().default('new'), // new | contacted | qualified | disqualified | converted
  owner: text('owner'), // admin username the lead is assigned to
  createdAt: createdAt(),
});

/** Server-side sessions. Logout deletes the row, so a copied token stops working at once. */
export const sessions = pgTable('sessions', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: text('id').primaryKey(), // random session id, carried inside the signed token
  username: text('username').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  ip: text('ip'), // where the session was created, for the device list
  userAgent: text('user_agent'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
});

/* ---------------- CRM ---------------- */

export const companies = pgTable('companies', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  domain: text('domain'),
  industry: text('industry'),
  address: text('address'), // billing address, shown on quotes and invoices (session 22)
  gstin: text('gstin'), // GST number, checked by portal/company-profile.rules.ts
  phone: text('phone'),
  createdAt: createdAt(),
});

export const contacts = pgTable('contacts', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  companyId: integer('company_id').references(() => companies.id),
  name: text('name').notNull(),
  email: text('email').notNull(), // AES-256-GCM
  emailHash: text('email_hash').notNull(), // duplicate detection, unique per tenant
  phone: text('phone'), // AES-256-GCM
  createdAt: createdAt(),
}, (t) => ({ emailHash: uniqueIndex('contacts_tenant_email_hash_key').on(t.tenantId, t.emailHash) }));

export const opportunities = pgTable('opportunities', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  companyId: integer('company_id').references(() => companies.id),
  title: text('title').notNull(),
  stage: text('stage').notNull().default('new'), // new | qualified | proposal | negotiation | won | lost
  valueMinor: bigint('value_minor', { mode: 'number' }).notNull().default(0), // paise
  currency: text('currency').notNull().default('INR'),
  owner: text('owner'),
  source: text('source'),
  lostReason: text('lost_reason'),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
});

export const activities = pgTable('activities', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  opportunityId: integer('opportunity_id').references(() => opportunities.id),
  contactId: integer('contact_id').references(() => contacts.id),
  kind: text('kind').notNull(), // note | call | email | meeting | task
  body: text('body'),
  dueAt: timestamp('due_at', { withTimezone: true }),
  doneAt: timestamp('done_at', { withTimezone: true }),
  actor: text('actor'),
  createdAt: createdAt(),
});

/* ---------------- Sales and billing ---------------- */

export const quotes = pgTable('quotes', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  number: text('number').notNull().unique(), // Q-2026-0001
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  opportunityId: integer('opportunity_id').references(() => opportunities.id),
  status: text('status').notNull().default('draft'), // draft | pending_approval | sent | accepted | rejected
  currency: text('currency').notNull().default('INR'),
  subtotalMinor: bigint('subtotal_minor', { mode: 'number' }).notNull().default(0),
  discountBp: integer('discount_bp').notNull().default(0), // basis points: 1000 = 10%
  discountMinor: bigint('discount_minor', { mode: 'number' }).notNull().default(0),
  taxBp: integer('tax_bp').notNull().default(1800), // 18% GST
  taxMinor: bigint('tax_minor', { mode: 'number' }).notNull().default(0),
  totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
  notes: text('notes'),
  validUntil: timestamp('valid_until', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  approvedBy: text('approved_by'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decisionNote: text('decision_note'),
  signatureName: text('signature_name'),
  signatureIp: text('signature_ip'),
  signatureHash: text('signature_hash'),
  signatureAt: timestamp('signature_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const taxSettings = pgTable('tax_settings', {
  tenantId: text('tenant_id').primaryKey().notNull().default('default'),
  taxName: text('tax_name').notNull().default('GST'),
  defaultTaxBp: integer('default_tax_bp').notNull().default(1800),
  gstin: text('gstin'),
  legalName: text('legal_name'),
  address: text('address'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const quoteItems = pgTable('quote_items', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  quoteId: integer('quote_id').notNull().references(() => quotes.id),
  description: text('description').notNull(),
  quantity: integer('quantity').notNull().default(1),
  unitPriceMinor: bigint('unit_price_minor', { mode: 'number' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
});

export const invoices = pgTable('invoices', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  number: text('number').notNull().unique(), // INV-2026-0001
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  quoteId: integer('quote_id').references(() => quotes.id),
  status: text('status').notNull().default('open'), // open | paid | void
  currency: text('currency').notNull().default('INR'),
  subtotalMinor: bigint('subtotal_minor', { mode: 'number' }).notNull(),
  taxMinor: bigint('tax_minor', { mode: 'number' }).notNull(),
  totalMinor: bigint('total_minor', { mode: 'number' }).notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

export const payments = pgTable('payments', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  invoiceId: integer('invoice_id').notNull().references(() => invoices.id),
  kind: text('kind').notNull().default('payment'), // payment | refund
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(), // always positive; kind says direction
  method: text('method'),
  reference: text('reference'),
  recordedBy: text('recorded_by').notNull(),
  createdAt: createdAt(),
});

/* ---------------- Client portal and projects ---------------- */

export const clientUsers = pgTable('client_users', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().unique().references(() => contacts.id),
  email: text('email').notNull().unique(), // lower-cased
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('owner'), // owner | member | viewer (see portal/client-roles.rules.ts)
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const clientSessions = pgTable('client_sessions', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: text('id').primaryKey(),
  clientUserId: integer('client_user_id').notNull().references(() => clientUsers.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const projects = pgTable('projects', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  quoteId: integer('quote_id').references(() => quotes.id),
  name: text('name').notNull(),
  status: text('status').notNull().default('planning'), // planning | active | on_hold | done
  archivedAt: timestamp('archived_at', { withTimezone: true }), // set by archive, cleared by unarchive
  startDate: timestamp('start_date', { withTimezone: true }),
  dueDate: timestamp('due_date', { withTimezone: true }),
  createdAt: createdAt(),
});

export const milestones = pgTable('milestones', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  title: text('title').notNull(),
  position: integer('position').notNull().default(0),
  dueDate: timestamp('due_date', { withTimezone: true }),
  status: text('status').notNull().default('pending'), // pending | in_progress | awaiting_approval | approved
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedBy: text('approved_by'),
  createdAt: createdAt(),
});

export const deliverables = pgTable('deliverables', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  milestoneId: integer('milestone_id').references(() => milestones.id),
  title: text('title').notNull(),
  fileUrl: text('file_url').notNull(),
  version: integer('version').notNull().default(1),
  status: text('status').notNull().default('submitted'), // submitted | approved | changes_requested
  feedback: text('feedback'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const projectMessages = pgTable('project_messages', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  authorType: text('author_type').notNull(), // admin | client
  authorName: text('author_name').notNull(),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

/* ---------------- Support centre (blueprint 12) ---------------- */

/** Tickets carry two SLA deadlines. Escalation raises priority when the resolution deadline passes. */
export const supportTickets = pgTable('support_tickets', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  number: text('number').notNull().unique(), // SUP-000042
  contactId: integer('contact_id').references(() => contacts.id),
  subject: text('subject').notNull(),
  category: text('category').notNull().default('general'), // general | billing | bug | feature | access | project
  priority: text('priority').notNull().default('normal'), // low | normal | high | urgent
  status: text('status').notNull().default('open'), // open | pending | resolved | closed
  assignee: text('assignee'), // admin username
  firstResponseDueAt: timestamp('first_response_due_at', { withTimezone: true }).notNull(),
  firstResponseAt: timestamp('first_response_at', { withTimezone: true }),
  resolutionDueAt: timestamp('resolution_due_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  escalatedAt: timestamp('escalated_at', { withTimezone: true }),
  surveyToken: text('survey_token').unique(), // random, single-use CSAT link after resolution
  csatScore: integer('csat_score'), // 1..5
  csatComment: text('csat_comment'),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const ticketNotes = pgTable('ticket_notes', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  ticketId: integer('ticket_id').notNull().references(() => supportTickets.id),
  author: text('author').notNull(),
  kind: text('kind').notNull().default('internal'), // internal | reply | system
  body: text('body').notNull(),
  createdAt: createdAt(),
});

export const kbArticles = pgTable('kb_articles', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('general'),
  body: text('body').notNull(),
  published: boolean('published').notNull().default(false),
  author: text('author').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/* ---------------- Team and workforce (blueprint 10) ---------------- */

export const departments = pgTable('departments', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: createdAt(),
}, (t) => ({ departmentName: uniqueIndex('departments_tenant_name_key').on(t.tenantId, t.name) }));

export const employees = pgTable('employees', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  jobTitle: text('job_title').notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  status: text('status').notNull().default('onboarding'), // onboarding | active | offboarded
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date'), // YYYY-MM-DD, set on offboarding
  weeklyCapacityHours: integer('weekly_capacity_hours').notNull().default(40),
  scheduleStartMinute: integer('schedule_start_minute'), // per-employee override, null = tenant schedule
  scheduleGraceMinutes: integer('schedule_grace_minutes'),
  skills: jsonb('skills').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  createdAt: createdAt(),
}, (t) => ({ employeeEmail: uniqueIndex('employees_tenant_email_key').on(t.tenantId, t.email) }));

export const leaveRequests = pgTable('leave_requests', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').notNull().references(() => employees.id),
  kind: text('kind').notNull().default('annual'), // annual | sick | unpaid | other
  startDate: text('start_date').notNull(), // YYYY-MM-DD, inclusive
  endDate: text('end_date').notNull(), // YYYY-MM-DD, inclusive
  days: integer('days').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  reason: text('reason'),
  decidedBy: text('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** One working schedule per tenant: the time zone, shift start and grace period for late arrival (section 10). */
export const workSchedules = pgTable('work_schedules', {
  tenantId: text('tenant_id').primaryKey().default('default'), // tenant isolation, blueprint section 22/28/29
  timeZone: text('time_zone').notNull().default('UTC'),
  startMinute: integer('start_minute').notNull().default(540),
  graceMinutes: integer('grace_minutes').notNull().default(10),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const timeEntries = pgTable('time_entries', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').notNull().references(() => employees.id),
  workDate: text('work_date').notNull(), // YYYY-MM-DD
  minutes: integer('minutes').notNull(),
  note: text('note'),
  projectId: integer('project_id').references(() => projects.id), // optional: time booked to a project
  taskId: integer('task_id').references(() => projectTasks.id), // optional: time booked to a task
  createdAt: createdAt(),
});

export const announcements = pgTable('announcements', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  pinned: boolean('pinned').notNull().default(false),
  author: text('author').notNull(),
  createdAt: createdAt(),
});

/* ---------------- Project management (blueprint 9) ---------------- */

export const projectTasks = pgTable('project_tasks', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  parentTaskId: integer('parent_task_id'), // subtask of another task in the same project (validated in code)
  milestoneId: integer('milestone_id').references(() => milestones.id),
  title: text('title').notNull(),
  status: text('status').notNull().default('todo'), // todo | doing | blocked | done
  priority: text('priority').notNull().default('normal'), // low | normal | high | urgent
  assignee: text('assignee'), // admin username or employee name
  dueDate: text('due_date'), // YYYY-MM-DD
  startDate: text('start_date'), // YYYY-MM-DD, optional; the timeline falls back to the due date
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** Task `taskId` cannot be marked done until `dependsOnId` is done. */
/** WIP limit per board column for one project (section 9). A row exists only when a limit is set. */
export const projectWipLimits = pgTable('project_wip_limits', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  status: text('status').notNull(), // todo | doing | blocked | done
  maxCards: integer('max_cards').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ projectStatus: uniqueIndex('project_wip_limits_key').on(t.projectId, t.status) }));

export const storageQuotas = pgTable('storage_quotas', {
  tenantId: text('tenant_id').primaryKey().notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  quotaBytes: bigint('quota_bytes', { mode: 'number' }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const channelPerformance = pgTable('channel_performance', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  channel: text('channel').notNull(),
  period: text('period').notNull(), // YYYY-MM
  spendMinor: bigint('spend_minor', { mode: 'number' }).notNull().default(0),
  revenueMinor: bigint('revenue_minor', { mode: 'number' }).notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ channelPeriod: uniqueIndex('channel_performance_key').on(t.tenantId, t.channel, t.period) }));

export const nurtureSequences = pgTable('nurture_sequences', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const nurtureSteps = pgTable('nurture_steps', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  sequenceId: integer('sequence_id').notNull().references(() => nurtureSequences.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  delayDays: integer('delay_days').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
}, (t) => ({ nurtureStep: uniqueIndex('nurture_steps_key').on(t.sequenceId, t.position) }));

export const nurtureEnrollments = pgTable('nurture_enrollments', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  sequenceId: integer('sequence_id').notNull().references(() => nurtureSequences.id, { onDelete: 'cascade' }),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  nextStep: integer('next_step').notNull().default(0),
  nextDueAt: timestamp('next_due_at', { withTimezone: true }),
  status: text('status').notNull().default('active'), // active | completed | stopped
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ nurtureEnrollment: uniqueIndex('nurture_enrollments_key').on(t.sequenceId, t.contactId) }));

export const subscriptions = pgTable('subscriptions', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  planName: text('plan_name').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  interval: text('interval').notNull(), // month | year
  status: text('status').notNull().default('active'), // active | cancelled
  currentPeriodEnd: text('current_period_end').notNull(), // YYYY-MM-DD
  reminderSentFor: text('reminder_sent_for'), // period end the reminder was sent for
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const projectWipBlocks = pgTable('project_wip_blocks', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: integer('task_id').notNull().references(() => projectTasks.id, { onDelete: 'cascade' }),
  fromStatus: text('from_status').notNull(),
  toStatus: text('to_status').notNull(),
  limitAtBlock: integer('limit_at_block').notNull(),
  countAtBlock: integer('count_at_block').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const taskDependencies = pgTable('task_dependencies', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  taskId: integer('task_id').notNull().references(() => projectTasks.id),
  dependsOnId: integer('depends_on_id').notNull().references(() => projectTasks.id),
});

/* ---------------- Sales: expenses (blueprint 7) ---------------- */

export const expenses = pgTable('expenses', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
  category: text('category').notNull(),
  vendor: text('vendor'),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(), // paise, positive
  projectId: integer('project_id').references(() => projects.id),
  note: text('note'),
  recordedBy: text('recorded_by').notNull(),
  createdAt: createdAt(),
});

/** Per-project budget lines by expense category (blueprint section 9). Migration 0012_project_budgets. */
export const projectBudgets = pgTable('project_budgets', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  category: text('category').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(), // paise, zero or positive
  updatedBy: text('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ---- Blueprint sections 15, 16, 17 and 27. Created by migration 0005_phase02_automation. ----

export const lifecycleRecords = pgTable('lifecycle_records', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  subjectType: text('subject_type').notNull(), // lead | client | contact
  subjectId: integer('subject_id').notNull(),
  stage: text('stage').notNull(), // see lifecycle/lifecycle.rules.ts
  history: jsonb('history').notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflows = pgTable('workflows', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  trigger: text('trigger').notNull(),
  definition: jsonb('definition').notNull(), // validated by workflows/workflow.rules.ts
  enabled: boolean('enabled').notNull().default(true),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

export const workflowRuns = pgTable('workflow_runs', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  workflowId: integer('workflow_id').notNull(),
  eventKey: text('event_key').notNull().unique(), // idempotency: workflowId:eventId
  status: text('status').notNull(), // queued | running | retry | completed | failed
  input: jsonb('input').notNull(),
  steps: jsonb('steps').notNull(),
  nextRunAt: timestamp('next_run_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  recipient: text('recipient').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** Transactional outbox: workflows write side effects here. A delivery worker (not yet built) sends them. */
export const outbox = pgTable('outbox', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(), // create_task | send_email
  payload: jsonb('payload').notNull(),
  status: text('status').notNull().default('queued'), // queued | sending | sent | suppressed | failed
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
  lastError: text('last_error'),
  createdAt: createdAt(),
});

/** Outbound webhook endpoints (blueprint section 21). The signing secret is stored encrypted. */
export const webhookEndpoints = pgTable('webhook_endpoints', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  url: text('url').notNull(),
  description: text('description'),
  events: jsonb('events').notNull(), // string[] from webhooks/webhook.rules.ts
  secretEnc: text('secret_enc').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  createdBy: text('created_by'),
  createdAt: createdAt(),
});

/** One row per endpoint per event. The unique index on (endpoint_id, event_id) is in migration 0021. */
export const webhookDeliveries = pgTable('webhook_deliveries', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  endpointId: integer('endpoint_id').notNull().references(() => webhookEndpoints.id),
  eventId: text('event_id').notNull(),
  event: text('event').notNull(),
  payload: jsonb('payload').notNull(),
  status: text('status').notNull().default('queued'), // queued | sending | delivered | failed | suppressed
  attempts: integer('attempts').notNull().default(0),
  lastStatusCode: integer('last_status_code'),
  lastError: text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** Strategic objectives for the executive dashboard (blueprint section 11). Progress is computed, not stored. */
export const strategicObjectives = pgTable('strategic_objectives', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  metric: text('metric').notNull(), // one of OBJECTIVE_METRICS in executive/executive.rules.ts
  target: doublePrecision('target').notNull(),
  periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
  createdBy: text('created_by').notNull(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** One saved dashboard layout per admin (blueprint section 11). */
export const dashboardLayouts = pgTable('dashboard_layouts', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  layout: jsonb('layout').notNull(), // DashboardLayout from executive/executive.rules.ts
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** Inbound webhook and integration events, stored once per provider event id (blueprint section 21). */
export const integrationEvents = pgTable('integration_events', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: text('id').primaryKey(), // provider:event-id, so a redelivered event is stored once
  provider: text('provider').notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }), // set once the event has been applied or refused
  processError: text('process_error'), // why it was not applied, when it was not
});

/** One pending OAuth sign-in. Single-use and short-lived (see oauth.rules.ts). */
export const oauthStates = pgTable('oauth_states', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  state: text('state').primaryKey(),
  provider: text('provider').notNull(),
  verifier: text('verifier').notNull(),
  actor: text('actor').notNull(),
  createdAt: createdAt(),
});

/** One connected account per provider. Tokens are encrypted; a revoked row keeps the record of who connected. */
export const oauthConnections = pgTable('oauth_connections', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  provider: text('provider').primaryKey(),
  accessTokenEnc: text('access_token_enc'),
  refreshTokenEnc: text('refresh_token_enc'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  scopes: text('scopes').notNull(),
  connectedBy: text('connected_by').notNull(),
  connectedAt: timestamp('connected_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

export const campaigns = pgTable('campaigns', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  channel: text('channel').notNull(),
  status: text('status').notNull().default('draft'),
  audience: jsonb('audience').notNull(), // Condition[] from common/conditions.ts
  utmSource: text('utm_source').notNull(),
  utmMedium: text('utm_medium').notNull(),
  utmCampaign: text('utm_campaign').notNull(),
  landingPath: text('landing_path'), // optional landing page this campaign drives traffic to, blueprint section 15
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

/** Append-only consent log. The latest marketing row per channel decides. */
export const consents = pgTable('consents', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  channel: text('channel').notNull(),
  purpose: text('purpose').notNull(),
  status: text('status').notNull(), // granted | withdrawn
  source: text('source').notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
});

export const aiRequests = pgTable('ai_requests', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(),
  risk: text('risk').notNull(), // low | sensitive
  status: text('status').notNull(), // pending_approval | approved | rejected | completed | failed
  requestedBy: text('requested_by').notNull(),
  approvedBy: text('approved_by'),
  input: jsonb('input').notNull(), // prompt is redacted before it is stored
  output: text('output'),
  model: text('model'),
  costMicros: bigint('cost_micros', { mode: 'number' }).notNull().default(0),
  createdAt: createdAt(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});

// ---- Blueprint sections 9, 10 and 13. Created by migration 0006_governance_cms_people. ----

export const contentRevisions = pgTable('content_revisions', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  key: text('key').notNull(), // homepage, services, ... (must be in PUBLIC_CONTENT_KEYS)
  revisionNo: integer('revision_no').notNull(),
  data: jsonb('data').notNull(), // full snapshot, so any revision can be restored
  status: text('status').notNull(), // draft | scheduled | published | superseded
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  authoredBy: text('authored_by').notNull(),
  publishedBy: text('published_by'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const projectRisks = pgTable('project_risks', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  title: text('title').notNull(),
  likelihood: integer('likelihood').notNull(), // 1 to 5
  impact: integer('impact').notNull(), // 1 to 5
  status: text('status').notNull().default('open'), // open | mitigated | closed
  owner: text('owner'),
  mitigation: text('mitigation'),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const changeRequests = pgTable('change_requests', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => projects.id),
  title: text('title').notNull(),
  description: text('description'),
  budgetImpactMinor: bigint('budget_impact_minor', { mode: 'number' }).notNull().default(0),
  scopeImpact: text('scope_impact'),
  status: text('status').notNull().default('requested'), // requested | approved | rejected | applied
  requestedBy: text('requested_by').notNull(),
  decidedBy: text('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const offboardingItems = pgTable('offboarding_items', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').notNull().references(() => employees.id),
  item: text('item').notNull(),
  completedBy: text('completed_by').notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const attendancePunches = pgTable('attendance_punches', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').notNull().references(() => employees.id),
  kind: text('kind').notNull(), // in | out
  at: timestamp('at', { withTimezone: true }).notNull(),
  recordedBy: text('recorded_by').notNull(),
  createdAt: createdAt(),
});

// ---- Blueprint sections 5 and 19. Created by migration 0007_documents_followups. ----

export const documents = pgTable('documents', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  folder: text('folder').notNull().default('/'),
  category: text('category').notNull(),
  visibility: text('visibility').notNull().default('internal'), // internal | client
  retentionPolicy: text('retention_policy').notNull(), // 1y | 3y | 7y | permanent
  legalHold: boolean('legal_hold').notNull().default(false),
  clientContactId: integer('client_contact_id').references(() => contacts.id),
  projectId: integer('project_id').references(() => projects.id),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  purgedAt: timestamp('purged_at', { withTimezone: true }),
});

export const documentVersions = pgTable('document_versions', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  documentId: integer('document_id').notNull().references(() => documents.id),
  versionNo: integer('version_no').notNull(),
  storageKey: text('storage_key').notNull().unique(), // object key in R2, written by the uploads service
  mimeType: text('mime_type').notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  sha256: text('sha256').notNull(),
  status: text('status').notNull().default('draft'), // draft | in_review | approved | rejected
  uploadedBy: text('uploaded_by').notNull(),
  decidedBy: text('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const followUps = pgTable('follow_ups', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  opportunityId: integer('opportunity_id').references(() => opportunities.id),
  owner: text('owner').notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  note: text('note'),
  status: text('status').notNull().default('open'), // open | done
  reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

// ---- Blueprint section 20. Created by migration 0008_reports. ----

export const analyticsReports = pgTable('analytics_reports', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  definition: jsonb('definition').notNull(), // validated by reports/reports.rules.ts
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

// ---- Blueprint sections 10 and 12. Created by migration 0011_people_support_contracts. ----

export const performanceReviews = pgTable('performance_reviews', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').notNull().references(() => employees.id),
  period: text('period').notNull(), // 2026, 2026-H1 or 2026-Q3; one review per employee and period
  rating: integer('rating').notNull(), // 1 to 5
  strengths: text('strengths'),
  growthAreas: text('growth_areas'),
  reviewer: text('reviewer').notNull(),
  createdAt: createdAt(),
});

export const maintenanceContracts = pgTable('maintenance_contracts', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
  projectId: integer('project_id').references(() => projects.id),
  name: text('name').notNull(),
  tier: text('tier').notNull(), // basic | standard | premium
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD
  monthlyFeeMinor: bigint('monthly_fee_minor', { mode: 'number' }).notNull(),
  hoursPerMonth: integer('hours_per_month').notNull(),
  status: text('status').notNull().default('active'), // active | cancelled
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});


// ---- Blueprint section 14. Created by migration 0013_seo_redirects_links. ----

export const redirects = pgTable('redirects', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  fromPath: text('from_path').notNull().unique(),
  toPath: text('to_path').notNull(),
  statusCode: integer('status_code').notNull().default(301),
  active: boolean('active').notNull().default(true),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const linkChecks = pgTable('link_checks', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  path: text('path').notNull().unique(),
  statusCode: integer('status_code'),
  ok: boolean('ok').notNull(),
  error: text('error'),
  checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Consultation bookings (blueprint section 5). Contact details are AES-256-GCM encrypted, like leads.
 * One active booking per slot: a partial unique index (migration 0014) refuses double booking.
 */
export const consultations = pgTable('consultations', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email'), // AES-256-GCM
  phone: text('phone'), // AES-256-GCM
  emailHash: text('email_hash'),
  topic: text('topic'), // AES-256-GCM
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('requested'), // requested | confirmed | completed | cancelled
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** Reusable proposal text with {{placeholders}} (blueprint section 7). Deactivated, never deleted, so old proposals stay traceable. */
export const proposalTemplates = pgTable('proposal_templates', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  body: text('body').notNull(),
  active: boolean('active').notNull().default(true),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/* ---------------- Blueprint section 26: personal data requests. Created by migration 0018_privacy_requests. ---------------- */

export const privacyRequests = pgTable('privacy_requests', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(), // export | erase
  status: text('status').notNull().default('open'), // open | completed | rejected
  emailHash: text('email_hash').notNull(), // lookup only
  emailEnc: text('email_enc').notNull(), // AES-256-GCM, so staff can reply to the requester
  contactId: integer('contact_id').references(() => contacts.id),
  note: text('note'),
  handledBy: text('handled_by'),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** Scheduled meetings. A Google Calendar event is created when a calendar is chosen (blueprint section 18). */
export const meetings = pgTable('meetings', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  contactId: integer('contact_id').references(() => contacts.id),
  title: text('title').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  location: text('location'),
  attendees: text('attendees'), // comma-separated, lower-cased
  description: text('description'),
  calendarId: text('calendar_id'),
  calendarSyncState: text('calendar_sync_state').notNull().default('none'), // none | pending | synced | failed
  calendarAttempts: integer('calendar_attempts').notNull().default(0),
  calendarAttemptedAt: timestamp('calendar_attempted_at', { withTimezone: true }),
  calendarError: text('calendar_error'),
  sendInvites: boolean('send_invites').notNull().default(false),
  googleEventId: text('google_event_id'), // chosen before the event is created, so retries never duplicate it
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
});

/* ---------------- Messaging (blueprint section 18). Created by migration 0019_communication. ---------------- */
/* These tables have no tenant_id yet. Adding it is part of the messaging tenant pass and needs its own migration. */

export const directMessages = pgTable('direct_messages', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  senderUsername: text('sender_username').notNull(),
  recipientUsername: text('recipient_username').notNull(),
  threadKey: text('thread_key').notNull(),
  body: text('body').notNull(),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const channels = pgTable('channels', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
}, (t) => ({ channelSlug: uniqueIndex('channels_slug_key').on(t.tenantId, t.slug) }));

export const channelMembers = pgTable('channel_members', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  channelId: integer('channel_id').notNull().references(() => channels.id),
  username: text('username').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ channelMember: uniqueIndex('channel_members_key').on(t.channelId, t.username) }));

export const channelMessages = pgTable('channel_messages', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  channelId: integer('channel_id').notNull().references(() => channels.id),
  authorUsername: text('author_username').notNull(),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

/** Internal meetings from messaging (section 18). Separate from the calendar `meetings` table; see migration 0027. */
export const internalMeetings = pgTable('internal_meetings', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  organizerUsername: text('organizer_username').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  projectId: integer('project_id').references(() => projects.id),
  videoUrl: text('video_url'),
  status: text('status').notNull().default('scheduled'), // scheduled | cancelled
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const meetingAttendees = pgTable('meeting_attendees', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  meetingId: integer('meeting_id').notNull().references(() => internalMeetings.id),
  username: text('username').notNull(),
}, (t) => ({ meetingAttendee: uniqueIndex('meeting_attendees_key').on(t.meetingId, t.username) }));

export const notificationPreferences = pgTable('notification_preferences', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  username: text('username').notNull(),
  kind: text('kind').notNull(), // direct_message | channel_message | project_message | meeting_invite | meeting_cancelled
  inApp: boolean('in_app').notNull().default(true),
  email: boolean('email').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ notificationPreference: uniqueIndex('notification_preferences_key').on(t.username, t.kind) }));

/* ---------------- Public hosts (section 22, 28, 29). Created by migration 0030_tenant_domains. ---------------- */

/** Maps a public hostname to the tenant whose site it serves. A host with no row gets no public content. */
export const tenantDomains = pgTable('tenant_domains', {
  host: text('host').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  createdAt: createdAt(),
});

/* ---------------- CMS documents: pages and site settings (blueprint section 13). Created by migration 0031_cms_documents. ---------------- */

/** A page (kind 'page', slug is its path) or the site settings (kind 'site', slug 'site'). Archiving keeps history. */
export const cmsDocuments = pgTable(
  'cms_documents',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    kind: text('kind').notNull(), // page | site
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdBy: text('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => ({ cmsDocumentSlug: uniqueIndex('cms_documents_tenant_slug_key').on(t.tenantId, t.kind, t.slug) }),
);

/** Every saved version, per language. The full document is stored, so any version can be restored. */
export const cmsDocumentRevisions = pgTable(
  'cms_document_revisions',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    documentId: integer('document_id').notNull().references(() => cmsDocuments.id),
    locale: text('locale').notNull(),
    revisionNo: integer('revision_no').notNull(),
    document: jsonb('document').notNull(),
    status: text('status').notNull(), // draft | scheduled | published | superseded
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    authoredBy: text('authored_by').notNull(),
    publishedBy: text('published_by'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => ({ cmsRevision: uniqueIndex('cms_document_revisions_key').on(t.tenantId, t.documentId, t.locale, t.revisionNo) }),
);

/** The version visitors see, one row per document and language. */
export const cmsDocumentLive = pgTable(
  'cms_document_live',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    documentId: integer('document_id').notNull().references(() => cmsDocuments.id),
    locale: text('locale').notNull(),
    revisionId: integer('revision_id').notNull().references(() => cmsDocumentRevisions.id),
    document: jsonb('document').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.tenantId, t.documentId, t.locale] }) }),
);

/* ---------------- Blog: authors, categories and articles (blueprint section 13). Created by migration 0032_blog. ---------------- */

const updatedAt = () => timestamp('updated_at', { withTimezone: true }).defaultNow().notNull();

export const blogAuthors = pgTable(
  'blog_authors',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    role: text('role'),
    bio: text('bio'),
    avatarUrl: text('avatar_url'),
    createdAt: createdAt(),
  },
  (t) => ({ blogAuthorSlug: uniqueIndex('blog_authors_tenant_slug_key').on(t.tenantId, t.slug) }),
);

export const blogCategories = pgTable(
  'blog_categories',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    createdAt: createdAt(),
  },
  (t) => ({ blogCategorySlug: uniqueIndex('blog_categories_tenant_slug_key').on(t.tenantId, t.slug) }),
);

/** An article. status: draft | scheduled | published | archived. body: ordered blocks (see blog.rules.ts). */
export const blogArticles = pgTable(
  'blog_articles',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    excerpt: text('excerpt'),
    categoryId: integer('category_id').references(() => blogCategories.id),
    authorId: integer('author_id').notNull().references(() => blogAuthors.id),
    coverImage: text('cover_image'),
    metaTitle: text('meta_title'),
    metaDescription: text('meta_description'),
    body: jsonb('body').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    status: text('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdBy: text('created_by').notNull(),
    updatedBy: text('updated_by').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ blogArticleSlug: uniqueIndex('blog_articles_tenant_slug_key').on(t.tenantId, t.slug) }),
);

/* ---------------- Content suite (blueprint section 13). Created by migration 0033_content_suite. ---------------- */

export const mediaAssets = pgTable(
  'media_assets',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    url: text('url').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    alt: text('alt').notNull().default(''),
    title: text('title'),
    folder: text('folder').notNull().default('general'),
    decorative: boolean('decorative').notNull().default(false),
    createdBy: text('created_by').notNull(),
    updatedBy: text('updated_by').notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ mediaFolder: index('media_assets_folder_idx').on(t.tenantId, t.folder) }),
);

/** A video hosted on YouTube or Vimeo, or an uploaded file. Files need a transcript. */
export const videos = pgTable('videos', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  provider: text('provider').notNull(), // youtube | vimeo | file
  providerId: text('provider_id'),
  fileUrl: text('file_url'),
  posterUrl: text('poster_url'),
  caption: text('caption'),
  transcript: text('transcript'),
  durationSeconds: integer('duration_seconds'),
  createdBy: text('created_by').notNull(),
  updatedBy: text('updated_by').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** A named group of content blocks that editors insert into pages. */
export const reusableBlocks = pgTable('reusable_blocks', {
  tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  blocks: jsonb('blocks').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
  createdBy: text('created_by').notNull(),
  updatedBy: text('updated_by').notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** A case study or portfolio record. status: draft | published | archived. */
export const caseStudies = pgTable(
  'case_studies',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    clientName: text('client_name'),
    industry: text('industry'),
    summary: text('summary').notNull(),
    challenge: text('challenge'),
    approach: text('approach'),
    outcome: text('outcome'),
    metrics: jsonb('metrics').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    technologies: jsonb('technologies').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    services: jsonb('services').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    heroUrl: text('hero_url'),
    gallery: jsonb('gallery').$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    videoId: integer('video_id').references(() => videos.id, { onDelete: 'set null' }),
    featured: boolean('featured').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    status: text('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdBy: text('created_by').notNull(),
    updatedBy: text('updated_by').notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ caseStudySlug: uniqueIndex('case_studies_tenant_slug_key').on(t.tenantId, t.slug) }),
);


/* ---------------- Abandoned enquiry recovery and live chat (blueprint section 5). Created by migration 0034_chat_and_drafts. ---------------- */

/** A started enquiry saved with the visitor's consent, so they can finish it. Personal fields are encrypted. */
export const enquiryDrafts = pgTable(
  'enquiry_drafts',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    token: text('token').notNull(),
    nameEnc: text('name_enc'),
    emailEnc: text('email_enc'),
    emailHash: text('email_hash').notNull(),
    messageEnc: text('message_enc'),
    consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('pending'), // pending | reminded | withdrawn | expired | submitted
    reminderDueAt: timestamp('reminder_due_at', { withTimezone: true }).notNull(),
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    draftToken: uniqueIndex('enquiry_drafts_token_key').on(t.token),
    draftDue: index('enquiry_drafts_due_idx').on(t.status, t.reminderDueAt),
  }),
);

/** A live chat conversation between a visitor and the team. */
export const chatSessions = pgTable(
  'chat_sessions',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    token: text('token').notNull(),
    status: text('status').notNull().default('open'), // open | closed
    handledBy: text('handled_by'),
    createdAt: createdAt(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => ({
    chatToken: uniqueIndex('chat_sessions_token_key').on(t.token),
    chatStatus: index('chat_sessions_status_idx').on(t.tenantId, t.status, t.lastMessageAt),
  }),
);

/** One message in a chat. The body is encrypted. */
export const chatMessages = pgTable(
  'chat_messages',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    sessionId: integer('session_id').notNull().references(() => chatSessions.id, { onDelete: 'cascade' }),
    author: text('author').notNull(), // visitor | agent
    bodyEnc: text('body_enc').notNull(),
    createdAt: createdAt(),
  },
  (t) => ({ chatMessageSession: index('chat_messages_session_idx').on(t.sessionId, t.id) }),
);

// Editable role grants (blueprint section 10). The hardcoded defaults in portal/client-roles.rules.ts stay as
// the baseline. A row here overrides the baseline for one role and permission within a tenant.
export const rolePermissionGrants = pgTable(
  'role_permission_grants',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    role: text('role').notNull(),
    permission: text('permission').notNull(),
    granted: boolean('granted').notNull().default(true),
    updatedBy: text('updated_by').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ rolePermission: uniqueIndex('role_permission_grants_key').on(t.tenantId, t.role, t.permission) }),
);

// Saved SEO target keywords (blueprint section 14). One row per normalised keyword per tenant.
export const seoKeywords = pgTable(
  'seo_keywords',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: serial('id').primaryKey(),
    keyword: text('keyword').notNull(),
    normalized: text('normalized').notNull(),
    targetPath: text('target_path'),
    intent: text('intent').notNull().default('informational'), // informational | commercial | transactional | navigational
    priority: text('priority').notNull().default('medium'), // high | medium | low
    status: text('status').notNull().default('active'), // active | archived
    createdBy: text('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => ({ seoKeyword: uniqueIndex('seo_keywords_tenant_normalized_key').on(t.tenantId, t.normalized) }),
);

// Landing page visits (blueprint section 15). Written by the public tracking endpoint, read by campaign results.
export const pageVisits = pgTable(
  'page_visits',
  {
    tenantId: text('tenant_id').notNull().default('default'), // tenant isolation, blueprint section 22/28/29
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    path: text('path').notNull(),
    utmSource: text('utm_source'),
    utmCampaign: text('utm_campaign'),
    visitedAt: timestamp('visited_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pageVisitPath: index('page_visits_path_idx').on(t.tenantId, t.path, t.visitedAt) }),
);

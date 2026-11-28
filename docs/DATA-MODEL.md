# Data model (blueprint section 29)

Generated from `apps/api/src/db/schema.ts` by a script, so it reflects the schema, not a hand-written guess. Regenerate it after schema changes.

Tables: 73. Seven messaging tables had no `tenant_id` column (`direct_messages`, `channels`, `internal_meetings`, `channel_members`, `channel_messages`, `meeting_attendees`, `notification_preferences`). Migration `0045` adds it, and every messaging query filters on it. `apps/api/test/tenant-schema.test.cjs` now fails if any table in the schema lacks the column. The tenant audit (`scripts/tenant-audit.cjs`) checks queries it knows about, so it is not a substitute for that test.

Not yet written, and still required by section 29: per-entity ownership model, validation rules, lifecycle and authorisation policy. This file gives the structure only.

| Table | Tenant column | Columns | Foreign keys |
|---|---|---|---|
| `users` | yes | 6 | none |
| `backup_codes` | yes | 4 | none |
| `rate_limits` | yes | 4 | none |
| `audit_events` | yes | 7 | none |
| `web_vitals` | yes | 6 | none |
| `leads` | yes | 19 | contact_id to contacts |
| `sessions` | yes | 7 | none |
| `companies` | yes | 8 | none |
| `contacts` | yes | 20 | company_id to companies, contact_id to contacts, company_id to companies |
| `activities` | yes | 9 | opportunity_id to opportunities, contact_id to contacts |
| `quotes` | yes | 21 | contact_id to contacts, opportunity_id to opportunities |
| `quote_items` | yes | 7 | quote_id to quotes |
| `invoices` | yes | 12 | contact_id to contacts, quote_id to quotes |
| `payments` | yes | 8 | invoice_id to invoices |
| `client_users` | yes | 7 | contact_id to contacts |
| `client_sessions` | yes | 4 | client_user_id to clientUsers |
| `projects` | yes | 9 | contact_id to contacts, quote_id to quotes |
| `milestones` | yes | 9 | project_id to projects |
| `deliverables` | yes | 10 | project_id to projects, milestone_id to milestones |
| `project_messages` | yes | 6 | project_id to projects |
| `support_tickets` | yes | 19 | contact_id to contacts |
| `ticket_notes` | yes | 6 | ticket_id to supportTickets |
| `kb_articles` | yes | 9 | none |
| `departments` | yes | 27 | department_id to departments, employee_id to employees |
| `work_schedules` | yes | 5 | none |
| `time_entries` | yes | 8 | employee_id to employees, project_id to projects, task_id to projectTasks |
| `announcements` | yes | 6 | none |
| `project_tasks` | yes | 13 | project_id to projects, milestone_id to milestones |
| `project_wip_limits` | yes | 9 | project_id to projects |
| `channel_performance` | yes | 11 | none |
| `nurture_steps` | yes | 25 | sequence_id to nurtureSequences, sequence_id to nurtureSequences, contact_id to contacts, contact_id to contacts |
| `project_wip_blocks` | yes | 10 | project_id to projects, task_id to projectTasks |
| `task_dependencies` | yes | 4 | task_id to projectTasks, depends_on_id to projectTasks |
| `expenses` | yes | 9 | project_id to projects |
| `project_budgets` | yes | 7 | project_id to projects |
| `lifecycle_records` | yes | 7 | none |
| `workflows` | yes | 7 | none |
| `workflow_runs` | yes | 10 | none |
| `notifications` | yes | 6 | none |
| `outbox` | yes | 8 | none |
| `webhook_endpoints` | yes | 8 | none |
| `webhook_deliveries` | yes | 12 | endpoint_id to webhookEndpoints |
| `strategic_objectives` | yes | 8 | none |
| `dashboard_layouts` | yes | 5 | none |
| `integration_events` | yes | 8 | none |
| `oauth_states` | yes | 5 | none |
| `oauth_connections` | yes | 9 | none |
| `campaigns` | yes | 10 | none |
| `consents` | yes | 8 | contact_id to contacts |
| `ai_requests` | yes | 12 | none |
| `content_revisions` | yes | 10 | none |
| `project_risks` | yes | 10 | project_id to projects |
| `change_requests` | yes | 11 | project_id to projects |
| `offboarding_items` | yes | 6 | employee_id to employees |
| `attendance_punches` | yes | 6 | employee_id to employees |
| `documents` | yes | 11 | client_contact_id to contacts, project_id to projects |
| `document_versions` | yes | 12 | document_id to documents |
| `follow_ups` | yes | 10 | contact_id to contacts, opportunity_id to opportunities |
| `analytics_reports` | yes | 5 | none |
| `performance_reviews` | yes | 8 | employee_id to employees |
| `maintenance_contracts` | yes | 12 | contact_id to contacts, project_id to projects |
| `redirects` | yes | 8 | none |
| `link_checks` | yes | 7 | none |
| `consultations` | yes | 10 | none |
| `proposal_templates` | yes | 7 | none |
| `privacy_requests` | yes | 10 | contact_id to contacts |
| `meetings` | yes | 17 | contact_id to contacts |
| `direct_messages` | **no** | 6 | none |
| `channels` | **no** | 13 | channel_id to channels, channel_id to channels |
| `internal_meetings` | **no** | 9 | project_id to projects |
| `meeting_attendees` | yes | 11 | meeting_id to internalMeetings |
| `videos` | yes | 13 | none |
| `reusable_blocks` | yes | 8 | none |

## Columns per table

### `users`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `username` | text | no |  |
| `password_hash` | text | no |  |
| `role` | text | no |  |
| `totp_secret` | text | yes |  |

### `backup_codes`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `username` | text | no |  |
| `code_hash` | text | no |  |

### `rate_limits`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `key` | text | yes | PK |
| `attempts` | integer | no |  |
| `window_start` | bigint | no |  |

### `audit_events`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | bigserial | yes | PK |
| `actor_username` | text | yes |  |
| `action` | text | no |  |
| `ip_address` | text | yes |  |
| `before` | jsonb | yes |  |
| `after` | jsonb | yes |  |

### `web_vitals`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | bigserial | yes | PK |
| `metric` | text | no |  |
| `value` | doublePrecision | no |  |
| `rating` | text | no |  |
| `path` | text | no |  |

### `leads`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `email` | text | yes |  |
| `phone` | text | yes |  |
| `budget` | text | yes |  |
| `message` | text | yes |  |
| `source` | text | yes |  |
| `utm_source` | text | yes |  |
| `utm_medium` | text | yes |  |
| `utm_campaign` | text | yes |  |
| `utm_term` | text | yes |  |
| `utm_content` | text | yes |  |
| `referral_code` | text | yes |  |
| `contact_id` | integer | yes | FK to contacts |
| `email_hash` | text | yes |  |
| `score` | integer | no |  |
| `status` | text | no |  |
| `owner` | text | yes |  |

### `sessions`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | text | yes | PK |
| `username` | text | no |  |
| `expires_at` | timestamp | no |  |
| `ip` | text | yes |  |
| `user_agent` | text | yes |  |
| `last_seen_at` | timestamp | no |  |

### `companies`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `domain` | text | yes |  |
| `industry` | text | yes |  |
| `address` | text | yes |  |
| `gstin` | text | yes |  |
| `phone` | text | yes |  |

### `contacts`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `company_id` | integer | yes | FK to companies |
| `name` | text | no |  |
| `email` | text | no |  |
| `email_hash` | text | no |  |
| `phone` | text | yes |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `company_id` | integer | yes | FK to companies |
| `title` | text | no |  |
| `stage` | text | no |  |
| `value_minor` | bigint | no |  |
| `currency` | text | no |  |
| `owner` | text | yes |  |
| `source` | text | yes |  |
| `lost_reason` | text | yes |  |
| `updated_at` | timestamp | no |  |
| `closed_at` | timestamp | yes |  |

### `activities`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `opportunity_id` | integer | yes | FK to opportunities |
| `contact_id` | integer | yes | FK to contacts |
| `kind` | text | no |  |
| `body` | text | yes |  |
| `due_at` | timestamp | yes |  |
| `done_at` | timestamp | yes |  |
| `actor` | text | yes |  |

### `quotes`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `number` | text | no |  |
| `contact_id` | integer | no | FK to contacts |
| `opportunity_id` | integer | yes | FK to opportunities |
| `status` | text | no |  |
| `currency` | text | no |  |
| `subtotal_minor` | bigint | no |  |
| `discount_bp` | integer | no |  |
| `discount_minor` | bigint | no |  |
| `tax_bp` | integer | no |  |
| `tax_minor` | bigint | no |  |
| `total_minor` | bigint | no |  |
| `notes` | text | yes |  |
| `valid_until` | timestamp | yes |  |
| `created_by` | text | no |  |
| `approved_by` | text | yes |  |
| `sent_at` | timestamp | yes |  |
| `decided_at` | timestamp | yes |  |
| `decision_note` | text | yes |  |
| `updated_at` | timestamp | no |  |

### `quote_items`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `quote_id` | integer | no | FK to quotes |
| `description` | text | no |  |
| `quantity` | integer | no |  |
| `unit_price_minor` | bigint | no |  |
| `amount_minor` | bigint | no |  |

### `invoices`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `number` | text | no |  |
| `contact_id` | integer | no | FK to contacts |
| `quote_id` | integer | yes | FK to quotes |
| `status` | text | no |  |
| `currency` | text | no |  |
| `subtotal_minor` | bigint | no |  |
| `tax_minor` | bigint | no |  |
| `total_minor` | bigint | no |  |
| `due_at` | timestamp | yes |  |
| `created_by` | text | no |  |

### `payments`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `invoice_id` | integer | no | FK to invoices |
| `kind` | text | no |  |
| `amount_minor` | bigint | no |  |
| `method` | text | yes |  |
| `reference` | text | yes |  |
| `recorded_by` | text | no |  |

### `client_users`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `email` | text | no |  |
| `password_hash` | text | no |  |
| `role` | text | no |  |
| `last_login_at` | timestamp | yes |  |

### `client_sessions`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | text | yes | PK |
| `client_user_id` | integer | no | FK to clientUsers |
| `expires_at` | timestamp | no |  |

### `projects`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `quote_id` | integer | yes | FK to quotes |
| `name` | text | no |  |
| `status` | text | no |  |
| `archived_at` | timestamp | yes |  |
| `start_date` | timestamp | yes |  |
| `due_date` | timestamp | yes |  |

### `milestones`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `title` | text | no |  |
| `position` | integer | no |  |
| `due_date` | timestamp | yes |  |
| `status` | text | no |  |
| `approved_at` | timestamp | yes |  |
| `approved_by` | text | yes |  |

### `deliverables`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `milestone_id` | integer | yes | FK to milestones |
| `title` | text | no |  |
| `file_url` | text | no |  |
| `version` | integer | no |  |
| `status` | text | no |  |
| `feedback` | text | yes |  |
| `decided_at` | timestamp | yes |  |

### `project_messages`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `author_type` | text | no |  |
| `author_name` | text | no |  |
| `body` | text | no |  |

### `support_tickets`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `number` | text | no |  |
| `contact_id` | integer | yes | FK to contacts |
| `subject` | text | no |  |
| `category` | text | no |  |
| `priority` | text | no |  |
| `status` | text | no |  |
| `assignee` | text | yes |  |
| `first_response_due_at` | timestamp | no |  |
| `first_response_at` | timestamp | yes |  |
| `resolution_due_at` | timestamp | no |  |
| `resolved_at` | timestamp | yes |  |
| `escalated_at` | timestamp | yes |  |
| `survey_token` | text | yes |  |
| `csat_score` | integer | yes |  |
| `csat_comment` | text | yes |  |
| `created_by` | text | no |  |
| `updated_at` | timestamp | no |  |

### `ticket_notes`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `ticket_id` | integer | no | FK to supportTickets |
| `author` | text | no |  |
| `kind` | text | no |  |
| `body` | text | no |  |

### `kb_articles`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `slug` | text | no |  |
| `title` | text | no |  |
| `category` | text | no |  |
| `body` | text | no |  |
| `published` | boolean | no |  |
| `author` | text | no |  |
| `updated_at` | timestamp | no |  |

### `departments`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `full_name` | text | no |  |
| `email` | text | no |  |
| `job_title` | text | no |  |
| `department_id` | integer | yes | FK to departments |
| `status` | text | no |  |
| `start_date` | text | no |  |
| `end_date` | text | yes |  |
| `weekly_capacity_hours` | integer | no |  |
| `schedule_start_minute` | integer | yes |  |
| `schedule_grace_minutes` | integer | yes |  |
| `skills` | jsonb | no |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `employee_id` | integer | no | FK to employees |
| `kind` | text | no |  |
| `start_date` | text | no |  |
| `end_date` | text | no |  |
| `days` | integer | no |  |
| `status` | text | no |  |
| `reason` | text | yes |  |
| `decided_by` | text | yes |  |
| `decided_at` | timestamp | yes |  |

### `work_schedules`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | yes | PK |
| `time_zone` | text | no |  |
| `start_minute` | integer | no |  |
| `grace_minutes` | integer | no |  |
| `updated_at` | timestamp | no |  |

### `time_entries`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `employee_id` | integer | no | FK to employees |
| `work_date` | text | no |  |
| `minutes` | integer | no |  |
| `note` | text | yes |  |
| `project_id` | integer | yes | FK to projects |
| `task_id` | integer | yes | FK to projectTasks |

### `announcements`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `title` | text | no |  |
| `body` | text | no |  |
| `pinned` | boolean | no |  |
| `author` | text | no |  |

### `project_tasks`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `parent_task_id` | integer | yes |  |
| `milestone_id` | integer | yes | FK to milestones |
| `title` | text | no |  |
| `status` | text | no |  |
| `priority` | text | no |  |
| `assignee` | text | yes |  |
| `due_date` | text | yes |  |
| `start_date` | text | yes |  |
| `position` | integer | no |  |
| `updated_at` | timestamp | no |  |

### `project_wip_limits`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `status` | text | no |  |
| `max_cards` | integer | no |  |
| `updated_at` | timestamp | no |  |
| `tenant_id` | text | no | PK |
| `quota_bytes` | bigint | no |  |
| `updated_at` | timestamp | no |  |

### `channel_performance`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `channel` | text | no |  |
| `period` | text | no |  |
| `spend_minor` | bigint | no |  |
| `revenue_minor` | bigint | no |  |
| `updated_at` | timestamp | no |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `created_at` | timestamp | no |  |

### `nurture_steps`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `sequence_id` | integer | no | FK to nurtureSequences |
| `position` | integer | no |  |
| `delay_days` | integer | no |  |
| `subject` | text | no |  |
| `body` | text | no |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `sequence_id` | integer | no | FK to nurtureSequences |
| `contact_id` | integer | no | FK to contacts |
| `next_step` | integer | no |  |
| `next_due_at` | timestamp | yes |  |
| `status` | text | no |  |
| `created_at` | timestamp | no |  |
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `plan_name` | text | no |  |
| `amount_minor` | bigint | no |  |
| `interval` | text | no |  |
| `status` | text | no |  |
| `current_period_end` | text | no |  |
| `reminder_sent_for` | text | yes |  |
| `created_at` | timestamp | no |  |

### `project_wip_blocks`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `task_id` | integer | no | FK to projectTasks |
| `from_status` | text | no |  |
| `to_status` | text | no |  |
| `limit_at_block` | integer | no |  |
| `count_at_block` | integer | no |  |
| `actor` | text | no |  |
| `created_at` | timestamp | no |  |

### `task_dependencies`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `task_id` | integer | no | FK to projectTasks |
| `depends_on_id` | integer | no | FK to projectTasks |

### `expenses`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `expense_date` | text | no |  |
| `category` | text | no |  |
| `vendor` | text | yes |  |
| `amount_minor` | bigint | no |  |
| `project_id` | integer | yes | FK to projects |
| `note` | text | yes |  |
| `recorded_by` | text | no |  |

### `project_budgets`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `category` | text | no |  |
| `amount_minor` | bigint | no |  |
| `updated_by` | text | no |  |
| `updated_at` | timestamp | no |  |

### `lifecycle_records`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `subject_type` | text | no |  |
| `subject_id` | integer | no |  |
| `stage` | text | no |  |
| `history` | jsonb | no |  |
| `updated_at` | timestamp | no |  |

### `workflows`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `trigger` | text | no |  |
| `definition` | jsonb | no |  |
| `enabled` | boolean | no |  |
| `created_by` | text | no |  |

### `workflow_runs`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `workflow_id` | integer | no |  |
| `event_key` | text | no |  |
| `status` | text | no |  |
| `input` | jsonb | no |  |
| `steps` | jsonb | no |  |
| `next_run_at` | timestamp | yes |  |
| `last_error` | text | yes |  |
| `updated_at` | timestamp | no |  |

### `notifications`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `recipient` | text | no |  |
| `title` | text | no |  |
| `body` | text | yes |  |
| `read_at` | timestamp | yes |  |

### `outbox`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `kind` | text | no |  |
| `payload` | jsonb | no |  |
| `status` | text | no |  |
| `attempts` | integer | no |  |
| `next_attempt_at` | timestamp | no |  |
| `last_error` | text | yes |  |

### `webhook_endpoints`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `url` | text | no |  |
| `description` | text | yes |  |
| `events` | jsonb | no |  |
| `secret_enc` | text | no |  |
| `enabled` | boolean | no |  |
| `created_by` | text | yes |  |

### `webhook_deliveries`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | bigserial | yes | PK |
| `endpoint_id` | integer | no | FK to webhookEndpoints |
| `event_id` | text | no |  |
| `event` | text | no |  |
| `payload` | jsonb | no |  |
| `status` | text | no |  |
| `attempts` | integer | no |  |
| `last_status_code` | integer | yes |  |
| `last_error` | text | yes |  |
| `next_attempt_at` | timestamp | no |  |
| `delivered_at` | timestamp | yes |  |

### `strategic_objectives`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `title` | text | no |  |
| `metric` | text | no |  |
| `target` | doublePrecision | no |  |
| `period_end` | timestamp | no |  |
| `created_by` | text | no |  |
| `archived_at` | timestamp | yes |  |

### `dashboard_layouts`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `username` | text | no |  |
| `layout` | jsonb | no |  |
| `updated_at` | timestamp | no |  |

### `integration_events`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | text | yes | PK |
| `provider` | text | no |  |
| `type` | text | no |  |
| `payload` | jsonb | no |  |
| `received_at` | timestamp | no |  |
| `processed_at` | timestamp | yes |  |
| `process_error` | text | yes |  |

### `oauth_states`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `state` | text | yes | PK |
| `provider` | text | no |  |
| `verifier` | text | no |  |
| `actor` | text | no |  |

### `oauth_connections`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `provider` | text | yes | PK |
| `access_token_enc` | text | yes |  |
| `refresh_token_enc` | text | yes |  |
| `expires_at` | timestamp | yes |  |
| `scopes` | text | no |  |
| `connected_by` | text | no |  |
| `connected_at` | timestamp | no |  |
| `revoked_at` | timestamp | yes |  |

### `campaigns`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `channel` | text | no |  |
| `status` | text | no |  |
| `audience` | jsonb | no |  |
| `utm_source` | text | no |  |
| `utm_medium` | text | no |  |
| `utm_campaign` | text | no |  |
| `created_by` | text | no |  |

### `consents`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `channel` | text | no |  |
| `purpose` | text | no |  |
| `status` | text | no |  |
| `source` | text | no |  |
| `recorded_at` | timestamp | no |  |

### `ai_requests`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `kind` | text | no |  |
| `risk` | text | no |  |
| `status` | text | no |  |
| `requested_by` | text | no |  |
| `approved_by` | text | yes |  |
| `input` | jsonb | no |  |
| `output` | text | yes |  |
| `model` | text | yes |  |
| `cost_micros` | bigint | no |  |
| `decided_at` | timestamp | yes |  |

### `content_revisions`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `key` | text | no |  |
| `revision_no` | integer | no |  |
| `data` | jsonb | no |  |
| `status` | text | no |  |
| `scheduled_at` | timestamp | yes |  |
| `authored_by` | text | no |  |
| `published_by` | text | yes |  |
| `published_at` | timestamp | yes |  |

### `project_risks`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `title` | text | no |  |
| `likelihood` | integer | no |  |
| `impact` | integer | no |  |
| `status` | text | no |  |
| `owner` | text | yes |  |
| `mitigation` | text | yes |  |
| `updated_at` | timestamp | no |  |

### `change_requests`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `project_id` | integer | no | FK to projects |
| `title` | text | no |  |
| `description` | text | yes |  |
| `budget_impact_minor` | bigint | no |  |
| `scope_impact` | text | yes |  |
| `status` | text | no |  |
| `requested_by` | text | no |  |
| `decided_by` | text | yes |  |
| `decided_at` | timestamp | yes |  |

### `offboarding_items`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `employee_id` | integer | no | FK to employees |
| `item` | text | no |  |
| `completed_by` | text | no |  |
| `completed_at` | timestamp | no |  |

### `attendance_punches`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `employee_id` | integer | no | FK to employees |
| `kind` | text | no |  |
| `at` | timestamp | no |  |
| `recorded_by` | text | no |  |

### `documents`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `title` | text | no |  |
| `category` | text | no |  |
| `visibility` | text | no |  |
| `retention_policy` | text | no |  |
| `legal_hold` | boolean | no |  |
| `client_contact_id` | integer | yes | FK to contacts |
| `project_id` | integer | yes | FK to projects |
| `created_by` | text | no |  |
| `deleted_at` | timestamp | yes |  |

### `document_versions`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `document_id` | integer | no | FK to documents |
| `version_no` | integer | no |  |
| `storage_key` | text | no |  |
| `mime_type` | text | no |  |
| `size_bytes` | bigint | no |  |
| `sha256` | text | no |  |
| `status` | text | no |  |
| `uploaded_by` | text | no |  |
| `decided_by` | text | yes |  |
| `decided_at` | timestamp | yes |  |

### `follow_ups`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `opportunity_id` | integer | yes | FK to opportunities |
| `owner` | text | no |  |
| `due_at` | timestamp | no |  |
| `note` | text | yes |  |
| `status` | text | no |  |
| `reminder_sent_at` | timestamp | yes |  |
| `created_by` | text | no |  |

### `analytics_reports`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `definition` | jsonb | no |  |
| `created_by` | text | no |  |

### `performance_reviews`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `employee_id` | integer | no | FK to employees |
| `period` | text | no |  |
| `rating` | integer | no |  |
| `strengths` | text | yes |  |
| `growth_areas` | text | yes |  |
| `reviewer` | text | no |  |

### `maintenance_contracts`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | no | FK to contacts |
| `project_id` | integer | yes | FK to projects |
| `name` | text | no |  |
| `tier` | text | no |  |
| `start_date` | text | no |  |
| `end_date` | text | no |  |
| `monthly_fee_minor` | bigint | no |  |
| `hours_per_month` | integer | no |  |
| `status` | text | no |  |
| `created_by` | text | no |  |

### `redirects`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `from_path` | text | no |  |
| `to_path` | text | no |  |
| `status_code` | integer | no |  |
| `active` | boolean | no |  |
| `created_by` | text | no |  |
| `updated_at` | timestamp | no |  |

### `link_checks`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `path` | text | no |  |
| `status_code` | integer | yes |  |
| `ok` | boolean | no |  |
| `error` | text | yes |  |
| `checked_at` | timestamp | no |  |

### `consultations`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `email` | text | yes |  |
| `phone` | text | yes |  |
| `email_hash` | text | yes |  |
| `topic` | text | yes |  |
| `starts_at` | timestamp | no |  |
| `status` | text | no |  |
| `updated_at` | timestamp | no |  |

### `proposal_templates`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `body` | text | no |  |
| `active` | boolean | no |  |
| `created_by` | text | no |  |
| `updated_at` | timestamp | no |  |

### `privacy_requests`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `kind` | text | no |  |
| `status` | text | no |  |
| `email_hash` | text | no |  |
| `email_enc` | text | no |  |
| `contact_id` | integer | yes | FK to contacts |
| `note` | text | yes |  |
| `handled_by` | text | yes |  |
| `handled_at` | timestamp | yes |  |

### `meetings`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `contact_id` | integer | yes | FK to contacts |
| `title` | text | no |  |
| `starts_at` | timestamp | no |  |
| `ends_at` | timestamp | no |  |
| `location` | text | yes |  |
| `attendees` | text | yes |  |
| `description` | text | yes |  |
| `calendar_id` | text | yes |  |
| `calendar_sync_state` | text | no |  |
| `calendar_attempts` | integer | no |  |
| `calendar_attempted_at` | timestamp | yes |  |
| `calendar_error` | text | yes |  |
| `send_invites` | boolean | no |  |
| `google_event_id` | text | yes |  |
| `created_by` | text | no |  |

### `direct_messages`

| Column | Type | Null | Key |
|---|---|---|---|
| `id` | serial | yes | PK |
| `sender_username` | text | no |  |
| `recipient_username` | text | no |  |
| `thread_key` | text | no |  |
| `body` | text | no |  |
| `read_at` | timestamp | yes |  |

### `channels`

| Column | Type | Null | Key |
|---|---|---|---|
| `id` | serial | yes | PK |
| `slug` | text | no |  |
| `name` | text | no |  |
| `description` | text | no |  |
| `created_by` | text | no |  |
| `id` | serial | yes | PK |
| `channel_id` | integer | no | FK to channels |
| `username` | text | no |  |
| `joined_at` | timestamp | no |  |
| `id` | serial | yes | PK |
| `channel_id` | integer | no | FK to channels |
| `author_username` | text | no |  |
| `body` | text | no |  |

### `internal_meetings`

| Column | Type | Null | Key |
|---|---|---|---|
| `id` | serial | yes | PK |
| `title` | text | no |  |
| `organizer_username` | text | no |  |
| `starts_at` | timestamp | no |  |
| `duration_minutes` | integer | no |  |
| `project_id` | integer | yes | FK to projects |
| `video_url` | text | yes |  |
| `status` | text | no |  |
| `cancelled_at` | timestamp | yes |  |

### `meeting_attendees`

| Column | Type | Null | Key |
|---|---|---|---|
| `id` | serial | yes | PK |
| `meeting_id` | integer | no | FK to internalMeetings |
| `username` | text | no |  |
| `id` | serial | yes | PK |
| `username` | text | no |  |
| `kind` | text | no |  |
| `in_app` | boolean | no |  |
| `email` | boolean | no |  |
| `updated_at` | timestamp | no |  |
| `host` | text | yes | PK |
| `tenant_id` | text | no |  |

### `videos`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `title` | text | no |  |
| `provider` | text | no |  |
| `provider_id` | text | yes |  |
| `file_url` | text | yes |  |
| `poster_url` | text | yes |  |
| `caption` | text | yes |  |
| `transcript` | text | yes |  |
| `duration_seconds` | integer | yes |  |
| `created_by` | text | no |  |
| `updated_by` | text | no |  |
| `updated_at` | timestamp | no |  |

### `reusable_blocks`

| Column | Type | Null | Key |
|---|---|---|---|
| `tenant_id` | text | no |  |
| `id` | serial | yes | PK |
| `name` | text | no |  |
| `description` | text | yes |  |
| `blocks` | jsonb | no |  |
| `created_by` | text | no |  |
| `updated_by` | text | no |  |
| `updated_at` | timestamp | no |  |

## Blueprint section 29 entity mapping

The blueprint lists these entities. Each is held by the table below rather than a separate table with the same name, so no table is left unused. Phase 01 comments in `apps/api/src/db/schema.ts` describe the same plan.

| Blueprint entity | Held by | Notes |
|---|---|---|
| Users | `users` | Admin and staff accounts |
| Roles | `users.role`, `role_permission_grants` | Baseline roles in `portal/client-roles.rules.ts`; tenant overrides in `role_permission_grants` |
| Permissions | `role_permission_grants` and `canPerform` | Grant overrides per tenant and role; baseline is code |
| Memberships | `client_users` | Client users belonging to a client company |
| Organizations | `companies` | Client organisations, tenant-scoped |
| Clients | `companies` and `client_users` | |
| Leads, Contacts | `leads`, `contacts` | |
| Opportunities | `opportunities` | |
| Services | `apps/api/src/services-catalogue` | Catalogue held as content with publish state |
| Proposals, Quotations | `proposal_templates`, `quotes`, `quote_items` | |
| Contracts | `quotes` (accepted) and `documents` | An accepted quote is the contract of record |
| Invoices, Payments | `invoices`, `payments` | |
| Projects, Milestones, Tasks | `projects`, `milestones`, `project_tasks` | |
| Deliverables | `deliverables` | |
| Files | `documents`, `document_versions` | |
| Conversations | `project_messages`, `channels` | |
| Comments | `project_messages`, `ticket_notes` | |
| Support tickets | `support_tickets`, `ticket_notes` | |
| Employees, Departments, Time entries, Expenses | `employees`, `departments`, `time_entries`, `expenses` | |
| Campaigns, Content pages, Blog articles | `campaigns`, `cms` tables, `kb_articles` | |
| Workflows, Notifications, Audit events | `workflows`, `notifications`, `audit_events` | |
| AI interactions | `ai_requests` | |
| Integrations | `oauth_connections`, `integration_events` | |

-- Tenant isolation (blueprint sections 22, 28, 29). Existing rows are placed in the 'default' tenant.
-- Every table gets tenant_id, with an index so tenant-filtered queries stay fast.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "backup_codes" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "rate_limits" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "web_vitals" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "content_entries" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "quote_items" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "client_users" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "client_sessions" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "milestones" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "deliverables" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "project_messages" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "kb_articles" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "time_entries" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "project_tasks" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "project_budgets" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "lifecycle_records" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "webhook_endpoints" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "webhook_deliveries" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "strategic_objectives" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "dashboard_layouts" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "integration_events" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "oauth_states" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "oauth_connections" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "ai_requests" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "content_revisions" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "project_risks" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "change_requests" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "offboarding_items" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "follow_ups" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "analytics_reports" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "performance_reviews" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "maintenance_contracts" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "redirects" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "link_checks" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "consultations" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "proposal_templates" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE "privacy_requests" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_tenant_idx" ON "users" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "backup_codes_tenant_idx" ON "backup_codes" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rate_limits_tenant_idx" ON "rate_limits" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_tenant_idx" ON "audit_events" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_vitals_tenant_idx" ON "web_vitals" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_entries_tenant_idx" ON "content_entries" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_tenant_idx" ON "leads" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessions_tenant_idx" ON "sessions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "companies_tenant_idx" ON "companies" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contacts_tenant_idx" ON "contacts" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunities_tenant_idx" ON "opportunities" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activities_tenant_idx" ON "activities" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "quotes_tenant_idx" ON "quotes" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "quote_items_tenant_idx" ON "quote_items" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_tenant_idx" ON "invoices" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_tenant_idx" ON "payments" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_users_tenant_idx" ON "client_users" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_sessions_tenant_idx" ON "client_sessions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_tenant_idx" ON "projects" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "milestones_tenant_idx" ON "milestones" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "deliverables_tenant_idx" ON "deliverables" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_messages_tenant_idx" ON "project_messages" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_tenant_idx" ON "support_tickets" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ticket_notes_tenant_idx" ON "ticket_notes" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kb_articles_tenant_idx" ON "kb_articles" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "departments_tenant_idx" ON "departments" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "employees_tenant_idx" ON "employees" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leave_requests_tenant_idx" ON "leave_requests" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "time_entries_tenant_idx" ON "time_entries" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "announcements_tenant_idx" ON "announcements" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_tasks_tenant_idx" ON "project_tasks" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_dependencies_tenant_idx" ON "task_dependencies" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expenses_tenant_idx" ON "expenses" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_budgets_tenant_idx" ON "project_budgets" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lifecycle_records_tenant_idx" ON "lifecycle_records" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflows_tenant_idx" ON "workflows" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflow_runs_tenant_idx" ON "workflow_runs" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_tenant_idx" ON "notifications" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "outbox_tenant_idx" ON "outbox" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_endpoints_tenant_idx" ON "webhook_endpoints" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_deliveries_tenant_idx" ON "webhook_deliveries" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "strategic_objectives_tenant_idx" ON "strategic_objectives" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dashboard_layouts_tenant_idx" ON "dashboard_layouts" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "integration_events_tenant_idx" ON "integration_events" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "oauth_states_tenant_idx" ON "oauth_states" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "oauth_connections_tenant_idx" ON "oauth_connections" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaigns_tenant_idx" ON "campaigns" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "consents_tenant_idx" ON "consents" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_requests_tenant_idx" ON "ai_requests" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_revisions_tenant_idx" ON "content_revisions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_risks_tenant_idx" ON "project_risks" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "change_requests_tenant_idx" ON "change_requests" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offboarding_items_tenant_idx" ON "offboarding_items" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "attendance_punches_tenant_idx" ON "attendance_punches" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_tenant_idx" ON "documents" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_versions_tenant_idx" ON "document_versions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "follow_ups_tenant_idx" ON "follow_ups" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analytics_reports_tenant_idx" ON "analytics_reports" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "performance_reviews_tenant_idx" ON "performance_reviews" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "maintenance_contracts_tenant_idx" ON "maintenance_contracts" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "redirects_tenant_idx" ON "redirects" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "link_checks_tenant_idx" ON "link_checks" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "consultations_tenant_idx" ON "consultations" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_templates_tenant_idx" ON "proposal_templates" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "privacy_requests_tenant_idx" ON "privacy_requests" ("tenant_id");
--> statement-breakpoint
-- Known follow-up: content_entries is keyed by key alone. A per-tenant key needs a composite
-- primary key (tenant_id, key), which changes the upsert target and is done in a reviewed step.

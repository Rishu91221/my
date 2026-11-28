#!/usr/bin/env node
/**
 * Maps the source code against the Nova Horizon blueprint, section by section.
 *
 * What it measures: whether source for each blueprint item EXISTS. Nothing is run. There is no database,
 * no browser, and no network use. Each check is one of:
 *   strong  - a file exists (F), a file contains a pattern (FC), or a table is declared in the schema (T)
 *   weak    - a pattern appears in code (R). Weak because a name can appear without the feature behind it.
 * Pattern searches skip copy and content files (the marketing text), so a word in a glossary cannot count
 * as a feature. A pass means "there is code for this", not "this works". Multilingual items are excluded.
 *
 * Usage: node scripts/audit/blueprint-coverage.cjs [--json] [--section N]
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const API = path.join(root, 'apps', 'api', 'src');
const WEB = path.join(root, 'apps', 'web', 'src');
const DOCS = path.join(root, 'docs');
const SCRIPTS = path.join(root, 'scripts');
const TESTS = path.join(root, 'apps', 'api', 'test');
const E2E = path.join(root, 'apps', 'web', 'e2e');

/** Copy, content and catalogue data are not features. They are excluded from pattern search. */
const DATA_PATH = /(\/content\/|\/copy[.\/]|glossary|service-details|service-records|industry-records|services-extra|site-data|\.test\.)/;

function listFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', '.next'].includes(e.name)) listFiles(p, out); }
    else out.push(p);
  }
  return out;
}
const cache = new Map();
function corpus(dirs, { includeData = false } = {}) {
  const key = `${dirs.join('|')}#${includeData}`;
  if (!cache.has(key)) {
    const texts = [];
    for (const d of dirs) {
      for (const f of listFiles(d)) {
        if (!/\.(ts|tsx|cjs|js|sql|json)$/.test(f)) continue;
        if (!includeData && DATA_PATH.test(f)) continue;
        texts.push(fs.readFileSync(f, 'utf8'));
      }
    }
    cache.set(key, texts);
  }
  return cache.get(key);
}
const SCHEMA = fs.readFileSync(path.join(API, 'db', 'schema.ts'), 'utf8');
const safe = (fn) => { try { return !!fn(); } catch { return false; } };

/** strong: a file exists under any given path. */
const F = (...ps) => ({ kind: 'strong', text: ps.join(' | '), ok: () => ps.some((p) => fs.existsSync(path.join(root, p))) });
/** strong: a file exists and contains a pattern. */
const FC = (p, re, label) => ({ kind: 'strong', text: label, ok: () => fs.existsSync(path.join(root, p)) && re.test(fs.readFileSync(path.join(root, p), 'utf8')) });
/** strong: a table is declared in the schema. */
const T = (name) => ({ kind: 'strong', text: `table ${name}`, ok: () => new RegExp(`pgTable\\(\\s*'${name}'`).test(SCHEMA) });
/** weak: a pattern appears in code under the given directories. Copy and content files are skipped. */
/** strong: a table is mapped to an existing table (or module directory) that holds the entity. See docs/DATA-MODEL.md. */
const TM = (name, tables, dirs = []) => ({ kind: "strong", text: `entity ${name} -> ${[...tables, ...dirs].join(" | ")}`, ok: () => tables.some((t) => new RegExp(`pgTable\\(\\s*'${t}'`).test(SCHEMA)) || dirs.some((d) => fs.existsSync(path.join(root, d))) });
const R = (re, dirs, label, opts) => ({ kind: 'weak', text: label ?? re.toString(), ok: () => corpus(dirs, opts).some((t) => re.test(t)) });
/** weak: a pattern appears in catalogue data (slugs). */
const D = (re, label) => R(re, [API, WEB], label, { includeData: true });

const A = [API];
const W = [WEB];
const AW = [API, WEB];

/** Blueprint service names mapped to the slug the code actually uses. */
const SERVICE_SLUGS = {
  'website-development': 'website', 'web-application-development': 'web-app', 'e-commerce-development': 'e-commerce',
  'mobile-application-development': 'mobile-application', 'android-development': 'mobile-android', 'ios-development': 'mobile-ios',
  'cross-platform-development': 'mobile-cross-platform', 'desktop-software-development': 'desktop', 'saas-platform-development': 'saas',
  'enterprise-software': 'enterprise-software', 'crm-development': 'crm', 'erp-development': 'erp', 'hrms-lms': 'hrms-lms',
  'custom-dashboards': 'custom-dashboards', 'ai-application-development': 'ai-applications', 'ai-agents-automation': 'ai-agents',
  'api-development-integration': 'api-integration', 'ui-ux-design': 'ui-ux-design', 'product-design': 'product-design',
  'branding-digital-identity': 'branding', 'seo-technical-seo': 'seo', 'digital-marketing': 'digital-marketing',
  'cloud-engineering': 'cloud', 'devops-deployment': 'devops', 'database-engineering': 'database', 'cybersecurity': 'cybersecurity',
  'software-testing-qa': 'qa', 'maintenance-support': 'maintenance', 'legacy-software-modernization': 'legacy-modernization',
};
const INDUSTRY_SLUGS = {
  startups: 'startups', 'small-medium-businesses': 'small-and-medium-businesses', 'large-enterprises': 'large-enterprises',
  'finance-fintech': 'finance-fintech', healthcare: 'healthcare', education: 'education', retail: 'retail', 'e-commerce': 'e-commerce',
  'real-estate': 'real-estate', manufacturing: 'manufacturing', logistics: 'logistics', hospitality: 'hospitality',
  'media-entertainment': 'media-entertainment', 'professional-services': 'professional-services', 'government-public-sector': 'government-public-sector',
};
const slugCheck = (slug) => D(new RegExp(`slug: ["']${slug}["']`), `slug ${slug}`);

const SECTIONS = [
  { n: 1, title: 'Brand identity and design system', checks: [
    F('apps/web/src/lib/theme.ts'), F('apps/web/src/components/ui/Button.tsx'), F('apps/web/src/components/ui/Card.tsx'),
    F('apps/web/public/logo.svg', 'apps/web/src/app/icon.svg'), F('apps/web/src/components/brand/icons.tsx'),
    FC('apps/web/src/app/globals.css', /prefers-color-scheme|data-theme/, 'dark and light themes in CSS'), F('apps/web/src/lib/motion.ts'),
    F('apps/web/src/lib/use-reduced-motion.ts'), F('apps/web/src/components/ui/Skeleton.tsx'), F('apps/web/src/components/ui/EmptyState.tsx'),
    F('apps/web/src/components/ui/ErrorState.tsx'), F('apps/web/src/lib/contrast.ts'), F('apps/web/src/components/effects/Reveal.tsx'),
    FC('apps/web/src/app/globals.css', /--brand-/, 'design tokens as CSS variables'),
  ] },
  { n: 2, title: 'Public website', checks: [
    F('apps/web/src/app/page.tsx'), F('apps/web/src/app/about/page.tsx'), F('apps/web/src/app/team/page.tsx'), F('apps/web/src/app/services/page.tsx'),
    F('apps/web/src/app/services/[slug]/page.tsx'), F('apps/web/src/app/industries/page.tsx'), F('apps/web/src/app/work/page.tsx'),
    F('apps/web/src/app/case-studies/page.tsx'), F('apps/web/src/app/blog/page.tsx'), F('apps/web/src/app/faq/page.tsx'), F('apps/web/src/app/contact/page.tsx'),
    F('apps/web/src/app/careers/page.tsx'), F('apps/web/src/app/partnership/page.tsx'),
    F('apps/web/src/app/privacy-policy/page.tsx'), F('apps/web/src/app/terms-of-service/page.tsx'), F('apps/web/src/app/cookie-policy/page.tsx'),
    F('apps/web/src/components/marketing/NewsletterForm.tsx'), F('apps/web/src/app/search/page.tsx'), F('apps/web/src/components/layout/Header.tsx'),
    F('apps/web/src/app/pricing/page.tsx'), F('apps/web/src/app/guides/page.tsx'), F('apps/web/src/app/glossary/page.tsx'),
    F('apps/web/src/components/layout/MobileBar.tsx'), F('apps/web/src/app/process/page.tsx'), F('apps/web/src/components/marketing/TechStackFilter.tsx'),
    F('apps/web/src/app/sitemap/page.tsx'),
  ], out: ['Multilingual support (excluded by owner)'] },
  { n: 3, title: 'Service catalogue (29 blueprint services)', checks: [
    F('apps/api/src/services-catalogue/catalogue.service.ts'), F('apps/api/src/services-catalogue/service-records.ts'),
    F('apps/web/src/app/services/[slug]/page.tsx'), F('apps/web/src/components/catalogue/CatalogueServiceView.tsx'),
    ...Object.values(SERVICE_SLUGS).map(slugCheck),
  ] },
  { n: 4, title: 'Industry solutions (15 sectors)', checks: [
    F('apps/web/src/app/industries/[slug]/page.tsx'), F('apps/api/src/services-catalogue/industry-records.ts'),
    ...Object.values(INDUSTRY_SLUGS).map(slugCheck),
  ] },
  { n: 5, title: 'Customer acquisition engine', checks: [
    F('apps/web/src/app/contact/page.tsx'), F('apps/web/src/app/tools/consultant/page.tsx'), F('apps/web/src/app/tools/estimator/page.tsx'),
    F('apps/api/src/scope/scope.rules.ts'), F('apps/api/src/consultations/consultations.service.ts'), F('apps/web/src/app/book/page.tsx'),
    F('apps/api/src/crm/lead-score.ts'), F('apps/api/src/leads/utm.rules.ts'), F('apps/api/src/enquiry-drafts/enquiry-drafts.service.ts'),
    F('apps/api/src/followups/followups.service.ts'), F('apps/api/src/integrations/whatsapp/whatsapp.service.ts'),
    F('apps/web/src/components/chat/LiveChatWidget.tsx'), F('apps/api/src/chat/chat.service.ts'),
    R(/proposal[_ -]?request|requestProposal/i, AW, 'proposal request'), R(/budgetEstimat|budget_estimat|estimat\w*budget/i, AW, 'budget estimator'),
    R(/recommendService|serviceRecommend|service_recommend/i, AW, 'service recommendation engine'), R(/campaign_?id|utm_campaign/i, A, 'campaign tracking'),
    R(/conversion/i, A, 'conversion tracking'), R(/handover|handed_?to|humanHandover/i, AW, 'human sales handover'),
    R(/autoReply|auto_?repl|automatedReply|reminderEmail/i, A, 'automated email responses'),
  ] },
  { n: 6, title: 'CRM', checks: [
    F('apps/api/src/crm/crm.service.ts'), T('contacts'), T('companies'), T('leads'), T('opportunities'), T('activities'),
    F('apps/web/src/app/admin/dashboard/crm/page.tsx'), R(/leads\/:id\/assign/, A, 'lead assignment endpoint'),
    R(/follow_?ups?|followUps?/i, A, 'follow-up scheduling'), F('apps/web/src/app/admin/dashboard/crm/segments/page.tsx'),
    R(/forecast/i, A, 'sales forecasting'), R(/proposal.*track|quote.*status/i, A, 'proposal tracking'),
    F('apps/web/src/app/admin/dashboard/crm/lost/page.tsx'), F('apps/api/src/lifecycle/lifecycle.service.ts'),
    F('apps/web/src/app/admin/dashboard/crm-reports/page.tsx'), R(/contacts\/duplicates/, A, 'duplicate detection'), R(/contacts\/:id/, A, 'contact profile'),
  ] },
  { n: 7, title: 'Sales and commercial management', checks: [
    T('quotes'), T('quote_items'), T('invoices'), T('payments'), T('subscriptions'), T('expenses'), T('project_budgets'),
    F('apps/api/src/sales/sales.service.ts'), F('apps/api/src/finance/finance.service.ts'), F('apps/api/src/subscriptions/subscriptions.service.ts'),
    F('apps/api/src/integrations/payments/razorpay.service.ts'), F('apps/web/src/app/admin/dashboard/proposal-templates/page.tsx'),
    F('apps/api/src/proposals/proposal-templates.service.ts'), R(/refund/i, A, 'refund management'), R(/discount/i, A, 'discounts'),
    R(/milestone.*pric|pricing.*milestone/i, A, 'milestone-based pricing'), R(/taxBp/, A, 'tax rate on quotes and invoices (no tax settings table)'),
    R(/electronic.?signature|esign|docusign|signature_request/i, AW, 'electronic signature integration'), R(/negotiat/i, AW, 'negotiation tracking'),
    R(/contract/i, A, 'contract management'), F('apps/web/src/app/admin/dashboard/reports/page.tsx'), R(/profitab/i, A, 'profitability reports'),
    R(/csv/i, [path.join(API, 'finance')], 'financial exports (CSV)'),
  ] },
  { n: 8, title: 'Client portal', checks: [
    T('client_users'), T('client_sessions'), F('apps/api/src/portal/portal.service.ts'), F('apps/web/src/app/portal/login/page.tsx'),
    F('apps/web/src/app/portal/page.tsx'), F('apps/web/src/app/portal/company/page.tsx'), F('apps/web/src/app/portal/team/page.tsx'),
    F('apps/web/src/app/portal/projects/[id]/page.tsx'), F('apps/web/src/app/portal/invoices/page.tsx'), F('apps/web/src/app/portal/quotes/page.tsx'),
    F('apps/web/src/app/portal/support/page.tsx'), F('apps/web/src/app/portal/notifications/page.tsx'), F('apps/web/src/app/portal/meetings/page.tsx'),
    F('apps/web/src/app/portal/account/page.tsx'), F('apps/api/src/portal/client-role.guard.ts'),
    R(/designApproval|developmentApproval|approval/i, [path.join(API, 'portal')], 'design and development approvals'),
    R(/versionNo|version_no|fileVersion|file_version/i, A, 'file version history'),
  ] },
  { n: 9, title: 'Project management', checks: [
    T('projects'), T('project_tasks'), T('milestones'), T('deliverables'), T('task_dependencies'), T('project_budgets'), T('project_risks'), T('change_requests'), T('project_wip_limits'),
    F('apps/web/src/app/admin/dashboard/projects/[id]/page.tsx'), F('apps/web/src/app/admin/dashboard/projects/[id]/calendar/page.tsx'),
    F('apps/web/src/app/admin/dashboard/projects/[id]/timeline/page.tsx'), F('apps/web/src/lib/gantt.ts'), F('apps/web/src/lib/workload.ts'),
    F('apps/web/src/app/admin/dashboard/team/allocation/page.tsx'), F('apps/web/src/app/admin/dashboard/projects/archive/page.tsx'),
    F('apps/api/src/projects/archive.rules.ts'), R(/templateId|project_templates|projectTemplate/i, A, 'project templates'),
    R(/parentTaskId|parent_task_id|subtask/i, AW, 'subtasks'), R(/completionReport|completion_report/i, AW, 'project completion report'),
  ] },
  { n: 10, title: 'Team and workforce management', checks: [
    T('employees'), T('departments'), T('leave_requests'), T('work_schedules'), T('time_entries'), T('attendance_punches'), T('announcements'), T('offboarding_items'), T('performance_reviews'),
    F('apps/web/src/app/admin/dashboard/people/page.tsx'), F('apps/web/src/app/admin/dashboard/attendance/page.tsx'), F('apps/api/src/workforce/skills.rules.ts'),
    F('apps/web/src/app/admin/dashboard/performance/page.tsx'), R(/onboard/i, AW, 'employee onboarding'),
    R(/permissionKeys|permissions:|rolePermission/i, AW, 'permission management'), R(/workload/i, AW, 'workload analytics'),
  ] },
  { n: 11, title: 'Executive administration', checks: [
    F('apps/api/src/executive/executive.service.ts'), F('apps/web/src/app/admin/dashboard/executive/page.tsx'), T('strategic_objectives'), T('dashboard_layouts'),
    F('apps/web/src/app/admin/dashboard/analytics/page.tsx'), R(/operational.?alert|alerts\b/i, A, 'operational alerts'), R(/csv/i, [path.join(API, 'analytics'), path.join(API, 'security'), path.join(API, 'executive')], 'data exports (CSV)'),
    R(/retentionRate|retentionPct|retentionSummary|customer_retention|retention_rate/i, A, 'customer retention metric'), R(/departmentPerformance|department_performance|departmentRows|DepartmentRow/i, A, 'department performance'),
  ] },
  { n: 12, title: 'Support and customer success', checks: [
    T('support_tickets'), T('ticket_notes'), T('kb_articles'), T('maintenance_contracts'), F('apps/api/src/support/sla.ts'),
    F('apps/web/src/app/survey/[token]/page.tsx'), F('apps/web/src/app/admin/dashboard/support/analytics/page.tsx'), F('apps/api/src/feedback/feedback.service.ts'),
    F('apps/api/src/maintenance/maintenance.service.ts'), R(/escalat/i, A, 'ticket escalation'), R(/supportReply|support_reply/i, AW, 'AI support assistant'),
    R(/csat|satisfactionSurvey|survey_responses/i, AW, 'customer satisfaction surveys'), F('apps/web/src/app/admin/dashboard/support/page.tsx'),
  ] },
  { n: 13, title: 'CMS', checks: [
    T('content_revisions'), T('reusable_blocks'), T('videos'), F('apps/web/src/components/cms/PageBuilder.tsx'), F('apps/web/src/components/cms/PageRenderer.tsx'),
    F('apps/web/src/components/content/BlockEditor.tsx'), F('apps/web/src/app/admin/dashboard/blog/page.tsx'), F('apps/web/src/app/admin/dashboard/case-studies/page.tsx'),
    F('apps/web/src/app/admin/dashboard/media/page.tsx'), F('apps/api/src/media/media.service.ts'), F('apps/web/src/app/preview/page.tsx'),
    R(/landing/i, [path.join(WEB, 'components', 'cms'), path.join(WEB, 'app')], 'landing page builder (in CMS)'), R(/scheduledAt|scheduled_at|publishAt/i, AW, 'content scheduling'),
    R(/status.*draft|draft.*publish/i, AW, 'draft and publishing workflow'), R(/revision/i, AW, 'revision history'),
    R(/authorId|author_id|authorName/i, AW, 'author management'), R(/categor/i, AW, 'article categories'),
  ] },
  { n: 14, title: 'SEO and digital growth', checks: [
    F('apps/web/src/app/sitemap.ts'), F('apps/web/src/app/robots.ts'), F('apps/api/src/seo/structured-data.rules.ts'), F('apps/api/src/seo/seo.service.ts'),
    T('redirects'), T('link_checks'), F('apps/api/src/integrations/google/search-console.rules.ts'), F('apps/api/src/integrations/google/google-analytics.rules.ts'),
    F('apps/api/src/seo/seo-report.module.ts'), F('apps/web/src/components/telemetry/WebVitals.tsx'), T('web_vitals'), F('apps/web/src/app/locations/[slug]/page.tsx'),
    R(/canonical/i, AW, 'canonical URLs'), R(/metaTitle|meta_title/, AW, 'meta title management'), R(/openGraph|og:title/, W, 'Open Graph metadata'),
    R(/BreadcrumbList|breadcrumb/i, AW, 'breadcrumb markup'), R(/altText|alt_text|\balt=/, W, 'image alt text'), R(/keyword_?research|keywordResearch|targetKeyword|seoKeywords|seo_keywords|KeywordCoverage/i, AW, 'keyword research'),
    R(/indexing/i, AW, 'indexing monitoring'),
  ], out: ['International SEO and hreflang (multilingual, excluded by owner)'] },
  { n: 15, title: 'Marketing automation', checks: [
    T('campaigns'), T('consents'), T('nurture_sequences'), T('nurture_steps'), T('nurture_enrollments'), T('channel_performance'),
    F('apps/api/src/marketing/marketing.service.ts'), F('apps/api/src/marketing/referral.rules.ts'), R(/leadFunnel/, A, 'lead funnel analytics'),
    F('apps/web/src/app/admin/dashboard/marketing/roi/page.tsx'), F('apps/web/src/app/admin/dashboard/marketing/nurture/page.tsx'), F('apps/web/src/app/admin/dashboard/campaigns/page.tsx'),
    R(/unsubscribe/i, AW, 'unsubscribe management'), R(/socialChannel|social_integration|linkedin|facebook/i, AW, 'social media integrations'),
    R(/re-?engage|winBack|win_back|lapsed/i, AW, 'customer re-engagement'), R(/attribut/i, A, 'attribution reporting'), R(/landingPage|landing_page/i, AW, 'landing page campaigns'),
  ] },
  { n: 16, title: 'AI and intelligence', checks: [
    T('ai_requests'), F('apps/api/src/ai/ai.tasks.rules.ts'), F('apps/api/src/ai/ai.service.ts'), F('apps/api/src/ai/anthropic.provider.ts'), F('apps/api/src/ai/ai-public.controller.ts'),
    F('apps/web/src/app/admin/dashboard/ai-tasks/page.tsx'), F('apps/web/src/app/admin/dashboard/ai/page.tsx'),
    R(/lead_qualification/, A, 'AI lead qualification'), R(/project_brief/, A, 'AI project brief generation'), R(/project_risk/, A, 'AI project risk detection'),
    R(/report_generation/, A, 'AI report generation'), R(/summarise_meeting|summarize_meeting/, A, 'AI meeting summaries'),
    R(/analytics_question/, A, 'natural-language analytics queries'), R(/knowledge_answer/, A, 'AI knowledge assistant'), R(/costMicros/, A, 'AI usage and cost monitoring'),
    R(/seo_assist/, A, 'AI SEO assistance'), R(/resource_recommend/, A, 'AI resource recommendations'), R(/content_assist/, A, 'AI content assistance'),
    R(/draft_proposal/, A, 'AI proposal assistance'), R(/status.*approved|requires.*approv|four.?eyes/i, A, 'human approval for sensitive actions'),
  ] },
  { n: 17, title: 'Workflow automation engine', checks: [
    T('workflows'), T('workflow_runs'), F('apps/api/src/workflows/workflow.rules.ts'), F('apps/api/src/workflows/workflows.service.ts'),
    F('apps/web/src/app/admin/dashboard/workflows/page.tsx'), F('apps/api/src/webhooks/webhooks.service.ts'), T('webhook_endpoints'), T('webhook_deliveries'),
    R(/retry|retries/i, A, 'retry handling'), R(/schedule/i, A, 'scheduled workflows'), R(/conditional|condition/i, A, 'conditional logic'),
    R(/trigger/i, A, 'trigger management'), R(/approval/i, A, 'approval workflows'), R(/billing/i, A, 'billing automation'),
  ] },
  { n: 18, title: 'Communication and collaboration', checks: [
    T('channels'), T('channel_members'), T('channel_messages'), T('direct_messages'), T('internal_meetings'), T('meeting_attendees'), T('notifications'), T('notification_preferences'),
    F('apps/api/src/messaging/mentions.rules.ts'), F('apps/api/src/messaging/messaging.service.ts'), F('apps/api/src/meetings/meetings.service.ts'),
    F('apps/web/src/app/admin/dashboard/communication/page.tsx'), F('apps/web/src/app/admin/dashboard/meetings/page.tsx'),
    R(/zoom|google.?meet|teams\.microsoft/i, AW, 'video meeting integrations'), R(/activity.?feed|activityFeed/i, AW, 'activity feeds'),
    R(/attachments?|fileShare|shared_files/i, AW, 'file sharing in conversations'), R(/outbox/, A, 'email notifications through outbox'),
  ] },
  { n: 19, title: 'Documents and file management', checks: [
    T('documents'), T('document_versions'), F('apps/api/src/documents/folders.rules.ts'), F('apps/api/src/documents/preview.rules.ts'),
    F('apps/api/src/documents/integrity.rules.ts'), F('apps/api/src/documents/retention.rules.ts'), F('apps/api/src/documents/storage.rules.ts'),
    F('apps/api/src/documents/documents-retention.service.ts'), F('apps/web/src/app/admin/dashboard/documents/page.tsx'),
    F('apps/web/src/app/admin/dashboard/documents/folders/page.tsx'), F('apps/web/src/app/admin/dashboard/documents/retention/page.tsx'),
    F('apps/api/src/uploads/uploads.service.ts'), R(/presign|getSignedUrl|signedUrl/i, AW, 'secure downloads'),
    R(/maxBytes|MAX_UPLOAD|uploadLimit|upload_limit/i, A, 'upload limits'), R(/approv/i, [path.join(API, 'documents')], 'document approval'),
    R(/metadata/i, [path.join(API, 'documents')], 'document metadata'), R(/video\/|mp4/i, A, 'video support'), R(/zip|archive/i, [path.join(API, 'documents'), path.join(API, 'uploads')], 'archive support'),
    F('scripts/ops/backup-db.sh', 'scripts/ops/restore-db.sh'),
  ] },
  { n: 20, title: 'Analytics and business intelligence', checks: [
    F('apps/api/src/analytics/analytics.service.ts'), F('apps/api/src/crm-analytics/crm-analytics.service.ts'), F('apps/api/src/reports/reports.service.ts'),
    F('apps/api/src/marketing/channel-performance.service.ts'), F('apps/api/src/crm-analytics/utm-report.rules.ts'), F('apps/web/src/app/admin/dashboard/performance/page.tsx'),
    F('apps/web/src/app/admin/dashboard/reports/page.tsx'), F('apps/web/src/app/admin/dashboard/seo/report/page.tsx'), F('apps/web/src/app/admin/dashboard/marketing/roi/page.tsx'),
    R(/visitor/i, AW, 'visitor behaviour analytics'), R(/acquisition|utm_source/i, A, 'acquisition channels'), R(/retention/i, A, 'customer retention'),
    R(/previousPeriod|priorPeriod|comparePeriod|compare_to|comparison/i, AW, 'date comparisons'), R(/csv/i, [path.join(API, 'analytics'), path.join(API, 'reports')], 'exportable reports'),
    FC('apps/web/package.json', /recharts|chart\.js|d3|plotly/, 'chart library in web app'),
  ] },
  { n: 21, title: 'Integrations ecosystem', checks: [
    F('apps/api/src/outbox/resend.provider.ts'), F('apps/api/src/integrations/whatsapp/whatsapp.service.ts'), F('apps/api/src/integrations/payments/razorpay.service.ts'),
    F('apps/api/src/integrations/google/google-analytics.rules.ts'), F('apps/api/src/integrations/google/search-console.rules.ts'), F('apps/api/src/integrations/google/google-calendar.service.ts'),
    F('apps/api/src/integrations/microsoft/graph.service.ts'), FC('apps/api/package.json', /@aws-sdk\/client-s3/, 'cloud object storage client'),
    R(/github/i, [path.join(API, 'integrations')], 'GitHub'), R(/gitlab/i, [path.join(API, 'integrations')], 'GitLab'),
    F('apps/api/src/integrations/accounting/tally.service.ts'), F('apps/api/src/ai/anthropic.provider.ts'), F('apps/api/src/integrations/oauth/oauth.service.ts'),
    F('apps/api/src/webhooks/webhooks.service.ts'), F('apps/api/src/integrations/trackers/tracker.service.ts'),
    R(/telegram/i, A, 'alert channel (Telegram)'), R(/hubspot|salesforce|zoho/i, AW, 'external CRM integration'),
    R(/jira|asana|trello|linear\.app/i, AW, 'project collaboration tool integration'),
  ] },
  { n: 22, title: 'Security and access control', checks: [
    F('apps/api/src/auth/totp.ts'), F('apps/api/src/auth/session.ts'), F('apps/api/src/auth/admin.guard.ts'), F('apps/api/src/common/crypto.ts'),
    F('apps/api/src/common/rate-limit.service.ts'), F('apps/api/src/security/csrf.rules.ts'), F('apps/api/src/common/validate.ts'),
    F('apps/api/src/common/audit.service.ts'), F('apps/api/src/security/security.service.ts'), F('apps/api/src/security/ip.rules.ts'),
    F('apps/api/src/portal/client.guard.ts'), F('apps/api/src/privacy/privacy.service.ts'), T('audit_events'), T('sessions'), T('backup_codes'), T('rate_limits'),
    F('apps/api/src/security/session-rules.ts'), R(/\bsso\b|saml|oidc|openid/i, A, 'single sign-on'),
    R(/loginActivity|login_activity|login_history/i, AW, 'login activity records'),
    R(/tenantId/, A, 'tenant-scoped queries'),
  ], out: [] },
  { n: 23, title: 'Infrastructure and engineering', checks: [
    F('apps/api/src/app.module.ts'), F('apps/api/src/infra/redis/redis.client.ts'), F('apps/api/src/worker/worker.service.ts'), F('apps/api/src/infra/cache/cache.service.ts'),
    F('apps/api/src/infra/monitoring/error-tracker.ts'), F('apps/api/src/infra/monitoring/request-context.middleware.ts'), F('apps/api/src/telemetry/latency.interceptor.ts'),
    F('render.yaml'), F('.github/workflows/ci.yml'), F('.github/workflows/lighthouse.yml'), F('.github/dependabot.yml'), F('docker-compose.yml'),
    F('apps/api/Dockerfile', 'apps/web/Dockerfile'), F('scripts/ops/backup-db.sh'), F('scripts/ops/restore-db.sh'), F('docs/RUNBOOK-DR.md'),
    F('scripts/load/public.k6.js'), F('apps/api/src/config.ts'), F('apps/api/src/infra/monitoring/metrics.controller.ts'),
    FC('apps/web/next.config.js', /cdn|assetPrefix|cloudfront/i, 'CDN configured for the web app'),
    R(/drizzle/i, [path.join(root, 'apps', 'api')], 'database migrations (Drizzle)'),
  ] },
  { n: 24, title: 'Quality assurance', checks: [
    R(/describe\(|\btest\(/, [path.join(WEB, 'lib')], 'web unit tests', { includeData: true }), F('apps/api/test/integration/api.integration.test.cjs'),
    F('apps/web/e2e/public-smoke.spec.ts'), F('apps/web/e2e/visual.spec.ts'), F('apps/web/playwright.config.ts'), F('apps/web/e2e/admin-guard.spec.ts'),
    F('scripts/load/public.k6.js'), F('apps/api/test/integration/cross-tenant.integration.test.cjs'), F('apps/web/lighthouserc.json'),
    R(/@axe-core|axe\(|injectAxe/, [E2E, path.join(root, 'apps', 'web')], 'accessibility scan (axe)'),
    F('apps/web/scripts/unit-forms.ts'), F('apps/api/test/tenant.rules.test.cjs'), F('apps/api/test/tenant-schema.test.cjs'),
    R(/projects\s*:\s*\[/, [path.join(root, 'apps', 'web')], 'browser projects configured', { includeData: true }),
  ] },
  { n: 25, title: 'User experience and interface standards', checks: [
    F('apps/web/src/components/admin/CommandPalette.tsx'), F('apps/web/src/lib/shortcuts.ts'), F('apps/web/src/lib/undo.ts'), F('apps/web/src/lib/selection.ts'),
    F('apps/web/src/lib/saved-views.ts'), F('apps/web/src/lib/search.ts'), F('apps/web/src/components/ui/ConfirmDialog.tsx'), F('apps/web/src/lib/use-reduced-motion.ts'),
    F('apps/web/src/lib/kanban-drop.ts'), F('apps/web/src/components/ui/Skeleton.tsx'), F('apps/web/src/components/ui/ErrorState.tsx'),
    R(/pageSize|onPageChange|nextPage|page_size/, W, 'pagination'), R(/\.sort\(/, W, 'sorting (in-memory, no table header control found)'), R(/setFilter|onFilter|filterBy|applyFilter/, W, 'advanced filtering'),
  ] },
  { n: 26, title: 'Legal, compliance and governance', checks: [
    F('apps/web/src/app/privacy-policy/page.tsx'), F('apps/web/src/app/terms-of-service/page.tsx'), F('apps/web/src/app/cookie-policy/page.tsx'),
    F('docs/legal/data-processing-agreement.md'), F('docs/legal/incident-response-procedure.md'), F('docs/legal/vendor-register.md'),
    F('apps/api/src/privacy/privacy.service.ts'), F('apps/api/src/documents/retention.rules.ts'), F('apps/web/src/app/admin/dashboard/privacy/page.tsx'),
    F('apps/web/src/app/privacy-request/page.tsx'), F('docs/legal/business-continuity-policy.md'),
    F('docs/legal/ip-agreement-template.md'), F('docs/legal/confidentiality-agreement-template.md'),
    R(/exportFilename|personal data export|exportPersonal/i, [path.join(API, 'privacy')], 'data export'), R(/erasure|erase/i, [path.join(API, 'privacy')], 'data deletion workflow'),
    F('docs/legal/consent-management.md', 'apps/api/src/privacy/privacy.rules.ts'),
  ] },
  { n: 27, title: 'Customer lifecycle (12 stages)', checks: [
    F('apps/api/src/lifecycle/lifecycle.service.ts'), T('lifecycle_records'), F('apps/api/src/lifecycle/lifecycle.rules.ts'),
    R(/'discover'|"discover"|discover/i, [path.join(API, 'lifecycle')], 'stage: Discover (lifecycle rules)'),
    F('apps/web/src/app/services/page.tsx'), R(/consult/i, [path.join(API, 'consultations')], 'stage: Consult'),
    R(/qualif/i, [path.join(API, 'crm')], 'stage: Qualify'), R(/propos/i, [path.join(API, 'sales')], 'stage: Propose'), R(/contract/i, [path.join(API, 'sales'), path.join(API, 'lifecycle')], 'stage: Contract'),
    R(/onboard/i, [path.join(API, 'portal'), path.join(API, 'lifecycle')], 'stage: Onboard'), R(/project\.started/, A, 'stage: Execute (project.started event)'),
    R(/milestone\.approved/, A, 'stage: Approve (milestone.approved event)'), R(/project\.delivered/, A, 'stage: Deliver (project.delivered event)'),
    R(/ticket\.opened/, A, 'stage: Support (ticket.opened event)'), R(/renewal\.signed/, A, 'stage: Grow (renewal.signed event)'),
  ] },
  { n: 28, title: 'Application architecture', checks: [
    F('apps/api/src/app.module.ts'), F('apps/api/src/outbox/outbox.service.ts'), F('apps/api/src/worker/worker.module.ts'), T('outbox'),
    F('apps/web/tailwind.config.js'), F('apps/web/next.config.js'), R(/setGlobalPrefix\('v1'\)/, A, 'versioned API prefix'),
    R(/idempot/i, A, 'idempotent operations'), R(/\.transaction\(/, A, 'database transactions'), F('docs/ARCHITECTURE.md'),
  ] },
  { n: 29, title: 'Core data architecture (entities)', checks: [
    T('users'), T('companies'), T('employees'), T('quotes'), T('invoices'), T('payments'), T('projects'), T('milestones'), T('project_tasks'), T('deliverables'),
    T('client_users'), T('leads'), T('contacts'), T('opportunities'), T('proposal_templates'), T('departments'), T('time_entries'), T('expenses'), T('campaigns'),
    T('workflows'), T('notifications'), T('audit_events'), T('ai_requests'), T('support_tickets'), T('documents'), T('content_revisions'),
    TM('roles', ['users', 'role_permission_grants']), TM('permissions', ['role_permission_grants']), TM('memberships', ['client_users']), TM('organizations', ['companies']), TM('contracts', ['quotes']), TM('services', [], ['apps/api/src/services-catalogue']), TM('integrations', ['oauth_connections']), TM('conversations', ['project_messages', 'channels']), TM('comments', ['project_messages', 'ticket_notes']),
    F('docs/DATA-MODEL.md'), F('docs/DATA-OWNERSHIP.json'),
  ] },
  { n: 30, title: 'Performance standards', checks: [
    T('web_vitals'), F('apps/web/src/components/telemetry/WebVitals.tsx'), F('apps/api/src/telemetry/latency-budget.rules.ts'), F('apps/api/src/telemetry/budget-watch.ts'),
    F('scripts/perf/vitals.rules.cjs'), F('scripts/perf/check-web-vitals.cjs'), F('scripts/load/public.k6.js'), F('apps/web/lighthouserc.json'),
    FC('docs/RUNBOOK-DR.md', /24 hours/, 'RPO defined'), FC('docs/RUNBOOK-DR.md', /4 hours/, 'RTO defined'),
  ] },
];

const OUT_OF_SCOPE_SECTIONS = {
  31: 'Roadmap: a plan, not code. Its phases are measured through the sections above.',
  32: 'Final definition of done: a gate that needs runs (scripts/acceptance). Not counted.',
  33: 'Five principles: standards applied to every change, not a feature to build.',
};

function evaluate(sections) {
  return sections.map((s) => {
    const results = s.checks.map((c) => ({ text: c.text, kind: c.kind, ok: safe(c.ok) }));
    const passed = results.filter((r) => r.ok).length;
    const strong = results.filter((r) => r.kind === 'strong');
    const strongPassed = strong.filter((r) => r.ok).length;
    return {
      n: s.n, title: s.title, total: results.length, passed,
      percent: results.length ? Math.round((passed / results.length) * 100) : 0,
      strongTotal: strong.length, strongPassed, strongPercent: strong.length ? Math.round((strongPassed / strong.length) * 100) : 0,
      missing: results.filter((r) => !r.ok).map((r) => r.text),
      outOfScope: s.out ?? [],
    };
  });
}

if (require.main === module) {
  const only = process.argv.includes('--section') ? Number(process.argv[process.argv.indexOf('--section') + 1]) : null;
  const rows = evaluate(SECTIONS.filter((s) => !only || s.n === only));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ sections: rows, outOfScope: OUT_OF_SCOPE_SECTIONS }, null, 2));
  } else {
    let total = 0, passed = 0, sTotal = 0, sPassed = 0;
    console.log(' #  all   strong  title');
    for (const r of rows) {
      total += r.total; passed += r.passed; sTotal += r.strongTotal; sPassed += r.strongPassed;
      console.log(`${String(r.n).padStart(2)}  ${String(r.percent).padStart(3)}%  ${String(r.strongPercent).padStart(3)}%   ${r.title}  (${r.passed}/${r.total})`);
      if (only) for (const m of r.missing) console.log(`        missing: ${m}`);
    }
    console.log(`\nall checks:    ${passed}/${total} (${Math.round((passed / total) * 100)}%)`);
    console.log(`strong checks: ${sPassed}/${sTotal} (${Math.round((sPassed / sTotal) * 100)}%)`);
  }
}
module.exports = { SECTIONS, evaluate };

/** Command palette: the page list and the matching rules. Pure, so it can be tested without a browser. */

export type CommandGroup = 'Overview' | 'Sales' | 'Delivery' | 'People' | 'Growth' | 'Platform';

export type Command = { id: string; label: string; href: string; group: CommandGroup; keywords: string[] };

export const ADMIN_COMMANDS: Command[] = [
  { id: 'home', label: 'Homepage content', href: '/admin/dashboard', group: 'Overview', keywords: ['cms', 'hero', 'slider'] },
  { id: 'analytics', label: 'Analytics', href: '/admin/dashboard/analytics', group: 'Overview', keywords: ['revenue', 'kpi', 'csv', 'export'] },
  { id: 'executive', label: 'Executive dashboard', href: '/admin/dashboard/executive', group: 'Overview', keywords: ['alerts', 'objectives', 'targets', 'layout'] },
  { id: 'subscriptions', label: 'Subscriptions', href: '/admin/dashboard/subscriptions', group: 'Sales', keywords: ['recurring', 'renewal', 'plan', 'contract'] },
  { id: 'channel-roi', label: 'Channel ROI', href: '/admin/dashboard/marketing/roi', group: 'Growth', keywords: ['spend', 'revenue', 'return', 'campaign', 'attribution'] },
  { id: 'nurture', label: 'Nurture sequences', href: '/admin/dashboard/marketing/nurture', group: 'Growth', keywords: ['drip', 'email', 'follow up', 'enrol'] },
  { id: 'ai-tasks', label: 'AI tasks', href: '/admin/dashboard/ai-tasks', group: 'Platform', keywords: ['assistant', 'qualify', 'brief', 'risk', 'report'] },
  { id: 'integrations', label: 'Integrations', href: '/admin/dashboard/integrations', group: 'Platform', keywords: ['connect', 'configured', 'status', 'google', 'whatsapp'] },
  { id: 'search', label: 'Search records', href: '/admin/dashboard/search', group: 'Overview', keywords: ['find', 'lookup', 'contact', 'invoice', 'ticket', 'enquiry'] },
  { id: 'reports', label: 'Reports', href: '/admin/dashboard/reports', group: 'Overview', keywords: ['csv', 'export', 'download'] },
  { id: 'crm', label: 'CRM', href: '/admin/dashboard/crm', group: 'Sales', keywords: ['leads', 'deals', 'contacts', 'pipeline'] },
  { id: 'sales', label: 'Sales and finance', href: '/admin/dashboard/sales', group: 'Sales', keywords: ['quotes', 'invoices', 'payments', 'refunds'] },
  { id: 'follow-ups', label: 'Follow-ups', href: '/admin/dashboard/follow-ups', group: 'Sales', keywords: ['reminders', 'tasks'] },
  { id: 'campaigns', label: 'Campaigns', href: '/admin/dashboard/campaigns', group: 'Growth', keywords: ['marketing', 'email', 'newsletter', 'consent'] },
  { id: 'lifecycle', label: 'Customer journey', href: '/admin/dashboard/lifecycle', group: 'Growth', keywords: ['stages', 'funnel'] },
  { id: 'project-archive', label: 'Archived projects', href: '/admin/dashboard/projects/archive', group: 'Delivery', keywords: ['archive', 'restore', 'read-only', 'unarchive'] },
  { id: 'allocation', label: 'Resource allocation', href: '/admin/dashboard/team/allocation', group: 'People', keywords: ['capacity', 'utilisation', 'workload', 'hours'] },
  { id: 'meetings', label: 'Meetings', href: '/admin/dashboard/meetings', group: 'Sales', keywords: ['schedule', 'calendar', 'invite', 'google'] },
  { id: 'seo-report', label: 'SEO report', href: '/admin/dashboard/seo/report', group: 'Growth', keywords: ['audit', 'structured data', 'schema', 'meta', 'canonical', 'broken links'] },
  { id: 'catalogue', label: 'Service catalogue', href: '/admin/dashboard/catalogue', group: 'Growth', keywords: ['services', 'industries', 'pages', 'publish', 'faqs'] },
  { id: 'cms', label: 'CMS revisions', href: '/admin/dashboard/cms', group: 'Growth', keywords: ['publish', 'schedule', 'draft', 'revision', 'history'] },
  { id: 'cms-pages', label: 'Pages and site', href: '/admin/dashboard/cms-pages', group: 'Growth', keywords: ['pages', 'sections', 'blocks', 'navigation', 'footer', 'language', 'translate', 'publish', 'schedule', 'archive'] },
  { id: 'blog', label: 'Blog', href: '/admin/dashboard/blog', group: 'Growth', keywords: ['articles', 'posts', 'authors', 'categories'] },
  { id: 'media', label: 'Media library', href: '/admin/dashboard/media', group: 'Growth', keywords: ['images', 'uploads', 'alt text', 'photos', 'folders'] },
  { id: 'case-studies', label: 'Case studies', href: '/admin/dashboard/case-studies', group: 'Growth', keywords: ['portfolio', 'work', 'clients', 'results', 'metrics'] },
  { id: 'content-library', label: 'Videos and reusable blocks', href: '/admin/dashboard/content-library', group: 'Growth', keywords: ['video', 'transcript', 'blocks', 'library'] },
  { id: 'crm-reports', label: 'CRM reports', href: '/admin/dashboard/crm-reports', group: 'Growth', keywords: ['forecast', 'pipeline', 'lost deals', 'segments', 'proposals'] },
  { id: 'attendance', label: 'Attendance and schedule', href: '/admin/dashboard/attendance', group: 'People', keywords: ['attendance', 'late', 'schedule', 'punch', 'check in', 'check out'] },
  { id: 'scope', label: 'Project scope generator', href: '/admin/dashboard/scope', group: 'Growth', keywords: ['scope', 'brief', 'estimate', 'proposal', 'timeline'] },
  { id: 'chat', label: 'Live chat', href: '/admin/dashboard/chat', group: 'Growth', keywords: ['visitors', 'conversations', 'handover', 'inbox'] },
  { id: 'enquiry-drafts', label: 'Saved enquiries', href: '/admin/dashboard/enquiry-drafts', group: 'Growth', keywords: ['reminders', 'abandoned', 'recovery', 'drafts'] },
  { id: 'seo', label: 'SEO and redirects', href: '/admin/dashboard/seo', group: 'Growth', keywords: ['redirect', 'broken links', 'sitemap', '301'] },
  { id: 'projects', label: 'Projects', href: '/admin/dashboard/projects', group: 'Delivery', keywords: ['tasks', 'gantt', 'budget', 'milestones'] },
  { id: 'maintenance', label: 'Maintenance', href: '/admin/dashboard/maintenance', group: 'Delivery', keywords: ['contracts', 'retainer'] },
  { id: 'governance', label: 'Governance', href: '/admin/dashboard/governance', group: 'Delivery', keywords: ['risks', 'change requests', 'completion'] },
  { id: 'support', label: 'Support', href: '/admin/dashboard/support', group: 'Delivery', keywords: ['tickets', 'sla', 'knowledge base'] },
  { id: 'documents', label: 'Documents', href: '/admin/dashboard/documents', group: 'Delivery', keywords: ['files', 'uploads', 'legal hold'] },
  { id: 'team', label: 'Team', href: '/admin/dashboard/team', group: 'People', keywords: ['employees', 'leave', 'time', 'departments'] },
  { id: 'people', label: 'People', href: '/admin/dashboard/people', group: 'People', keywords: ['attendance', 'reviews', 'offboarding', 'skills'] },
  { id: 'workflows', label: 'Workflows', href: '/admin/dashboard/workflows', group: 'Platform', keywords: ['automation', 'triggers', 'runs'] },
  { id: 'performance', label: 'Performance', href: '/admin/dashboard/performance', group: 'Platform', keywords: ['web vitals', 'lcp', 'inp', 'cls', 'api latency', 'speed'] },
  { id: 'security', label: 'Security', href: '/admin/dashboard/security', group: 'Platform', keywords: ['audit', 'sessions', 'devices', 'ip'] },
  { id: 'admins', label: 'Admins', href: '/admin/dashboard/admins', group: 'Platform', keywords: ['users', 'accounts', '2fa'] },
];

export function moveIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}

/**
 * Every word typed must appear somewhere in the label, keywords or group. Results that start with
 * the typed text rank first, then those that contain it, then the rest. Ties keep the original order.
 */
export function filterCommands(query: string, commands: Command[]): Command[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  const tokens = q.split(/\s+/);
  const scored = commands.flatMap((command, index) => {
    const label = command.label.toLowerCase();
    const haystack = [label, command.group.toLowerCase(), ...command.keywords.map((k) => k.toLowerCase())].join(' ');
    if (!tokens.every((token) => haystack.includes(token))) return [];
    const score = command.id === q ? 0 : label.startsWith(q) ? 1 : label.includes(q) ? 2 : 3;
    return [{ command, score, index }];
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).map((s) => s.command);
}

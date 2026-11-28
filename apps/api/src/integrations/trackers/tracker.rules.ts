/** GitHub and GitLab issue rules (blueprint section 21 and 12). Pure. */
import { fail, hmacHex, ok, Result, safeEqual } from '../common.rules';

export const GITHUB_API = 'https://api.github.com';
export const GITLAB_API_DEFAULT = 'https://gitlab.com/api/v4';

export type TicketForIssue = { number: string; subject: string; category: string; priority: string };

/** Only bug reports and feature requests become issues. Other support work stays in the help desk. */
export function labelsFor(category: string): string[] | null {
  if (category === 'bug') return ['bug'];
  if (category === 'feature') return ['enhancement'];
  return null;
}

/**
 * The issue body. It names the ticket and category only. Customer name, email and message text are left out,
 * so no personal data leaves the help desk through an issue tracker.
 */
export function buildIssueBody(t: TicketForIssue): string {
  return [
    `Created from support ticket ${t.number}.`,
    '',
    `- Category: ${t.category}`,
    `- Priority: ${t.priority}`,
    '',
    'Customer details are kept in the support desk and are not copied here.',
  ].join('\n');
}

export function buildIssueTitle(t: TicketForIssue): string {
  return `[${t.number}] ${t.subject}`.slice(0, 240);
}

export function repoIsValid(repo: string): boolean {
  return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(repo);
}

export function githubIssuePayload(t: TicketForIssue): Result<Record<string, unknown>> {
  const labels = labelsFor(t.category);
  if (!labels) return fail('Only bug reports and feature requests create issues');
  return ok({ title: buildIssueTitle(t), body: buildIssueBody(t), labels });
}

export function gitlabIssuePayload(t: TicketForIssue): Result<Record<string, unknown>> {
  const labels = labelsFor(t.category);
  if (!labels) return fail('Only bug reports and feature requests create issues');
  return ok({ title: buildIssueTitle(t), description: buildIssueBody(t), labels: labels.join(',') });
}

/** GitHub: X-Hub-Signature-256 over the raw body. */
export function verifyGithubSignature(raw: Buffer, header: string | undefined, secret: string): boolean {
  if (!header || !header.startsWith('sha256=')) return false;
  return safeEqual(hmacHex(secret, raw), header.slice('sha256='.length));
}

/** GitLab: the shared token is sent in X-Gitlab-Token, compared without leaking its length or content. */
export function verifyGitlabToken(header: string | undefined, secret: string): boolean {
  return !!header && safeEqual(header, secret);
}

/** Webhook deliveries are stored by delivery id, so a retried delivery is kept once. */
export function deliveryId(header: string | undefined): Result<string> {
  if (!header || !/^[A-Za-z0-9_.:-]{4,120}$/.test(header)) return fail('Delivery id header is missing or not valid');
  return ok(header);
}

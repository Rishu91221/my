import { BadGatewayException, BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB, Db } from '../../db/db.module';
import { supportTickets, ticketNotes } from '../../db/schema';
import { GITHUB_API, GITLAB_API_DEFAULT, gitlabIssuePayload, githubIssuePayload, repoIsValid } from './tracker.rules';

@Injectable()
export class TrackerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private async ticket(id: number) {
    const [t] = await this.db
      .select({ number: supportTickets.number, subject: supportTickets.subject, category: supportTickets.category, priority: supportTickets.priority })
      .from(supportTickets)
      .where(eq(supportTickets.id, id))
      .limit(1);
    if (!t) throw new NotFoundException('Ticket not found');
    return t;
  }

  async createGithubIssue(ticketId: number): Promise<{ url: string }> {
    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPO;
    if (!token || !repo) throw new ServiceUnavailableException('GitHub is not configured');
    if (!repoIsValid(repo)) throw new BadRequestException('GITHUB_REPO must be owner/name');
    const payload = githubIssuePayload(await this.ticket(ticketId));
    if (!payload.ok) throw new BadRequestException(payload.error);
    let res: Response;
    try {
      res = await fetch(`${GITHUB_API}/repos/${repo}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'NovaHorizon',
        },
        body: JSON.stringify(payload.value),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach GitHub');
    }
    if (!res.ok) throw new BadGatewayException(`GitHub returned HTTP ${res.status}`);
    const json = (await res.json()) as { html_url?: unknown };
    if (typeof json.html_url !== 'string') throw new BadGatewayException('GitHub did not return the issue link');
    return { url: json.html_url };
  }

  async createGitlabIssue(ticketId: number): Promise<{ url: string }> {
    const token = process.env.GITLAB_TOKEN;
    const project = process.env.GITLAB_PROJECT_ID;
    if (!token || !project) throw new ServiceUnavailableException('GitLab is not configured');
    if (!/^\d+$|^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)+$/.test(project)) throw new BadRequestException('GITLAB_PROJECT_ID is not valid');
    const base = (process.env.GITLAB_BASE_URL ?? GITLAB_API_DEFAULT).replace(/\/$/, '');
    if (!base.startsWith('https://')) throw new BadRequestException('GITLAB_BASE_URL must use https');
    const payload = gitlabIssuePayload(await this.ticket(ticketId));
    if (!payload.ok) throw new BadRequestException(payload.error);
    let res: Response;
    try {
      res = await fetch(`${base}/projects/${encodeURIComponent(project)}/issues`, {
        method: 'POST',
        headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload.value),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach GitLab');
    }
    if (!res.ok) throw new BadGatewayException(`GitLab returned HTTP ${res.status}`);
    const json = (await res.json()) as { web_url?: unknown };
    if (typeof json.web_url !== 'string') throw new BadGatewayException('GitLab did not return the issue link');
    return { url: json.web_url };
  }
}

/** Records the created issue on the ticket, so the support team can follow the link from the ticket. */
export async function linkIssue(db: Db, ticketId: number, actor: string, label: string, url: string): Promise<void> {
  await db.insert(ticketNotes).values({ ticketId, author: actor, kind: 'system', body: `${label} issue created: ${url}` });
}

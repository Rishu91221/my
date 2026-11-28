import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { blogArticles, cmsDocumentLive, cmsDocuments, linkChecks, redirects, seoKeywords } from '../db/schema';
import { checkChain, isBrokenStatus, MAX_LINK_CHECK_PATHS, normalizePath, Rule, validateRedirect } from './seo.rules';
import {
  coverageSummary, Intent, KeywordRequest, keywordCoverage, normalizeKeyword, normalizePath as normalizeTargetPath, PageMeta, Priority,
} from './keyword-coverage.rules';

/** Postgres unique-violation code. */
const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === '23505';

const CHECK_TIMEOUT_MS = 8000;
const CHECK_CONCURRENCY = 4;

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function checkOne(base: string, path: string) {
  try {
    const res = await fetch(`${base}${path}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      headers: { 'user-agent': 'NovaLinkCheck/1.0' },
    });
    await res.body?.cancel();
    return { path, statusCode: res.status as number | null, ok: !isBrokenStatus(res.status), error: null as string | null };
  } catch (e) {
    return { path, statusCode: null, ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'Request failed' };
  }
}

@Injectable()
export class SeoService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  listRedirects() {
    return this.db.select().from(redirects).orderBy(asc(redirects.fromPath));
  }

  /** Saved keywords for this tenant, A to Z by normalised form. */
  listKeywords(tenantId: string) {
    return this.db.select().from(seoKeywords).where(eq(seoKeywords.tenantId, tenantId)).orderBy(asc(seoKeywords.normalized));
  }

  async createKeyword(
    tenantId: string,
    actor: string,
    ip: string,
    input: { keyword: string; targetPath?: string | null; intent: Intent; priority: Priority },
  ) {
    const normalized = normalizeKeyword(input.keyword);
    if (normalized.length < 2) throw new BadRequestException('Keyword is too short');
    const targetPath = input.targetPath ? normalizeTargetPath(input.targetPath) : null;
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(seoKeywords)
          .values({
            tenantId,
            keyword: input.keyword.trim(),
            normalized,
            targetPath,
            intent: input.intent,
            priority: input.priority,
            status: 'active',
            createdBy: actor,
          })
          .returning();
        await this.audit.record(actor, `seo.keyword.create:${row.id}`, ip, tx, undefined, tenantId);
        return row;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('That keyword is already saved');
      throw e;
    }
  }

  async setKeywordStatus(tenantId: string, actor: string, ip: string, id: number, status: 'active' | 'archived') {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(seoKeywords)
        .set({ status })
        .where(and(eq(seoKeywords.tenantId, tenantId), eq(seoKeywords.id, id)))
        .returning();
      if (!row) throw new NotFoundException('Keyword not found');
      await this.audit.record(actor, `seo.keyword.status:${id}:${status}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async deleteKeyword(tenantId: string, actor: string, ip: string, id: number) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(seoKeywords)
        .where(and(eq(seoKeywords.tenantId, tenantId), eq(seoKeywords.id, id)))
        .returning({ id: seoKeywords.id });
      if (!row) throw new NotFoundException('Keyword not found');
      await this.audit.record(actor, `seo.keyword.delete:${id}`, ip, tx, undefined, tenantId);
      return { id };
    });
  }

  /**
   * Coverage against the live pages. Takes keywords in the request, the tenant's active saved keywords, or both.
   * Keywords are matched on their normalised form, and a keyword in the request replaces a saved one with the same form.
   */
  async checkKeywords(tenantId: string, requested: KeywordRequest[], useSaved: boolean) {
    const merged = new Map<string, KeywordRequest>();
    let savedCount = 0;
    if (useSaved) {
      const saved = await this.db
        .select()
        .from(seoKeywords)
        .where(and(eq(seoKeywords.tenantId, tenantId), eq(seoKeywords.status, 'active')));
      savedCount = saved.length;
      for (const s of saved) {
        merged.set(s.normalized, {
          keyword: s.keyword,
          targetPath: s.targetPath ?? undefined,
          intent: s.intent as Intent,
          priority: s.priority as Priority,
        });
      }
    }
    for (const r of requested) merged.set(normalizeKeyword(r.keyword), r);

    const rows = keywordCoverage([...merged.values()], await this.livePages());
    return { summary: coverageSummary(rows), rows, sources: { requested: requested.length, saved: savedCount } };
  }

  /**
   * Meta title and description of every live page: English CMS pages (the version visitors see) and published
   * blog articles. Used by the keyword coverage check (blueprint section 14).
   */
  async livePages(): Promise<PageMeta[]> {
    const cmsRows = await this.db
      .select({ slug: cmsDocuments.slug, document: cmsDocumentLive.document })
      .from(cmsDocumentLive)
      .innerJoin(cmsDocuments, eq(cmsDocumentLive.documentId, cmsDocuments.id))
      .where(and(eq(cmsDocuments.kind, 'page'), isNull(cmsDocuments.archivedAt), eq(cmsDocumentLive.locale, 'en')));

    const pages: PageMeta[] = cmsRows.map((row) => {
      const meta = (row.document as { meta?: { title?: unknown; description?: unknown } } | null)?.meta ?? {};
      return {
        path: row.slug === 'home' ? '/' : `/${row.slug}`,
        title: typeof meta.title === 'string' ? meta.title : null,
        description: typeof meta.description === 'string' ? meta.description : null,
      };
    });

    const articles = await this.db
      .select({
        slug: blogArticles.slug,
        title: blogArticles.title,
        metaTitle: blogArticles.metaTitle,
        metaDescription: blogArticles.metaDescription,
      })
      .from(blogArticles)
      .where(eq(blogArticles.status, 'published'));

    for (const a of articles) {
      pages.push({ path: `/blog/${a.slug}`, title: a.metaTitle ?? a.title, description: a.metaDescription });
    }
    return pages;
  }

  /** Redirect writes are serialised so two admins cannot each pass the chain check and then create a loop. */
  private async lockRedirects(tx: Db) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('seo_redirects'))`);
  }

  private async currentRules(tx: Db): Promise<Rule[]> {
    return tx
      .select({ from: redirects.fromPath, to: redirects.toPath, status: redirects.statusCode, active: redirects.active })
      .from(redirects);
  }

  async create(input: { from: unknown; to: unknown; status?: unknown }, actor: string, ip: string | null) {
    const v = validateRedirect(input);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      await this.lockRedirects(tx);
      const chain = checkChain(await this.currentRules(tx), { from: v.value.from, to: v.value.to, active: true });
      if (!chain.ok) throw new BadRequestException(chain.error);
      const [dup] = await tx.select({ id: redirects.id }).from(redirects).where(eq(redirects.fromPath, v.value.from)).limit(1);
      if (dup) throw new ConflictException('A redirect for this path already exists');
      const [row] = await tx
        .insert(redirects)
        .values({ fromPath: v.value.from, toPath: v.value.to, statusCode: v.value.status, active: true, createdBy: actor })
        .returning();
      await this.audit.record(actor, `seo.redirect.create:${row.id}:${v.value.from}->${v.value.to}:${v.value.status}`, ip, tx);
      return row;
    });
  }

  async update(id: number, patch: { to?: unknown; status?: unknown; active?: unknown }, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      await this.lockRedirects(tx);
      const [row] = await tx.select().from(redirects).where(eq(redirects.id, id)).limit(1);
      if (!row) throw new NotFoundException('Redirect not found');
      const v = validateRedirect({ from: row.fromPath, to: patch.to ?? row.toPath, status: patch.status ?? row.statusCode });
      if (!v.ok) throw new BadRequestException(v.error);
      const active = patch.active === undefined ? row.active : patch.active;
      if (typeof active !== 'boolean') throw new BadRequestException('active must be true or false');
      const others = (await this.currentRules(tx)).filter((r) => r.from !== row.fromPath);
      const chain = checkChain(others, { from: v.value.from, to: v.value.to, active });
      if (!chain.ok) throw new BadRequestException(chain.error);
      const [updated] = await tx
        .update(redirects)
        .set({ toPath: v.value.to, statusCode: v.value.status, active, updatedAt: sql`now()` })
        .where(eq(redirects.id, id))
        .returning();
      await this.audit.record(actor, `seo.redirect.update:${id}:${v.value.from}->${v.value.to}:${v.value.status}:active=${active}`, ip, tx, {
        before: { to: row.toPath, status: row.statusCode, active: row.active },
        after: { to: updated.toPath, status: updated.statusCode, active: updated.active },
      });
      return updated;
    });
  }

  async remove(id: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      await this.lockRedirects(tx);
      const [row] = await tx.select().from(redirects).where(eq(redirects.id, id)).limit(1);
      if (!row) throw new NotFoundException('Redirect not found');
      await tx.delete(redirects).where(eq(redirects.id, id));
      await this.audit.record(actor, `seo.redirect.delete:${id}:${row.fromPath}`, ip, tx);
      return { id, deleted: true };
    });
  }

  /** What the public site needs: only active rules, nothing about who made them. */
  async publicRules() {
    const rows = await this.db
      .select({ from: redirects.fromPath, to: redirects.toPath, status: redirects.statusCode })
      .from(redirects)
      .where(eq(redirects.active, true));
    return { rules: rows };
  }

  listLinkChecks() {
    return this.db.select().from(linkChecks).orderBy(asc(linkChecks.path));
  }

  async runLinkChecks(paths: unknown, actor: string, ip: string | null) {
    if (!Array.isArray(paths) || paths.length === 0) throw new BadRequestException('Provide at least one path to check');
    if (paths.length > MAX_LINK_CHECK_PATHS) throw new BadRequestException(`Check at most ${MAX_LINK_CHECK_PATHS} paths at once`);
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const raw of paths) {
      const n = normalizePath(raw);
      if (!n.ok) throw new BadRequestException(`${String(raw)}: ${n.error}`);
      if (!seen.has(n.value)) {
        seen.add(n.value);
        unique.push(n.value);
      }
    }
    // The base is this site's own origin. Checks never reach other hosts.
    const base = (process.env.WEB_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');
    const results = await mapLimit(unique, CHECK_CONCURRENCY, (path) => checkOne(base, path));
    await this.db.transaction(async (tx) => {
      for (const r of results) {
        await tx
          .insert(linkChecks)
          .values({ path: r.path, statusCode: r.statusCode, ok: r.ok, error: r.error })
          .onConflictDoUpdate({
            target: linkChecks.path,
            set: { statusCode: r.statusCode, ok: r.ok, error: r.error, checkedAt: sql`now()` },
          });
      }
      await this.audit.record(actor, `seo.links.check:${results.length}:broken=${results.filter((r) => !r.ok).length}`, ip, tx);
    });
    return results;
  }
}

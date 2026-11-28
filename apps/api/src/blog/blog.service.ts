import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, getTableColumns, inArray, lte, ne, sql, type SQL } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { blogArticles, blogAuthors, blogCategories } from '../db/schema';
import {
  ArticleInput,
  AuthorInput,
  CategoryInput,
  isLive,
  planPublish,
  Result,
  statusAfterEdit,
  validateArticle,
  validateAuthor,
  validateCategory,
} from './blog.rules';

type ArticleRow = typeof blogArticles.$inferSelect;
const LIVE_STATUSES = ['published', 'scheduled'];

/** Columns the admin list and the public list show. The body is only loaded for a single article. */
const summaryColumns = {
  id: blogArticles.id,
  title: blogArticles.title,
  slug: blogArticles.slug,
  excerpt: blogArticles.excerpt,
  status: blogArticles.status,
  publishedAt: blogArticles.publishedAt,
  updatedAt: blogArticles.updatedAt,
  coverImage: blogArticles.coverImage,
  categoryId: blogArticles.categoryId,
  authorId: blogArticles.authorId,
  categoryName: blogCategories.name,
  categorySlug: blogCategories.slug,
  authorName: blogAuthors.name,
};

const categoryJoin = (t: typeof blogArticles) =>
  and(eq(blogCategories.id, t.categoryId), eq(blogCategories.tenantId, t.tenantId));
const authorJoin = (t: typeof blogArticles) =>
  and(eq(blogAuthors.id, t.authorId), eq(blogAuthors.tenantId, t.tenantId));

/**
 * Articles, categories and authors. Every method takes the tenant first and every query is filtered by it.
 * Each write runs inside a transaction together with its audit row, so the change and its record succeed or fail together.
 */
@Injectable()
export class BlogService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private checked<T>(result: Result<T>): T {
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  private async lockArticle(tx: Db, tenantId: string, id: number): Promise<ArticleRow> {
    const [row] = await tx
      .select()
      .from(blogArticles)
      .where(and(eq(blogArticles.id, id), eq(blogArticles.tenantId, tenantId)))
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundException('Article not found');
    return row;
  }

  private async assertReferences(tx: Db, tenantId: string, input: ArticleInput): Promise<void> {
    const [author] = await tx
      .select({ id: blogAuthors.id })
      .from(blogAuthors)
      .where(and(eq(blogAuthors.id, input.authorId), eq(blogAuthors.tenantId, tenantId)))
      .limit(1);
    if (!author) throw new BadRequestException('Author not found');
    if (input.categoryId !== null) {
      const [category] = await tx
        .select({ id: blogCategories.id })
        .from(blogCategories)
        .where(and(eq(blogCategories.id, input.categoryId), eq(blogCategories.tenantId, tenantId)))
        .limit(1);
      if (!category) throw new BadRequestException('Category not found');
    }
  }

  private async assertArticleSlugFree(tx: Db, tenantId: string, slug: string, exceptId: number | null): Promise<void> {
    const clash = exceptId === null
      ? and(eq(blogArticles.tenantId, tenantId), eq(blogArticles.slug, slug))
      : and(eq(blogArticles.tenantId, tenantId), eq(blogArticles.slug, slug), ne(blogArticles.id, exceptId));
    const [row] = await tx.select({ id: blogArticles.id }).from(blogArticles).where(clash).limit(1);
    if (row) throw new ConflictException('Another article already uses this address (slug)');
  }

  // ---------- admin: articles ----------

  async listArticles(tenantId: string, status?: string) {
    const filters: SQL[] = [eq(blogArticles.tenantId, tenantId)];
    if (status) filters.push(eq(blogArticles.status, status));
    return this.db
      .select(summaryColumns)
      .from(blogArticles)
      .leftJoin(blogCategories, categoryJoin(blogArticles))
      .innerJoin(blogAuthors, authorJoin(blogArticles))
      .where(and(...filters))
      .orderBy(desc(blogArticles.updatedAt));
  }

  async getArticle(tenantId: string, id: number): Promise<ArticleRow> {
    const [row] = await this.db
      .select()
      .from(blogArticles)
      .where(and(eq(blogArticles.id, id), eq(blogArticles.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Article not found');
    return row;
  }

  async createArticle(tenantId: string, actor: string, ip: string | null, raw: unknown): Promise<ArticleRow> {
    const input = this.checked(validateArticle(raw));
    return this.db.transaction(async (tx) => {
      await this.assertReferences(tx, tenantId, input);
      await this.assertArticleSlugFree(tx, tenantId, input.slug, null);
      const [row] = await tx
        .insert(blogArticles)
        .values({ tenantId, ...input, status: 'draft', publishedAt: null, createdBy: actor, updatedBy: actor })
        .returning();
      await this.audit.record(actor, 'blog.article.create', ip, tx, { before: {}, after: { slug: row.slug, title: row.title } }, tenantId);
      return row;
    });
  }

  async updateArticle(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown): Promise<ArticleRow> {
    const input = this.checked(validateArticle(raw));
    return this.db.transaction(async (tx) => {
      const current = await this.lockArticle(tx, tenantId, id);
      if (current.status === 'archived') {
        throw new ConflictException('This article is archived. Restore it before changing it.');
      }
      await this.assertReferences(tx, tenantId, input);
      await this.assertArticleSlugFree(tx, tenantId, input.slug, id);
      const status = statusAfterEdit(current.status);
      const [row] = await tx
        .update(blogArticles)
        .set({ ...input, status, publishedAt: null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(blogArticles.id, id))
        .returning();
      await this.audit.record(
        actor,
        'blog.article.update',
        ip,
        tx,
        { before: { status: current.status, title: current.title }, after: { status, title: row.title } },
        tenantId,
      );
      return row;
    });
  }

  /** Publish now or schedule. Requires the 2FA step-up check in the controller before this runs. */
  async publish(tenantId: string, actor: string, ip: string | null, id: number, requestedAt: Date | null): Promise<ArticleRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lockArticle(tx, tenantId, id);
      if (current.status === 'archived') {
        throw new ConflictException('This article is archived. Restore it before publishing.');
      }
      const plan = planPublish(new Date(), requestedAt);
      if (!plan.ok) throw new BadRequestException(plan.problems.join('; '));
      const body: unknown = current.body;
      if (!Array.isArray(body) || body.length === 0) throw new BadRequestException('Add some content before publishing');
      const [row] = await tx
        .update(blogArticles)
        .set({ status: plan.value.status, publishedAt: plan.value.publishedAt, updatedBy: actor, updatedAt: new Date() })
        .where(eq(blogArticles.id, id))
        .returning();
      await this.audit.record(
        actor,
        plan.value.status === 'published' ? 'blog.article.publish' : 'blog.article.schedule',
        ip,
        tx,
        {
          before: { status: current.status },
          after: { status: plan.value.status, publishedAt: plan.value.publishedAt.toISOString() },
        },
        tenantId,
      );
      return row;
    });
  }

  async unpublish(tenantId: string, actor: string, ip: string | null, id: number): Promise<ArticleRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lockArticle(tx, tenantId, id);
      if (current.status === 'archived') throw new ConflictException('This article is archived. Restore it first.');
      const [row] = await tx
        .update(blogArticles)
        .set({ status: 'draft', publishedAt: null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(blogArticles.id, id))
        .returning();
      await this.audit.record(actor, 'blog.article.unpublish', ip, tx, { before: { status: current.status }, after: { status: 'draft' } }, tenantId);
      return row;
    });
  }

  async setArchived(tenantId: string, actor: string, ip: string | null, id: number, archived: boolean): Promise<ArticleRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lockArticle(tx, tenantId, id);
      if (archived === (current.status === 'archived')) return current;
      const [row] = await tx
        .update(blogArticles)
        .set({
          status: archived ? 'archived' : 'draft',
          publishedAt: archived ? current.publishedAt : null,
          updatedBy: actor,
          updatedAt: new Date(),
        })
        .where(eq(blogArticles.id, id))
        .returning();
      await this.audit.record(
        actor,
        archived ? 'blog.article.archive' : 'blog.article.restore',
        ip,
        tx,
        { before: { status: current.status }, after: { status: row.status } },
        tenantId,
      );
      return row;
    });
  }

  // ---------- admin: categories ----------

  async listCategories(tenantId: string) {
    return this.db
      .select()
      .from(blogCategories)
      .where(eq(blogCategories.tenantId, tenantId))
      .orderBy(asc(blogCategories.name));
  }

  async createCategory(tenantId: string, actor: string, ip: string | null, raw: unknown) {
    const input: CategoryInput = this.checked(validateCategory(raw));
    return this.db.transaction(async (tx) => {
      const [clash] = await tx
        .select({ id: blogCategories.id })
        .from(blogCategories)
        .where(and(eq(blogCategories.tenantId, tenantId), eq(blogCategories.slug, input.slug)))
        .limit(1);
      if (clash) throw new ConflictException('Another category already uses this address (slug)');
      const [row] = await tx.insert(blogCategories).values({ tenantId, ...input }).returning();
      await this.audit.record(actor, 'blog.category.create', ip, tx, { before: {}, after: { slug: row.slug, name: row.name } }, tenantId);
      return row;
    });
  }

  async updateCategory(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const input: CategoryInput = this.checked(validateCategory(raw));
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(blogCategories)
        .where(and(eq(blogCategories.id, id), eq(blogCategories.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Category not found');
      const [clash] = await tx
        .select({ id: blogCategories.id })
        .from(blogCategories)
        .where(and(eq(blogCategories.tenantId, tenantId), eq(blogCategories.slug, input.slug), ne(blogCategories.id, id)))
        .limit(1);
      if (clash) throw new ConflictException('Another category already uses this address (slug)');
      const [row] = await tx.update(blogCategories).set(input).where(eq(blogCategories.id, id)).returning();
      await this.audit.record(
        actor,
        'blog.category.update',
        ip,
        tx,
        { before: { slug: current.slug, name: current.name }, after: { slug: row.slug, name: row.name } },
        tenantId,
      );
      return row;
    });
  }

  // ---------- admin: authors ----------

  async listAuthors(tenantId: string) {
    return this.db.select().from(blogAuthors).where(eq(blogAuthors.tenantId, tenantId)).orderBy(asc(blogAuthors.name));
  }

  async createAuthor(tenantId: string, actor: string, ip: string | null, raw: unknown) {
    const input: AuthorInput = this.checked(validateAuthor(raw));
    return this.db.transaction(async (tx) => {
      const [clash] = await tx
        .select({ id: blogAuthors.id })
        .from(blogAuthors)
        .where(and(eq(blogAuthors.tenantId, tenantId), eq(blogAuthors.slug, input.slug)))
        .limit(1);
      if (clash) throw new ConflictException('Another author already uses this address (slug)');
      const [row] = await tx.insert(blogAuthors).values({ tenantId, ...input }).returning();
      await this.audit.record(actor, 'blog.author.create', ip, tx, { before: {}, after: { slug: row.slug, name: row.name } }, tenantId);
      return row;
    });
  }

  async updateAuthor(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const input: AuthorInput = this.checked(validateAuthor(raw));
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(blogAuthors)
        .where(and(eq(blogAuthors.id, id), eq(blogAuthors.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Author not found');
      const [clash] = await tx
        .select({ id: blogAuthors.id })
        .from(blogAuthors)
        .where(and(eq(blogAuthors.tenantId, tenantId), eq(blogAuthors.slug, input.slug), ne(blogAuthors.id, id)))
        .limit(1);
      if (clash) throw new ConflictException('Another author already uses this address (slug)');
      const [row] = await tx.update(blogAuthors).set(input).where(eq(blogAuthors.id, id)).returning();
      await this.audit.record(
        actor,
        'blog.author.update',
        ip,
        tx,
        { before: { slug: current.slug, name: current.name }, after: { slug: row.slug, name: row.name } },
        tenantId,
      );
      return row;
    });
  }

  // ---------- public: what visitors see ----------

  /** Live articles, newest first. Scheduled articles appear by themselves once their time passes. */
  async listLive(
    tenantId: string,
    opts: { category: string | null; page: number; pageSize: number },
    now: Date = new Date(),
  ) {
    const filters: SQL[] = [
      eq(blogArticles.tenantId, tenantId),
      inArray(blogArticles.status, LIVE_STATUSES),
      lte(blogArticles.publishedAt, now),
    ];
    if (opts.category) filters.push(eq(blogCategories.slug, opts.category));
    const where = and(...filters);

    const rows = await this.db
      .select({
        id: blogArticles.id,
        title: blogArticles.title,
        slug: blogArticles.slug,
        excerpt: blogArticles.excerpt,
        coverImage: blogArticles.coverImage,
        publishedAt: blogArticles.publishedAt,
        categoryName: blogCategories.name,
        categorySlug: blogCategories.slug,
        authorName: blogAuthors.name,
      })
      .from(blogArticles)
      .leftJoin(blogCategories, categoryJoin(blogArticles))
      .innerJoin(blogAuthors, authorJoin(blogArticles))
      .where(where)
      .orderBy(desc(blogArticles.publishedAt))
      .limit(opts.pageSize)
      .offset((opts.page - 1) * opts.pageSize);

    const [count] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(blogArticles)
      .leftJoin(blogCategories, categoryJoin(blogArticles))
      .innerJoin(blogAuthors, authorJoin(blogArticles))
      .where(where);

    return { items: rows, total: count?.n ?? 0, page: opts.page, pageSize: opts.pageSize };
  }

  /** One live article with its body, category and author. Anything not live is reported as not found. */
  async getLive(tenantId: string, slug: string, now: Date = new Date()) {
    const [row] = await this.db
      .select({
        ...getTableColumns(blogArticles),
        categoryName: blogCategories.name,
        categorySlug: blogCategories.slug,
        categoryDescription: blogCategories.description,
        authorName: blogAuthors.name,
        authorRole: blogAuthors.role,
        authorBio: blogAuthors.bio,
        authorAvatar: blogAuthors.avatarUrl,
      })
      .from(blogArticles)
      .leftJoin(blogCategories, categoryJoin(blogArticles))
      .innerJoin(blogAuthors, authorJoin(blogArticles))
      .where(and(eq(blogArticles.tenantId, tenantId), eq(blogArticles.slug, slug)))
      .limit(1);
    if (!row || !isLive(row, now)) throw new NotFoundException('Article not found');
    const { tenantId: _t, createdBy: _c, updatedBy: _u, ...publicRow } = row;
    void _t;
    void _c;
    void _u;
    return publicRow;
  }

  async listPublicCategories(tenantId: string) {
    return this.db
      .select({ id: blogCategories.id, name: blogCategories.name, slug: blogCategories.slug, description: blogCategories.description })
      .from(blogCategories)
      .where(eq(blogCategories.tenantId, tenantId))
      .orderBy(asc(blogCategories.name));
  }
}

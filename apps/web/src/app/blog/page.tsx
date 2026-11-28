import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { formatArticleDate, readBlogCategories, readLiveArticles } from '@/lib/blog';

export const metadata = {
  title: 'Blog',
  description: 'Writing on AI, automation, modern web engineering and building software that lasts.',
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default async function BlogPage({ searchParams }: { searchParams: { category?: string; page?: string } }) {
  const copy = await serverCopy();
  const page = Math.max(1, Math.floor(Number(searchParams.page ?? '1')) || 1);
  const category = searchParams.category && SLUG.test(searchParams.category) ? searchParams.category : undefined;
  const [list, categories] = await Promise.all([
    readLiveArticles({ category, page, pageSize: 12 }),
    readBlogCategories(),
  ]);
  const totalPages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const hrefFor = (p: number, cat?: string) => {
    const q = new URLSearchParams();
    if (cat) q.set('category', cat);
    if (p > 1) q.set('page', String(p));
    const s = q.toString();
    return s ? `/blog?${s}` : '/blog';
  };
  const chip = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
      active ? 'border-brand bg-brand/10 text-primary' : 'border-subtle text-secondary hover:border-brand/50 hover:text-primary'
    }`;

  return (
    <div className="container-page py-24 md:py-32">
      <header className="mx-auto max-w-2xl text-center">
        <Badge className="mb-4">{copy.t('blog.insights')}</Badge>
        <h1 className="text-h1 mb-6">{copy.t('blog.insights-and-tutorials')}</h1>
        <p className="text-lg text-secondary">{copy.t('blog.writing-on-ai-automation')}</p>
      </header>

      {categories.length > 0 && (
        <nav aria-label={copy.t('blog.categories')} className="mt-12 flex flex-wrap justify-center gap-2">
          <Link href="/blog" className={chip(!category)}>{copy.t('blog.all')}</Link>
          {categories.map((c) => (
            <Link key={c.id} href={hrefFor(1, c.slug)} className={chip(category === c.slug)}>{c.name}</Link>
          ))}
        </nav>
      )}

      {!list ? (
        <p className="mt-16 text-center text-secondary">{copy.t('blog.the-blog-is-not')}</p>
      ) : list.items.length === 0 ? (
        <p className="mt-16 text-center text-secondary">{copy.t('blog.no-articles-here-yet')}</p>
      ) : (
        <ul role="list" className="mt-14 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {list.items.map((a) => (
            <li key={a.id}>
              <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-subtle bg-elevated/85 shadow-sm">
                {a.coverImage && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.coverImage} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                )}
                <div className="flex flex-1 flex-col gap-3 p-6">
                  {a.categoryName && (
                    <span className="text-xs font-semibold uppercase tracking-wide text-link">{a.categoryName}</span>
                  )}
                  <h2 className="text-xl font-semibold text-primary">
                    <Link href={`/blog/${a.slug}`} className="hover:underline">{a.title}</Link>
                  </h2>
                  {a.excerpt && <p className="text-secondary">{a.excerpt}</p>}
                  <p className="mt-auto pt-4 text-sm text-muted">
                    {a.authorName} · {formatArticleDate(a.publishedAt)}
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {list && totalPages > 1 && (
        <nav aria-label={copy.t('blog.pagination')} className="mt-14 flex items-center justify-center gap-6 text-sm">
          {list.page > 1 && <Link href={hrefFor(list.page - 1, category)} className="font-semibold text-link">{copy.t('blog.newer')}</Link>}
          <span className="text-muted">Page {list.page} of {totalPages}</span>
          {list.page < totalPages && <Link href={hrefFor(list.page + 1, category)} className="font-semibold text-link">{copy.t('blog.older')}</Link>}
        </nav>
      )}
    </div>
  );
}

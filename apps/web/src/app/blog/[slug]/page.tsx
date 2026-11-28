import { serverCopy } from '@/lib/site-copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BlogBody } from '@/components/blog/BlogBody';
import { formatArticleDate, readingMinutes, readLiveArticle } from '@/lib/blog';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const article = await readLiveArticle(params.slug);
  if (!article) return { title: 'Article not found' };
  const title = article.metaTitle ?? article.title;
  const description = article.metaDescription ?? article.excerpt ?? undefined;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      images: article.coverImage ? [article.coverImage] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  const article = await readLiveArticle(params.slug);
  if (!article) notFound();

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt ?? undefined,
    datePublished: article.publishedAt,
    author: { '@type': 'Person', name: article.authorName },
    image: article.coverImage ?? undefined,
  }).replace(/</g, '\\u003c');

  return (
    <article className="container-page py-24 md:py-28">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="mx-auto max-w-3xl">
        <nav aria-label={copy.t('blog.article.breadcrumb')} className="text-sm text-muted">
          <Link href="/blog" className="hover:text-primary">{copy.t('blog.article.blog')}</Link>
          {article.categoryName && article.categorySlug && (
            <>
              {' · '}
              <Link href={`/blog?category=${article.categorySlug}`} className="hover:text-primary">{article.categoryName}</Link>
            </>
          )}
        </nav>

        <h1 className="mt-6 text-h1">{article.title}</h1>
        {article.excerpt && <p className="mt-6 text-xl text-secondary">{article.excerpt}</p>}
        <p className="mt-6 text-sm text-muted">
          {article.authorName} · {formatArticleDate(article.publishedAt)} · {readingMinutes(article.body)} min read
        </p>

        {article.coverImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={article.coverImage} alt="" className="mt-10 w-full rounded-3xl border border-subtle" />
        )}

        <div className="mt-12">
          <BlogBody blocks={article.body} />
        </div>

        <footer className="mt-16 flex items-start gap-5 rounded-3xl border border-subtle bg-elevated/85 p-6">
          {article.authorAvatar && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={article.authorAvatar} alt="" className="h-16 w-16 flex-none rounded-full object-cover" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-primary">{article.authorName}</p>
            {article.authorRole && <p className="text-sm text-muted">{article.authorRole}</p>}
            {article.authorBio && <p className="text-secondary">{article.authorBio}</p>}
          </div>
        </footer>
      </div>
    </article>
  );
}

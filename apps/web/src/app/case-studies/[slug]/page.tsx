import { serverCopy } from '@/lib/site-copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { VideoEmbed } from '@/components/media/VideoEmbed';
import { readCaseStudy } from '@/lib/case-studies';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const c = await readCaseStudy(params.slug);
  if (!c) return { title: 'Case study not found' };
  return {
    title: c.title,
    description: c.summary,
    openGraph: { title: c.title, description: c.summary, type: 'article', images: c.heroUrl ? [c.heroUrl] : undefined },
  };
}

export default async function CaseStudyPage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  const c = await readCaseStudy(params.slug);
  if (!c) notFound();

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: c.title,
    description: c.summary,
    datePublished: c.publishedAt,
    creator: { '@type': 'Organization', name: 'Nova Horizon' },
    about: c.industry ?? undefined,
  }).replace(/</g, '\\u003c');

  const sections: { heading: string; text: string | null }[] = [
    { heading: 'The challenge', text: c.challenge },
    { heading: 'Our approach', text: c.approach },
    { heading: 'The outcome', text: c.outcome },
  ];

  return (
    <article className="container-page py-24 md:py-28">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="mx-auto max-w-4xl">
        <nav aria-label={copy.t('case-study.breadcrumb')} className="text-sm text-muted">
          <Link href="/case-studies" className="hover:text-primary">{copy.t('case-study.case-studies')}</Link>
        </nav>
        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-link">
          {[c.clientName, c.industry].filter(Boolean).join(' · ')}
        </p>
        <h1 className="mt-3 text-h1">{c.title}</h1>
        <p className="mt-6 text-xl text-secondary">{c.summary}</p>

        {c.metrics.length > 0 && (
          <dl className="mt-12 grid gap-6 rounded-3xl border border-subtle bg-elevated/85 p-8 sm:grid-cols-3">
            {c.metrics.map((m) => (
              <div key={m.label}>
                <dt className="text-sm text-muted">{m.label}</dt>
                <dd className="mt-1 text-3xl font-semibold text-primary">{m.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {c.heroUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.heroUrl} alt="" className="mt-12 w-full rounded-3xl border border-subtle" />
        )}

        <div className="mt-14 space-y-12">
          {sections.map((s) =>
            s.text ? (
              <section key={s.heading} className="space-y-3">
                <h2 className="text-h3 text-primary">{s.heading}</h2>
                <p className="whitespace-pre-line text-[17px] leading-relaxed text-secondary">{s.text}</p>
              </section>
            ) : null,
          )}
        </div>

        {c.video && (
          <section className="mt-14">
            <VideoEmbed video={c.video} />
          </section>
        )}

        {c.gallery.length > 0 && (
          <section className="mt-14 grid gap-4 sm:grid-cols-2">
            {c.gallery.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${src}-${i}`} src={src} alt="" loading="lazy" className="w-full rounded-2xl border border-subtle" />
            ))}
          </section>
        )}

        {(c.technologies.length > 0 || c.services.length > 0) && (
          <footer className="mt-16 grid gap-8 border-t border-subtle pt-10 md:grid-cols-2">
            {c.services.length > 0 && (
              <div>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{copy.t('case-study.services')}</h2>
                <ul className="flex flex-wrap gap-2">{c.services.map((s) => <li key={s} className="rounded-full border border-subtle px-3 py-1 text-sm text-secondary">{s}</li>)}</ul>
              </div>
            )}
            {c.technologies.length > 0 && (
              <div>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{copy.t('case-study.technologies')}</h2>
                <ul className="flex flex-wrap gap-2">{c.technologies.map((t) => <li key={t} className="rounded-full border border-subtle px-3 py-1 text-sm text-secondary">{t}</li>)}</ul>
              </div>
            )}
          </footer>
        )}
      </div>
    </article>
  );
}

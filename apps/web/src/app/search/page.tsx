import { serverCopy } from '@/lib/site-copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Search as SearchIcon, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Card';
import { StaggerItem } from '@/components/effects/StaggerItem';
import { searchIndex } from '@/lib/search-index';
import { searchEntries, tokenize } from '@/lib/search';

// Result pages are per-query and thin, so keep them out of the index.
export const metadata: Metadata = {
  title: 'Search',
  description: 'Search services, industries, case studies, FAQs and glossary terms.',
  robots: { index: false, follow: true },
};

const MAX_QUERY_LENGTH = 100;

export default async function SearchPage({ searchParams }: { searchParams: { q?: string } }) {
  const copy = await serverCopy();
  const raw = typeof searchParams.q === 'string' ? searchParams.q : '';
  const query = raw.slice(0, MAX_QUERY_LENGTH).trim();
  const hasQuery = tokenize(query).length > 0;
  const results = hasQuery ? searchEntries(searchIndex, query) : [];

  return (
    <div className="container-page py-20 md:py-28">
      <header className="mx-auto max-w-3xl text-center">
        <h1 className="text-h2 font-display">{copy.t('search.search-the-site')}</h1>
        <p className="mt-4 text-secondary">{copy.t('search.find-services-industries-case')}</p>
      </header>

      {/* A plain GET form, so search works without JavaScript. */}
      <form action="/search" method="get" role="search" className="mx-auto mt-10 flex max-w-2xl gap-3">
        <label htmlFor="site-search" className="sr-only">{copy.t('search.search-nova-horizon')}</label>
        <input
          id="site-search"
          name="q"
          type="search"
          defaultValue={query}
          placeholder={copy.t('search.for-example-web-development')}
          maxLength={MAX_QUERY_LENGTH}
          autoComplete="off"
          className="h-12 flex-1 rounded-xl border border-subtle bg-elevated px-4 text-primary placeholder:text-muted focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/40"
        />
        <Button type="submit" size="md" className="h-12">
          <SearchIcon className="h-4 w-4" aria-hidden="true" />
          Search
        </Button>
      </form>

      <section aria-live="polite" className="mx-auto mt-12 max-w-3xl">
        {!hasQuery && (
          <p className="text-center text-sm text-muted">{copy.t('search.type-a-word-to')}</p>
        )}

        {hasQuery && results.length === 0 && (
          <EmptyState
            title={`No results for “${query}”`}
            description="Try a shorter word, check the spelling, or browse the services and industries."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/services"><Button variant="secondary" size="sm">{copy.t('search.browse-services')}</Button></Link>
                <Link href="/contact"><Button size="sm">{copy.t('search.ask-us-directly')}</Button></Link>
              </div>
            }
          />
        )}

        {results.length > 0 && (
          <>
            <p className="mb-4 text-sm text-muted">
              {results.length} {results.length === 1 ? 'result' : 'results'} for “{query}”
            </p>
            <ul className="space-y-3">
              {results.map((r, i) => (
                <li key={`${r.href}-${r.title}`}>
                  <StaggerItem index={i}>
                    <Link href={r.href} className="group block focus-visible:outline-none">
                      <Card interactive className="flex items-center justify-between gap-4 p-5">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold uppercase tracking-wider text-brand">{r.section}</div>
                          <div className="mt-1 font-semibold text-primary group-hover:text-brand">{r.title}</div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </Card>
                    </Link>
                  </StaggerItem>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageRenderer } from '@/components/cms/PageRenderer';
import { DEFAULT_LOCALE, LOCALES } from '@/lib/cms-document';
import { readPublicPage } from '@/lib/cms-public';

const LANGUAGE_PREFIXES: readonly string[] = LOCALES.map((l) => l.code).filter((c) => c !== DEFAULT_LOCALE);

function addressOf(parts: string[]): { locale: string; slug: string } | null {
  const segments = [...parts];
  let locale = DEFAULT_LOCALE;
  if (segments.length > 0 && LANGUAGE_PREFIXES.includes(segments[0])) locale = segments.shift() as string;
  if (segments.length > 1) return null;
  if (segments.length === 0) return null;
  return { locale, slug: segments[0] };
}

export async function generateMetadata({ params }: { params: { slug: string[] } }): Promise<Metadata> {
  const address = addressOf(params.slug);
  if (!address) return {};
  const page = await readPublicPage(address.slug, address.locale);
  if (!page) return {};
  return {
    title: page.document.meta.title,
    description: page.document.meta.description,
  };
}

export default async function CmsPage({ params }: { params: { slug: string[] } }) {
  const address = addressOf(params.slug);
  if (!address) notFound();
  const page = await readPublicPage(address.slug, address.locale);
  if (!page) notFound();
  return <PageRenderer document={page.document} />;
}

import { publicHostHeader } from './public-host';
import { normaliseSite, type PageDocument, type SiteDocument } from './cms-document';

const API_URL = (
  process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

type Live<T> = { locale: string; document: T };

/** A published page for this host, in the requested language or the default one. Null when there is none. */
export async function readPublicPage(slug: string, locale: string): Promise<Live<PageDocument> | null> {
  try {
    const res = await fetch(`${API_URL}/v1/pages/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`, {
      headers: publicHostHeader(),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return (await res.json()) as Live<PageDocument>;
  } catch {
    return null;
  }
}

/** The published site settings for this host. Null when none are published. */
export async function readPublicSite(locale: string): Promise<Live<SiteDocument> | null> {
  try {
    const res = await fetch(`${API_URL}/v1/site?locale=${encodeURIComponent(locale)}`, {
      headers: publicHostHeader(),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Live<SiteDocument>;
    return { ...body, document: normaliseSite(body.document) };
  } catch {
    return null;
  }
}

import { publicHostHeader } from './public-host';

/**
 * Public content reads. The web app no longer touches a database directly: content comes
 * from the Nova API (apps/api), which reads Postgres. Returns null when the key is unset or
 * the API is unreachable, so every caller falls back to the static files in src/content.
 */
const API_URL = (
  process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

/**
 * Pass a locale such as 'fr' to get that translation. When the translation does not exist the
 * API returns the default-language content, so callers never receive an empty page.
 */
export async function readContent<T>(key: string, locale?: string): Promise<T | null> {
  try {
    const query = locale && locale !== 'en' ? `?locale=${encodeURIComponent(locale)}` : '';
    const res = await fetch(`${API_URL}/v1/content/${encodeURIComponent(key)}${query}`, {
      headers: publicHostHeader(),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content?: T | null };
    return body.content ?? null;
  } catch {
    return null;
  }
}

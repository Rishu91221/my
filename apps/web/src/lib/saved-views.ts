/**
 * Saved filter views. Pure rules first; the storage helpers at the bottom read and write
 * localStorage only in the browser, and quietly do nothing on the server or in private mode.
 */

export type SavedView = { name: string; filters: Record<string, string> };
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const MAX_VIEWS = 20;
export const MAX_NAME_LENGTH = 40;

export function validateViewName(input: string): Result<string> {
  const name = input.trim().replace(/\s+/g, ' ');
  if (name.length === 0) return { ok: false, error: 'Give the view a name' };
  if (name.length > MAX_NAME_LENGTH) return { ok: false, error: `Names can be ${MAX_NAME_LENGTH} characters at most` };
  return { ok: true, value: name };
}

/** Saving under an existing name (ignoring case) replaces that view. */
export function upsertView(views: SavedView[], view: SavedView): Result<SavedView[]> {
  const key = view.name.toLowerCase();
  const index = views.findIndex((v) => v.name.toLowerCase() === key);
  if (index === -1 && views.length >= MAX_VIEWS) {
    return { ok: false, error: `You can keep ${MAX_VIEWS} saved views. Remove one first.` };
  }
  const next = index === -1 ? [...views, view] : views.map((v, i) => (i === index ? view : v));
  return { ok: true, value: next };
}

export function removeView(views: SavedView[], name: string): SavedView[] {
  const key = name.toLowerCase();
  return views.filter((v) => v.name.toLowerCase() !== key);
}

/** Keys sorted and empty values dropped, so the same filters always give the same URL. */
export function serializeFilters(filters: Record<string, string>): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(filters).sort()) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  return params.toString();
}

/** Only keys on the allow-list are read, so a shared link cannot inject arbitrary state. */
export function parseFilters(search: string, allowed: readonly string[]): Record<string, string> {
  const params = new URLSearchParams(search);
  const out: Record<string, string> = {};
  for (const key of allowed) {
    const value = params.get(key);
    if (value) out[key] = value.slice(0, 100);
  }
  return out;
}

/** Reads stored JSON defensively. Bad entries are skipped, duplicates dropped, and the limit applied. */
export function parseStoredViews(raw: string | null): SavedView[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: SavedView[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const { name, filters } = item as Record<string, unknown>;
    if (typeof name !== 'string' || !filters || typeof filters !== 'object') continue;
    const checked = validateViewName(name);
    if (!checked.ok) continue;
    if (out.some((v) => v.name.toLowerCase() === checked.value.toLowerCase())) continue;
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters as Record<string, unknown>)) {
      if (/^[a-z]{1,30}$/i.test(key) && typeof value === 'string' && value.length <= 100) clean[key] = value;
    }
    out.push({ name: checked.value, filters: clean });
    if (out.length >= MAX_VIEWS) break;
  }
  return out;
}

const keyFor = (namespace: string) => `nova.views.${namespace}`;

export function loadViews(namespace: string): SavedView[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseStoredViews(window.localStorage.getItem(keyFor(namespace)));
  } catch {
    return [];
  }
}

export function storeViews(namespace: string, views: SavedView[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(keyFor(namespace), JSON.stringify(views));
  } catch {
    // Private mode or full storage: the views last until the tab closes.
  }
}

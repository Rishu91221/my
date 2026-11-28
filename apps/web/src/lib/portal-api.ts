/** Client-side API calls for the client portal. A 401 sends the client to the portal login, not the admin login. */
import { ApiError } from '@/lib/admin-api';

export async function portalApi<T>(path: string, init: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}): Promise<T> {
  const hasBody = init.body !== undefined;
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? 'GET',
    cache: 'no-store',
    headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401) {
    window.location.href = '/portal/login';
    throw new ApiError('Please sign in to your client portal.');
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as { message?: string | string[] }) : {};
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new ApiError(message || 'Something went wrong. Please try again.');
  }
  return data as T;
}

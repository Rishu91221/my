/**
 * Inline preview (blueprint section 19). Pure rules: which types may be shown inline, and the headers that
 * keep the response from running script or being cached.
 */

export const PREVIEWABLE_MIME = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export function canPreview(mimeType: string): boolean {
  return (PREVIEWABLE_MIME as readonly string[]).includes(mimeType);
}

/**
 * Headers for an inline preview. The content type is the trusted type stored on the version, never the
 * client's claim. The sandbox CSP stops any script in the file from running on this origin. Nothing is cached publicly.
 */
export function previewHeaders(mimeType: string, filename: string): Record<string, string> {
  const safeName = /^[A-Za-z0-9._-]{1,140}$/.test(filename) ? filename : 'document';
  return {
    'Content-Type': mimeType,
    'Content-Disposition': `inline; filename="${safeName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox; frame-ancestors 'self'",
    'Cache-Control': 'private, no-store',
  };
}

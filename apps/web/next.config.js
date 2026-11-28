/** @type {import('next').NextConfig} */
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '');

// CDN for static assets (_next/static, public files). Set CDN_BASE_URL, for example
// https://cdn.example.com, in production. Empty means assets are served from the app origin.
const CDN_BASE_URL = (process.env.CDN_BASE_URL || '').replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  assetPrefix: CDN_BASE_URL || undefined,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: 'https', hostname: '**.r2.cloudflarestorage.com' },
      { protocol: 'https', hostname: '**.r2.dev' },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
    ];
  },

  // Browser calls to /api/v1/* go to the Nova API. Keeps cookies and CORS simple.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/v1/:path*` }];
  },
};
module.exports = nextConfig;

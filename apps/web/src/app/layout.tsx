import { cookies } from 'next/headers';
import { LOCALE_COOKIE, parseLocale } from '@/lib/locale';
import type { Metadata } from 'next';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AnnouncementBar } from '@/components/layout/AnnouncementBar';
import { ThemeScript } from '@/components/layout/ThemeScript';
import { WebVitals } from '@/components/telemetry/WebVitals';
import { PageVisit } from '@/components/telemetry/PageVisit';
import { readContent } from '@/lib/cms';
import { readPublicSite } from '@/lib/cms-public';
import { DEFAULT_LOCALE } from '@/lib/cms-document';
import { themeToCss } from '@/lib/theme';
import { CopyProvider } from '@/lib/copy-context';
import { LiveChatWidget } from '@/components/chat/LiveChatWidget';
import { UtmCapture } from '@/components/marketing/UtmCapture';
import './globals.css';

// Change this one value when you move to a custom domain
// (or set NEXT_PUBLIC_SITE_URL in Cloudflare and leave this fallback).
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://nova-horizon-website.pages.dev'
).replace(/\/$/, '');

const SITE_TITLE = 'Nova Horizon — Software that scales';
const SITE_DESCRIPTION =
  'We build web, software, and mobile products that load fast, stay secure, and convert.';

// Paste your Bing Webmaster Tools code here when you have it (leave '' until then).
const BING_VERIFICATION = '';

const baseMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    siteName: 'Nova Horizon',
    type: 'website',
  },
  verification: {
    google: 'UHkCY9Pk2p1DmsMTJyKO_03Q8XrLzauUlB3ral1B_K0',
    ...(BING_VERIFICATION
      ? { other: { 'msvalidate.01': BING_VERIFICATION } }
      : {}),
  },
};

/** Title and description come from the published site settings when they exist, otherwise the defaults above. */
export async function generateMetadata(): Promise<Metadata> {
  const site = (await readPublicSite(DEFAULT_LOCALE))?.document;
  const title = site?.siteName ? `${site.siteName}` : SITE_TITLE;
  const description = site?.defaultDescription || SITE_DESCRIPTION;
  const base = baseMetadata.openGraph as Record<string, unknown>;
  return {
    ...baseMetadata,
    title,
    description,
    openGraph: { ...base, title, description },
  };
}

export const revalidate = 60;

type AnnouncementData = {
  text: string;
  isActive: boolean;
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let announcement: AnnouncementData = { text: '', isActive: false };
  const siteDoc = (await readPublicSite(DEFAULT_LOCALE))?.document ?? null;
  const uiLocale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const themeCss = themeToCss(siteDoc?.theme);

  const cmsAnnouncement = await readContent<AnnouncementData>('announcement');
  if (cmsAnnouncement) announcement = cmsAnnouncement;

  // Organization schema for Google Search
  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Nova Horizon',
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: '+91-9695379053',
        contactType: 'Customer Service',
        email: 'hinovahorizon@gmail.com',
        areaServed: 'IN',
        availableLanguage: ['English', 'Hindi'],
      },
      {
        '@type': 'ContactPoint',
        telephone: '+91-9170090151',
        contactType: 'Sales',
        email: 'hinovahorizon@gmail.com',
        areaServed: 'IN',
        availableLanguage: ['English', 'Hindi'],
      },
    ],
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Varanasi',
      addressRegion: 'Uttar Pradesh',
      addressCountry: 'IN',
    },
    // Add real company profiles here later (LinkedIn, X, Clutch, etc.)
    // sameAs: ['https://www.linkedin.com/company/your-real-page'],
  };

  const safeOrgSchema = JSON.stringify(orgSchema).replace(/</g, '\\u003c');

  return (
       <html lang={uiLocale} suppressHydrationWarning className="bg-[rgb(var(--bg-base))] text-[rgb(var(--text-primary))]">
      <head>
        <ThemeScript />
        {themeCss && <style id="site-theme" dangerouslySetInnerHTML={{ __html: themeCss }} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700&family=JetBrains+Mono:wght@500&display=swap"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeOrgSchema }}
        />
      </head>
      <body className="min-h-screen flex flex-col pb-24 md:pb-0 font-sans antialiased">
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-bg-mesh" />
        {announcement.isActive && (
          <AnnouncementBar text={announcement.text} isActive={announcement.isActive} />
        )}
        <Header copyOverrides={siteDoc?.copy} cmsNavigation={siteDoc?.navigation} locale={uiLocale} />
        <main id="main-content" tabIndex={-1} className="flex-1">
          <CopyProvider locale={uiLocale} overrides={siteDoc?.copy ?? {}}>{children}</CopyProvider>
        <LiveChatWidget />
        <UtmCapture />
        </main>
        <Footer site={siteDoc} />
        <WebVitals />
        <PageVisit />
      </body>
    </html>
  );
}

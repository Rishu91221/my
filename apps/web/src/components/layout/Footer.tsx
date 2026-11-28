import Link from 'next/link';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { ArrowUpRight, Circle } from 'lucide-react';
import { footerData, footerSocials, footerCertifications } from '@/content/site-data';
import { BrandMark } from '@/components/brand/BrandMark';
import { NewsletterForm } from '@/components/marketing/NewsletterForm';
import type { SiteDocument } from '@/lib/cms-document';
import { createCopy } from '@/lib/copy';
import { COPY_CATALOGUE } from '@/content/copy.catalogue';

export function Footer({ site }: { site?: SiteDocument | null } = {}) {
  const currentYear = new Date().getFullYear();
  const siteName = site?.siteName ?? 'Nova Horizon';
  const copy = createCopy(COPY_CATALOGUE, site?.copy ?? {});
  // Published footer links replace the built-in columns when there are any.
  const footerGroups: Record<string, { name: string; href: string }[]> =
    site && site.footer.links.length > 0
      ? { Links: site.footer.links.map((l) => ({ name: l.label, href: l.href })) }
      : footerData;

  return (
    <footer className="relative mt-auto overflow-hidden border-t border-subtle bg-surface/60">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-brand-gradient opacity-60" />
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />

      <div className="container-page relative py-16 md:py-20">
        <div className="mb-14 flex flex-col gap-8 rounded-3xl border border-subtle bg-elevated/80 p-8 shadow-md md:flex-row md:items-center md:justify-between md:p-10">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{copy.t('footer.cta.title')}</h2>
            <p className="mt-2 text-secondary">{copy.t('footer.cta.text')}</p>
          </div>
          <Link
            href="/contact"
            className="group inline-flex h-12 items-center gap-2 self-start rounded-xl bg-brand-gradient px-6 font-semibold text-white shadow-md shadow-brand/20 transition-all hover:-translate-y-0.5 hover:shadow-glow md:self-auto"
          >
            {copy.t('footer.cta.button')}
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
          </Link>
        </div>

        <NewsletterForm />

        <div className="grid grid-cols-2 gap-10 pb-12 md:grid-cols-4 lg:grid-cols-7">
          <div className="col-span-2 lg:col-span-2 lg:pr-8">
            <Link href="/" className="mb-5 flex items-center gap-2.5 text-xl font-bold tracking-tight">
              <BrandMark size="lg" />
              {siteName}
            </Link>
            <p className="mb-6 max-w-xs text-sm leading-relaxed text-secondary">
              {site?.footer.text ?? 'We build web, software, and mobile products that load fast, stay secure, and convert.'}
            </p>
            <Link
              href="/status"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-subtle bg-elevated px-3 py-1.5 text-sm text-secondary transition-colors hover:text-primary"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-success-fill opacity-60" />
                <Circle className="relative h-2 w-2 fill-brand-success text-brand-success" aria-hidden />
              </span>
              All systems operational
            </Link>
          </div>

          {Object.entries(footerGroups).map(([category, links]) => (
            <div key={category}>
              <div className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{category}</div>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.name}>
                    <Link href={link.href} className="text-sm text-secondary transition-colors hover:text-brand">
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center justify-between gap-6 border-t border-subtle pt-8 xl:flex-row">
          <div className="flex flex-col items-center gap-3 text-sm text-muted md:flex-row md:gap-5">
            <LanguageSwitcher />
          <span>© {currentYear} {siteName}. {copy.t('footer.rights')}</span>
            <div className="flex items-center gap-4">
              <Link href="/sitemap" className="hover:text-primary">{copy.t('footer.legal.sitemap')}</Link>
              <Link href="/accessibility" className="hover:text-primary">{copy.t('footer.legal.accessibility')}</Link>
              <Link href="/privacy-policy" className="hover:text-primary">{copy.t('footer.legal.privacy')}</Link>
            </div>
          </div>

          <div className="flex items-center gap-5">
            <div className="hidden items-center gap-2 sm:flex">
              {footerCertifications.map((cert) => (
                <a
                  key={cert.name}
                  href={cert.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-subtle bg-elevated px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:border-brand/40 hover:text-primary"
                >
                  {cert.name}
                </a>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {footerSocials.map((social) => (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.name}
                  className="grid h-9 w-9 place-items-center rounded-full border border-subtle bg-elevated text-muted transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:text-brand"
                >
                  <social.icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

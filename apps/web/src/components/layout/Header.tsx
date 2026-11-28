'use client';

import Link from 'next/link';
import { createCopy } from '@/lib/copy';
import { resolveCatalogue } from '@/lib/i18n';
import { parseLocale } from '@/lib/locale';
import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X, ChevronDown, ArrowRight, Phone, MessageCircle, Search } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { BrandMark } from '@/components/brand/BrandMark';
import { Button } from '@/components/ui/Button';
import { navData } from '@/content/site-data';
import { cn } from '@/lib/utils';

export function Header({ cmsNavigation, copyOverrides, locale }: { cmsNavigation?: { label: string; href: string }[]; copyOverrides?: Record<string, string>; locale?: string } = {}) {
  const uiLocale = parseLocale(locale);
  const copy = createCopy(resolveCatalogue(uiLocale), uiLocale === 'en' ? copyOverrides ?? {} : {});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const useCms = (cmsNavigation?.length ?? 0) > 0;

  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Your real phone number
  const phoneNumber = '919695379053'; 

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          setScrolled(window.scrollY > 20);
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!activeDropdown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const currentKey = activeDropdown;
        setActiveDropdown(null);
        triggerRefs.current[currentKey]?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activeDropdown]);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileMenuOpen]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setActiveDropdown(null);
  }, [pathname]);

  const handleMobileKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && mobileMenuOpen) {
      const focusable = Array.from(
        document.querySelectorAll<HTMLElement>(
          '#mobile-nav a[href], #mobile-nav button:not([disabled])',
        ),
      ).filter((el) => el.offsetParent !== null);

      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    menuBtnRef.current?.focus();
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full border-b transition-all duration-300',
        scrolled
          ? 'border-subtle bg-base/90 backdrop-blur-xl shadow-sm'
          : 'border-transparent bg-transparent',
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <div className="container-page flex h-20 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 whitespace-nowrap font-bold text-xl md:text-2xl tracking-tighter">
          <BrandMark />
          Nova Horizon
        </Link>

        <nav aria-label={copy.t('header.mainNav')} className="hidden lg:flex items-center gap-1">
          {!useCms && Object.keys(navData).map((key) => {
            const rootHref = `/${key}`;
            const isActive = pathname === rootHref || pathname.startsWith(`${rootHref}/`);
            const isWide = key === 'services' || key === 'work' || key === 'industries' || key === 'resources' || key === 'company';

            return (
              <div
                key={key}
                className="relative"
                onMouseEnter={() => setActiveDropdown(key)}
                onFocus={() => setActiveDropdown(key)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setActiveDropdown(null);
                  }
                }}
              >
                <button
                  type="button"
                  ref={(el) => { triggerRefs.current[key] = el; }}
                  onClick={() => setActiveDropdown(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveDropdown(key);
                      requestAnimationFrame(() => {
                        dropdownRefs.current[key]?.querySelector<HTMLAnchorElement>('a')?.focus();
                      });
                    }
                  }}
                  aria-expanded={activeDropdown === key}
                  aria-haspopup="true"
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium transition-colors capitalize',
                    isActive
                      ? 'text-brand bg-brand/5'
                      : 'text-secondary hover:bg-surface hover:text-primary',
                  )}
                >
                  {key}{' '}
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 transition-transform',
                      activeDropdown === key && 'rotate-180',
                    )}
                  />
                </button>

                {activeDropdown === key && (
                  <div
                    ref={(el) => { dropdownRefs.current[key] = el; }}
                    className={cn(
                      'absolute top-full pt-4 animate-[fade-up_200ms_ease-out_forwards]',
                      isWide ? 'left-1/2 -translate-x-1/2 w-[850px]' : 'left-0 w-[400px]',
                    )}
                  >
                    <div
                      className={cn(
                        'rounded-2xl border border-subtle bg-elevated p-6 shadow-xl grid gap-8',
                        isWide ? 'grid-cols-3' : 'grid-cols-1',
                      )}
                    >
                      <div
                        className={cn(
                          'grid gap-6',
                          isWide ? 'col-span-2 grid-cols-2' : 'grid-cols-1',
                        )}
                      >
                        {navData[key].columns.map((col, idx) => (
                          <div key={idx}>
                            <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-4">
                              {col.title}
                            </h4>
                            <ul className="space-y-3">
                              {col.links.map((link) => (
                                <li key={link.name}>
                                  <Link href={link.href} className="group block">
                                    <div className="text-sm font-medium text-primary group-hover:text-brand transition-colors">
                                      {link.name}
                                    </div>
                                    {link.desc && (
                                      <div className="text-xs text-secondary mt-0.5">{link.desc}</div>
                                    )}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>

                      {navData[key].featured && (
                        <div className="bg-surface rounded-xl p-5 border border-subtle flex flex-col justify-between">
                          <div>
                            <div className="text-xs font-semibold text-brand mb-2 uppercase tracking-wider">
                              {navData[key].featured!.tag}
                            </div>
                            <h4 className="font-bold mb-2">{navData[key].featured!.title}</h4>
                            <p className="text-sm text-secondary">{navData[key].featured!.desc}</p>
                          </div>
                          <Link
                            href={navData[key].featured!.href}
                            className="text-sm font-bold text-brand flex items-center gap-1 mt-4 hover:underline"
                          >
                            Read case study <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {useCms && cmsNavigation!.map((link) => (
            <Link key={`${link.href}-${link.label}`} href={link.href} className="px-3 py-2 rounded-lg text-sm font-medium text-secondary hover:text-primary hover:bg-surface transition-colors">
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right Action Area */}
        <div className="flex items-center gap-3">
          {/* Desktop Phone & WhatsApp */}
          <div className="hidden md:flex items-center gap-1 border-r border-subtle pr-3 mr-1">
            <a 
              href={`tel:+${phoneNumber}`} 
              className="grid h-9 w-9 place-items-center rounded-full text-secondary hover:bg-surface hover:text-brand transition-colors"
              aria-label={copy.t('header.call')}
            >
              <Phone className="h-4 w-4" />
            </a>
            <a 
              href={`https://wa.me/${phoneNumber}`} 
              target="_blank" 
              rel="noopener noreferrer"
              className="grid h-9 w-9 place-items-center rounded-full text-secondary hover:bg-surface hover:text-brand transition-colors"
              aria-label={copy.t('header.whatsapp')}
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          </div>

          <Link
            href="/search"
            aria-label={copy.t('header.search')}
            className="grid h-10 w-10 place-items-center rounded-full border border-subtle bg-surface transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          <ThemeToggle />

          <Link href="/contact" className="hidden md:block">
            <Button size="sm" className="rounded-full px-6">{copy.t('header.book')}</Button>
          </Link>

          <Link href="/contact" className="md:hidden">
            <Button size="sm" className="rounded-full px-4 h-9 text-xs">{copy.t('header.bookShort')}</Button>
          </Link>

          <button
            ref={menuBtnRef}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={copy.t('header.menu')}
            aria-expanded={mobileMenuOpen}
            className="grid h-10 w-10 place-items-center rounded-full border border-subtle bg-surface lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-nav"
          aria-label={copy.t('header.mobileNav')}
          onKeyDown={handleMobileKeyDown}
          className="lg:hidden fixed inset-0 top-20 bg-base z-50 overflow-y-auto"
        >
          <div className="container-page py-6 flex flex-col gap-6">
            {useCms && (
              <div className="flex flex-col gap-1">
                {cmsNavigation!.map((link) => (
                  <Link key={`${link.href}-${link.label}`} href={link.href} className="px-3 py-3 rounded-lg font-medium text-primary hover:bg-surface">
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
            {!useCms && Object.entries(navData).map(([key, data]) => (
              <div key={key} className="border-b border-subtle pb-4">
                <div className="text-sm font-bold text-primary uppercase tracking-wider mb-3 capitalize">
                  {key}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {data.columns.flatMap((c) => c.links).map((link) => (
                    <Link
                      key={link.name}
                      href={link.href}
                      onClick={closeMobileMenu}
                      className="min-h-11 flex items-center p-3 rounded-xl border border-subtle bg-surface text-sm font-medium"
                    >
                      {link.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}

            <Link
              href="/search"
              onClick={closeMobileMenu}
              className="flex items-center gap-2 rounded-xl border border-subtle bg-surface p-3 text-sm font-medium"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> {copy.t('header.search')}
            </Link>

            <Link href="/contact" onClick={closeMobileMenu} className="mt-4">
              <Button className="w-full h-12 text-lg rounded-xl">{copy.t('header.book')}</Button>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

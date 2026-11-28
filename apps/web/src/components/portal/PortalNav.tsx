'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';

const LINKS = [
  { href: '/portal', label: 'Overview' },
  { href: '/portal/quotes', label: 'Quotes' },
  { href: '/portal/invoices', label: 'Invoices' },
  { href: '/portal/projects', label: 'Projects' },
  { href: '/portal/support', label: 'Support' },
  { href: '/portal/notifications', label: 'Notifications' },
  { href: '/portal/company', label: 'Company' },
  { href: '/portal/team', label: 'Team' },
  { href: '/portal/account', label: 'Account' },
];

export function PortalNav() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === '/portal/login') return null;

  async function signOut() {
    await fetch('/api/v1/portal/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/portal/login');
  }

  return (
    <header className="border-b border-subtle bg-elevated/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
        <Link href="/portal" className="text-lg font-bold text-primary">Nova Client</Link>
        <nav aria-label="Portal" className="flex flex-wrap gap-1">
          {LINKS.map((l) => {
            const active = l.href === '/portal' ? pathname === '/portal' : pathname.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? 'bg-brand text-white' : 'text-secondary hover:bg-surface hover:text-primary'}`}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
      </div>
    </header>
  );
}

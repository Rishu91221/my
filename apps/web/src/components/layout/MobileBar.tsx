import Link from 'next/link';
import { Phone, MessageCircle, CalendarCheck } from 'lucide-react';

export function MobileBar() {
  // Your actual WhatsApp / phone number
  const whatsappNumber = '919170090151';

  const items = [
    { href: `tel:+${whatsappNumber}`, label: 'Call', icon: Phone, external: false },
    { href: `https://wa.me/${whatsappNumber}`, label: 'WhatsApp', icon: MessageCircle, external: true },
    { href: '/contact', label: 'Book', icon: CalendarCheck, external: false, primary: true },
  ];

  return (
    <nav
      aria-label="Quick actions"
      className="glass fixed inset-x-3 bottom-3 z-40 grid grid-cols-3 gap-1 rounded-2xl border border-subtle p-1.5 shadow-xl md:hidden"
    >
      {items.map(({ href, label, icon: Icon, external, primary }) => {
        const className = primary
          ? 'bg-brand-gradient text-white shadow-md shadow-brand/30'
          : 'text-secondary hover:bg-surface hover:text-primary';
        const content = (
          <span className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${className}`}>
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </span>
        );
        return external ? (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="block h-14">{content}</a>
        ) : (
          <Link key={label} href={href} className="block h-14">{content}</Link>
        );
      })}
    </nav>
  );
}

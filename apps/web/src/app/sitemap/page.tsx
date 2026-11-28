import Link from 'next/link';
import { Card } from '@/components/ui/Card';

export const metadata = { title: 'Sitemap' };

const sitemap = {
  Main: [
    { name: 'Home', href: '/' },
    { name: 'Services', href: '/services' },
    { name: 'Work', href: '/work' },
    { name: 'Pricing', href: '/pricing' },
    { name: 'About', href: '/about' },
    { name: 'Contact', href: '/contact' },
  ],
  Services: [
    { name: 'Web Development', href: '/services/web-development' },
    { name: 'Software Development', href: '/services/software-development' },
    { name: 'App Development', href: '/services/app-development' },
    { name: 'E-Commerce', href: '/services/ecommerce' },
  ],
  Tools: [
    { name: 'Project Estimator', href: '/tools/estimator' },
    { name: 'Website Audit', href: '/tools/audit' },
  ],
  Legal: [
    { name: 'Privacy Policy', href: '/privacy-policy' },
    { name: 'Terms of Service', href: '/terms-of-service' },
    { name: 'Cookie Policy', href: '/cookie-policy' },
    { name: 'SLA Guarantee', href: '/sla-guarantee' },
  ],
  Other: [
    { name: 'Our Process', href: '/process' },
    { name: 'Security & Trust', href: '/security' },
    { name: 'System Status', href: '/status' },
    { name: 'Accessibility', href: '/accessibility' },
  ],
};

export default function SitemapPage() {
  return (
    <div className="container-page py-24 max-w-4xl">
      <h1 className="text-h1 mb-12">Sitemap</h1>

      <div className="grid md:grid-cols-2 gap-8">
        {Object.entries(sitemap).map(([category, links]) => (
          <Card key={category} className="p-6">
            <h2 className="text-lg font-bold mb-4">{category}</h2>
            <ul className="space-y-2">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-secondary hover:text-brand transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

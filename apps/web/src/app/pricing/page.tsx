import { serverCopy } from '@/lib/site-copy';
export const revalidate = 60;

import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { readContent } from '@/lib/cms';

export const metadata = { title: 'Pricing' };

const staticTiers = [
  { name: 'Launch', price: 'Starts at ₹15,000', desc: 'Perfect for small businesses.', features: ['5-10 pages', 'Mobile responsive', 'Contact form'], missing: ['Custom CMS', 'AI Integrations'], popular: false, cta: 'Start with Launch' },
  { name: 'Automate', price: 'Custom Quote', desc: 'For growing businesses.', features: ['10-20 pages or App', 'Custom CMS', 'AI Chatbot / Automation'], missing: ['Enterprise architecture'], popular: true, cta: 'Scale with Automate' },
  { name: 'Scale', price: 'Custom Quote', desc: 'Complex web apps.', features: ['Custom web app', 'Advanced AI/AGI', 'Payment gateway'], missing: [], popular: false, cta: 'Build with Scale' }
];

export default async function PricingPage() {
  const copy = await serverCopy();
  let tiers = staticTiers;

  try {
    const content = await readContent<any>('pricing');
    if (content) {
      tiers = content;
    }
  } catch (e) {}

  return (
    <div className="container-page py-24">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <Badge className="mb-4">{copy.t('pricing.badge')}</Badge>
        <h1 className="text-h1 mb-6">{copy.t('pricing.title')}</h1>
        <p className="text-lg text-secondary">
          Every project is unique. We scope the exact price on a discovery call based on your requirements, 
          but here is what is included in each tier.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto items-start">
        {tiers.map((tier: any) => (
          <Card key={tier.name} className={`relative flex flex-col ${tier.popular ? 'border-brand shadow-glow bg-surface' : 'bg-base'}`}>
            {tier.popular && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-brand text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                Most Popular
              </div>
            )}
            
            <div className="p-8 pb-0">
              <h2 className="text-xl font-bold mb-2">{tier.name}</h2>
              <p className="text-sm text-secondary mb-4 h-10">{tier.desc}</p>
              <div className="text-2xl font-bold mb-6 text-brand">{tier.price}</div>
            </div>

            <div className="p-8 pt-0 flex-1">
              <ul className="space-y-3 mb-8">
                {tier.features.map((f: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Check className="h-4 w-4 text-brand-success shrink-0 mt-0.5" />
                    <span className="text-secondary">{f}</span>
                  </li>
                ))}
                {tier.missing.map((f: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <X className="h-4 w-4 text-muted shrink-0 mt-0.5" />
                    <span className="text-secondary">{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-8 pt-0 mt-auto">
              <Link href="/contact">
                <Button variant={tier.popular ? 'primary' : 'secondary'} className="w-full">
                  {tier.cta}
                </Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

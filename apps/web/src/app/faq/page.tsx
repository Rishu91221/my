import { serverCopy } from '@/lib/site-copy';
export const revalidate = 60;

import Link from 'next/link';
import { readContent } from '@/lib/cms';
import { faqs as staticFaqs } from '@/content/site-data';
import { Button } from '@/components/ui/Button';

export const metadata = { 
  title: 'Frequently Asked Questions',
  description: 'Everything you need to know about working with Nova Horizon.'
};

export default async function FAQPage() {
  const copy = await serverCopy();
  let faqs = staticFaqs;

  // Fetch CMS data
  try {
    const content = await readContent<any>('faqs');
    if (content) {
      faqs = content;
    }
  } catch (e) {}

  // Group FAQs by category
  const categories = Array.from(new Set(faqs.map((f: any) => f.category)));

  // Generate FAQ Schema for SEO
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f: any) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  const safeSchema = JSON.stringify(faqSchema).replace(/</g, '\\u003c');

  return (
    <div className="container-page py-24 max-w-5xl">
      {/* SEO Schema */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeSchema }} />

      <div className="text-center mb-16">
        <h1 className="text-h1 mb-6">{copy.t('faq.frequently-asked-questions')}</h1>
        <p className="text-lg text-secondary">
          Everything you need to know about working with Nova Horizon.
        </p>
      </div>

      <div className="grid md:grid-cols-4 gap-12">
        
        {/* Sidebar Navigation */}
        <div className="hidden md:block md:col-span-1">
          <div className="sticky top-28 space-y-2">
            <div className="text-sm font-bold text-muted uppercase tracking-wider mb-4">{copy.t('faq.categories')}</div>
            {categories.map((cat: any) => (
              <a 
                key={cat} 
                href={`#${cat.toLowerCase().replace(/\s+/g, '-')}`} 
                className="block text-secondary hover:text-brand py-1.5 transition-colors border-l-2 border-transparent hover:border-brand pl-3"
              >
                {cat}
              </a>
            ))}
          </div>
        </div>

        {/* FAQ List */}
        <div className="md:col-span-3 space-y-16">
          {categories.map((category: any) => {
            const categoryFaqs = faqs.filter((f: any) => f.category === category);
            
            return (
              <div key={category} id={category.toLowerCase().replace(/\s+/g, '-')} className="scroll-mt-28">
                <h2 className="text-2xl font-bold mb-6 border-b border-subtle pb-4">{category}</h2>
                <div className="space-y-4">
                  {categoryFaqs.map((faq: any, i: number) => (
                    <details key={i} className="group border border-subtle rounded-2xl bg-surface p-6 transition-colors hover:border-strong">
                      <summary className="font-bold text-lg cursor-pointer list-none flex items-center justify-between gap-4">
                        <span>{faq.q}</span>
                        <span className="text-brand group-open:rotate-180 transition-transform shrink-0">▾</span>
                      </summary>
                      <p className="text-secondary mt-4 leading-relaxed border-t border-subtle/50 pt-4">{faq.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-24 bg-surface border border-subtle rounded-3xl p-12 text-center max-w-3xl mx-auto">
        <h2 className="text-2xl font-bold mb-4">{copy.t('faq.still-have-questions')}</h2>
        <p className="text-secondary mb-8">{copy.t('faq.if-you-can-t')}</p>
        <Link href="/contact">
          <Button size="lg">{copy.t('faq.contact-us')}</Button>
        </Link>
      </div>
    </div>
  );
}

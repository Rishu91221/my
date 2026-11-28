import { serverCopy } from '@/lib/site-copy';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { readContent } from '@/lib/cms';
import { caseStudies as staticCases } from '@/content/site-data';

export const metadata = { title: 'Our Work' };
export const revalidate = 60;

export default async function WorkPage() {
  const copy = await serverCopy();
  let caseStudies = staticCases;

  try {
    const content = await readContent<any>('caseStudies');
    
    if (content) {
      caseStudies = content;
    }
  } catch (e) {}

  return (
    <div className="container-page py-24">
      <div className="max-w-3xl mb-16">
        <h1 className="text-h1 mb-6">{copy.t('work.selected-work')}</h1>
        <p className="text-lg text-secondary">
          Real projects. Real numbers. Here is how we have helped businesses scale.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {caseStudies.map((c: any) => (
          <Link key={c.slug} href={`/work/${c.slug}`}>
            <div className="group rounded-3xl border border-subtle bg-surface hover:border-brand transition-colors overflow-hidden">
              <div className="aspect-video bg-elevated relative flex items-center justify-center p-8">
                {c.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img 
                    src={c.imageUrl} 
                    alt={c.title} 
                    className="w-full h-full object-cover absolute inset-0 group-hover:scale-105 transition-transform duration-500" 
                  />
                ) : (
                  <h2 className="text-2xl font-bold text-center group-hover:scale-105 transition-transform duration-500 z-10">{c.title}</h2>
                )}
                <div className="absolute top-4 left-4 z-10">
                  <Badge>{c.sector}</Badge>
                </div>
              </div>
              <div className="p-8">
                <h3 className="text-xl font-bold mb-4 group-hover:text-brand transition-colors">{c.client}</h3>
                <div className="grid grid-cols-2 gap-4">
                  {c.results.slice(0, 2).map((r: any, i: number) => (
                    <div key={i}>
                      <div className="text-2xl font-bold text-brand">{r.metric}</div>
                      <div className="text-sm text-secondary">{r.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

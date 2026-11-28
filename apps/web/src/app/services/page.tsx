import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { readContent } from '@/lib/cms';
import { allServices as staticServices } from '@/content/services';

export const metadata = { title: 'Services' };
export const revalidate = 60;

export default async function ServicesPage() {
  const copy = await serverCopy();
  let services = staticServices;

  try {
    const content = await readContent<any>('services');
    
    if (content) {
      services = content;
    }
  } catch (e) {}

  const categories = ['Build', 'Design', 'Grow', 'Maintain'] as const;

  return (
    <div className="container-page py-24">
      <div className="max-w-3xl mb-16">
        <h1 className="text-h1 mb-6">{copy.t('services.title')}</h1>
        <p className="text-lg text-secondary">
          We build digital products that are fast, secure, and designed to scale. 
          Explore our core offerings below.
        </p>
      </div>

      <div className="space-y-24">
        {categories.map((category) => {
          const categoryServices = services.filter((s: any) => s.category === category);
          if (categoryServices.length === 0) return null;

          return (
            <div key={category}>
              <div className="flex items-center gap-4 mb-8 border-b border-subtle pb-4">
                <h2 className="text-3xl font-bold">{category}</h2>
                <Badge>{categoryServices.length} services</Badge>
              </div>
              
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {categoryServices.map((s: any) => (
                  <Link key={s.slug} href={`/services/${s.slug}`}>
                    <Card className="h-full group hover:border-brand transition-colors flex flex-col">
                      {s.imageUrl ? (
                         <img src={s.imageUrl} alt={s.title} className="w-full h-40 object-cover rounded-t-xl mb-4" />
                      ) : (
                        <div className="h-40 bg-surface rounded-t-xl mb-4 flex items-center justify-center">
                           <span className="text-muted">{copy.t('services.noImage')}</span>
                        </div>
                      )}
                      
                      <h3 className="text-xl font-bold mb-2">{s.title}</h3>
                      <p className="text-sm text-secondary mb-6 flex-1">{s.tagline}</p>
                      
                      <div className="pt-4 border-t border-subtle mt-auto flex items-center justify-between">
                        <span className="text-sm font-semibold text-brand">₹{s.priceRange?.inr?.toLocaleString() || 'Custom'}</span>
                        <span className="text-xs text-muted">{s.timeline}</span>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

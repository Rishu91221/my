import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { MapPin, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { locationsData } from '@/content/site-data';

export const metadata = { title: 'Locations We Serve' };

export default async function LocationsPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-4xl">
      <div className="text-center mb-16">
        <h1 className="text-h1 mb-6">{copy.t('locations.locations-we-serve')}</h1>
        <p className="text-lg text-secondary">
          Based in Varanasi, delivering world-class software to businesses globally. 
          Select your region to see how we can help.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {locationsData.map((loc) => (
          <Link key={loc.slug} href={`/locations/${loc.slug}`}>
            <Card className="p-6 flex items-center justify-between group hover:border-brand transition-colors bg-surface">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-brand/10 flex items-center justify-center">
                  <MapPin className="h-5 w-5 text-brand" />
                </div>
                <div>
                  <h2 className="text-xl font-bold group-hover:text-brand transition-colors">{loc.city}</h2>
                  <div className="text-sm text-secondary">{loc.region}</div>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 text-muted group-hover:text-brand" />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

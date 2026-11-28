import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { industriesData } from '@/content/site-data';

export const metadata = { title: 'Industries We Serve' };

export default async function IndustriesPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24">
      <div className="max-w-3xl mb-16">
        <Badge className="mb-4">{copy.t('industries.sectors')}</Badge>
        <h1 className="text-h1 mb-6">{copy.t('industries.industries-we-serve')}</h1>
        <p className="text-lg text-secondary">
          We build specialized software for specific industries, understanding their unique compliance, security, and operational challenges.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {industriesData.map((ind) => (
          <Link key={ind.slug} href={`/industries/${ind.slug}`}>
            <Card className="h-full group hover:border-brand transition-colors flex flex-col p-8">
              <div className="h-12 w-12 rounded-xl bg-brand/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <ind.icon className="h-6 w-6 text-brand" />
              </div>
              <h2 className="text-xl font-bold mb-3">{ind.title}</h2>
              <p className="text-sm text-secondary mb-6 flex-1">{ind.description}</p>
              <div className="text-brand font-bold flex items-center gap-1 text-sm mt-auto">
                View solutions <ArrowRight className="h-4 w-4" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

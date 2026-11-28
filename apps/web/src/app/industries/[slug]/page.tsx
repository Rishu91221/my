import { serverCopy } from '@/lib/site-copy';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { industriesData, caseStudies } from '@/content/site-data';
import { getPublicCatalogueEntry, type PublicIndustryRecord } from '@/lib/catalogue';
import { CatalogueIndustryView } from '@/components/catalogue/CatalogueIndustryView';

export function generateStaticParams() {
  return industriesData.map((ind) => ({ slug: ind.slug }));
}

export default async function IndustryPage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  const published = await getPublicCatalogueEntry<PublicIndustryRecord>('industries', params.slug);
  if (published) return <CatalogueIndustryView entry={published} />;

  const industry = industriesData.find((i) => i.slug === params.slug);
  if (!industry) notFound();

  return (
    <div className="bg-base min-h-screen pb-24">
      {/* Hero */}
      <section className="bg-surface border-b border-subtle py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand/10 via-transparent to-transparent -z-10" />
        <div className="container-page max-w-4xl text-center">
          <div className="h-16 w-16 rounded-2xl bg-brand/10 flex items-center justify-center mx-auto mb-6">
            <industry.icon className="h-8 w-8 text-brand" />
          </div>
          <Badge className="mb-4">{copy.t('industries.detail.industry-solution')}</Badge>
          <h1 className="text-h1 mb-6">Software for {industry.title}</h1>
          <p className="text-xl text-secondary max-w-2xl mx-auto">{industry.description}</p>
        </div>
      </section>

      {/* Challenges & Solutions */}
      <section className="container-page py-24 max-w-5xl">
        <div className="grid md:grid-cols-2 gap-12">
          <div>
            <h2 className="text-2xl font-bold mb-6 text-brand-danger">{copy.t('industries.detail.industry-challenges')}</h2>
            <ul className="space-y-4">
              {industry.challenges.map((c, i) => (
                <li key={i} className="flex items-start gap-3 bg-surface p-4 rounded-xl border border-subtle">
                  <span className="text-brand-danger mt-0.5">✗</span>
                  <span className="text-secondary">{c}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-bold mb-6 text-brand-success">{copy.t('industries.detail.our-solutions')}</h2>
            <ul className="space-y-4">
              {industry.solutions.map((s, i) => (
                <li key={i} className="flex items-start gap-3 bg-surface p-4 rounded-xl border border-subtle">
                  <CheckCircle2 className="h-5 w-5 text-brand-success shrink-0" />
                  <span className="text-secondary">{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-page text-center">
        <Card className="p-12 max-w-3xl mx-auto bg-brand-gradient border-none">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to modernize your {industry.title} operations?</h2>
          <p className="text-white/80 mb-8">{copy.t('industries.detail.let-s-discuss-how')}</p>
          <Link href="/contact">
            <Button size="lg" variant="secondary" className="bg-white text-brand border-none">
              Book a Discovery Call
            </Button>
          </Link>
        </Card>
      </section>
    </div>
  );
}

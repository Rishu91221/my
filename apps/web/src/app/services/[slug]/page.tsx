import { serverCopy } from '@/lib/site-copy';
export const dynamicParams = true; // <-- CRITICAL: Tells Next.js to render on demand

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { readContent } from '@/lib/cms';
import { allServices as staticServices } from '@/content/services';
import { getPublicCatalogueEntry, type PublicServiceRecord } from '@/lib/catalogue';
import { CatalogueServiceView } from '@/components/catalogue/CatalogueServiceView';

// REMOVED: generateStaticParams() entirely.

export default async function ServicePage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  const published = await getPublicCatalogueEntry<PublicServiceRecord>('services', params.slug);
  if (published) return <CatalogueServiceView entry={published} />;

  let services = staticServices;

  try {
    const content = await readContent<any>('services');
    
    if (content) {
      const parsed = content;
      if (Array.isArray(parsed)) {
        services = parsed;
      }
    }
  } catch (e) {
    console.error("Failed to fetch services:", e);
  }

  // Find the service
  const service = services.find((s: any) => s.slug === params.slug);
  
  if (!service) {
    notFound();
  }

  return (
    <div className="bg-base min-h-screen pb-24">
      
      {/* 1. HERO */}
      <section className="bg-surface border-b border-subtle py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand/10 via-transparent to-transparent -z-10" />
        <div className="container-page grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <Link href="/services" className="text-sm text-secondary hover:text-primary mb-8 inline-block">
              ← Back to all services
            </Link>
            <div className="flex gap-2 mb-6">
              <Badge>{service.category}</Badge>
              <Badge>{service.timeline}</Badge>
            </div>
            <h1 className="text-h1 mb-6 leading-tight">{service.title}</h1>
            <p className="text-xl text-secondary mb-8">{service.tagline}</p>
            
            <div className="flex flex-col sm:flex-row gap-4">
              <Link href="/contact">
                <Button size="lg" className="w-full sm:w-auto">Discuss this service <ArrowRight className="h-4 w-4" /></Button>
              </Link>
            </div>
          </div>

          <div className="bg-base border border-subtle rounded-3xl p-8 shadow-xl">
            <div className="text-sm font-semibold text-muted uppercase tracking-wider mb-2">{copy.t('services.detail.typical-investment')}</div>
            <div className="text-4xl font-bold text-brand mb-8">
              ₹{service.priceRange?.inr?.toLocaleString('en-IN') || 'Custom'}+
            </div>
            
            <h3 className="font-bold mb-4">{copy.t('services.detail.core-deliverables')}</h3>
            <ul className="space-y-3 mb-8">
              {service.deliverables?.map((item: string, i: number) => (
                <li key={i} className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-brand-success shrink-0" />
                  <span className="text-secondary text-sm">{item}</span>
                </li>
              ))}
            </ul>

            <div className="text-sm font-semibold text-muted uppercase tracking-wider mb-4">{copy.t('services.detail.tech-stack')}</div>
            <div className="flex flex-wrap gap-2">
              {service.tech?.map((t: string) => <Badge key={t}>{t}</Badge>)}
            </div>
          </div>
        </div>
      </section>

      {/* 2. WHO IT'S FOR / NOT FOR */}
      {service.whoFor && service.whoFor.length > 0 && (
        <section className="container-page py-24">
          <div className="grid md:grid-cols-2 gap-8">
            <Card className="p-8 border-brand-success/30 bg-brand-success/5">
              <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                <CheckCircle2 className="text-brand-success" /> Who this is for
              </h3>
              <ul className="space-y-3">
                {service.whoFor.map((item: string, i: number) => (
                  <li key={i} className="flex items-start gap-3 text-secondary">
                    <span className="text-brand-success mt-1">✓</span> {item}
                  </li>
                ))}
              </ul>
            </Card>
            {service.whoNotFor && service.whoNotFor.length > 0 && (
              <Card className="p-8 border-brand-danger/30 bg-brand-danger/5">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <XCircle className="text-brand-danger" /> Who this is NOT for
                </h3>
                <ul className="space-y-3">
                  {service.whoNotFor.map((item: string, i: number) => (
                    <li key={i} className="flex items-start gap-3 text-secondary">
                      <span className="text-brand-danger mt-1">✗</span> {item}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </section>
      )}

      {/* 2b. PRICING MODEL, ENQUIRY WORKFLOW, FAQS (blueprint section 3) */}
      {(service.pricingModel || (service.enquiryWorkflow && service.enquiryWorkflow.length > 0) || (service.faqs && service.faqs.length > 0)) && (
        <section className="container-page py-24 space-y-16">
          {service.pricingModel && (
            <div className="max-w-3xl space-y-4">
              <h2 className="text-h2">How we price this</h2>
              <p className="text-lg text-secondary">{service.pricingModel}</p>
            </div>
          )}
          {service.enquiryWorkflow && service.enquiryWorkflow.length > 0 && (
            <div className="space-y-8">
              <h2 className="text-h2">What happens after you enquire</h2>
              <ol className="grid gap-6 md:grid-cols-4">
                {service.enquiryWorkflow.map((step: string, i: number) => (
                  <li key={i} className="bg-elevated border border-subtle rounded-2xl p-6">
                    <div className="text-brand font-bold mb-2">0{i + 1}</div>
                    <p className="text-secondary">{step}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {service.faqs && service.faqs.length > 0 && (
            <div className="max-w-3xl space-y-8">
              <h2 className="text-h2">Common questions</h2>
              <div className="space-y-6">
                {service.faqs.map((f: { q: string; a: string }) => (
                  <div key={f.q}>
                    <h3 className="font-semibold text-primary mb-2">{f.q}</h3>
                    <p className="text-secondary">{f.a}</p>
                  </div>
                ))}
              </div>
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                  __html: JSON.stringify({
                    '@context': 'https://schema.org',
                    '@type': 'FAQPage',
                    mainEntity: service.faqs.map((f: { q: string; a: string }) => ({
                      '@type': 'Question',
                      name: f.q,
                      acceptedAnswer: { '@type': 'Answer', text: f.a },
                    })),
                  }).replace(/</g, '\\u003c'),
                }}
              />
            </div>
          )}
        </section>
      )}

      {/* 3. PROBLEMS WE SOLVE */}
      {service.problemsSolved && service.problemsSolved.length > 0 && (
        <section className="bg-surface border-y border-subtle py-24">
          <div className="container-page max-w-3xl text-center">
            <h2 className="text-h2 mb-12">{copy.t('services.detail.the-problems-we-solve')}</h2>
            <div className="space-y-6 text-left">
              {service.problemsSolved.map((problem: string, i: number) => (
                <div key={i} className="bg-base border border-subtle p-6 rounded-2xl flex items-start gap-4">
                  <div className="text-brand font-bold text-xl mt-0.5">0{i + 1}</div>
                  <p className="text-secondary text-lg">{problem}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. FINAL CTA */}
      <section className="container-page mt-24">
        <div className="rounded-[3rem] bg-brand-gradient p-12 md:p-24 text-center">
          <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">{copy.t('services.detail.ready-to-start')}</h2>
          <p className="text-lg text-white/90 mb-10 max-w-xl mx-auto">
            Let's discuss your goals and see if {service.title} is the right fit for your business.
          </p>
          <Link href="/contact">
            <Button size="lg" variant="secondary" className="bg-white text-brand hover:bg-white/90 border-none h-14 px-8 text-lg">
              Book a call
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}

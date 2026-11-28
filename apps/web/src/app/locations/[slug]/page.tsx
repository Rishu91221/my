import { serverCopy } from '@/lib/site-copy';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { locationsData } from '@/content/site-data';
import { allServices } from '@/content/services';

export function generateStaticParams() {
  return locationsData.map((loc) => ({ slug: loc.slug }));
}

export default async function LocationPage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  const location = locationsData.find((l) => l.slug === params.slug);
  if (!location) notFound();

  // Generate Local FAQ Schema for SEO
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: location.localFaqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  const safeSchema = JSON.stringify(faqSchema).replace(/</g, '\\u003c');

  return (
    <div className="bg-base min-h-screen pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeSchema }} />

      {/* 1. HERO */}
      <section className="bg-surface border-b border-subtle py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand/10 via-transparent to-transparent -z-10" />
        <div className="container-page max-w-4xl text-center">
          <Badge className="mb-4">Serving {location.city}</Badge>
          <h1 className="text-h1 mb-6">Elite Software Development for {location.city} Businesses</h1>
          <p className="text-xl text-secondary max-w-3xl mx-auto mb-8">
            Nova Horizon brings top 1% engineering directly to your business. We combine high-performance technology with the cost-efficiency of a remote-first agency.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link href="/contact">
              <Button size="lg" className="rounded-full px-8">Book a Discovery Call <ArrowRight className="h-4 w-4 ml-2" /></Button>
            </Link>
            <Link href="/work">
              <Button size="lg" variant="secondary" className="rounded-full px-8">{copy.t('locations.see-our-work')}</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. LOCAL CONTEXT & HUBS */}
      <section className="container-page py-24 max-w-5xl">
        <div className="grid md:grid-cols-2 gap-16 items-center">
          <div>
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-2">
              <MapPin className="h-6 w-6 text-brand" /> Why {location.city} Businesses Choose Us
            </h2>
            <p className="text-lg text-secondary leading-relaxed mb-6">
              {location.localContext}
            </p>
            <div className="flex flex-wrap gap-2 mb-8">
              {/* FIX: Removed the variant prop from Badge to fix TypeScript error */}
              {location.industries.map((ind) => (
                <Badge key={ind}>{ind}</Badge>
              ))}
            </div>
            
            <div className="space-y-4 mb-8">
              <div className="bg-brand/5 border border-brand/20 p-4 rounded-xl text-brand font-medium flex items-start gap-3">
                <Building2 className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <span className="block font-bold">{copy.t('locations.key-business-hubs-we')}</span>
                  <span className="text-sm">{location.localHubs}</span>
                </div>
              </div>
              <div className="bg-surface border border-subtle p-4 rounded-xl text-secondary text-sm">
                <strong className="text-primary block mb-1">{copy.t('locations.market-insight')}</strong>
                {location.stats}
              </div>
            </div>
          </div>

          {/* VALUE PROPS */}
          <Card className="p-8 bg-surface">
            <h3 className="text-xl font-bold mb-6">{copy.t('locations.the-remote-advantage')}</h3>
            <ul className="space-y-6">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-brand-success shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">{copy.t('locations.zero-corporate-overhead')}</span>
                  <span className="text-sm text-secondary">You don't pay for our office rent in {location.city}. You pay for elite code.</span>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-brand-success shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">{copy.t('locations.top-1-talent')}</span>
                  <span className="text-sm text-secondary">{copy.t('locations.we-recruit-the-best')}</span>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-brand-success shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">{copy.t('locations.async-on-time-delivery')}</span>
                  <span className="text-sm text-secondary">{copy.t('locations.we-use-slack-and')}</span>
                </div>
              </li>
            </ul>
          </Card>
        </div>
      </section>

      {/* 3. LOCAL FAQS */}
      <section className="bg-surface border-y border-subtle py-24">
        <div className="container-page max-w-3xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Local FAQs for {location.city}</h2>
            <p className="text-secondary">{copy.t('locations.answers-specific-to-businesses')}</p>
          </div>
          <div className="space-y-4">
            {location.localFaqs.map((faq, i) => (
              <details key={i} className="group border border-subtle rounded-2xl bg-base p-6">
                <summary className="font-bold text-lg cursor-pointer list-none flex items-center justify-between">
                  {faq.q}
                  <span className="text-brand group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <p className="text-secondary mt-4 leading-relaxed">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 4. SERVICES GRID */}
      <section className="container-page py-24">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold mb-4">What we build for {location.city}</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {allServices.slice(0, 3).map((s) => (
            <Link key={s.slug} href={`/services/${s.slug}`}>
              <Card className="h-full group hover:border-brand transition-colors p-6">
                <div className="h-12 w-12 rounded-xl bg-brand/10 flex items-center justify-center mb-6">
                  <s.icon className="h-6 w-6 text-brand" />
                </div>
                <h3 className="text-xl font-bold mb-2 group-hover:text-brand transition-colors">{s.title}</h3>
                <p className="text-sm text-secondary mb-6">{s.tagline}</p>
                <div className="text-brand font-bold flex items-center gap-1 text-sm">
                  Learn more <ArrowRight className="h-4 w-4" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. CTA */}
      <section className="container-page text-center">
        <Card className="p-12 max-w-3xl mx-auto bg-brand-gradient border-none">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to upgrade your {location.city} operations?</h2>
          <p className="text-white/90 mb-8 max-w-xl mx-auto">Let's discuss your project. We can schedule a Zoom call, or meet in person if we are visiting {location.city}.</p>
          <Link href="/contact">
            <Button size="lg" variant="secondary" className="bg-white text-brand hover:bg-white/90 border-none px-8">
              Contact Our Team
            </Button>
          </Link>
        </Card>
      </section>

    </div>
  );
}

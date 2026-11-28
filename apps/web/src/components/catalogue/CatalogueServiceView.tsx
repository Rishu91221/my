import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PRICING_LABEL, type PublicServiceRecord } from '@/lib/catalogue';

/** Renders a published service from the catalogue. FAQ schema is included for search engines. */
export function CatalogueServiceView({ entry }: { entry: PublicServiceRecord }) {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entry.faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
  const safeSchema = JSON.stringify(faqSchema).replace(/</g, '\\u003c');

  return (
    <div className="bg-base min-h-screen pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeSchema }} />

      <section className="bg-surface border-b border-subtle py-24">
        <div className="container-page max-w-4xl">
          <Link href="/services" className="text-sm text-secondary hover:text-primary mb-8 inline-block">
            ← Back to all services
          </Link>
          <Badge className="mb-4">Service</Badge>
          <h1 className="text-h1 mb-6 leading-tight">{entry.name}</h1>
          <p className="text-xl text-secondary mb-8">{entry.summary}</p>
          <Link href="/contact">
            <Button size="lg">
              Discuss this service <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </Link>
        </div>
      </section>

      <div className="container-page max-w-4xl py-16 space-y-16">
        <section>
          <h2 className="text-h2 mb-4">About this service</h2>
          <p className="text-lg text-secondary leading-relaxed">{entry.description}</p>
        </section>

        <section className="grid md:grid-cols-2 gap-8">
          <Card className="p-8">
            <h2 className="text-h3 mb-4">Deliverables</h2>
            <ul className="space-y-3">
              {entry.deliverables.map((item) => (
                <li key={item} className="flex gap-3 text-secondary">
                  <CheckCircle2 className="h-5 w-5 text-brand shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-8">
            <h2 className="text-h3 mb-4">Key features</h2>
            <ul className="space-y-3">
              {entry.features.map((item) => (
                <li key={item} className="flex gap-3 text-secondary">
                  <CheckCircle2 className="h-5 w-5 text-brand shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section>
          <h2 className="text-h3 mb-4">Technologies</h2>
          <div className="flex flex-wrap gap-2">
            {entry.technologies.map((tech) => (
              <Badge key={tech}>{tech}</Badge>
            ))}
          </div>
        </section>

        <section className="grid md:grid-cols-2 gap-8">
          <Card className="p-8">
            <h2 className="text-h3 mb-2">Pricing</h2>
            <p className="text-brand font-medium mb-3">{PRICING_LABEL[entry.pricing.model] ?? entry.pricing.model}</p>
            <p className="text-secondary">{entry.pricing.basis}</p>
          </Card>
          <Card className="p-8">
            <h2 className="text-h3 mb-2">Enquiry response</h2>
            <p className="text-secondary">
              We reply to enquiries within {entry.enquiry.firstResponseHours} hours.
            </p>
          </Card>
        </section>

        <section>
          <h2 className="text-h2 mb-6">Frequently asked questions</h2>
          <div className="space-y-4">
            {entry.faqs.map((faq) => (
              <Card key={faq.question} className="p-6">
                <h3 className="text-h4 mb-2">{faq.question}</h3>
                <p className="text-secondary">{faq.answer}</p>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

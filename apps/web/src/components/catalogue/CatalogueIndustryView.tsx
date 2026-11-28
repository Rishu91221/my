import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { PublicIndustryRecord } from '@/lib/catalogue';

/** Renders a published industry from the catalogue, with FAQ schema and links to related services. */
export function CatalogueIndustryView({ entry }: { entry: PublicIndustryRecord }) {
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
        <div className="container-page max-w-4xl text-center">
          <Badge className="mb-4">Industry solution</Badge>
          <h1 className="text-h1 mb-6">Software for {entry.name}</h1>
          <p className="text-xl text-secondary max-w-2xl mx-auto mb-8">{entry.summary}</p>
          <Link href="/contact">
            <Button size="lg">
              Book a discovery call <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </Link>
        </div>
      </section>

      <div className="container-page max-w-4xl py-16 space-y-16">
        <section>
          <p className="text-lg text-secondary leading-relaxed">{entry.description}</p>
        </section>

        <section className="grid md:grid-cols-2 gap-8">
          <Card className="p-8">
            <h2 className="text-h3 mb-4">Common challenges</h2>
            <ul className="space-y-3">
              {entry.challenges.map((item) => (
                <li key={item} className="text-secondary">
                  {item}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-8">
            <h2 className="text-h3 mb-4">How we help</h2>
            <ul className="space-y-3">
              {entry.solutions.map((item) => (
                <li key={item} className="flex gap-3 text-secondary">
                  <CheckCircle2 className="h-5 w-5 text-brand shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section>
          <h2 className="text-h3 mb-4">Related services</h2>
          <div className="flex flex-wrap gap-3">
            {entry.relatedServices.map((slug) => (
              <Link key={slug} href={`/services/${slug}`} className="text-brand hover:underline">
                {slug.replace(/-/g, ' ')}
              </Link>
            ))}
          </div>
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

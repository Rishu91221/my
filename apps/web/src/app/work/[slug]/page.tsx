import { serverCopy } from '@/lib/site-copy';

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Quote } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { readContent } from '@/lib/cms';
import { caseStudies as staticCases } from '@/content/site-data';

export const revalidate = 60;

export async function generateStaticParams() {
  return staticCases.map((c) => ({ slug: c.slug }));
}

export default async function CaseStudyPage({ params }: { params: { slug: string } }) {
  const copy = await serverCopy();
  let caseStudies = staticCases;

  try {
    const content = await readContent<any>('caseStudies');
    
    if (content) {
      caseStudies = content;
    }
  } catch (e) {}

  const study = caseStudies.find((c: any) => c.slug === params.slug);
  if (!study) notFound();

  const currentIndex = caseStudies.findIndex((c: any) => c.slug === study.slug);
  const nextStudy = caseStudies[(currentIndex + 1) % caseStudies.length];

  return (
    <div className="bg-base min-h-screen pb-24">
      
      {/* 1. HERO */}
      <section className="bg-surface border-b border-subtle py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand/10 via-transparent to-transparent -z-10" />
        <div className="container-page max-w-4xl text-center">
          <Link href="/work" className="text-sm text-secondary hover:text-primary mb-8 inline-block">
            ← Back to all work
          </Link>
          
          <div className="flex items-center justify-center gap-2 mb-6">
            <Badge>{study.sector}</Badge>
            <Badge>{study.service}</Badge>
          </div>
          
          <h1 className="text-h1 mb-6 leading-tight">{study.title}</h1>
          
          <div className="flex items-center justify-center gap-6 text-sm text-secondary mb-12">
            <span><strong className="text-primary">Client:</strong> {study.client}</span>
            <span><strong className="text-primary">Timeline:</strong> {study.timeline}</span>
          </div>
        </div>
      </section>

      {/* 2. THE RESULTS */}
      <section className="container-page -mt-8 relative z-10">
        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {study.results.map((r: any, i: number) => (
            <Card key={i} className="p-8 text-center bg-base border-subtle shadow-xl">
              <div className="text-5xl font-bold text-brand mb-2">{r.metric}</div>
              <div className="text-sm font-semibold text-secondary uppercase tracking-wider">{r.label}</div>
            </Card>
          ))}
        </div>
      </section>

      {/* 3. THE CHALLENGE & SOLUTION */}
      <section className="container-page py-24 max-w-4xl">
        <div className="grid md:grid-cols-2 gap-16">
          <div>
            <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
              <span className="text-brand">01.</span> The Challenge
            </h2>
            <p className="text-secondary leading-relaxed text-lg">{study.problem}</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
              <span className="text-brand">02.</span> Our Solution
            </h2>
            <p className="text-secondary leading-relaxed text-lg">{study.solution}</p>
          </div>
        </div>
      </section>

      {/* 4. CLIENT QUOTE */}
      {study.quote && (
        <section className="bg-surface border-y border-subtle py-24">
          <div className="container-page max-w-3xl text-center">
            <Quote className="h-12 w-12 text-brand/20 mx-auto mb-6" />
            <blockquote className="text-2xl md:text-3xl font-medium leading-snug mb-8">
              &ldquo;{study.quote.text}&rdquo;
            </blockquote>
            <div className="font-bold text-primary">{study.quote.author}</div>
            <div className="text-sm text-secondary">{study.quote.role}</div>
          </div>
        </section>
      )}

      {/* 5. TECH STACK */}
      <section className="container-page py-24 text-center">
        <h2 className="text-xl font-bold mb-8 uppercase tracking-wider text-muted">{copy.t('work.detail.technologies-used')}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {study.techStack.map((t: string) => (
            <span key={t} className="px-4 py-2 rounded-full border border-subtle bg-surface text-sm font-semibold">
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* 6. NEXT STUDY & CTA */}
      <section className="container-page max-w-5xl">
        <div className="grid md:grid-cols-2 gap-6">
          <Link href={`/work/${nextStudy.slug}`} className="group">
            <Card className="h-full p-8 bg-surface hover:border-brand transition-colors">
              <div className="text-sm text-muted mb-4 uppercase tracking-wider font-semibold">{copy.t('work.detail.next-case-study')}</div>
              <h3 className="text-2xl font-bold mb-2 group-hover:text-brand transition-colors">{nextStudy.title}</h3>
              <p className="text-secondary mb-6">{nextStudy.client}</p>
              <div className="text-brand font-bold flex items-center gap-2">
                Read case study <ArrowRight className="h-4 w-4" />
              </div>
            </Card>
          </Link>
          
          <div className="rounded-2xl bg-brand-gradient p-8 text-center flex flex-col justify-center items-center text-white">
            <h3 className="text-2xl font-bold mb-4">{copy.t('work.detail.building-something-similar')}</h3>
            <p className="text-white/80 mb-6">{copy.t('work.detail.let-s-talk-about')}</p>
            <Link href="/contact">
              <Button variant="secondary" className="bg-white text-brand hover:bg-white/90 border-none">
                Book a Call
              </Button>
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}

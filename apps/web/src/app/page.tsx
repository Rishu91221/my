import Link from 'next/link';
import { readPublicSite } from '@/lib/cms-public';
import { DEFAULT_LOCALE } from '@/lib/cms-document';
import { createCopy } from '@/lib/copy';
import { COPY_CATALOGUE } from '@/content/copy.catalogue';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { TechStackFilter } from '@/components/marketing/TechStackFilter';
import { TestimonialCard } from '@/components/marketing/TestimonialCard';
import { VideoTrigger } from '@/components/marketing/VideoTrigger';
import { ImageSlider } from '@/components/marketing/ImageSlider';
import { Spotlight } from '@/components/effects/Spotlight';
import { Reveal } from '@/components/effects/Reveal';
import { CountUp } from '@/components/effects/CountUp';

import { coreServices } from '@/content/services';
import {
  heroData as staticHeroData, statsData, caseStudies as staticCaseStudies,
  testimonials as staticTestimonials, engagementModels, processSteps, industriesData,
  techStack, faqs as staticFaqs,
} from '@/content/site-data';
import { readContent } from '@/lib/cms';

export const revalidate = 60;

type CmsHero = {
  title?: string | null;
  description?: string | null;
};

export default async function HomePage() {
  const site = (await readPublicSite(DEFAULT_LOCALE))?.document;
  const copy = createCopy(COPY_CATALOGUE, site?.copy ?? {});
  // Every section reads CMS content first and falls back to the static files.
  const [cmsHero, sliderImages, cmsCases, cmsTestimonials, cmsFaqs] = await Promise.all([
    readContent<CmsHero>('homepage'),
    readContent<string[]>('slider'),
    readContent<any[]>('caseStudies'),
    readContent<any[]>('testimonials'),
    readContent<any[]>('faqs'),
  ]);

  const hero = {
    ...staticHeroData,
    title: cmsHero?.title || staticHeroData.title,
    description: cmsHero?.description || staticHeroData.description,
  };
  const slides = Array.isArray(sliderImages) ? sliderImages : [];
  const caseStudies = Array.isArray(cmsCases) && cmsCases.length ? cmsCases : staticCaseStudies;
  const testimonials = Array.isArray(cmsTestimonials) && cmsTestimonials.length ? cmsTestimonials : staticTestimonials;
  const faqs = Array.isArray(cmsFaqs) && cmsFaqs.length ? cmsFaqs : staticFaqs;

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  const safeSchema = JSON.stringify(faqSchema).replace(/</g, '\\u003c');

  return (
    <div className="flex flex-col overflow-hidden bg-base">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeSchema }} />

      {/* 1. HERO */}
      <section className="relative isolate overflow-hidden pt-32 pb-24 md:pt-44 md:pb-36">
        <div aria-hidden className="absolute inset-0 -z-10 bg-grid-fade opacity-60" />
        <div aria-hidden className="aurora -z-10" />

        <div className="container-page max-w-5xl text-center">
          <Badge className="mb-10 animate-fade-up border-brand/30 bg-brand/5 px-4 py-1.5 text-brand">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {hero.badge}
          </Badge>

          <h1 className="text-h1 mb-8 animate-fade-up [animation-delay:90ms]">
            {hero.title}{' '}
            <em className="text-gradient not-italic font-display italic">{hero.titleHighlight}</em>
          </h1>

          <p className="mx-auto mb-12 max-w-2xl text-lg leading-relaxed text-secondary md:text-xl animate-fade-up [animation-delay:170ms]">
            {hero.description}
          </p>

          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row animate-fade-up [animation-delay:250ms]">
            <Link href={hero.primaryCta.href} className="w-full sm:w-auto">
              <Button size="lg" className="h-14 w-full rounded-full px-9 text-base sm:w-auto">
                {hero.primaryCta.text} <ArrowRight className="ml-2 h-5 w-5" aria-hidden />
              </Button>
            </Link>
            <Link href={hero.secondaryCta.href} className="w-full sm:w-auto">
              <Button size="lg" variant="secondary" className="h-14 w-full rounded-full px-9 text-base sm:w-auto">
                {hero.secondaryCta.text}
              </Button>
            </Link>
          </div>

          <ul className="mt-16 flex flex-wrap items-center justify-center gap-3 animate-fade-up [animation-delay:330ms]">
            {hero.trustPoints.map((point: any) => (
              <li
                key={point.text}
                className="inline-flex items-center gap-2 rounded-full border border-subtle bg-elevated/70 px-4 py-2 text-sm font-medium text-secondary shadow-sm backdrop-blur"
              >
                <point.icon className="h-4 w-4 text-brand" aria-hidden /> {point.text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 1.5 IMAGE SLIDER */}
      {slides.length > 0 && (
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-20">
          <ImageSlider images={slides} />
        </div>
      )}

      {/* 2. LOGO MARQUEE */}
      <section className="border-y border-subtle bg-surface py-9 overflow-hidden" aria-label={copy.t('home.trusted.label')}>
        <div className="relative flex overflow-x-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
          <div className="flex w-max animate-marquee items-center gap-20 whitespace-nowrap">
            {[...Array(2)].flatMap((_, r) =>
              ['Acme Corp', 'GlobalTech', 'FinServe', 'Nexus', 'Vanguard', 'Ledgerly'].map((logo, i) => (
                <div
                  key={`${r}-${logo}-${i}`}
                  className="font-display text-3xl italic text-muted transition-colors hover:text-brand"
                >
                  {logo}
                </div>
              )),
            )}
          </div>
        </div>
      </section>

      {/* 3. STATS */}
      <section className="relative py-20">
        <div className="container-page">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-4xl border border-subtle bg-subtle md:grid-cols-4">
            {statsData.map((stat, i) => (
              <Reveal key={stat.label} delay={i * 90} className="bg-base">
                <div className="px-6 py-12 text-center">
                  <div className="font-display text-5xl text-primary md:text-6xl">
                    <CountUp value={stat.value} />
                  </div>
                  <div className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted">{stat.label}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. PROBLEM / SOLUTION */}
      <section className="container-page py-24">
        <div className="grid items-center gap-16 md:grid-cols-2">
          <Reveal>
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.problem.eyebrow')}</p>
            <h2 className="mb-8 text-h2">
              Most agencies build websites. <br />
              <em className="font-display italic text-muted">{copy.t('home.problem.emphasis')}</em>
            </h2>
            <p className="mb-5 text-lg leading-relaxed text-secondary">
              A beautiful website that loads in 5 seconds is a liability. It drains your ad spend, ruins your SEO, and loses customers.
            </p>
            <p className="mb-10 text-lg leading-relaxed text-secondary">
              We engineer digital products that load instantly, rank higher on Google, and are built to scale with your business.
            </p>
            <ul className="space-y-4">
              {['Sub-2 second load times', 'Enterprise-grade security', 'SEO optimized from day one', 'Full code ownership'].map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-brand-success" aria-hidden />
                  <span className="font-medium">{item}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={150}>
            <div className="relative">
              <div aria-hidden className="absolute -inset-6 -z-10 rounded-[3rem] bg-brand-gradient opacity-[0.10] blur-2xl" />
              <VideoTrigger
                videoUrl="https://youtu.be/lJqc1jSzoF8"
                title={copy.t('home.video.title')}
                subtitle={copy.t('home.video.subtitle')}
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* 5. SERVICES (bento) */}
      <section className="relative border-y border-subtle bg-surface py-28">
        <div className="container-page">
          <Reveal className="mb-16 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.services.eyebrow')}</p>
              <h2 className="mb-3 text-h2">{copy.t('home.services.title')}</h2>
              <p className="max-w-xl text-lg text-secondary">{copy.t('home.services.text')}</p>
            </div>
            <Link href="/services" className="group inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand">
              View all services
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          </Reveal>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {coreServices.map((s, i) => (
              <Reveal key={s.slug} delay={i * 80} className={i === 0 ? 'lg:col-span-2' : undefined}>
                <Link href={`/services/${s.slug}`} className="block h-full">
                  <Spotlight className="flex h-full flex-col p-8">
                    <div className="mb-8 grid h-12 w-12 place-items-center rounded-2xl border border-brand/25 bg-brand/10">
                      <s.icon className="h-5 w-5 text-brand" aria-hidden />
                    </div>
                    <h3 className="mb-3 text-2xl">{s.title}</h3>
                    <p className="mb-8 text-secondary">{s.tagline}</p>
                    <div className="mt-auto flex items-center gap-1.5 text-sm font-semibold text-brand">
                      Learn more <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </div>
                  </Spotlight>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 6. ENGAGEMENT MODELS */}
      <section className="container-page py-28">
        <Reveal className="mx-auto mb-16 max-w-3xl text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.engagement.eyebrow')}</p>
          <h2 className="mb-4 text-h2">{copy.t('home.engagement.title')}</h2>
          <p className="text-lg text-secondary">{copy.t('home.engagement.text')}</p>
        </Reveal>
        <div className="grid gap-6 md:grid-cols-3">
          {engagementModels.map((model, i) => (
            <Reveal key={model.title} delay={i * 100}>
              <Spotlight className="h-full p-9">
                <div className="mb-8 grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-on-brand shadow-md shadow-brand/20">
                  <model.icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="mb-3 text-2xl">{model.title}</h3>
                <p className="leading-relaxed text-secondary">{model.desc}</p>
              </Spotlight>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 7. FEATURED WORK */}
      <section className="border-y border-subtle bg-surface py-28">
        <div className="container-page">
          <Reveal className="mb-16 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.work.eyebrow')}</p>
              <h2 className="mb-3 text-h2">{copy.t('home.work.title')}</h2>
              <p className="text-lg text-secondary">{copy.t('home.work.text')}</p>
            </div>
            <Link href="/work" className="group inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand">
              View all work
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          </Reveal>
          <div className="grid gap-8 md:grid-cols-2">
            {caseStudies.map((c: any, i: number) => (
              <Reveal key={c.slug} delay={i * 120}>
                <Link href={`/work/${c.slug}`} className="block h-full">
                  <Spotlight className="h-full">
                    <div className="relative flex aspect-[16/9] items-center justify-center overflow-hidden border-b border-subtle bg-surface p-8">
                      {c.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.imageUrl}
                          alt={c.title}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <h3 className="z-10 text-center font-display text-4xl italic transition-transform duration-700 group-hover:scale-105">
                          {c.title}
                        </h3>
                      )}
                      <div className="absolute left-6 top-6 z-10">
                        <Badge className="border-none bg-brand-gradient text-on-brand">{c.sector}</Badge>
                      </div>
                    </div>
                    <div className="p-8">
                      <h4 className="mb-7 text-2xl">{c.client}</h4>
                      <div className="grid grid-cols-3 gap-4">
                        {c.results.map((r: any) => (
                          <div key={r.label}>
                            <div className="mb-1 font-display text-4xl text-brand">{r.metric}</div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{r.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Spotlight>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 8. INDUSTRIES */}
      <section className="container-page py-28">
        <Reveal className="mx-auto mb-16 max-w-3xl text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.sectors.eyebrow')}</p>
          <h2 className="mb-4 text-h2">{copy.t('home.sectors.title')}</h2>
          <p className="text-lg text-secondary">{copy.t('home.sectors.text')}</p>
        </Reveal>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {industriesData.map((ind, i) => (
            <Reveal key={ind.slug} delay={i * 60}>
              <Link href={`/industries/${ind.slug}`} className="block h-full">
                <Spotlight className="flex h-full flex-col items-center justify-center p-7 text-center">
                  <ind.icon className="mb-4 h-7 w-7 text-muted transition-colors duration-300 group-hover:text-brand" aria-hidden />
                  <div className="text-sm font-semibold">{ind.title}</div>
                </Spotlight>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 9. PROCESS (timeline) */}
      <section className="border-y border-subtle bg-surface py-28">
        <div className="container-page">
          <Reveal className="mx-auto mb-20 max-w-2xl text-center">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.process.eyebrow')}</p>
            <h2 className="mb-4 text-h2">{copy.t('home.process.title')}</h2>
            <p className="text-lg text-secondary">{copy.t('home.process.text')}</p>
          </Reveal>
          <div className="relative grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10">
            {processSteps.map((step, i) => (
              <Reveal key={step.n} delay={i * 90}>
                <div className="relative border-t border-subtle pt-8">
                  <span className="absolute -top-px left-0 h-px w-16 bg-brand-gradient" aria-hidden />
                  <div className="mb-5 font-display text-6xl italic text-brand">{step.n}</div>
                  <h3 className="mb-3 text-2xl">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-secondary">{step.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 10. TESTIMONIALS */}
      <section className="container-page py-28">
        <Reveal className="mx-auto mb-16 max-w-3xl text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand">{copy.t('home.clients.eyebrow')}</p>
          <h2 className="mb-4 text-h2">{copy.t('home.clients.title')}</h2>
          <p className="text-lg text-secondary">{copy.t('home.clients.text')}</p>
        </Reveal>
        <div className="grid gap-6 md:grid-cols-3">
          {testimonials.map((t, i) => (
            <Reveal key={t.author} delay={i * 110}>
              <TestimonialCard testimonial={t} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* 11. TECH STACK */}
      <section className="border-y border-subtle bg-surface py-28">
        <div className="container-page text-center">
          <Reveal>
            <h2 className="mb-4 text-h2">{copy.t('home.stack.title')}</h2>
            <p className="mb-14 text-lg text-secondary">{copy.t('home.stack.text')}</p>
            <TechStackFilter data={techStack.map(t => ({ name: t.name, category: t.category, iconName: (t.icon as any).displayName || (t.icon as any).name || 'Code2' }))} />
          </Reveal>
        </div>
      </section>

      {/* 12. FAQ */}
      <section className="container-page max-w-3xl py-28">
        <Reveal className="mb-16 text-center">
          <h2 className="mb-4 text-h2">{copy.t('home.faq.title')}</h2>
          <p className="text-lg text-secondary">{copy.t('home.faq.text')}</p>
        </Reveal>
        <div className="space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.q}
              className="group rounded-2xl border border-subtle bg-elevated/70 p-6 transition-colors open:border-brand/40"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold">
                {faq.q}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-subtle text-brand transition-transform duration-300 group-open:rotate-45">+</span>
              </summary>
              <p className="mt-4 leading-relaxed text-secondary">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 13. FINAL CTA */}
      <section className="container-page pb-28">
        <Reveal>
          <div className="grain relative isolate overflow-hidden rounded-4xl bg-brand-gradient px-8 py-20 text-center text-on-brand md:px-20 md:py-28">
            <div aria-hidden className="absolute -left-24 -top-24 -z-10 h-80 w-80 rounded-full bg-white/20 blur-3xl" />
            <div aria-hidden className="absolute -bottom-32 -right-16 -z-10 h-96 w-96 rounded-full bg-black/20 blur-3xl" />
            <div className="relative mx-auto max-w-2xl">
              <h2 className="mb-6 font-display text-6xl italic leading-[1.02] md:text-7xl">{copy.t('home.cta.title')}</h2>
              <p className="mx-auto mb-10 max-w-xl text-lg font-medium opacity-85">
                {copy.t('home.cta.text')}
              </p>
              <Link href="/contact" className="inline-block">
                <span className="inline-flex h-14 items-center rounded-full bg-on-brand px-9 text-base font-semibold text-brand shadow-xl transition-transform duration-300 hover:-translate-y-0.5">
                  Book your call now <ArrowRight className="ml-2 h-5 w-5" aria-hidden />
                </span>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

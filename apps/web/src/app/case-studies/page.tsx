import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { MotionReveal } from '@/components/effects/MotionReveal';
import { readCaseStudies } from '@/lib/case-studies';

export const metadata = {
  title: 'Case studies',
  description: 'Real projects, the problems we solved, and the results our clients measured.',
};

export default async function CaseStudiesPage() {
  const copy = await serverCopy();
  const studies = await readCaseStudies();
  return (
    <div className="container-page py-24 md:py-32">
      <header className="mx-auto max-w-2xl text-center">
        <Badge className="mb-4">{copy.t('case-studies.portfolio')}</Badge>
        <h1 className="text-h1 mb-6">{copy.t('case-studies.case-studies')}</h1>
        <p className="text-lg text-secondary">{copy.t('case-studies.the-problem-the-approach')}</p>
      </header>

      {!studies ? (
        <p className="mt-16 text-center text-secondary">{copy.t('case-studies.case-studies-are-not')}</p>
      ) : studies.length === 0 ? (
        <p className="mt-16 text-center text-secondary">{copy.t('case-studies.case-studies-are-coming')}</p>
      ) : (
        <ul role="list" className="mt-14 grid gap-8 md:grid-cols-2">
          {studies.map((c, i) => (
            <li key={c.id}>
              <MotionReveal index={i % 4}>
                <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-subtle bg-elevated/85 shadow-sm">
                  {c.heroUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.heroUrl} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                  )}
                  <div className="flex flex-1 flex-col gap-4 p-6">
                    <p className="text-xs font-semibold uppercase tracking-wide text-link">
                      {[c.clientName, c.industry].filter(Boolean).join(' · ')}
                    </p>
                    <h2 className="text-2xl font-semibold text-primary">
                      <Link href={`/case-studies/${c.slug}`} className="hover:underline">{c.title}</Link>
                    </h2>
                    <p className="text-secondary">{c.summary}</p>
                    {c.metrics.length > 0 && (
                      <dl className="mt-auto grid grid-cols-3 gap-3 pt-4">
                        {c.metrics.slice(0, 3).map((m) => (
                          <div key={m.label}>
                            <dt className="text-xs text-muted">{m.label}</dt>
                            <dd className="text-lg font-semibold text-primary">{m.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </article>
              </MotionReveal>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

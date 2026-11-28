import { serverCopy } from '@/lib/site-copy';
import { processSteps } from '@/content/site-data';
import { Card } from '@/components/ui/Card';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export const metadata = { title: 'Our Process' };

export default async function ProcessPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-h1 mb-6">{copy.t('process.how-we-deliver')}</h1>
        <p className="text-lg text-secondary">
          A proven six-stage framework. No surprises, just shipping.
        </p>
      </div>

      <div className="max-w-4xl mx-auto space-y-8">
        {processSteps.map((step, i) => (
          <div key={step.n} className="flex flex-col md:flex-row gap-6 items-start">
            <div className="shrink-0">
              <div className="h-16 w-16 rounded-2xl bg-brand/10 flex items-center justify-center text-2xl font-bold text-brand">
                {step.n}
              </div>
            </div>
            <Card className="flex-1">
              <h2 className="text-xl font-bold mb-2">{step.title}</h2>
              <p className="text-secondary">{step.desc}</p>
            </Card>
          </div>
        ))}
      </div>

      <div className="text-center mt-16">
        <Link href="/contact">
          <Button size="lg">{copy.t('process.start-your-project')}</Button>
        </Link>
      </div>
    </div>
  );
}

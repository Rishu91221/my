import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export const metadata = { title: 'About Us' };

export default async function AboutPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-4xl">
      <h1 className="text-h1 mb-8">{copy.t('about.title')}</h1>
      
      <div className="prose prose-lg prose-invert max-w-none text-secondary">
        <p>
          We are a team of engineers and designers who believe that software should be fast, secure, and beautiful. 
          We don't just build websites; we build digital assets that drive revenue for your business.
        </p>
        <p>
          Based in Varanasi, we work with clients globally. Our process is transparent, our code is clean, 
          and we treat your business as if it were our own.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8 mt-16 mb-16">
        <div className="bg-surface p-6 rounded-2xl border border-subtle">
          <h3 className="font-bold text-lg mb-2">{copy.t('about.value1.title')}</h3>
          <p className="text-sm text-secondary">{copy.t('about.value1.text')}</p>
        </div>
        <div className="bg-surface p-6 rounded-2xl border border-subtle">
          <h3 className="font-bold text-lg mb-2">{copy.t('about.value2.title')}</h3>
          <p className="text-sm text-secondary">{copy.t('about.value2.text')}</p>
        </div>
        <div className="bg-surface p-6 rounded-2xl border border-subtle">
          <h3 className="font-bold text-lg mb-2">{copy.t('about.value3.title')}</h3>
          <p className="text-sm text-secondary">{copy.t('about.value3.text')}</p>
        </div>
      </div>

      <Link href="/contact">
        <Button size="lg">{copy.t('about.cta')}</Button>
      </Link>
    </div>
  );
}

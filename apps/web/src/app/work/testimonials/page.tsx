import { serverCopy } from '@/lib/site-copy';
export const revalidate = 60;

import { readContent } from '@/lib/cms';
import { TestimonialCard } from '@/components/marketing/TestimonialCard';
import { testimonials as staticTestimonials } from '@/content/site-data';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export const metadata = { title: 'Client Reviews' };

export default async function TestimonialsPage() {
  const copy = await serverCopy();
  let testimonials = staticTestimonials;

  try {
    const content = await readContent<any>('testimonials');
    if (content) {
      testimonials = content;
    }
  } catch (e) {}

  return (
    <div className="container-page py-24">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-h1 mb-6">{copy.t('testimonials.client-reviews')}</h1>
        <p className="text-lg text-secondary">
          Here is what our clients say about building with Nova Horizon.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
        {testimonials.map((t: any, i: number) => (
          <TestimonialCard key={i} testimonial={t} />
        ))}
      </div>

      <div className="text-center mt-16">
        <Link href="/contact">
          <Button size="lg">{copy.t('testimonials.work-with-us')}</Button>
        </Link>
      </div>
    </div>
  );
}

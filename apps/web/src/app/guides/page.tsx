import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export const metadata = { title: 'Guides' };

export default async function GuidesPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-32 text-center max-w-2xl mx-auto">
      <Badge className="mb-4">{copy.t('guides.coming-soon')}</Badge>
      <h1 className="text-h1 mb-6">{copy.t('guides.in-depth-guides')}</h1>
      <p className="text-lg text-secondary mb-10">
        Our long-form, 3,000+ word guides on custom software development and AI integrations are currently in production. 
        Sign up to be notified when they launch.
      </p>
      <Link href="/contact">
        <Button size="lg">{copy.t('guides.get-notified')}</Button>
      </Link>
    </div>
  );
}

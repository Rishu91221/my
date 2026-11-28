import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export const metadata = { title: 'SLA Guarantee' };

export default async function SLAPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-4xl">
      <div className="text-center mb-16">
        <h1 className="text-h1 mb-6">{copy.t('sla.our-guarantee')}</h1>
        <p className="text-lg text-secondary">
          We don't just build software. We partner with you to ensure its success.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <Card className="p-8">
          <h2 className="text-xl font-bold mb-3">{copy.t('sla.warranty')}</h2>
          <p className="text-sm text-secondary">
            Every project includes a 30-90 day bug-fix warranty after launch. 
            If something breaks that we built, we fix it for free.
          </p>
        </Card>
        
        <Card className="p-8">
          <h2 className="text-xl font-bold mb-3">{copy.t('sla.ip-ownership')}</h2>
          <p className="text-sm text-secondary">
            Upon final payment, you own 100% of the code, designs, and assets. 
            No lock-in. No hidden licensing fees.
          </p>
        </Card>

        <Card className="p-8">
          <h2 className="text-xl font-bold mb-3">{copy.t('sla.nda')}</h2>
          <p className="text-sm text-secondary">
            We are happy to sign a Non-Disclosure Agreement before any project discussions begin. 
            Your idea stays yours.
          </p>
        </Card>
      </div>

      <div className="text-center mt-16">
        <Link href="/contact">
          <Button size="lg">{copy.t('sla.work-with-us')}</Button>
        </Link>
      </div>
    </div>
  );
}

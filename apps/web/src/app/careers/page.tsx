import { serverCopy } from '@/lib/site-copy';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const metadata = { title: 'Careers' };

export default async function CareersPage() {
  const copy = await serverCopy();
  const openRoles = [
    { title: 'Senior React Developer', type: 'Full-time', location: 'Remote (India)' },
    { title: 'UI/UX Designer', type: 'Contract', location: 'Remote' },
    { title: 'Technical Content Writer', type: 'Part-time', location: 'Remote' },
  ];

  return (
    <div className="container-page py-24 max-w-5xl">
      <div className="text-center mb-16">
        <h1 className="text-h1 mb-6">{copy.t('careers.title')}</h1>
        <p className="text-lg text-secondary max-w-2xl mx-auto">
          We are a remote-first team building high-performance software for clients across the globe. 
          We value autonomy, deep work, and clean code.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8 mb-24">
        {['Remote-first', 'Learning Budget', 'No Micromanagement'].map((perk) => (
          <Card key={perk} className="p-6 text-center bg-surface">
            <CheckCircle2 className="h-8 w-8 text-brand mx-auto mb-4" />
            <h3 className="font-bold">{perk}</h3>
          </Card>
        ))}
      </div>

      <h2 className="text-2xl font-bold mb-8 border-b border-subtle pb-4">{copy.t('careers.roles')}</h2>
      <div className="space-y-4 mb-16">
        {openRoles.map((role) => (
          <Card key={role.title} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-brand transition-colors group cursor-pointer">
            <div>
              <h3 className="text-xl font-bold group-hover:text-brand transition-colors">{role.title}</h3>
              <div className="text-sm text-secondary mt-1">{role.type} · {role.location}</div>
            </div>
            <Button variant="secondary" className="w-full md:w-auto">{copy.t('careers.apply')} <ArrowRight className="h-4 w-4 ml-2" /></Button>
          </Card>
        ))}
      </div>

      <div className="bg-surface border border-subtle rounded-3xl p-12 text-center">
        <h2 className="text-2xl font-bold mb-4">{copy.t('careers.speculative.title')}</h2>
        <p className="text-secondary mb-8">{copy.t('careers.speculative.text')}</p>
        <Link href="/contact">
          <Button>{copy.t('careers.speculative.button')}</Button>
        </Link>
      </div>
    </div>
  );
}

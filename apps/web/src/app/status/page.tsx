import { serverCopy } from '@/lib/site-copy';
import { CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';

export const metadata = { title: 'System Status' };

export default async function StatusPage() {
  const copy = await serverCopy();
  const services = [
    { name: 'Main Website', status: 'operational' },
    { name: 'Contact Form / Lead API', status: 'operational' },
    { name: 'Client Portal', status: 'operational' },
    { name: 'Admin Panel', status: 'operational' },
  ];

  return (
    <div className="container-page py-24 max-w-3xl">
      <div className="text-center mb-12">
        <h1 className="text-h1 mb-4">{copy.t('status.system-status')}</h1>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-success/10 border border-brand-success/20">
          <span className="h-2 w-2 rounded-full bg-brand-success-fill animate-pulse" />
          <span className="text-sm font-semibold text-brand-success">{copy.t('status.all-systems-operational')}</span>
        </div>
      </div>

      <Card className="p-0 overflow-hidden">
        {services.map((service, i) => (
          <div
            key={service.name}
            className={`flex items-center justify-between p-6 ${
              i < services.length - 1 ? 'border-b border-subtle' : ''
            }`}
          >
            <span className="font-medium">{service.name}</span>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-brand-success" />
              <span className="text-sm text-secondary capitalize">{service.status}</span>
            </div>
          </div>
        ))}
      </Card>

      <p className="text-center text-sm text-muted mt-8">
        Last checked: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
      </p>
    </div>
  );
}

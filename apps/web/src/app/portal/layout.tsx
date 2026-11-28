import type { Metadata } from 'next';
import { PortalNav } from '@/components/portal/PortalNav';

export const metadata: Metadata = {
  title: 'Client portal | Nova Horizon',
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-base">
      <PortalNav />
      {children}
    </div>
  );
}

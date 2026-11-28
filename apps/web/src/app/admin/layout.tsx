import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin | Nova Horizon',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-base min-h-screen">
      {children}
    </div>
  );
}

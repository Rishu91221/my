import type { ReactNode } from 'react';
import { CommandPalette } from '@/components/admin/CommandPalette';

/** Every admin dashboard page gets the page finder (Ctrl or Cmd K). */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <CommandPalette />
    </>
  );
}

export const dynamic = 'force-dynamic';
import { getCurrentUser } from '@/lib/authorization';
import { redirect } from 'next/navigation';
import { ReactNode } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';

export default async function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'SUPER_ADMIN') {
    redirect(user.organizationId ? '/capabilities/dashboard' : '/dashboard-router');
  }

  return (
    <div className="flex h-screen bg-transparent text-[#1e1b4b] overflow-hidden relative">
      <Sidebar role="SUPER_ADMIN" />
      <main
        suppressHydrationWarning
        className="glass-theme-shell flex-1 p-6 pt-20 md:p-8 overflow-y-auto bg-transparent text-[#1e1b4b] relative flex flex-col justify-between"
      >
        <div className="max-w-7xl mx-auto w-full flex-1">{children}</div>
        <div className="max-w-7xl mx-auto w-full">
          <NexusCopyrightFooter variant="dashboard" />
        </div>
      </main>
    </div>
  );
}

import { prisma } from '@/lib/db';
import { AlertCircle, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';

export default async function FeatureGatekeeper({
  organizationId,
  children,
}: {
  organizationId: string;
  children: ReactNode;
}) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { organizationBalance: true },
  });

  if (!org) return <div>Organization not found</div>;

  const hasMinutes = (org.organizationBalance?.remainingMinutes || 0) > 0;

  if (!hasMinutes) {
    return (
      <div className="relative p-8 h-[calc(100vh-2rem)] rounded-3xl overflow-hidden glass-frosted-card">
        <div className="absolute inset-0 opacity-20 blur-xl pointer-events-none p-8">
          <div className="h-8 w-1/3 bg-purple-300 rounded mb-8" />
          <div className="grid grid-cols-3 gap-6">
            <div className="h-32 bg-purple-200 rounded-2xl" />
            <div className="h-32 bg-sky-200 rounded-2xl" />
            <div className="h-32 bg-purple-200 rounded-2xl" />
          </div>
          <div className="h-64 bg-purple-200 rounded-2xl mt-8" />
        </div>

        {/* Lock Overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-purple-950/20 backdrop-blur-md z-10 p-4">
          <div className="glass-frosted-card rounded-3xl max-w-md w-full p-8 text-center relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-orange-500 via-rose-500 to-orange-500" />

            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-orange-500/15 to-rose-500/20 rounded-2xl flex items-center justify-center mb-6 border border-rose-400/35">
              <AlertCircle className="h-8 w-8 text-rose-600" />
            </div>

            <h2 className="text-2xl font-black text-[#1e1b4b] mb-2 tracking-tight">
              Subscription Exhausted
            </h2>
            <p className="text-purple-950/70 mb-8 leading-relaxed text-sm font-medium">
              Your AI minutes balance has run out. Recharge to unlock access to all workspace voice capabilities.
            </p>

            <Link
              href="/billing"
              className="w-full h-12 bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-95 shadow-lg"
            >
              <CreditCard className="h-5 w-5" />
              Recharge NPR 2,500 (500 Mins)
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

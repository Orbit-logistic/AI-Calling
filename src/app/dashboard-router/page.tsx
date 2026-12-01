import { getCurrentUser } from '@/lib/authorization';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DashboardRouter() {
  let user;
  try {
    user = await getCurrentUser();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-center">
        <div className="glass-frosted-card p-8 rounded-3xl border-rose-400/40 max-w-lg">
          <h1 className="text-2xl font-black text-rose-700 mb-4">Database Connection Error</h1>
          <p className="text-purple-950/75 mb-4 text-sm font-medium">
            Could not connect to Postgres Database. Verify your <strong className="text-[#1e1b4b]">DATABASE_URL</strong> configuration.
          </p>
          <div className="bg-white/70 border border-rose-300/40 p-4 rounded-xl text-left font-mono text-xs text-rose-800 overflow-auto mb-6">
            {message}
          </div>
          <a href="/login" className="text-sm font-bold text-purple-800 hover:underline">
            Return to Login
          </a>
        </div>
      </div>
    );
  }

  if (!user) {
    redirect('/login');
  }

  if (user.role === 'SUPER_ADMIN') {
    redirect('/admin/analytics/usage');
  } else if (user.organizationId) {
    redirect('/capabilities/dashboard');
  } else {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-center">
        <div className="glass-frosted-card p-8 rounded-3xl border-amber-400/40 max-w-lg">
          <h1 className="text-2xl font-black text-rose-700 mb-4">No Organization Assigned</h1>
          <p className="text-purple-950/75 mb-6 text-sm font-medium">
            Your account does not belong to any organization yet. Please ask a Super Admin to assign your account.
          </p>
          <a href="/login" className="text-sm font-bold text-purple-800 hover:underline">
            Return to Login
          </a>
        </div>
      </div>
    );
  }
}

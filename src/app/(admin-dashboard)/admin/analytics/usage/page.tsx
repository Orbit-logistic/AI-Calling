import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { Activity, PhoneCall, MessageSquare, DollarSign, Image as ImageIcon } from 'lucide-react';
import { AdminDigitalCostMeter } from '@/components/admin/AdminDigitalCostMeter';

export const dynamic = 'force-dynamic';

export default async function AdminUsageAnalyticsPage() {
  await requireSuperAdmin();

  const usageLogs = await prisma.organizationUsageLog.findMany({
    orderBy: { timestamp: 'desc' },
    include: { organization: true },
    take: 100,
  });

  let totalRevenueNpr = 0;
  let voiceMinutes = 0;
  let textMessages = 0;
  let mediaMessages = 0;

  usageLogs.forEach((log) => {
    totalRevenueNpr += log.totalDeductedNpr;
    if (log.type === 'VOICE_CALL') voiceMinutes += Math.ceil((log.durationSeconds || 0) / 60);
    if (log.type === 'TEXT_MESSAGE') textMessages += log.messageCount || 0;
    if (log.type === 'MEDIA_MESSAGE') mediaMessages += log.messageCount || 0;
  });

  return (
    <div className="space-y-6 pb-8">
      <div className="glass-frosted-card rounded-3xl p-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="bg-purple-700/12 border border-purple-400/25 p-3 rounded-2xl">
            <Activity className="h-7 w-7 text-purple-800" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-[#1e1b4b] tracking-tight">Dashboard</h1>
            <p className="text-purple-950/65 text-sm font-medium mt-0.5">
              Real-time revenue monitoring and usage breakdown across all organizations.
            </p>
          </div>
        </div>
      </div>

      <AdminDigitalCostMeter />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="glass-frosted-card rounded-3xl p-6 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 mb-2 text-purple-800 font-bold text-xs uppercase tracking-wider">
            <DollarSign className="h-4 w-4" /> Total Revenue
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">NPR {totalRevenueNpr.toFixed(2)}</div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 mb-2 text-purple-800 font-bold text-xs uppercase tracking-wider">
            <PhoneCall className="h-4 w-4" /> Voice Usage
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            {voiceMinutes} <span className="text-base font-semibold text-purple-950/60">mins</span>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 mb-2 text-sky-700 font-bold text-xs uppercase tracking-wider">
            <MessageSquare className="h-4 w-4" /> Text Messages
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            {textMessages} <span className="text-base font-semibold text-purple-950/60">msgs</span>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 mb-2 text-rose-700 font-bold text-xs uppercase tracking-wider">
            <ImageIcon className="h-4 w-4" /> Media Items
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            {mediaMessages} <span className="text-base font-semibold text-purple-950/60">items</span>
          </div>
        </div>
      </div>

      <div className="glass-frosted-card rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-purple-950/10 bg-white/35">
          <h2 className="font-black text-[#1e1b4b] text-lg">Recent API Deductions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-purple-950/10 text-purple-950/60 text-xs uppercase tracking-wider">
                <th className="p-4 font-bold">Organization</th>
                <th className="p-4 font-bold">Channel</th>
                <th className="p-4 font-bold">Type</th>
                <th className="p-4 font-bold">Volume</th>
                <th className="p-4 font-bold">Rate (NPR)</th>
                <th className="p-4 font-bold text-right">Deducted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-950/10">
              {usageLogs.map((log) => (
                <tr key={log.id} className="hover:bg-white/45 transition-colors">
                  <td className="p-4 font-bold text-[#1e1b4b]">{log.organization?.name || 'Unknown'}</td>
                  <td className="p-4 text-sm text-purple-950/75 font-medium">{log.channel}</td>
                  <td className="p-4 text-sm font-semibold text-[#1e1b4b]">{log.type}</td>
                  <td className="p-4 text-sm text-purple-950/75">
                    {log.type === 'VOICE_CALL' ? `${log.durationSeconds}s` : `${log.messageCount} msg`}
                  </td>
                  <td className="p-4 text-sm text-purple-950/75">{log.rateApplied.toFixed(2)}</td>
                  <td className="p-4 text-right font-black text-rose-600">
                    - {log.totalDeductedNpr.toFixed(2)}
                  </td>
                </tr>
              ))}
              {usageLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-purple-950/60 font-medium">
                    No usage logs recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { TASK_AI_CATEGORY } from '@/lib/ai/voice-engine';
import Link from 'next/link';
import DeleteOrgModal from './DeleteOrgModal';
import CreateOrgModal from './CreateOrgModal';
import { Building2, Edit2, ShieldAlert } from 'lucide-react';

export default async function AdminOrgsPage() {
  await requireSuperAdmin();
  const [orgs, taskAiGlobalNodes] = await Promise.all([
    prisma.organization.findMany({
      include: {
        organizationBalance: true,
        packageAssignments: { where: { status: 'ACTIVE' }, take: 1 },
        AiNodes: { select: { nodeType: true, nodeName: true, modelId: true } },
        _count: {
          select: {
            SipTrunks: true,
            AiNodes: true,
            officeExtensions: true,
            campaigns: true,
            CrmContact: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.aIEngineConfig.findMany({
      where: { category: TASK_AI_CATEGORY, status: { not: 'INACTIVE' } },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        providerName: true,
        baseUrl: true,
        modelId: true,
        isDefault: true,
      },
    }),
  ]);

  return (
    <div className="h-full flex flex-col gap-6 overflow-y-auto pb-10 text-slate-700 dark:text-slate-300">
      
      {/* Header */}
      <div className="flex flex-wrap justify-between items-end gap-4 bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl p-6 relative overflow-hidden shadow-sm">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 dark:bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <h1 className="text-3xl font-black text-gray-900 dark:text-white mb-2 flex items-center gap-2">
            <Building2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400" /> Organizations
          </h1>
          <p className="text-gray-500 dark:text-slate-400">
            Manage tenant sandboxes, connected trunks, AI engines, office extensions, and CRM readiness.
          </p>
        </div>
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <Link
            href="/admin/telephony"
            className="text-xs font-bold px-3.5 py-2 rounded-lg border border-gray-200 dark:border-white/15 bg-white dark:bg-slate-900 hover:bg-gray-50 text-slate-700 dark:text-slate-200"
          >
            SIP Trunks &amp; DIDs
          </Link>
          <Link
            href="/admin/ai-engines"
            className="text-xs font-bold px-3.5 py-2 rounded-lg border border-gray-200 dark:border-white/15 bg-white dark:bg-slate-900 hover:bg-gray-50 text-slate-700 dark:text-slate-200"
          >
            AI Engines
          </Link>
          <CreateOrgModal taskAiGlobalNodes={taskAiGlobalNodes} />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl flex flex-col flex-1 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-700 dark:text-slate-300">
            <thead className="bg-gray-50 dark:bg-slate-950/50 border-b border-gray-200 dark:border-white/10 uppercase text-[10px] font-bold text-gray-500 dark:text-slate-500 tracking-wider">
              <tr>
                <th className="p-6">Name</th>
                <th className="p-6">Status</th>
                <th className="p-6">Remaining Mins</th>
                <th className="p-6">Connected Ecosystem</th>
                <th className="p-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {orgs.map(org => (
                <tr key={org.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="p-6 font-bold text-gray-900 dark:text-white">
                    <div>{org.name}</div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                      {org.isOmnichannelActive ? 'Omnichannel Active' : 'Voice Core Active'}
                    </div>
                  </td>
                  <td className="p-6">
                    <span className={`px-2 py-1 text-[10px] font-bold uppercase rounded ${org.isActive ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-400'}`}>
                      {org.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-6 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {org.organizationBalance?.remainingMinutes || 0}
                  </td>
                  <td className="p-6">
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300">
                        {org._count.SipTrunks} Trunks
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                        {org._count.AiNodes} AI Nodes
                      </span>
                      {(() => {
                        const taskAiNode = org.AiNodes.find((n) => n.nodeType === TASK_AI_CATEGORY);
                        return taskAiNode ? (
                          <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300">
                            Task AI: {taskAiNode.nodeName}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-400">
                            Task AI: Default
                          </span>
                        );
                      })()}
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300">
                        {org._count.officeExtensions} Ext
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {org._count.CrmContact} CRM
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        {org._count.campaigns} Camp
                      </span>
                    </div>
                  </td>
                  <td className="p-6 text-right space-x-3 flex items-center justify-end">
                    <Link href={`/admin/organizations/${org.id}`} className="inline-flex items-center gap-2 text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-3 py-1.5 rounded hover:bg-indigo-100 dark:bg-indigo-500/20 transition-colors">
                      <ShieldAlert className="w-3 h-3" /> Manage Sandbox
                    </Link>
                    <button className="text-slate-500 hover:text-indigo-600 dark:text-indigo-400 transition-colors p-1"><Edit2 className="w-4 h-4" /></button>
                    <DeleteOrgModal orgId={org.id} orgName={org.name} />
                  </td>
                </tr>
              ))}
              {orgs.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">No organizations found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import { requireSuperAdmin } from '@/lib/authorization';
import { AdminConciergeSettings } from '@/app/(admin-dashboard)/admin/knowledge-base/AdminConciergeSettings';

export const dynamic = 'force-dynamic';

export default async function AdminAiAgentSpacePage() {
  await requireSuperAdmin();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">
          AI Agent Space &amp; Client Enquiries
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Dedicated workspace to train the public Nexus AI Agent with text, uploaded files &amp; web links, manage the connected Nexus engine, and review every client voice/chat enquiry.
        </p>
      </div>

      <AdminConciergeSettings defaultTab="knowledge" />
    </div>
  );
}

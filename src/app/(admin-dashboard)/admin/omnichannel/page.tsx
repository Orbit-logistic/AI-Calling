export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import NexusOfficialOmnichannelPanel from './NexusOfficialOmnichannelPanel';

export default async function AdminOmnichannelPage() {
  await requireSuperAdmin();

  return (
    <div className="p-6 md:p-8 h-full overflow-y-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Nexus AI Omnichannel</h1>
        <p className="text-sm text-slate-500 mt-1">
          Connect Nexus AI&apos;s official social channels so clients can message Nexus AI directly and receive automatic replies from Nexus AI Knowledge Base &amp; Website Info.
        </p>
      </div>
      <NexusOfficialOmnichannelPanel />
    </div>
  );
}

import { requireSuperAdmin } from '@/lib/authorization';
import { AdminConciergeSettings } from './AdminConciergeSettings';

export const dynamic = 'force-dynamic';

export default async function AdminKnowledgeBasePage() {
  await requireSuperAdmin();

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <AdminConciergeSettings />
    </div>
  );
}

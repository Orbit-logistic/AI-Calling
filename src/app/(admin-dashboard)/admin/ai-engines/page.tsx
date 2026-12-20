export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { AIEnginesClient } from './AIEnginesClient';

export default async function AiTelephonyEnginePage() {
  await requireSuperAdmin();

  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true }
  });

  const rawNodes = await prisma.aIEngineConfig.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      category: true,
      providerName: true,
      baseUrl: true,
      modelId: true,
      voiceId: true,
      authType: true,
      authHeaderName: true,
      customHeadersJson: true,
      status: true,
      isDefault: true,
      apiKey: true,
    }
  });

  const globalNodes = rawNodes.map(({ apiKey, ...rest }) => {
    let hasReadableKey = !apiKey;
    if (apiKey) {
      try {
        hasReadableKey = Boolean(decryptSecret(apiKey).trim());
      } catch {
        hasReadableKey = false;
      }
    }
    return { ...rest, hasReadableKey };
  });

  return (
    <div className="p-8 h-full overflow-y-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900 dark:text-slate-900 dark:text-white flex items-center gap-3">
          <span className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-xl text-indigo-600 dark:text-indigo-400">
            <Cpu className="w-8 h-8" />
          </span>
          Super Admin AI Gateway
        </h1>
        <p className="text-slate-500 dark:text-slate-500 dark:text-slate-400 mt-2">Manage Global AI Nodes and Assign them to Organizations.</p>
      </div>

      <AIEnginesClient initialGlobalNodes={JSON.parse(JSON.stringify(globalNodes))} organizations={organizations} />
    </div>
  );
}

// Ensure icons are available if not imported inside page.tsx
import { Cpu } from 'lucide-react';

import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { voiceProfileFromRecord } from '@/lib/ai/voice-profile';
import { AdminKnowledgeBaseClient } from './AdminKnowledgeBaseClient';

export const dynamic = 'force-dynamic';

function parseDids(didsJson: unknown): string[] {
  if (!didsJson) return [];
  if (Array.isArray(didsJson)) return didsJson.map(String).filter(Boolean);
  if (typeof didsJson === 'string') {
    try {
      const parsed = didsJson.startsWith('[') ? JSON.parse(didsJson) : didsJson.split(',');
      return Array.isArray(parsed) ? parsed.map((d) => String(d).trim()).filter(Boolean) : [];
    } catch {
      return [didsJson];
    }
  }
  return [];
}

export default async function AdminKnowledgeBasePage() {
  await requireSuperAdmin();

  const organizations = await prisma.organization.findMany({
    orderBy: { name: 'asc' },
    include: {
      organizationBalance: true,
      knowledgeBases: { orderBy: { createdAt: 'desc' } },
      voiceProfile: { include: { updatedByUser: { select: { name: true, email: true } } } },
    },
  });

  const [sipMappings, providers, orgTrunks] = await Promise.all([
    prisma.phoneNumberMapping.findMany(),
    prisma.telephonyProvider.findMany(),
    prisma.organizationSipTrunk.findMany(),
  ]);

  const orgSips = organizations.map((org) => {
    const legacySips = sipMappings
      .filter((sip) => sip.organizationId === org.id)
      .map((sip) => ({
        id: sip.id,
        phoneNumber: sip.phoneNumber,
        provider: { name: providers.find((p) => p.id === sip.providerId)?.name || 'Unknown' },
      }));

    const trunkSips = orgTrunks
      .filter((t) => t.organizationId === org.id)
      .flatMap((t) => {
        const dids = parseDids(t.didsJson);
        if (dids.length === 0 && t.inboundExtension) {
          return [{ id: `${t.id}-ext`, phoneNumber: `Ext ${t.inboundExtension}`, provider: { name: t.providerLabel } }];
        }
        return dids.map((did, idx) => ({
          id: `${t.id}-${idx}`,
          phoneNumber: did,
          provider: { name: t.providerLabel },
        }));
      });

    return {
      ...org,
      voiceProfile: voiceProfileFromRecord(org.voiceProfile),
      sips: [...trunkSips, ...legacySips],
    };
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <AdminKnowledgeBaseClient organizations={orgSips} />
    </div>
  );
}

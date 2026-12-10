export const dynamic = 'force-dynamic';
import os from 'os';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { summarizeCredentialsPlaintext, type CredentialsSummary } from '@/lib/telephony/credentials-summary';
import { DEFAULT_RTP_RANGE, normalizeRtpRange, pickPreferredGatewayIp } from '@/lib/telephony/gateway-config';
import { TelephonyClient } from './TelephonyClient';

function safeCredentialsSummary(encryptedValue?: string | null): CredentialsSummary | null {
  if (!encryptedValue) return null;
  try {
    return summarizeCredentialsPlaintext(decryptSecret(encryptedValue));
  } catch {
    return null;
  }
}

function getGatewayIp(): string {
  return pickPreferredGatewayIp(os.networkInterfaces(), process.env.SIP_PUBLIC_IP);
}

export default async function TelephonyConfigPage() {
  await requireSuperAdmin();

  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true },
  });

  const trunksRaw = await prisma.organizationSipTrunk.findMany({
    include: { organization: true },
    orderBy: { createdAt: 'desc' },
  });

  // Never serialize encrypted passwords or credentials JSON to the client
  const trunks = trunksRaw.map((t) => ({
    id: t.id,
    organizationId: t.organizationId,
    organization: t.organization ? { name: t.organization.name } : null,
    providerLabel: t.providerLabel,
    botProvider: t.botProvider,
    aiEngineNodeId: t.aiEngineNodeId,
    sttNodeId: t.sttNodeId,
    ttsNodeId: t.ttsNodeId,
    inboundExtension: t.inboundExtension,
    audioCodec: t.audioCodec,
    maxConcurrentCalls: t.maxConcurrentCalls,
    status: t.status,
    peerMonitoring: t.peerMonitoring,
    connectionMode: t.connectionMode,
    techPrefix: t.techPrefix || '45454',
    rtpPortRange: normalizeRtpRange(t.rtpPortRange || DEFAULT_RTP_RANGE),
    host: t.host,
    port: t.port,
    username: t.username,
    didsJson: t.didsJson,
    hasCredentials: Boolean(t.encryptedCredentialsJson),
    credentialsSummary: safeCredentialsSummary(t.encryptedCredentialsJson),
    hasPassword: Boolean(t.encryptedPassword),
  }));

  const globalNodesRaw = await prisma.aIEngineConfig.findMany({
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      category: true,
      providerName: true,
      baseUrl: true,
      modelId: true,
      voiceId: true,
      isDefault: true,
      status: true,
    },
  });

  const orgAiNodes = await prisma.organizationAiNode.findMany({
    select: {
      id: true,
      organizationId: true,
      nodeType: true,
      nodeName: true,
      baseUrl: true,
      modelId: true,
    },
  });

  const gatewayInfo = {
    sipIp: getGatewayIp(),
    sipPort: parseInt(process.env.SIP_PORT || '5060', 10),
    rtpRange: process.env.RTP_START_PORT && process.env.RTP_END_PORT
      ? `${process.env.RTP_START_PORT}-${process.env.RTP_END_PORT}`
      : `${process.env.RTP_START_PORT || '10000'}-20000`,
  };

  return (
    <div className="p-8 h-full overflow-y-auto">
      <TelephonyClient
        initialTrunks={JSON.parse(JSON.stringify(trunks))}
        organizations={organizations}
        globalNodes={JSON.parse(JSON.stringify(globalNodesRaw))}
        orgAiNodes={JSON.parse(JSON.stringify(orgAiNodes))}
        gatewayInfo={gatewayInfo}
      />
    </div>
  );
}

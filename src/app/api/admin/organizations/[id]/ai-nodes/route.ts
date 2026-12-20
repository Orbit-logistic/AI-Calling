import { requireSuperAdmin } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import { getPresetByKey } from '@/lib/ai/presets';
import { invalidateEngineConfigCache } from '@/lib/ai/resolveEngine';
import { isRealtimeCategory } from '@/lib/ai/voice-engine';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const nodes = await prisma.organizationAiNode.findMany({
    where: { organizationId: id },
    select: {
      id: true,
      organizationId: true,
      nodeType: true,
      nodeName: true,
      baseUrl: true,
      modelId: true,
      headersJson: true,
      encryptedAuthToken: true,
    },
  });
  return NextResponse.json(
    nodes.map(({ encryptedAuthToken, ...rest }) => ({
      ...rest,
      hasApiKey: Boolean(encryptedAuthToken),
    }))
  );
}

interface IncomingBinding {
  nodeType: string;
  nodeName?: string;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  keepExistingKey?: boolean;
  headersJson?: Record<string, string> | null;
  globalNodeId?: string;
  presetKey?: string;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const data = (await req.json()) as IncomingBinding[];

  const existingOrgNodes = await prisma.organizationAiNode.findMany({
    where: { organizationId: id },
    select: { nodeType: true, encryptedAuthToken: true },
  });
  const existingKeyByType = new Map(
    existingOrgNodes.map((n) => [n.nodeType, n.encryptedAuthToken])
  );

  const resolvedNodes: Array<{
    nodeType: string;
    nodeName: string;
    baseUrl: string;
    modelId: string;
    encryptedAuthToken: string | null;
    headersJson: Record<string, string> | undefined;
  }> = [];

  for (const item of data) {
    if (item.presetKey) {
      const preset = getPresetByKey(item.presetKey);
      if (!preset) continue;

      let globalNode = await prisma.aIEngineConfig.findFirst({
        where: {
          category: preset.category,
          OR: [{ providerName: preset.name }, { baseUrl: preset.endpoint }],
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!globalNode) {
        globalNode = await prisma.aIEngineConfig.create({
          data: {
            providerName: preset.name,
            category: preset.category,
            providerType: 'CUSTOM_OPENSOURCE',
            baseUrl: preset.endpoint,
            authType: 'BEARER_TOKEN',
            apiKey: '',
            modelId: preset.modelId,
            status: 'ACTIVE',
          },
        });
      }

      resolvedNodes.push({
        nodeType: globalNode.category,
        nodeName: globalNode.providerName,
        baseUrl: globalNode.baseUrl,
        modelId: globalNode.modelId,
        encryptedAuthToken: globalNode.apiKey || null,
        headersJson: undefined,
      });
    } else if (item.globalNodeId) {
      const globalNode = await prisma.aIEngineConfig.findUnique({
        where: { id: item.globalNodeId },
      });
      if (!globalNode) continue;
      if (isRealtimeCategory(globalNode.category) && !globalNode.apiKey) {
        return NextResponse.json(
          { error: `The Nexus engine node "${globalNode.providerName}" has no API key. Edit the node and add one first.` },
          { status: 400 }
        );
      }

      resolvedNodes.push({
        nodeType: globalNode.category,
        nodeName: globalNode.providerName,
        baseUrl: globalNode.baseUrl,
        modelId: globalNode.modelId,
        encryptedAuthToken: globalNode.apiKey || null,
        headersJson: undefined,
      });
    } else if (item.nodeName && item.baseUrl) {
      const customApiKey = typeof item.apiKey === 'string' ? item.apiKey.trim() : '';
      let encryptedAuthToken: string | null = null;
      if (customApiKey) {
        encryptedAuthToken = encryptSecret(customApiKey);
      } else if (item.keepExistingKey) {
        encryptedAuthToken = existingKeyByType.get(item.nodeType) || null;
      } else {
        const matchedGlobal = await prisma.aIEngineConfig.findFirst({
          where: {
            category: item.nodeType,
            OR: [{ providerName: item.nodeName }, { baseUrl: item.baseUrl }],
          },
          orderBy: { createdAt: 'desc' },
        });
        encryptedAuthToken = matchedGlobal?.apiKey || null;
      }
      resolvedNodes.push({
        nodeType: item.nodeType,
        nodeName: item.nodeName,
        baseUrl: item.baseUrl,
        modelId: item.modelId || 'default',
        encryptedAuthToken,
        headersJson:
          item.headersJson && typeof item.headersJson === 'object' && !Array.isArray(item.headersJson)
            ? item.headersJson
            : undefined,
      });
    }
  }

  // One engine per type: the last binding for a type wins.
  const byType = new Map<string, (typeof resolvedNodes)[number]>();
  for (const node of resolvedNodes) byType.set(node.nodeType, node);
  resolvedNodes.length = 0;
  resolvedNodes.push(...byType.values());

  // Clear existing nodes for this org
  await prisma.organizationAiNode.deleteMany({
    where: { organizationId: id },
  });

  // Create new nodes
  const newNodes = await prisma.organizationAiNode.createMany({
    data: resolvedNodes.map((n) => ({
      organizationId: id,
      nodeType: n.nodeType,
      nodeName: n.nodeName,
      baseUrl: n.baseUrl,
      modelId: n.modelId,
      encryptedAuthToken: n.encryptedAuthToken,
      ...(n.headersJson ? { headersJson: n.headersJson } : {}),
    })),
  });

  invalidateEngineConfigCache(id);

  const savedNodes = await prisma.organizationAiNode.findMany({
    where: { organizationId: id },
    select: {
      id: true,
      organizationId: true,
      nodeType: true,
      nodeName: true,
      baseUrl: true,
      modelId: true,
      headersJson: true,
      encryptedAuthToken: true,
    },
  });

  return NextResponse.json({
    success: true,
    count: newNodes.count,
    nodes: savedNodes.map(({ encryptedAuthToken, ...rest }) => ({
      ...rest,
      hasApiKey: Boolean(encryptedAuthToken),
    })),
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const deleted = await prisma.organizationAiNode.deleteMany({
    where: { organizationId: id },
  });
  invalidateEngineConfigCache(id);
  return NextResponse.json({ success: true, count: deleted.count });
}

import { requireSuperAdmin } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getPresetByKey } from '@/lib/ai/presets';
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
    },
  });
  return NextResponse.json(nodes);
}

interface IncomingBinding {
  nodeType: string;
  nodeName?: string;
  baseUrl?: string;
  modelId?: string;
  globalNodeId?: string;
  presetKey?: string;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const data = (await req.json()) as IncomingBinding[];

  const resolvedNodes: Array<{
    nodeType: string;
    nodeName: string;
    baseUrl: string;
    modelId: string;
    encryptedAuthToken: string | null;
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
      });
    } else if (item.nodeName && item.baseUrl) {
      const matchedGlobal = await prisma.aIEngineConfig.findFirst({
        where: {
          category: item.nodeType,
          OR: [{ providerName: item.nodeName }, { baseUrl: item.baseUrl }],
        },
        orderBy: { createdAt: 'desc' },
      });
      resolvedNodes.push({
        nodeType: item.nodeType,
        nodeName: item.nodeName,
        baseUrl: item.baseUrl,
        modelId: item.modelId || 'default',
        encryptedAuthToken: matchedGlobal?.apiKey || null,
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
    })),
  });

  const savedNodes = await prisma.organizationAiNode.findMany({
    where: { organizationId: id },
    select: {
      id: true,
      organizationId: true,
      nodeType: true,
      nodeName: true,
      baseUrl: true,
      modelId: true,
    },
  });

  return NextResponse.json({ success: true, count: newNodes.count, nodes: savedNodes });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const deleted = await prisma.organizationAiNode.deleteMany({
    where: { organizationId: id },
  });
  return NextResponse.json({ success: true, count: deleted.count });
}

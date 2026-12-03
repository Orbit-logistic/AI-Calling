import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';

function extractSanitizedNumbers(didsJson: unknown): string[] {
  if (!didsJson) return [];
  try {
    const parsed = Array.isArray(didsJson) ? didsJson : JSON.parse(String(didsJson));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [
      org,
      balance,
      activeLines,
      aiCapabilities,
      workflow,
      agents,
      knowledgeBases,
      recentCalls,
      totalCalls,
      completedCalls,
      missedCalls,
    ] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true },
      }),
      prisma.organizationBalance.findUnique({
        where: { organizationId },
        select: { remainingMinutes: true },
      }),
      // SECURITY: Select ONLY non-sensitive public capacity/DID info. Never expose SIP host, port, auth, mode, or trunk vendor.
      prisma.organizationSipTrunk.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: {
          id: true,
          didsJson: true,
          maxConcurrentCalls: true,
        },
      }),
      // SECURITY: Select ONLY nodeType presence. Never expose LLM/STT/TTS provider names, endpoints, models, or tokens.
      prisma.organizationAiNode.findMany({
        where: { organizationId },
        select: {
          nodeType: true,
        },
      }),
      prisma.voiceCallFlow.findUnique({
        where: { organizationId },
      }),
      prisma.aIAgent.findMany({
        where: { organizationId },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          greeting: true,
          systemPrompt: true,
          language: true,
          maxDuration: true,
          fallbackTarget: true,
          knowledgeBaseId: true,
          updatedAt: true,
        },
      }),
      prisma.knowledgeBase.findMany({
        where: { organizationId },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          content: true,
          updatedAt: true,
        },
      }),
      prisma.call.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          direction: true,
          status: true,
          durationSeconds: true,
          fromNumber: true,
          toNumber: true,
          summaryText: true,
          transcriptText: true,
          createdAt: true,
        },
      }),
      prisma.call.count({ where: { organizationId } }),
      prisma.call.count({
        where: { organizationId, status: { in: ['COMPLETED', 'ANSWERED'] } },
      }),
      prisma.call.count({
        where: { organizationId, status: { in: ['FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'] } },
      }),
    ]);

    const assignedNumbers = Array.from(
      new Set(activeLines.flatMap((line) => extractSanitizedNumbers(line.didsJson)))
    );
    const channelCapacity = activeLines.reduce(
      (sum, line) => sum + (line.maxConcurrentCalls || 0),
      0
    );
    const capabilityTypes = new Set(aiCapabilities.map((c) => c.nodeType));

    return NextResponse.json({
      organizationName: org?.name || 'Organization',
      voiceService: {
        isLineActive: activeLines.length > 0,
        // The Nexus engine (realtime) is a complete pipeline on its own.
        isAiReady:
          capabilityTypes.has('REALTIME') ||
          (capabilityTypes.has('LLM') && capabilityTypes.has('STT') && capabilityTypes.has('TTS')),
        isPartiallyProvisioned: capabilityTypes.size > 0,
        assignedNumbers,
        channelCapacity,
      },
      results: {
        remainingMinutes: balance?.remainingMinutes ?? 0,
        totalCalls,
        completedCalls,
        missedCalls,
        recentCalls,
      },
      workflow: workflow
        ? {
            id: workflow.id,
            name: workflow.name,
            nodes: workflow.nodesJson,
            edges: workflow.edgesJson,
            isActive: workflow.isActive,
            updatedAt: workflow.updatedAt,
          }
        : null,
      agents,
      knowledgeBases,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load call flow';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();
    const action = body?.action || 'save-flow';

    if (action === 'save-agent') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: 'Agent script name is required' }, { status: 400 });
      }
      const data = {
        name,
        greeting: body.greeting ? String(body.greeting) : null,
        systemPrompt: body.systemPrompt ? String(body.systemPrompt) : null,
        language: body.language ? String(body.language) : 'ne-NP',
        fallbackTarget: body.fallbackTarget ? String(body.fallbackTarget) : null,
        knowledgeBaseId: body.knowledgeBaseId ? String(body.knowledgeBaseId) : null,
      };

      if (body.id) {
        const existing = await prisma.aIAgent.findFirst({
          where: { id: String(body.id), organizationId },
        });
        if (!existing) {
          return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
        }
        const updated = await prisma.aIAgent.update({
          where: { id: existing.id },
          data,
        });
        return NextResponse.json({ success: true, agent: updated });
      }

      const created = await prisma.aIAgent.create({
        data: { ...data, organizationId },
      });
      return NextResponse.json({ success: true, agent: created });
    }

    if (action === 'save-knowledge') {
      const name = String(body.name || '').trim();
      const content = String(body.content || '').trim();
      if (!name || !content) {
        return NextResponse.json({ error: 'Name and content are required' }, { status: 400 });
      }
      if (body.id) {
        const existing = await prisma.knowledgeBase.findFirst({
          where: { id: String(body.id), organizationId },
        });
        if (!existing) {
          return NextResponse.json({ error: 'Knowledge entry not found' }, { status: 404 });
        }
        const updated = await prisma.knowledgeBase.update({
          where: { id: existing.id },
          data: { name, content },
        });
        return NextResponse.json({ success: true, knowledgeBase: updated });
      }

      const created = await prisma.knowledgeBase.create({
        data: { name, content, organizationId },
      });
      return NextResponse.json({ success: true, knowledgeBase: created });
    }

    // Default: save visual Voice AI Call Flow
    const nodes = Array.isArray(body.nodes) ? body.nodes : null;
    const edges = Array.isArray(body.edges) ? body.edges : null;
    if (!nodes || !edges) {
      return NextResponse.json({ error: 'nodes and edges arrays are required' }, { status: 400 });
    }

    const flowName = String(body.name || 'Primary Voice AI Call Flow').trim();
    const savedFlow = await prisma.voiceCallFlow.upsert({
      where: { organizationId },
      create: {
        organizationId,
        name: flowName,
        nodesJson: nodes,
        edgesJson: edges,
        isActive: body.isActive !== false,
      },
      update: {
        name: flowName,
        nodesJson: nodes,
        edgesJson: edges,
        isActive: body.isActive !== false,
      },
    });

    // Keep primary AIAgent greeting/instructions synced with the AI Voice Agent node if present
    const aiNode = nodes.find((n: { data?: { roleType?: string; label?: string } }) =>
      n?.data?.roleType === 'ai_agent' || n?.data?.label === 'AI Voice Agent'
    );
    if (aiNode?.data) {
      const existingPrimary = await prisma.aIAgent.findFirst({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
      });
      const agentPayload = {
        name: String(aiNode.data.label || 'Primary AI Voice Assistant'),
        greeting: aiNode.data.greeting ? String(aiNode.data.greeting) : undefined,
        systemPrompt: aiNode.data.systemPrompt ? String(aiNode.data.systemPrompt) : undefined,
        language: aiNode.data.language ? String(aiNode.data.language) : undefined,
        knowledgeBaseId: aiNode.data.knowledgeBaseId ? String(aiNode.data.knowledgeBaseId) : null,
      };
      if (existingPrimary) {
        await prisma.aIAgent.update({
          where: { id: existingPrimary.id },
          data: agentPayload,
        });
      } else if (agentPayload.greeting || agentPayload.systemPrompt) {
        await prisma.aIAgent.create({
          data: {
            ...agentPayload,
            organizationId,
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      workflow: {
        id: savedFlow.id,
        name: savedFlow.name,
        nodes: savedFlow.nodesJson,
        edges: savedFlow.edgesJson,
        isActive: savedFlow.isActive,
        updatedAt: savedFlow.updatedAt,
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to save call flow';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get('kind');
    const id = searchParams.get('id');

    if (!kind || !id) {
      return NextResponse.json({ error: 'kind and id are required' }, { status: 400 });
    }

    if (kind === 'knowledge') {
      await prisma.knowledgeBase.deleteMany({
        where: { id, organizationId },
      });
      return NextResponse.json({ success: true });
    }

    if (kind === 'agent') {
      await prisma.aIAgent.deleteMany({
        where: { id, organizationId },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported delete kind' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to delete resource';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

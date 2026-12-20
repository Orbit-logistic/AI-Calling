import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { invalidateEngineConfigCache } from '@/lib/ai/resolveEngine';
import {
  saveOrganizationTaskAiNode,
  TaskAiAssignmentError,
  type TaskAiAssignmentInput,
} from '@/lib/ai/task-ai-assignment';
import { TASK_AI_CATEGORY } from '@/lib/ai/voice-engine';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, { params }: RouteContext) {
  try {
    await requireSuperAdmin();
    const { id } = await params;

    const [taskNode, globalDefaultTaskAi] = await Promise.all([
      prisma.organizationAiNode.findFirst({
        where: { organizationId: id, nodeType: TASK_AI_CATEGORY },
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
      }),
      prisma.aIEngineConfig.findFirst({
        where: { category: TASK_AI_CATEGORY, status: 'ACTIVE' },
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

    return NextResponse.json({
      taskNode: taskNode
        ? {
            id: taskNode.id,
            organizationId: taskNode.organizationId,
            nodeType: taskNode.nodeType,
            nodeName: taskNode.nodeName,
            baseUrl: taskNode.baseUrl,
            modelId: taskNode.modelId,
            headersJson: taskNode.headersJson,
            hasApiKey: Boolean(taskNode.encryptedAuthToken),
          }
        : null,
      globalDefaultTaskAi,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[GET /api/admin/organizations/[id]/task-ai]', error);
    return NextResponse.json({ error: 'Failed to load organization Task AI configuration.' }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: RouteContext) {
  try {
    await requireSuperAdmin();
    const { id } = await params;

    const org = await prisma.organization.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!org) {
      return NextResponse.json({ error: 'Organization not found.' }, { status: 404 });
    }

    const body = (await req.json()) as TaskAiAssignmentInput;
    const saved = await saveOrganizationTaskAiNode(id, body);

    return NextResponse.json({
      success: true,
      node: saved,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof TaskAiAssignmentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[PUT /api/admin/organizations/[id]/task-ai]', error);
    return NextResponse.json({ error: 'Failed to save Task AI configuration.' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  try {
    await requireSuperAdmin();
    const { id } = await params;

    const deleted = await prisma.organizationAiNode.deleteMany({
      where: { organizationId: id, nodeType: TASK_AI_CATEGORY },
    });
    invalidateEngineConfigCache(id);

    return NextResponse.json({ success: true, count: deleted.count });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[DELETE /api/admin/organizations/[id]/task-ai]', error);
    return NextResponse.json({ error: 'Failed to clear organization Task AI override.' }, { status: 500 });
  }
}

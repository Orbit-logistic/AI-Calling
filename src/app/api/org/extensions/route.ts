import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';
import { encryptSecret } from '@/lib/encryption';

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [extensions, members, activeTrunks, recentInternalCalls] = await Promise.all([
      prisma.officeExtension.findMany({
        where: { organizationId },
        orderBy: { extensionNumber: 'asc' },
        select: {
          id: true,
          extensionNumber: true,
          label: true,
          department: true,
          assignedUserId: true,
          assignedName: true,
          status: true,
          ringStrategy: true,
          forwardToNumber: true,
          allowAiTransfer: true,
          voicemailEnabled: true,
          encryptedSipSecret: true,
          updatedAt: true,
        },
      }),
      prisma.user.findMany({
        where: { organizationId },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { email: 'asc' },
      }),
      // White-labeled capacity check only (never expose host, credentials, or mode)
      prisma.organizationSipTrunk.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: { id: true, maxConcurrentCalls: true },
      }),
      prisma.call.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          direction: true,
          fromNumber: true,
          toNumber: true,
          status: true,
          durationSeconds: true,
          summaryText: true,
          createdAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      extensions: extensions.map(({ encryptedSipSecret, ...rest }) => ({
        ...rest,
        hasSipSecret: Boolean(encryptedSipSecret),
      })),
      members,
      pbxStatus: {
        isConnected: activeTrunks.length > 0,
        activeLines: activeTrunks.length,
        channelCapacity: activeTrunks.reduce((s, t) => s + (t.maxConcurrentCalls || 0), 0),
      },
      recentCalls: recentInternalCalls,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load extensions';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();

    if (Array.isArray(body.items)) {
      const existingRows = await prisma.officeExtension.findMany({
        where: { organizationId },
        select: { id: true, extensionNumber: true },
      });
      const existingMap = new Map(existingRows.map((r) => [r.extensionNumber, r.id]));

      let createdCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      for (const raw of body.items.slice(0, 500)) {
        const extNum = String(raw?.extensionNumber || '').trim();
        const lbl = String(raw?.label || raw?.department || '').trim();
        if (!extNum || !lbl) {
          skippedCount += 1;
          continue;
        }
        const dept = raw?.department ? String(raw.department).trim() : lbl;
        const staffName = raw?.assignedName ? String(raw.assignedName).trim() : null;
        const forwardTo = raw?.forwardToNumber ? String(raw.forwardToNumber).trim() : null;
        const rawStatus = String(raw?.status || 'ONLINE').trim().toUpperCase();
        const status = rawStatus === 'OFFLINE' || rawStatus === 'BUSY' ? rawStatus : 'ONLINE';
        const allowAiTransfer =
          raw?.allowAiTransfer === undefined
            ? true
            : !['false', '0', 'no', 'n'].includes(String(raw.allowAiTransfer).trim().toLowerCase());
        const ringStrategy = forwardTo ? 'FORWARD_MOBILE' : 'SIP_PHONE';

        const existingId = existingMap.get(extNum);
        if (existingId) {
          await prisma.officeExtension.update({
            where: { id: existingId },
            data: {
              label: lbl,
              department: dept,
              assignedName: staffName,
              forwardToNumber: forwardTo,
              status,
              allowAiTransfer,
              ringStrategy,
            },
          });
          updatedCount += 1;
        } else {
          const createdRow = await prisma.officeExtension.create({
            data: {
              organizationId,
              extensionNumber: extNum,
              label: lbl,
              department: dept,
              assignedName: staffName,
              forwardToNumber: forwardTo,
              status,
              allowAiTransfer,
              ringStrategy,
            },
          });
          existingMap.set(extNum, createdRow.id);
          createdCount += 1;
        }
      }

      return NextResponse.json({
        success: true,
        createdCount,
        updatedCount,
        skippedCount,
      });
    }

    const extensionNumber = String(body.extensionNumber || '').trim();
    const label = String(body.label || '').trim();
    if (!extensionNumber || !label) {
      return NextResponse.json(
        { error: 'Extension number and department label are required' },
        { status: 400 }
      );
    }

    const existing = await prisma.officeExtension.findFirst({
      where: { organizationId, extensionNumber },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Extension ${extensionNumber} already exists in this organization.` },
        { status: 409 }
      );
    }

    let assignedName = body.assignedName ? String(body.assignedName).trim() : null;
    const assignedUserId = body.assignedUserId ? String(body.assignedUserId) : null;
    if (assignedUserId && !assignedName) {
      const staff = await prisma.user.findFirst({
        where: { id: assignedUserId, organizationId },
        select: { name: true, email: true },
      });
      assignedName = staff?.name || staff?.email || null;
    }

    const rawSecret = body.sipSecret ? String(body.sipSecret).trim() : '';
    const created = await prisma.officeExtension.create({
      data: {
        organizationId,
        extensionNumber,
        label,
        department: body.department ? String(body.department).trim() : label,
        assignedUserId,
        assignedName,
        status: body.status || 'ONLINE',
        ringStrategy: body.ringStrategy || 'SIP_PHONE',
        forwardToNumber: body.forwardToNumber ? String(body.forwardToNumber).trim() : null,
        allowAiTransfer: body.allowAiTransfer !== false,
        voicemailEnabled: Boolean(body.voicemailEnabled),
        encryptedSipSecret: rawSecret ? encryptSecret(rawSecret) : null,
      },
    });

    return NextResponse.json({
      success: true,
      extension: {
        id: created.id,
        extensionNumber: created.extensionNumber,
        label: created.label,
        department: created.department,
        assignedUserId: created.assignedUserId,
        assignedName: created.assignedName,
        status: created.status,
        ringStrategy: created.ringStrategy,
        forwardToNumber: created.forwardToNumber,
        allowAiTransfer: created.allowAiTransfer,
        voicemailEnabled: created.voicemailEnabled,
        hasSipSecret: Boolean(created.encryptedSipSecret),
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to create extension';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Extension id is required' }, { status: 400 });
    }

    const existing = await prisma.officeExtension.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Extension not found' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.extensionNumber !== undefined) data.extensionNumber = String(body.extensionNumber).trim();
    if (body.label !== undefined) data.label = String(body.label).trim();
    if (body.department !== undefined) data.department = body.department ? String(body.department).trim() : null;
    if (body.assignedUserId !== undefined) data.assignedUserId = body.assignedUserId || null;
    if (body.assignedName !== undefined) data.assignedName = body.assignedName ? String(body.assignedName).trim() : null;
    if (body.status !== undefined) data.status = String(body.status);
    if (body.ringStrategy !== undefined) data.ringStrategy = String(body.ringStrategy);
    if (body.forwardToNumber !== undefined) {
      data.forwardToNumber = body.forwardToNumber ? String(body.forwardToNumber).trim() : null;
    }
    if (body.allowAiTransfer !== undefined) data.allowAiTransfer = Boolean(body.allowAiTransfer);
    if (body.voicemailEnabled !== undefined) data.voicemailEnabled = Boolean(body.voicemailEnabled);
    if (body.sipSecret && String(body.sipSecret).trim()) {
      data.encryptedSipSecret = encryptSecret(String(body.sipSecret).trim());
    }

    const updated = await prisma.officeExtension.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({
      success: true,
      extension: {
        id: updated.id,
        extensionNumber: updated.extensionNumber,
        label: updated.label,
        department: updated.department,
        assignedUserId: updated.assignedUserId,
        assignedName: updated.assignedName,
        status: updated.status,
        ringStrategy: updated.ringStrategy,
        forwardToNumber: updated.forwardToNumber,
        allowAiTransfer: updated.allowAiTransfer,
        voicemailEnabled: updated.voicemailEnabled,
        hasSipSecret: Boolean(updated.encryptedSipSecret),
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to update extension';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    await prisma.officeExtension.deleteMany({
      where: { id, organizationId },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to delete extension';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { filename } = await context.params;
    const safeName = path.basename(String(filename || '').trim());

    if (!/^rec-[a-zA-Z0-9_-]+\.wav$/.test(safeName)) {
      return NextResponse.json({ error: 'Invalid recording filename' }, { status: 400 });
    }

    const callIdFromFile = safeName.replace(/^rec-/, '').replace(/\.wav$/, '');
    const ownedCall = await prisma.call.findFirst({
      where: {
        organizationId,
        OR: [
          { id: callIdFromFile },
          { recordingUrl: { endsWith: `/${safeName}` } },
        ],
      },
      select: { id: true },
    });

    if (!ownedCall) {
      return NextResponse.json({ error: 'Recording not found' }, { status: 404 });
    }

    const filePath = path.join(process.cwd(), 'public', 'recordings', safeName);
    const buf = await fs.readFile(filePath).catch(() => null);
    if (!buf) {
      return NextResponse.json({ error: 'Recording file unavailable on disk' }, { status: 404 });
    }

    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(buf.length),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to load recording' }, { status: 500 });
  }
}

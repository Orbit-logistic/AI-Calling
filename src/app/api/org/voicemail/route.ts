import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, withAuth } from '@/lib/authorization';

function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function getVoicemailsHandler() {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const [calls, contacts] = await Promise.all([
    prisma.call.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [
          { recordingUrl: { not: null } },
          { transcriptText: { not: null } },
          { summaryText: { contains: 'voicemail', mode: 'insensitive' } },
        ],
      },
      orderBy: { startedAt: 'desc' },
      take: 60,
      select: {
        id: true,
        direction: true,
        fromNumber: true,
        toNumber: true,
        status: true,
        durationSeconds: true,
        recordingUrl: true,
        transcriptText: true,
        summaryText: true,
        startedAt: true,
      },
    }),
    prisma.crmContact.findMany({
      where: { organizationId: user.organizationId },
      select: { name: true, phone: true },
    }),
  ]);

  const nameByTail = new Map<string, string>();
  for (const c of contacts) {
    const digits = String(c.phone || '').replace(/\D/g, '');
    if (digits.length >= 6) {
      nameByTail.set(digits.slice(-9), c.name);
    }
  }

  const items = calls.map((call) => {
    const number = call.direction === 'OUTBOUND' ? call.toNumber : call.fromNumber;
    const digits = String(number || '').replace(/\D/g, '');
    const callerName = (digits.length >= 6 ? nameByTail.get(digits.slice(-9)) : null) || number || 'Unknown Caller';
    const isVoicemail = Boolean(
      call.summaryText?.toLowerCase().includes('voicemail') ||
        call.transcriptText?.toLowerCase().includes('voicemail')
    );

    return {
      id: call.id,
      from: number || 'Unknown',
      to: call.toNumber || '',
      direction: call.direction,
      name: callerName,
      status: isVoicemail ? 'VOICEMAIL' : call.status,
      duration: formatDuration(call.durationSeconds),
      durationSeconds: call.durationSeconds || 0,
      time: call.startedAt ? new Date(call.startedAt).toLocaleString() : 'Recent',
      recordingUrl: call.recordingUrl
        ? call.recordingUrl.replace(/^\/recordings\//, '/api/org/recordings/')
        : null,
      transcript:
        call.transcriptText ||
        call.summaryText ||
        'No transcript captured for this call.',
      summary:
        call.summaryText ||
        (isVoicemail ? 'Voicemail message left by caller.' : 'Recorded AI phone call.'),
      read: !isVoicemail,
      sentiment: isVoicemail ? 'Voicemail' : 'Completed',
      urgency: isVoicemail ? 'High' : 'Normal',
    };
  });

  return NextResponse.json({ voicemails: items });
}

async function deleteVoicemailHandler(req: Request) {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Call ID is required' }, { status: 400 });
  }

  await prisma.call.deleteMany({
    where: { id, organizationId: user.organizationId },
  });

  return NextResponse.json({ success: true });
}

export const GET = withAuth(getVoicemailsHandler);
export const DELETE = withAuth(deleteVoicemailHandler);

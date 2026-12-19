import { NextRequest, NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const callId = req.nextUrl.searchParams.get('callId')?.trim();
    if (!callId) {
      return NextResponse.json({ error: 'callId is required' }, { status: 400 });
    }

    const baseControlUrl = (process.env.SIP_CONTROL_URL || 'http://127.0.0.1:5061/outbound').replace(
      /\/outbound\/?$/i,
      ''
    );

    const upstream = await fetch(
      `${baseControlUrl}/calls/audio-stream?callId=${encodeURIComponent(callId)}&organizationId=${encodeURIComponent(organizationId)}`,
      {
        headers: { Accept: 'text/event-stream' },
        cache: 'no-store',
        signal: req.signal,
      }
    );

    if (!upstream.ok || !upstream.body) {
      const errBody = await upstream.json().catch(() => ({}));
      return NextResponse.json(
        { error: (errBody as { error?: string }).error || 'Active call audio stream unavailable' },
        { status: upstream.status || 502 }
      );
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Stream connection failed' },
      { status: 500 }
    );
  }
}

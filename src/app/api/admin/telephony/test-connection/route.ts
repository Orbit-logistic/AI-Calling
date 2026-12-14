import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { checkTrunkConnectivity } from '@/lib/telephony/sip-probe';

async function testConnection(req: Request) {
  await requireSuperAdmin();
  const body = (await req.json()) as { host?: string; port?: number | string };
  const host = String(body.host || '').trim();
  const port = Number(body.port) || 5060;
  const result = await checkTrunkConnectivity(host, port);

  if (!result.success && host) {
    try {
      const ctrlPort = process.env.SIP_CONTROL_PORT || '5061';
      const ctrlRes = await fetch(`http://127.0.0.1:${ctrlPort}/registrations`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(1500),
      });
      if (ctrlRes.ok) {
        const data = (await ctrlRes.json()) as {
          registrations?: Array<{ host?: string; username?: string; lastRegisteredAt?: number }>;
        };
        const now = Date.now();
        const match = (data.registrations || []).find(
          (r) =>
            String(r.host || '').trim().toLowerCase() === host.toLowerCase() &&
            r.lastRegisteredAt &&
            now - r.lastRegisteredAt < 5 * 60 * 1000
        );
        if (match) {
          return NextResponse.json({
            ...result,
            success: true,
            sipReachable: true,
            message: `Connected via active SIP REGISTER (${match.username}@${match.host})`,
          });
        }
      }
    } catch {
      // ignore gateway fallback error
    }
  }

  return NextResponse.json(result);
}

export const POST = withAuth(testConnection);

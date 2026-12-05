import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { checkTrunkConnectivity } from '@/lib/telephony/sip-probe';

async function testConnection(req: Request) {
  await requireSuperAdmin();
  const body = (await req.json()) as { host?: string; port?: number | string };
  const result = await checkTrunkConnectivity(body.host, Number(body.port) || 5060);
  return NextResponse.json(result);
}

export const POST = withAuth(testConnection);

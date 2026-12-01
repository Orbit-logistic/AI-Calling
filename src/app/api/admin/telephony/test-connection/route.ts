import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import dns from 'dns/promises';
import dgram from 'dgram';
import crypto from 'crypto';

function sendSipOptionsProbe(ip: string, port: number, timeoutMs = 2500): Promise<{ reachable: boolean; latencyMs: number; statusLine?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = dgram.createSocket('udp4');
    let settled = false;

    const finish = (result: { reachable: boolean; latencyMs: number; statusLine?: string }) => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ reachable: false, latencyMs: Date.now() - start });
    }, timeoutMs);

    socket.on('message', (msg) => {
      clearTimeout(timer);
      const firstLine = msg.toString('utf8').split(/\r?\n/)[0] || '';
      finish({ reachable: true, latencyMs: Date.now() - start, statusLine: firstLine });
    });

    socket.on('error', () => {
      clearTimeout(timer);
      finish({ reachable: false, latencyMs: Date.now() - start });
    });

    const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
    const callId = `probe-${Date.now()}@nexus`;
    const probe = [
      `OPTIONS sip:${ip}:${port} SIP/2.0`,
      `Via: SIP/2.0/UDP 0.0.0.0:5060;branch=${branch};rport`,
      'Max-Forwards: 70',
      'From: <sip:probe@nexus>;tag=probe1',
      `To: <sip:${ip}:${port}>`,
      `Call-ID: ${callId}`,
      'CSeq: 1 OPTIONS',
      'Accept: application/sdp',
      'Content-Length: 0',
      '',
      '',
    ].join('\r\n');

    socket.send(probe, port, ip, (err) => {
      if (err) {
        clearTimeout(timer);
        finish({ reachable: false, latencyMs: Date.now() - start });
      }
    });
  });
}

async function testConnection(req: Request) {
  await requireSuperAdmin();
  const body = await req.json();
  const { host, port } = body;

  const targetPort = parseInt(String(port || '5060'), 10) || 5060;
  const controlUrl = process.env.SIP_GATEWAY_CONTROL_URL || 'http://127.0.0.1:5061';

  // 1. Check local SIP Gateway status
  let gatewayHealth: { ok?: boolean; sipPort?: number; rtpRange?: string; advertisedIp?: string } = { ok: false };
  try {
    const gwRes = await fetch(`${controlUrl}/health`, { signal: AbortSignal.timeout(1500) });
    if (gwRes.ok) {
      gatewayHealth = await gwRes.json();
    }
  } catch {
    gatewayHealth = { ok: false };
  }

  // 2. If host provided, resolve DNS and send real SIP OPTIONS probe
  let resolvedIp: string | null = null;
  let dnsError: string | null = null;
  if (host) {
    try {
      const lookup = await dns.lookup(String(host).trim(), { family: 4 });
      resolvedIp = lookup.address;
    } catch (err: unknown) {
      dnsError = err instanceof Error ? err.message : 'DNS resolution failed';
    }
  }

  let sipProbe: { reachable: boolean; latencyMs: number; statusLine?: string } | null = null;
  if (resolvedIp) {
    sipProbe = await sendSipOptionsProbe(resolvedIp, targetPort);
  }

  return NextResponse.json({
    success: Boolean(gatewayHealth.ok && (!host || (resolvedIp && sipProbe?.reachable))),
    gatewayOnline: Boolean(gatewayHealth.ok),
    gatewayInfo: gatewayHealth,
    host: host || null,
    resolvedIp,
    dnsError,
    sipProbe,
    message: !gatewayHealth.ok
      ? 'Local SIP Gateway (Port 5060) is offline.'
      : !host
        ? `Local SIP Gateway is online at ${gatewayHealth.advertisedIp}:${gatewayHealth.sipPort} (RTP ${gatewayHealth.rtpRange}). Enter a PABX Host IP to probe it.`
        : dnsError
          ? `DNS resolution failed for ${host}: ${dnsError}`
          : sipProbe?.reachable
            ? `SIP OPTIONS OK from ${resolvedIp}:${targetPort} (${sipProbe.latencyMs}ms: ${sipProbe.statusLine})`
            : `Resolved ${host} -> ${resolvedIp}, but no SIP OPTIONS reply on UDP ${targetPort} (check firewall or PABX IP).`,
  });
}

export const POST = withAuth(testConnection);

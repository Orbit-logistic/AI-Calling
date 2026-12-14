import dns from 'dns/promises';
import dgram from 'dgram';
import crypto from 'crypto';

export interface SipProbeResult {
  reachable: boolean;
  latencyMs: number;
  statusLine?: string;
}

export function getControlUrlCandidates(): string[] {
  const controlPort = process.env.SIP_CONTROL_PORT || '5061';
  const configured = (process.env.SIP_GATEWAY_CONTROL_URL || '').trim().replace(/\/+$/, '');
  const list = [
    configured,
    `http://127.0.0.1:${controlPort}`,
    controlPort !== '5061' ? 'http://127.0.0.1:5061' : '',
  ].filter(Boolean);
  return [...new Set(list)];
}

export function sendSipOptionsProbe(
  ip: string,
  port: number,
  timeoutMs = 2500,
  advertisedIp?: string
): Promise<SipProbeResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = dgram.createSocket('udp4');
    let settled = false;

    const finish = (result: SipProbeResult) => {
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

    socket.bind(0, () => {
      if (settled) return;
      const localPort = socket.address().port || 5060;
      const viaIp = advertisedIp || process.env.SIP_PUBLIC_IP || '0.0.0.0';
      const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
      const callId = `probe-${Date.now()}@nexus`;
      const probe = [
        `OPTIONS sip:${ip}:${port} SIP/2.0`,
        `Via: SIP/2.0/UDP ${viaIp}:${localPort};branch=${branch};rport`,
        'Max-Forwards: 70',
        `From: <sip:probe@${viaIp}>;tag=probe1`,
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
  });
}

export async function checkTrunkConnectivity(host?: string | null, port?: number | null) {
  const targetPort = parseInt(String(port || '5060'), 10) || 5060;

  let gatewayHealth: {
    ok?: boolean;
    sipPort?: number;
    rtpRange?: string;
    advertisedIp?: string;
  } = { ok: false };

  for (const controlUrl of getControlUrlCandidates()) {
    try {
      const gwRes = await fetch(`${controlUrl}/health`, { signal: AbortSignal.timeout(1500) });
      if (gwRes.ok) {
        gatewayHealth = (await gwRes.json()) as typeof gatewayHealth;
        if (gatewayHealth.ok) break;
      }
    } catch {
      // try next loopback/configured URL
    }
  }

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

  let sipProbe: SipProbeResult | null = null;
  if (resolvedIp) {
    sipProbe = await sendSipOptionsProbe(resolvedIp, targetPort, 2500, gatewayHealth.advertisedIp);
  }

  let activeRegMatch: { host?: string; username?: string; lastRegisteredAt?: number } | null = null;
  const gatewayOnline = Boolean(gatewayHealth.ok);
  let sipReachable = Boolean(resolvedIp && sipProbe?.reachable);

  if (gatewayOnline && host && !sipReachable) {
    const now = Date.now();
    for (const controlUrl of getControlUrlCandidates()) {
      try {
        const regRes = await fetch(`${controlUrl}/registrations`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(1500),
        });
        if (!regRes.ok) continue;
        const regJson = (await regRes.json()) as {
          registrations?: Array<{ host?: string; username?: string; lastRegisteredAt?: number }>;
        };
        const found = (regJson.registrations || []).find((r) => {
          const rHost = String(r.host || '').trim().toLowerCase();
          return (
            (rHost === String(host).trim().toLowerCase() || (resolvedIp && rHost === resolvedIp.toLowerCase())) &&
            r.lastRegisteredAt &&
            now - r.lastRegisteredAt < 5 * 60 * 1000
          );
        });
        if (found) {
          activeRegMatch = found;
          sipReachable = true;
          break;
        }
      } catch {
        // try next candidate
      }
    }
  }

  const message = !gatewayOnline
    ? 'Local SIP Gateway (Port 5060) is offline.'
    : !host
      ? `Local SIP Gateway is online at ${gatewayHealth.advertisedIp}:${gatewayHealth.sipPort} (RTP ${gatewayHealth.rtpRange}). Enter a PABX Host IP to probe it.`
      : dnsError && !activeRegMatch
        ? `DNS resolution failed for ${host}: ${dnsError}`
        : activeRegMatch
          ? `Connected via active SIP REGISTER (${activeRegMatch.username}@${activeRegMatch.host})`
          : sipReachable
            ? `SIP OPTIONS OK from ${resolvedIp}:${targetPort} (${sipProbe?.latencyMs}ms: ${sipProbe?.statusLine})`
            : `Resolved ${host} -> ${resolvedIp}, but no SIP OPTIONS reply on UDP ${targetPort} (check firewall or PABX IP).`;

  return {
    success: Boolean(gatewayOnline && (!host || sipReachable)),
    gatewayOnline,
    sipReachable,
    gatewayInfo: gatewayHealth,
    host: host || null,
    resolvedIp,
    dnsError,
    sipProbe,
    message,
  };
}

export async function notifySipGatewayRegister() {
  for (const controlUrl of getControlUrlCandidates()) {
    try {
      const res = await fetch(`${controlUrl}/register-trunks`, {
        method: 'POST',
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) return;
    } catch {
      // Gateway may not be running in dev/test environments or next URL may respond
    }
  }
}

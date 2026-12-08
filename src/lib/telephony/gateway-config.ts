import type os from 'os';

export const RTP_PORT_PRESETS = [
  { value: '10000-20000', label: '10000-20000 (Standard Range)' },
  { value: '23060-23069', label: '23060-23069 (10-Port Range)' },
  { value: '45070-45089', label: '45070-45089 (20-Port Range)' },
] as const;

export const DEFAULT_RTP_RANGE = '10000-20000';

export function parseRtpRange(raw?: string | null): { start: number; end: number; label: string } {
  const match = String(raw || '').trim().match(/^(\d{4,5})\s*-\s*(\d{4,5})$/);
  if (!match) {
    return { start: 10000, end: 20000, label: DEFAULT_RTP_RANGE };
  }
  const start = parseInt(match[1], 10);
  const end = parseInt(match[2], 10);
  if (
    Number.isNaN(start) ||
    Number.isNaN(end) ||
    start < 1024 ||
    end > 65535 ||
    end - start < 1
  ) {
    return { start: 10000, end: 20000, label: DEFAULT_RTP_RANGE };
  }
  return { start, end, label: `${start}-${end}` };
}

export function normalizeRtpRange(raw?: string | null): string {
  return parseRtpRange(raw).label;
}

function isPrivateOrVirtualIpv4(ip: string): boolean {
  return (
    ip.startsWith('10.') ||
    ip.startsWith('127.') ||
    ip.startsWith('169.254.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  );
}

function isVirtualInterfaceName(name: string): boolean {
  return /^(lo|docker|cni|flannel|veth|br-|virbr|kube|wg|tailscale|tun|tap)/i.test(name);
}

export function pickPreferredGatewayIp(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]>,
  configuredIp?: string
): string {
  if (configuredIp && configuredIp.trim()) return configuredIp.trim();

  let privateCandidate: string | null = null;
  let fallbackCandidate: string | null = null;

  for (const name of Object.keys(interfaces)) {
    const virtual = isVirtualInterfaceName(name);
    for (const iface of interfaces[name] || []) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      if (!virtual && !isPrivateOrVirtualIpv4(iface.address)) {
        return iface.address;
      }
      if (!virtual && !privateCandidate) {
        privateCandidate = iface.address;
      }
      if (!fallbackCandidate) {
        fallbackCandidate = iface.address;
      }
    }
  }

  return privateCandidate || fallbackCandidate || '127.0.0.1';
}

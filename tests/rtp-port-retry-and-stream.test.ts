import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { requireOrganizationMemberMock } = vi.hoisted(() => ({
  requireOrganizationMemberMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: class AuthorizationError extends Error {
    constructor(message = 'Forbidden') {
      super(message);
      this.name = 'AuthorizationError';
    }
  },
  requireOrganizationMember: requireOrganizationMemberMock,
}));

const require = createRequire(import.meta.url);
const { bindAvailableRtpSocket } = require('../sip-gateway.js') as {
  bindAvailableRtpSocket: (
    trunk: Record<string, unknown>,
    createSocketFn: () => EventEmitter & { bind: (port: number, cb: () => void) => void; close: () => void },
    maxAttempts?: number
  ) => Promise<{ rtpSocket: unknown; rtpPort: number }>;
};

import { GET as streamGET } from '../src/app/api/org/three-way-calling/stream/route';

describe('SIP RTP Port Retry (EADDRINUSE fix) & Browser Audio Stream Proxy', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('retries next even RTP UDP ports when EADDRINUSE occurs instead of failing with 500', async () => {
    let attempts = 0;
    const closedPorts: number[] = [];

    const result = await bindAvailableRtpSocket(
      { rtpStartPort: 10000, rtpEndPort: 10040 },
      () => {
        attempts += 1;
        const currentAttempt = attempts;
        const sock = new EventEmitter() as EventEmitter & {
          bind: (port: number, cb: () => void) => void;
          close: () => void;
          boundPort?: number;
        };
        sock.close = () => {
          if (sock.boundPort) closedPorts.push(sock.boundPort);
        };
        sock.bind = (port: number, cb: () => void) => {
          sock.boundPort = port;
          queueMicrotask(() => {
            if (currentAttempt <= 3) {
              const err = Object.assign(new Error(`bind EADDRINUSE 0.0.0.0:${port}`), {
                code: 'EADDRINUSE',
              });
              sock.emit('error', err);
            } else {
              cb();
            }
          });
        };
        return sock;
      },
      10
    );

    expect(attempts).toBe(4);
    expect(closedPorts).toHaveLength(3);
    expect(result.rtpPort).toBeGreaterThanOrEqual(10000);
    expect(result.rtpPort % 2).toBe(0);
  });

  it('proxies SSE audio stream for authenticated organization members only', async () => {
    requireOrganizationMemberMock.mockResolvedValue({ organizationId: 'org-changu', userId: 'u-1' });

    const fakeStream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: connected\ndata: {"callId":"c-1"}\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(fakeStream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const badReq = new NextRequest('http://localhost/api/org/three-way-calling/stream');
    const badRes = await streamGET(badReq);
    expect(badRes.status).toBe(400);

    const okReq = new NextRequest('http://localhost/api/org/three-way-calling/stream?callId=c-1');
    const okRes = await streamGET(okReq);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Type')).toContain('text/event-stream');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('callId=c-1&organizationId=org-changu'),
      expect.any(Object)
    );
  });
});

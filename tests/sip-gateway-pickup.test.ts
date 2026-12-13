import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const gateway = require('../sip-gateway.js') as {
  activeCalls: Map<string, { closed?: boolean; greetingTimer?: ReturnType<typeof setTimeout> | null }>;
  inFlightInvites: Map<string, unknown>;
  rewriteResponseVia: (via: string, rinfo?: { address: string; port: number }) => string;
  buildSipResponse: (
    statusCode: number,
    statusText: string,
    reqText: string,
    extraHeaders?: string[],
    body?: string,
    options?: { toTag?: string; contactUser?: string; rinfo?: { address: string; port: number } }
  ) => string;
  stripTechPrefix: (target: string, techPrefix?: string | null) => string;
  matchesTrunkExt: (
    trunk: { inboundExtension?: string | null; techPrefix?: string | null },
    targets: string[]
  ) => boolean;
  matchesTrunkDid: (
    trunk: { didsJson?: unknown; techPrefix?: string | null },
    targets: string[]
  ) => boolean;
  resolveTrunkForCall: (
    extension: string,
    toUser: string,
    remoteIp: string,
    prismaClient?: unknown
  ) => Promise<{ trusted: boolean; organizationId: string | null; organizationName: string; trunk: Record<string, unknown> | null }>;
  handleSipMessage: (
    msg: Buffer | string,
    rinfo: { address: string; port: number },
    deps?: {
      sendFn?: (payload: string, port: number, address: string) => void;
      prismaClient?: unknown;
      resolveVoiceEngineFn?: (opts: unknown) => Promise<{ engine: string; config: unknown }>;
      createRtpSocketFn?: () => FakeUdpSocket;
    }
  ) => Promise<void>;
};

class FakeUdpSocket extends EventEmitter {
  closed = false;
  shouldFailBindWith: Error | null = null;
  bind(port: number, cb?: () => void) {
    queueMicrotask(() => {
      if (this.shouldFailBindWith) {
        this.emit('error', this.shouldFailBindWith);
        return;
      }
      if (cb) cb();
      else this.emit('listening');
    });
  }
  send() {
    // no-op in tests
  }
  close() {
    this.closed = true;
  }
}

function makeInvite({
  callId = 'call-175-test',
  requestUser = '175',
  toUser = '175',
  via = 'SIP/2.0/UDP 124.41.240.205:5060;branch=z9hG4bK-test1;rport',
  fromTag = 'pbx-tag-1',
} = {}) {
  const sdp = [
    'v=0',
    'o=pbx 100 100 IN IP4 124.41.240.205',
    's=PBX Call',
    'c=IN IP4 124.41.240.205',
    't=0 0',
    'm=audio 23060 RTP/AVP 0 101',
    'a=rtpmap:0 PCMU/8000',
    '',
  ].join('\r\n');
  return [
    `INVITE sip:${requestUser}@103.118.182.114:5060 SIP/2.0`,
    `Via: ${via}`,
    'Max-Forwards: 70',
    `From: <sip:9841000000@124.41.240.205>;tag=${fromTag}`,
    `To: <sip:${toUser}@103.118.182.114>`,
    `Call-ID: ${callId}`,
    'CSeq: 101 INVITE',
    'Contact: <sip:9841000000@124.41.240.205:5060>',
    'Content-Type: application/sdp',
    `Content-Length: ${Buffer.byteLength(sdp, 'utf8')}`,
    '',
    sdp,
  ].join('\r\n');
}

function makeCancel(callId: string, toUser = '175', fromTag = 'pbx-tag-1') {
  return [
    `CANCEL sip:${toUser}@103.118.182.114:5060 SIP/2.0`,
    'Via: SIP/2.0/UDP 124.41.240.205:5060;branch=z9hG4bK-test1;rport',
    'Max-Forwards: 70',
    `From: <sip:9841000000@124.41.240.205>;tag=${fromTag}`,
    `To: <sip:${toUser}@103.118.182.114>`,
    `Call-ID: ${callId}`,
    'CSeq: 101 CANCEL',
    'Content-Length: 0',
    '',
    '',
  ].join('\r\n');
}

function makeBye(callId: string, toHeader: string, fromTag = 'pbx-tag-1') {
  return [
    'BYE sip:175@103.118.182.114:5060 SIP/2.0',
    'Via: SIP/2.0/UDP 124.41.240.205:5060;branch=z9hG4bK-bye1;rport',
    'Max-Forwards: 70',
    `From: <sip:9841000000@124.41.240.205>;tag=${fromTag}`,
    `To: ${toHeader}`,
    `Call-ID: ${callId}`,
    'CSeq: 102 BYE',
    'Content-Length: 0',
    '',
    '',
  ].join('\r\n');
}

function extractHeader(sipText: string, name: string): string {
  const m = sipText.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
  return m ? m[1].trim() : '';
}

function extractToTag(sipText: string): string | null {
  const to = extractHeader(sipText, 'To');
  const m = to.match(/;\s*tag=([^;\s>]+)/i);
  return m ? m[1] : null;
}

function createMockPrisma({
  trunks = [
    {
      id: 'trunk-changunarayan',
      organizationId: 'org-changunayaran',
      providerLabel: 'changunaryan',
      status: 'ACTIVE',
      connectionMode: 'SIP_REGISTER_MODE',
      host: '124.41.240.205',
      port: 5060,
      username: '175',
      inboundExtension: '175',
      techPrefix: '45454',
      audioCodec: 'PCMU',
      maxConcurrentCalls: 10,
      didsJson: JSON.stringify(['01-6614809']),
      botProvider: 'RAPIDX',
      organization: { id: 'org-changunayaran', name: 'CHANGUNARAYAN MUNICIPALITY', businessHours: null, afterHoursTarget: 'Voicemail' },
    },
  ],
  findManyImpl,
}: {
  trunks?: Array<Record<string, unknown>>;
  findManyImpl?: () => Promise<Array<Record<string, unknown>>>;
} = {}) {
  return {
    organizationSipTrunk: {
      findMany: findManyImpl ?? vi.fn().mockResolvedValue(trunks),
    },
    knowledgeBase: { findMany: vi.fn().mockResolvedValue([]) },
    aIAgent: { findFirst: vi.fn().mockResolvedValue(null) },
    officeExtension: { findMany: vi.fn().mockResolvedValue([]) },
    featureConfiguration: { findUnique: vi.fn().mockResolvedValue(null) },
    organization: { findFirst: vi.fn().mockResolvedValue(null) },
    call: {
      create: vi.fn().mockResolvedValue({ id: 'db-call-1' }),
      update: vi.fn().mockResolvedValue({ id: 'db-call-1' }),
    },
    crmContact: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 'crm-contact-1', name: 'Caller' }),
    },
    user: { findFirst: vi.fn().mockResolvedValue(null) },
    crmNote: { create: vi.fn().mockResolvedValue({ id: 'note-1' }) },
    crmTicket: { create: vi.fn().mockResolvedValue({ id: 'ticket-1' }) },
  };
}

describe('SIP gateway inbound pickup fixes', () => {
  beforeEach(() => {
    for (const call of gateway.activeCalls.values()) {
      call.closed = true;
      if (call.greetingTimer) clearTimeout(call.greetingTimer);
    }
    gateway.activeCalls.clear();
    gateway.inFlightInvites.clear();
  });

  afterEach(() => {
    for (const call of gateway.activeCalls.values()) {
      call.closed = true;
      if (call.greetingTimer) clearTimeout(call.greetingTimer);
    }
    gateway.activeCalls.clear();
    gateway.inFlightInvites.clear();
  });

  it('1. reuses one consistent To tag, trunk Contact user, and RFC 3581 Via rport/received', () => {
    const invite = makeInvite({
      via: 'SIP/2.0/UDP 192.168.1.50:5060;branch=z9hG4bK-nat;rport',
    });
    const toTag = 'nexus-fixed123';
    const rinfo = { address: '124.41.240.205', port: 15060 };

    const trying100 = gateway.buildSipResponse(100, 'Trying', invite, [], '', {
      contactUser: '175',
      rinfo,
    });
    const ring180 = gateway.buildSipResponse(180, 'Ringing', invite, [], '', {
      toTag,
      contactUser: '175',
      rinfo,
    });
    const ok200 = gateway.buildSipResponse(200, 'OK', invite, ['Content-Type: application/sdp'], 'v=0\r\n', {
      toTag,
      contactUser: '175',
      rinfo,
    });

    expect(extractToTag(trying100)).toBeNull();
    expect(extractToTag(ring180)).toBe(toTag);
    expect(extractToTag(ok200)).toBe(toTag);
    expect(extractHeader(ring180, 'Contact')).toMatch(/^<sip:175@/);
    expect(extractHeader(ok200, 'Contact')).toMatch(/^<sip:175@/);
    expect(extractHeader(ok200, 'Via')).toContain(';rport=15060');
    expect(extractHeader(ok200, 'Via')).toContain(';received=124.41.240.205');
  });

  it('2. strips techPrefix (45454) in stripTechPrefix / matchesTrunkExt / resolveTrunkForCall', async () => {
    expect(gateway.stripTechPrefix('45454175', '45454')).toBe('175');
    expect(gateway.stripTechPrefix('45454', '45454')).toBe('45454');
    expect(gateway.stripTechPrefix('175', '45454')).toBe('175');

    const trunk = {
      inboundExtension: '175',
      techPrefix: '45454',
      didsJson: JSON.stringify(['01-6614809']),
    };
    expect(gateway.matchesTrunkExt(trunk, ['45454175'])).toBe(true);
    expect(gateway.matchesTrunkExt(trunk, ['45454176'])).toBe(false);
    expect(gateway.matchesTrunkDid(trunk, ['45454016614809'])).toBe(true);

    // Even when INVITE comes from a different signaling IP than trunk.host, prefixed 45454175 matches
    const mockPrisma = createMockPrisma();
    const resolved = await gateway.resolveTrunkForCall('45454175', '45454175', '10.20.30.40', mockPrisma);
    expect(resolved.trusted).toBe(true);
    expect(resolved.organizationName).toBe('CHANGUNARAYAN MUNICIPALITY');
    expect(resolved.trunk?.username).toBe('175');
  });

  it('3. sends 100/180/200 with identical To tag and Contact sip:175@..., then cleans up on BYE', async () => {
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const socket = new FakeUdpSocket();
    const rinfo = { address: '124.41.240.205', port: 5060 };
    const invite = makeInvite({ callId: 'call-happy-1', requestUser: '45454175', toUser: '175' });

    await gateway.handleSipMessage(Buffer.from(invite), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => ({ engine: 'cascade', config: null }),
      createRtpSocketFn: () => socket,
    });

    expect(sent.map((s) => s.payload.split('\r\n')[0])).toEqual([
      'SIP/2.0 100 Trying',
      'SIP/2.0 180 Ringing',
      'SIP/2.0 200 OK',
    ]);
    const ringTag = extractToTag(sent[1].payload);
    const okTag = extractToTag(sent[2].payload);
    expect(ringTag).toBeTruthy();
    expect(okTag).toBe(ringTag);
    expect(extractHeader(sent[2].payload, 'Contact')).toMatch(/^<sip:175@/);
    expect(extractHeader(sent[2].payload, 'Via')).toContain(';rport=5060');
    expect(extractHeader(sent[2].payload, 'Via')).toContain(';received=124.41.240.205');
    expect(gateway.inFlightInvites.size).toBe(0);
    expect(gateway.activeCalls.has('call-happy-1')).toBe(true);

    // Send BYE using the To header returned in 200 OK
    const okTo = extractHeader(sent[2].payload, 'To');
    await gateway.handleSipMessage(Buffer.from(makeBye('call-happy-1', okTo)), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
    });
    expect(gateway.activeCalls.has('call-happy-1')).toBe(false);
    expect(socket.closed).toBe(true);
  });

  it('4. deduplicates concurrent INVITE retransmissions via inFlightInvites and resends cached 180', async () => {
    let releaseEngine!: () => void;
    const engineGate = new Promise<void>((resolve) => {
      releaseEngine = resolve;
    });
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const createdSockets: FakeUdpSocket[] = [];
    const rinfo = { address: '124.41.240.205', port: 5060 };
    const invite = makeInvite({ callId: 'call-retrans-1' });

    const firstPromise = gateway.handleSipMessage(Buffer.from(invite), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => {
        await engineGate;
        return { engine: 'cascade', config: null };
      },
      createRtpSocketFn: () => {
        const s = new FakeUdpSocket();
        createdSockets.push(s);
        return s;
      },
    });

    // Wait until first INVITE has sent 180 Ringing and is suspended on resolveVoiceEngineFn
    await vi.waitFor(() => {
      expect(sent.some((s) => s.payload.startsWith('SIP/2.0 180 Ringing'))).toBe(true);
    });
    expect(gateway.inFlightInvites.has('call-retrans-1')).toBe(true);

    // Retransmitted INVITE arrives while first INVITE is still awaiting
    await gateway.handleSipMessage(Buffer.from(invite), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => ({ engine: 'cascade', config: null }),
      createRtpSocketFn: () => {
        const s = new FakeUdpSocket();
        createdSockets.push(s);
        return s;
      },
    });

    releaseEngine();
    await firstPromise;

    const statusLines = sent.map((s) => s.payload.split('\r\n')[0]);
    expect(statusLines).toEqual([
      'SIP/2.0 100 Trying',
      'SIP/2.0 180 Ringing',
      'SIP/2.0 180 Ringing',
      'SIP/2.0 200 OK',
    ]);
    expect(createdSockets).toHaveLength(1);
    const tags = sent.slice(1).map((s) => extractToTag(s.payload));
    expect(new Set(tags).size).toBe(1);
    expect(gateway.inFlightInvites.size).toBe(0);
  });

  it('5. handles CANCEL during in-flight INVITE with 200 OK + 487 Request Terminated using same To tag', async () => {
    let releaseEngine!: () => void;
    const engineGate = new Promise<void>((resolve) => {
      releaseEngine = resolve;
    });
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const socket = new FakeUdpSocket();
    const rinfo = { address: '124.41.240.205', port: 5060 };
    const invite = makeInvite({ callId: 'call-cancel-1' });

    const invitePromise = gateway.handleSipMessage(Buffer.from(invite), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => {
        await engineGate;
        return { engine: 'cascade', config: null };
      },
      createRtpSocketFn: () => socket,
    });

    await vi.waitFor(() => {
      expect(sent.some((s) => s.payload.startsWith('SIP/2.0 180 Ringing'))).toBe(true);
    });

    await gateway.handleSipMessage(Buffer.from(makeCancel('call-cancel-1')), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
    });

    releaseEngine();
    await invitePromise;

    const statusLines = sent.map((s) => s.payload.split('\r\n')[0]);
    expect(statusLines).toEqual([
      'SIP/2.0 100 Trying',
      'SIP/2.0 180 Ringing',
      'SIP/2.0 200 OK',
      'SIP/2.0 487 Request Terminated',
    ]);
    const ringTag = extractToTag(sent[1].payload);
    expect(extractToTag(sent[2].payload)).toBe(ringTag);
    expect(extractToTag(sent[3].payload)).toBe(ringTag);
    expect(gateway.activeCalls.has('call-cancel-1')).toBe(false);
    expect(gateway.inFlightInvites.size).toBe(0);
    expect(socket.closed).toBe(true);
  });

  it('6. catches rtpSocket bind errors and handler rejections, sending 500 with same To tag instead of crashing', async () => {
    const sentBindErr: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const failingSocket = new FakeUdpSocket();
    failingSocket.shouldFailBindWith = Object.assign(new Error('bind EADDRINUSE'), { code: 'EADDRINUSE' });
    const rinfo = { address: '124.41.240.205', port: 5060 };

    await gateway.handleSipMessage(Buffer.from(makeInvite({ callId: 'call-bind-err' })), rinfo, {
      sendFn: (payload, port, address) => sentBindErr.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => ({ engine: 'cascade', config: null }),
      createRtpSocketFn: () => failingSocket,
    });

    expect(sentBindErr.map((s) => s.payload.split('\r\n')[0])).toEqual([
      'SIP/2.0 100 Trying',
      'SIP/2.0 180 Ringing',
      'SIP/2.0 500 Server Internal Error',
    ]);
    expect(extractToTag(sentBindErr[2].payload)).toBe(extractToTag(sentBindErr[1].payload));
    expect(failingSocket.closed).toBe(true);
    expect(gateway.activeCalls.has('call-bind-err')).toBe(false);
    expect(gateway.inFlightInvites.size).toBe(0);

    // Also verify unhandled DB throw before 180 Ringing returns 500 cleanly and cleans up inFlightInvites
    const sentDbErr: Array<{ payload: string; port: number; address: string }> = [];
    const brokenPrisma = createMockPrisma({
      findManyImpl: vi.fn().mockRejectedValue(new Error('DB connection lost')),
    });
    await gateway.handleSipMessage(Buffer.from(makeInvite({ callId: 'call-db-err' })), rinfo, {
      sendFn: (payload, port, address) => sentDbErr.push({ payload, port, address }),
      prismaClient: brokenPrisma,
    });
    expect(sentDbErr.map((s) => s.payload.split('\r\n')[0])).toEqual([
      'SIP/2.0 500 Server Internal Error',
    ]);
    expect(gateway.inFlightInvites.size).toBe(0);
  });

  it('7. overrides private LAN SDP c=IP with public SIP source IP and updates target via symmetric RTP', async () => {
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const socket = new FakeUdpSocket();
    const rinfo = { address: '124.41.240.205', port: 5060 };
    const inviteWithPrivateSdp = makeInvite({ callId: 'call-nat-sdp-1' }).replace(
      'c=IN IP4 124.41.240.205',
      'c=IN IP4 192.168.1.50'
    );

    await gateway.handleSipMessage(Buffer.from(inviteWithPrivateSdp), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => ({ engine: 'cascade', config: null }),
      createRtpSocketFn: () => socket,
    });

    const callState = gateway.activeCalls.get('call-nat-sdp-1') as unknown as {
      remoteRtpIp: string;
      remoteRtpPort: number;
    };
    expect(callState.remoteRtpIp).toBe('124.41.240.205');
    expect(callState.remoteRtpPort).toBe(23060);

    // Simulate NAT rewriting remote RTP source port to 45012
    socket.emit('message', Buffer.alloc(172, 0xff), { address: '124.41.240.205', port: 45012 });
    expect(callState.remoteRtpIp).toBe('124.41.240.205');
    expect(callState.remoteRtpPort).toBe(45012);
  });

  it('8. answers multi-stream INVITE (audio + video) with m=video 0 per RFC 3264', async () => {
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const mockPrisma = createMockPrisma();
    const socket = new FakeUdpSocket();
    const rinfo = { address: '124.41.240.205', port: 5060 };
    const inviteWithVideo = `${makeInvite({ callId: 'call-video-offer-1' })}m=video 10180 RTP/AVP 99 31 34 98\r\na=rtpmap:99 H264/90000\r\n`;

    await gateway.handleSipMessage(Buffer.from(inviteWithVideo), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
      prismaClient: mockPrisma,
      resolveVoiceEngineFn: async () => ({ engine: 'cascade', config: null }),
      createRtpSocketFn: () => socket,
    });

    const okPacket = sent.find((s) => s.payload.startsWith('SIP/2.0 200 OK'));
    expect(okPacket).toBeDefined();
    expect(okPacket?.payload).toContain('m=audio ');
    expect(okPacket?.payload).toContain('m=video 0 RTP/AVP 99');
  });

  it('9. detects weekly closedDays and [OFFICE_CALENDAR] holidays in isWithinBusinessHours', () => {
    const nepalNow = new Date(Date.now() + 345 * 60_000);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayName = dayNames[nepalNow.getUTCDay()];
    const todayYmd = `${nepalNow.getUTCFullYear()}-${String(nepalNow.getUTCMonth() + 1).padStart(2, '0')}-${String(nepalNow.getUTCDate()).padStart(2, '0')}`;

    const closedRes = gateway.isWithinBusinessHours({
      start: '00:00',
      end: '23:59',
      closedDays: [todayName],
    });
    expect(closedRes.isOpen).toBe(false);
    expect(closedRes.reason).toBe('WEEKLY_CLOSED');

    const holidayRes = gateway.isWithinBusinessHours(
      { start: '00:00', end: '23:59', closedDays: [] },
      `- AD: ${todayYmd} | Type: Holiday | Title: Udhauli Parba`
    );
    expect(holidayRes.isOpen).toBe(false);
    expect(holidayRes.reason).toBe('HOLIDAY');
    expect(holidayRes.holidayName).toBe('Udhauli Parba');
  });

  it('10. builds REGISTER with per-process Call-ID and monotonic CSeq support', () => {
    const trunk = { id: 'trunk-175', host: '124.41.240.205', port: 5060, username: '175' };
    const r1 = gateway.buildRegisterRequest(trunk, 1);
    const r2 = gateway.buildRegisterRequest(trunk, 2, null, r1.callId);
    expect(r1.callId).toMatch(/^reg-trunk-175-[0-9a-f]{8}@/);
    expect(r1.msg).toContain('CSeq: 1 REGISTER');
    expect(r2.callId).toBe(r1.callId);
    expect(r2.msg).toContain('CSeq: 2 REGISTER');
  });

  it('11. stops SIP REGISTER 401 retry loop after 1 auth attempt (prevents packet flood)', async () => {
    const sent: Array<{ payload: string; port: number; address: string }> = [];
    const callId = 'reg-flood-test-1@163.47.151.149';
    gateway.pendingRegistrations.set(callId, {
      trunk: { id: 'trunk-175', host: '124.41.240.205', port: 5060, username: '175', encryptedPassword: 'secret' },
      cseq: 1,
      authAttempts: 0,
    });
    const unauthMsg = [
      'SIP/2.0 401 Unauthorized',
      'Via: SIP/2.0/UDP 163.47.151.149:45060;branch=z9hG4bK-1',
      'From: <sip:175@124.41.240.205>;tag=111',
      'To: <sip:175@124.41.240.205>;tag=222',
      `Call-ID: ${callId}`,
      'CSeq: 1 REGISTER',
      'WWW-Authenticate: Digest realm="asterisk", nonce="abc123"',
      'Content-Length: 0',
      '',
      '',
    ].join('\r\n');
    const rinfo = { address: '124.41.240.205', port: 5060 };

    await gateway.handleSipMessage(Buffer.from(unauthMsg), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
    });
    expect(sent.length).toBe(1);

    // Second 401 on the same Call-ID must NOT resend REGISTER
    await gateway.handleSipMessage(Buffer.from(unauthMsg), rinfo, {
      sendFn: (payload, port, address) => sent.push({ payload, port, address }),
    });
    expect(sent.length).toBe(1);
    expect(gateway.pendingRegistrations.has(callId)).toBe(false);
  });

  it('12. parses multi-value qop, echoes opaque, and trims credentials in Digest Auth', () => {
    const ch = gateway.parseDigestChallenge(
      'Digest realm="asterisk", nonce="n123", opaque="op99", qop="auth,auth-int"'
    );
    expect(ch.qop).toBe('auth');
    expect(ch.opaque).toBe('op99');
    const hdr = gateway.buildDigestAuthHeader(
      'Authorization',
      ' 175 ',
      ' Hell00NPL ',
      'REGISTER',
      'sip:124.41.240.205:5060',
      ch
    );
    expect(hdr).toContain('username="175"');
    expect(hdr).toContain('qop=auth');
    expect(hdr).toContain('opaque="op99"');
  });
});

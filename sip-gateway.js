const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
for (const envFile of ['.env.production.local', '.env.local', '.env.production', '.env']) {
  const fullPath = path.join(__dirname, envFile);
  if (!fs.existsSync(fullPath)) continue;
  const parsed = dotenv.parse(fs.readFileSync(fullPath));
  for (const [key, val] of Object.entries(parsed)) {
    if (process.env[key]) continue;
    if (key === 'DATABASE_URL' && !/^postgres(ql)?:\/\//i.test(String(val || '').trim())) continue;
    process.env[key] = val;
  }
}
const dgram = require('dgram');
const dns = require('dns').promises;
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const { mulaw, alaw } = require('alawmulaw');
const { ENGINES, resolveVoiceEngine, createRapidXSession } = require('./voice-engines');
const { estimateCallApiCost } = require('./voice-engines/cost-estimator');

const prisma = new PrismaClient();

// ---------------------------------------------------------
// 1. Gateway Configuration
// ---------------------------------------------------------
const SIP_PORT = parseInt(process.env.SIP_PORT || '5060', 10);
const SIP_CONTROL_PORT = parseInt(process.env.SIP_CONTROL_PORT || '5061', 10);
const RTP_START_PORT = parseInt(process.env.RTP_START_PORT || '10000', 10);
const RTP_END_PORT = parseInt(process.env.RTP_END_PORT || '20000', 10);
const APP_BASE_URL = process.env.APP_BASE_URL || 'http://127.0.0.1:3000';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '12345678901234567890123456789012';

function isPrivateOrVirtualIpv4(ip) {
  return (
    ip.startsWith('10.') ||
    ip.startsWith('127.') ||
    ip.startsWith('169.254.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  );
}

function getLocalIpAddress() {
  if (process.env.SIP_PUBLIC_IP) return process.env.SIP_PUBLIC_IP.trim();
  const interfaces = os.networkInterfaces();
  let privateCandidate = null;
  let fallbackCandidate = null;
  for (const name of Object.keys(interfaces)) {
    const virtual = /^(lo|docker|cni|flannel|veth|br-|virbr|kube|wg|tailscale|tun|tap)/i.test(name);
    for (const iface of interfaces[name] || []) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      if (!virtual && !isPrivateOrVirtualIpv4(iface.address)) {
        return iface.address;
      }
      if (!virtual && !privateCandidate) privateCandidate = iface.address;
      if (!fallbackCandidate) fallbackCandidate = iface.address;
    }
  }
  return privateCandidate || fallbackCandidate || '127.0.0.1';
}

function parseTrunkRtpRange(trunk) {
  const match = String(trunk?.rtpPortRange || '').trim().match(/^(\d{4,5})\s*-\s*(\d{4,5})$/);
  if (match) {
    const start = parseInt(match[1], 10);
    const end = parseInt(match[2], 10);
    if (!Number.isNaN(start) && !Number.isNaN(end) && start >= 1024 && end <= 65535 && end - start >= 1) {
      return { start, end };
    }
  }
  const fallbackEnd = RTP_END_PORT > RTP_START_PORT ? RTP_END_PORT : RTP_START_PORT + 10000;
  return { start: RTP_START_PORT, end: fallbackEnd };
}

function allocateRtpPort(trunk) {
  const { start, end } = parseTrunkRtpRange(trunk);
  const evenStart = start % 2 === 0 ? start : start + 1;
  const totalSlots = Math.max(1, Math.floor((end - evenStart) / 2) + 1);
  const inUse = new Set();
  for (const c of activeCalls.values()) {
    if (c.rtpPort) inUse.add(c.rtpPort);
    if (c.supervisorRtpPort) inUse.add(c.supervisorRtpPort);
  }
  for (const p of pendingOutboundCalls.values()) {
    if (p.rtpPort) inUse.add(p.rtpPort);
  }
  for (const s of pendingSupervisorLegs.values()) {
    if (s.rtpPort) inUse.add(s.rtpPort);
  }
  for (let i = 0; i < totalSlots; i++) {
    const slotIndex = (Math.floor(nextRtpOffset / 2) + i) % totalSlots;
    const candidate = evenStart + slotIndex * 2;
    if (candidate <= end && !inUse.has(candidate)) {
      nextRtpOffset = (slotIndex + 1) * 2;
      return candidate;
    }
  }
  const fallback = evenStart + (nextRtpOffset % Math.max(2, totalSlots * 2));
  nextRtpOffset += 2;
  return fallback;
}

async function bindAvailableRtpSocket(
  trunk,
  createSocketFn = () => dgram.createSocket('udp4'),
  maxAttempts = 20
) {
  let lastErr = null;
  for (let i = 0; i < maxAttempts; i++) {
    const candidatePort = allocateRtpPort(trunk);
    const sock = createSocketFn();
    try {
      await bindUdpSocket(sock, candidatePort);
      return { rtpSocket: sock, rtpPort: candidatePort };
    } catch (err) {
      lastErr = err;
      try {
        sock.close();
      } catch {
        // ignore
      }
      if (err?.code !== 'EADDRINUSE' && !String(err?.message || '').includes('EADDRINUSE')) {
        throw err;
      }
    }
  }
  throw lastErr || new Error('No free RTP UDP port available');
}

function recordCallPcmChunk(callState, pcmBuffer) {
  if (
    !callState ||
    callState.routing?.autoRecord === false ||
    !Array.isArray(callState.recordedChunks) ||
    callState.recordedChunks.length >= 45000 ||
    !pcmBuffer?.length
  ) {
    return;
  }
  callState.recordedChunks.push(pcmBuffer);
}

function emitBrowserAudioFrame(callState, pcmBuffer, source) {
  if (!callState || callState.closed || !callState.browserAudioListeners?.size || !pcmBuffer?.length) {
    return;
  }
  const payload = `data: ${JSON.stringify({
    source,
    sampleRate: 8000,
    pcmBase64: pcmBuffer.toString('base64'),
  })}\n\n`;
  for (const res of callState.browserAudioListeners) {
    try {
      if (!res.writableEnded) {
        res.write(payload);
      } else {
        callState.browserAudioListeners.delete(res);
      }
    } catch {
      callState.browserAudioListeners.delete(res);
    }
  }
}

function closeBrowserAudioListeners(callState) {
  if (!callState?.browserAudioListeners?.size) return;
  for (const res of callState.browserAudioListeners) {
    try {
      if (!res.writableEnded) {
        res.write('event: ended\ndata: {"reason":"call_ended"}\n\n');
        res.end();
      }
    } catch {
      // ignore
    }
  }
  callState.browserAudioListeners.clear();
}

let LOCAL_IP = getLocalIpAddress();

async function resolvePublicIpFallback() {
  if (process.env.SIP_PUBLIC_IP) return;
  if (!isPrivateOrVirtualIpv4(LOCAL_IP)) return;
  for (const url of ['https://api.ipify.org', 'https://ifconfig.me/ip']) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) continue;
      const candidate = (await res.text()).trim();
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(candidate) && !isPrivateOrVirtualIpv4(candidate)) {
        LOCAL_IP = candidate;
        console.log(`[SIP] Resolved public NAT IP via lookup: ${LOCAL_IP}`);
        return;
      }
    } catch {
      // keep existing interface IP
    }
  }
}
const sipServer = dgram.createSocket('udp4');
const activeCalls = new Map();
const inFlightInvites = new Map(); // callId -> { callId, toTag, cancelled, inviteMessage, rinfo, ring180, contactUser, finalResponseSent }
const pendingRegistrations = new Map(); // callId -> trunk info for Digest auth retry
const pendingOutboundCalls = new Map(); // callId -> outbound invite state

const PENDING_MAP_TTL_MS = 120_000;
const pendingCleanupTimer = setInterval(() => {
  const cutoff = Date.now() - PENDING_MAP_TTL_MS;
  for (const [k, v] of pendingRegistrations) {
    if ((v?.createdAt || 0) < cutoff) pendingRegistrations.delete(k);
  }
  for (const [k, v] of pendingOutboundCalls) {
    if ((v?.createdAt || 0) < cutoff) pendingOutboundCalls.delete(k);
  }
}, 60_000);
if (typeof pendingCleanupTimer.unref === 'function') pendingCleanupTimer.unref();
const pendingSupervisorLegs = new Map(); // supCallId -> { parentCallId, trunk, cseq, fromTag, rtpSocket, rtpPort, mode }
const gatewayLogBuffer = [];
let nextRtpOffset = 0;

function pushGatewayLog(level, stage, message, extra = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level: String(level || 'info').toLowerCase(),
    stage: String(stage || 'GATEWAY'),
    message: String(message || ''),
    ...extra,
  };
  gatewayLogBuffer.unshift(entry);
  if (gatewayLogBuffer.length > 120) {
    gatewayLogBuffer.length = 120;
  }
  return entry;
}

function appendCallEvent(callState, stage, level, message, extra = {}) {
  const entry = pushGatewayLog(level, stage, message, {
    callId: callState?.callId,
    organizationId: callState?.organizationId || null,
    ...extra,
  });
  if (callState) {
    if (!Array.isArray(callState.events)) callState.events = [];
    if (callState.events.length < 80) {
      callState.events.push({
        ts: entry.ts,
        stage: entry.stage,
        level: entry.level,
        message: entry.message,
      });
    }
    if (level === 'error' && !callState.failureReason) {
      callState.failureReason = `${stage}: ${message}`;
    }
  }
  return entry;
}

function buildCallMetadata(callState) {
  if (!callState) return {};
  return {
    trunkLabel: callState.trunkLabel || null,
    pabxIp: callState.pabxIp || null,
    pabxPort: callState.pabxPort || null,
    localRtpPort: callState.rtpPort || null,
    remoteRtpIp: callState.remoteRtpIp || null,
    remoteRtpPort: callState.remoteRtpPort || null,
    codec: callState.codecPayloadType === 8 ? 'PCMA' : 'PCMU',
    voiceEngine: callState.voiceEngine || 'cascade',
    rtpPacketsIn: Number(callState.rtpPacketsIn) || 0,
    rtpPacketsOut: Number(callState.rtpPacketsOut) || 0,
    apiUsage: callState.apiUsage || null,
    estimatedApiCost: callState.estimatedApiCost || null,
    events: Array.isArray(callState.events) ? callState.events : [],
  };
}

function persistCallSnapshot(callState, prismaClient = prisma, extraData = {}) {
  if (!callState?.dbCallId || !prismaClient?.call?.update) return;
  const payload = {
    providerMetadata: buildCallMetadata(callState),
    ...(callState.failureReason ? { failureReason: callState.failureReason } : {}),
    ...extraData,
  };
  try {
    const res = prismaClient.call.update({
      where: { id: callState.dbCallId },
      data: payload,
    });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // ignore transient log flush failure
  }
}

function recordGatewayWebhookEvent(prismaClient, { organizationId = null, status = 'INFO', payload = {} }) {
  if (!prismaClient?.webhookEvent?.create) return;
  try {
    const res = prismaClient.webhookEvent.create({
      data: {
        organizationId: organizationId || null,
        eventType: 'SIP_GATEWAY_EVENT',
        status,
        payload,
      },
    });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // ignore
  }
}

function stripVoiceAudioTags(text) {
  return String(text || '')
    .replace(/\[(?:empathetically|confidently|warmly|excitedly|patiently|enthusiastically|seriously|chuckles|laughing|sighs)\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();
}

function sanitizeGreetingForSpeech(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parses "HH:MM", "H:MM AM/PM" into minutes since midnight. Returns { mins, hadMeridiem } or null.
function parseClockToMins(raw) {
  const m = String(raw || '').trim().toUpperCase().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min) || h > 23 || min > 59) return null;
  if (m[3] === 'PM' && h < 12) h += 12;
  if (m[3] === 'AM' && h === 12) h = 0;
  return { mins: h * 60 + min, hadMeridiem: Boolean(m[3]) };
}

function minsToHm(mins) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Normalizes a start/end pair to 24h "HH:MM". A bare end time earlier than start
// (e.g. "09:00" - "04:00") is read as afternoon (16:00), the common office-hours typo.
function normalizeHoursPair(startRaw, endRaw) {
  const s = parseClockToMins(startRaw);
  const e = parseClockToMins(endRaw);
  if (!s || !e) return null;
  let endMins = e.mins;
  if (endMins <= s.mins && !e.hadMeridiem && endMins < 12 * 60 && endMins + 12 * 60 > s.mins) {
    endMins += 12 * 60;
  }
  return { startMins: s.mins, endMins, start: minsToHm(s.mins), end: minsToHm(endMins) };
}

function spokenTimeNe(hm) {
  const parsed = parseClockToMins(hm);
  if (!parsed) return String(hm || '');
  const h24 = Math.floor(parsed.mins / 60);
  const min = parsed.mins % 60;
  const toNe = (n) => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[Number(d)]);
  let period = 'राति';
  if (h24 >= 5 && h24 < 12) period = 'बिहान';
  else if (h24 >= 12 && h24 < 16) period = 'दिउँसो';
  else if (h24 >= 16 && h24 < 20) period = 'बेलुका';
  const h12 = h24 % 12 || 12;
  const clock = min === 0 ? toNe(h12) : `${toNe(h12)}:${toNe(String(min).padStart(2, '0'))}`;
  return `${period} ${clock} बजे`;
}

function parseOfficeScheduleFromKb(content) {
  const text = String(content || '');
  const idx = text.indexOf('JSON:');
  if (idx === -1) return null;
  try {
    const parsed = JSON.parse(text.slice(idx + 5).trim());
    return Array.isArray(parsed) && parsed.length === 7 ? parsed : null;
  } catch {
    return null;
  }
}

function isWithinBusinessHours(businessHours, calendarKbContent = '', officeSchedule = null) {
  const offsetMin =
    typeof businessHours?.timezoneOffsetMinutes === 'number'
      ? businessHours.timezoneOffsetMinutes
      : 345; // Default Nepal Standard Time (+05:45)
  const nowUtcMs = Date.now() + offsetMin * 60_000;
  const localNow = new Date(nowUtcMs);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayIdx = localNow.getUTCDay();
  const todayName = dayNames[todayIdx];

  // Today's hours: per-day schedule (source of truth) first, then the org-level pair.
  const todaySchedule = Array.isArray(officeSchedule)
    ? officeSchedule.find((d) => String(d?.day || '').slice(0, 3).toLowerCase() === todayName.toLowerCase())
    : null;
  const rawStart = todaySchedule?.openTime || businessHours?.start || '09:00';
  const rawEnd = todaySchedule?.closeTime || businessHours?.end || '17:00';
  const norm = normalizeHoursPair(rawStart, rawEnd);
  const startStr = norm ? norm.start : String(rawStart);
  const endStr = norm ? norm.end : String(rawEnd);

  // 1. Check public holidays in [OFFICE_CALENDAR] KB entries
  if (calendarKbContent) {
    const yyyy = localNow.getUTCFullYear();
    const mm = String(localNow.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(localNow.getUTCDate()).padStart(2, '0');
    const todayYmd = `${yyyy}-${mm}-${dd}`;
    const calLines = String(calendarKbContent).split(/\r?\n/);
    for (const line of calLines) {
      if (line.includes(todayYmd) && /(holiday|office closed|सार्वजनिक बिदा|बन्द)/i.test(line)) {
        const titleMatch = line.match(/Title:\s*([^|]+)/i) || line.match(/-\s*([^|:(]+)/);
        return {
          isOpen: false,
          reason: 'HOLIDAY',
          holidayName: titleMatch ? titleMatch[1].trim() : 'सार्वजनिक बिदा',
          start: startStr,
          end: endStr,
        };
      }
    }
  }

  // 2. Weekly closed days: per-day schedule, or closedDays in either "Sat" or "Saturday" form
  const closedByList =
    Array.isArray(businessHours?.closedDays) &&
    businessHours.closedDays.some(
      (d) => String(d || '').slice(0, 3).toLowerCase() === todayName.toLowerCase()
    );
  if (closedByList || (todaySchedule && todaySchedule.open === false)) {
    return {
      isOpen: false,
      reason: 'WEEKLY_CLOSED',
      dayName: todayName,
      start: startStr,
      end: endStr,
    };
  }

  if (!todaySchedule && (!businessHours || !businessHours.start || !businessHours.end)) {
    return { isOpen: true, reason: 'OPEN', start: startStr, end: endStr };
  }

  const currentMins = localNow.getUTCHours() * 60 + localNow.getUTCMinutes();
  if (!norm) {
    return { isOpen: true, reason: 'OPEN', start: startStr, end: endStr };
  }
  const { startMins, endMins } = norm;
  const isOpen =
    startMins <= endMins
      ? currentMins >= startMins && currentMins <= endMins
      : currentMins >= startMins || currentMins <= endMins;
  return {
    isOpen,
    reason: isOpen ? 'OPEN' : 'AFTER_HOURS',
    start: startStr,
    end: endStr,
  };
}

function resolveTargetExtensionNumber(targetText, extensions = []) {
  const raw = String(targetText || '').trim();
  if (!raw || /^voicemail$/i.test(raw)) return null;
  const extMatch = raw.match(/(?:ext\.?\s*)?(\d{2,6})/i);
  if (extMatch) {
    const extObj = extensions.find((e) => e.extensionNumber === extMatch[1]);
    if (extObj && extObj.forwardToNumber && extObj.status === 'OFFLINE') {
      return extObj.forwardToNumber;
    }
    return extMatch[1];
  }
  const byLabel = extensions.find(
    (e) =>
      raw.toLowerCase().includes(String(e.label || '').toLowerCase()) ||
      (e.assignedName && raw.toLowerCase().includes(e.assignedName.toLowerCase()))
  );
  if (byLabel) {
    return byLabel.extensionNumber;
  }
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 6 ? digits : null;
}

function safeDecrypt(encryptedPayload) {
  if (!encryptedPayload) return '';
  const parts = String(encryptedPayload).split(':');
  if (parts.length !== 3) return encryptedPayload; // legacy unencrypted fallback
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encryptedText = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(ENCRYPTION_KEY), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedText, undefined, 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return '';
  }
}

// ---------------------------------------------------------
// 2. SIP Parsing & Building Helpers
// ---------------------------------------------------------
function getHeader(sipText, name) {
  const regex = new RegExp(`^${name}:\\s*(.+)$`, 'im');
  const match = sipText.match(regex);
  return match ? match[1].trim() : '';
}

function getAllHeaders(sipText, name) {
  const regex = new RegExp(`^${name}:\\s*(.+)$`, 'gim');
  const matches = [];
  let m;
  while ((m = regex.exec(sipText)) !== null) {
    matches.push(m[1].trim());
  }
  return matches;
}

function extractSipUser(headerVal) {
  const sipMatch = headerVal.match(/sip:([^@>;\s]+)/i);
  return sipMatch ? sipMatch[1] : 'Unknown';
}

function parseSdp(sipText) {
  const splitIdx = sipText.indexOf('\r\n\r\n');
  const body = splitIdx >= 0 ? sipText.slice(splitIdx + 4) : '';
  const ipMatch = body.match(/c=IN IP4 ([^\r\n]+)/i);
  const portMatch = body.match(/m=audio (\d+) RTP\/AVP ([^\r\n]+)/i);
  const mediaLines = [...body.matchAll(/^m=([^\s]+)\s+\d+\s+([^\s]+)\s+([^\r\n]+)/gim)].map((m) => ({
    type: m[1].toLowerCase(),
    proto: m[2],
    formats: m[3].trim().split(/\s+/),
  }));
  const rejectedMedia = mediaLines
    .filter((m) => m.type !== 'audio')
    .map((m) => `m=${m.type} 0 ${m.proto} ${m.formats[0] || '0'}`);
  return {
    remoteIp: ipMatch ? ipMatch[1].trim() : null,
    remotePort: portMatch ? parseInt(portMatch[1], 10) : null,
    payloadTypes: portMatch ? portMatch[2].trim().split(/\s+/).map(Number) : [0],
    rejectedMedia,
  };
}

function buildSdp(rtpPort, preferredCodec = 'PCMU', remoteSdpInfo = null) {
  const sessionId = Math.floor(Date.now() / 1000);
  const preferPcma = String(preferredCodec || '').toUpperCase() === 'PCMA';
  const codecsOrder = preferPcma ? '8 0 101' : '0 8 101';
  const codecLines = preferPcma
    ? ['a=rtpmap:8 PCMA/8000', 'a=rtpmap:0 PCMU/8000']
    : ['a=rtpmap:0 PCMU/8000', 'a=rtpmap:8 PCMA/8000'];
  const rejectedMedia = Array.isArray(remoteSdpInfo?.rejectedMedia) ? remoteSdpInfo.rejectedMedia : [];
  return [
    'v=0',
    `o=nexus ${sessionId} ${sessionId} IN IP4 ${LOCAL_IP}`,
    's=Nexus Voice AI',
    `c=IN IP4 ${LOCAL_IP}`,
    't=0 0',
    `m=audio ${rtpPort} RTP/AVP ${codecsOrder}`,
    ...codecLines,
    'a=rtpmap:101 telephone-event/8000',
    'a=fmtp:101 0-16',
    'a=ptime:20',
    'a=sendrecv',
    ...rejectedMedia,
    '',
  ].join('\r\n');
}

function rewriteResponseVia(via, rinfo) {
  if (!via || !rinfo || !rinfo.address) return via;
  let updated = via;
  const hasRport = /;\s*rport(?:\s*=|\s*;|\s*$)/i.test(updated);
  if (hasRport && rinfo.port) {
    updated = updated.replace(/(;\s*rport)(?:\s*=\s*)?(?=\s*;|\s*$)/i, `$1=${rinfo.port}`);
  }
  const sentByMatch = updated.match(/^SIP\/2\.0\/\S+\s+([^;:\s]+)/i);
  const sentByHost = sentByMatch ? sentByMatch[1] : '';
  if (!/;\s*received=/i.test(updated) && (hasRport || (sentByHost && sentByHost !== rinfo.address))) {
    updated = `${updated};received=${rinfo.address}`;
  }
  return updated;
}

function buildSipResponse(statusCode, statusText, reqText, extraHeaders = [], body = '', options = {}) {
  const { toTag, contactUser, rinfo } = options || {};
  const vias = getAllHeaders(reqText, 'Via').map((v, idx) =>
    idx === 0 ? rewriteResponseVia(v, rinfo) : v
  );
  const from = getHeader(reqText, 'From');
  let to = getHeader(reqText, 'To');
  if (to && !/;\s*tag=/i.test(to) && statusCode !== 100) {
    const tag = toTag || `nexus-${crypto.randomBytes(4).toString('hex')}`;
    to = `${to};tag=${tag}`;
  }
  const callId = getHeader(reqText, 'Call-ID');
  const cseq = getHeader(reqText, 'CSeq');
  const effectiveContactUser = String(contactUser || '').trim() || 'nexus';

  const lines = [`SIP/2.0 ${statusCode} ${statusText}`];
  vias.forEach((v) => lines.push(`Via: ${v}`));
  if (from) lines.push(`From: ${from}`);
  if (to) lines.push(`To: ${to}`);
  if (callId) lines.push(`Call-ID: ${callId}`);
  if (cseq) lines.push(`CSeq: ${cseq}`);
  lines.push(`Contact: <sip:${effectiveContactUser}@${LOCAL_IP}:${SIP_PORT}>`);
  lines.push('User-Agent: Nexus-Voice-AI/1.0');
  extraHeaders.forEach((h) => lines.push(h));
  lines.push(`Content-Length: ${Buffer.byteLength(body, 'utf8')}`);
  lines.push('');
  return `${lines.join('\r\n')}\r\n${body}`;
}

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

function parseDigestChallenge(headerVal) {
  const params = {};
  const regex = /(\w+)="([^"]+)"/g;
  let m;
  while ((m = regex.exec(headerVal)) !== null) {
    params[m[1]] = m[2];
  }
  const qopMatch = headerVal.match(/qop="?([^",\s]+(?:\s*,\s*[^",\s]+)*)"?/i);
  if (qopMatch) {
    const options = qopMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    params.qop = options.includes('auth') ? 'auth' : options[0];
  }
  return params;
}

const PROCESS_REGISTER_ID = crypto.randomBytes(4).toString('hex');
const registerCseqMap = new Map();

function buildRegisterRequest(trunk, cseqNum = 1, authHeader = null, callIdOverride = null) {
  const host = trunk.host;
  const port = trunk.port || 5060;
  const user = trunk.username;
  const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
  const tag = crypto.randomBytes(4).toString('hex');
  const callId = callIdOverride || `reg-${trunk.id}-${PROCESS_REGISTER_ID}@${LOCAL_IP}`;

  const lines = [
    `REGISTER sip:${host}:${port} SIP/2.0`,
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=${branch};rport`,
    'Max-Forwards: 70',
    `From: <sip:${user}@${host}>;tag=${tag}`,
    `To: <sip:${user}@${host}>`,
    `Call-ID: ${callId}`,
    `CSeq: ${cseqNum} REGISTER`,
    `Contact: <sip:${user}@${LOCAL_IP}:${SIP_PORT}>`,
    'Expires: 120',
    'User-Agent: Nexus-Voice-AI/1.0',
  ];
  if (authHeader) lines.push(authHeader);
  lines.push('Content-Length: 0', '', '');
  return { msg: lines.join('\r\n'), callId, cseqNum };
}

async function registerSipTrunks() {
  try {
    const trunks = await prisma.organizationSipTrunk.findMany({
      where: {
        status: 'ACTIVE',
        connectionMode: { in: ['SIP_REGISTER_MODE', 'SIP_REGISTRATION'] },
        username: { not: null },
      },
    });

    for (const trunk of trunks) {
      if (!trunk.username || !trunk.host) continue;
      const nextCseq = (registerCseqMap.get(trunk.id) || 0) + 1;
      registerCseqMap.set(trunk.id, nextCseq);
      const { msg, callId } = buildRegisterRequest(trunk, nextCseq);
      pendingRegistrations.set(callId, { trunk, cseq: nextCseq, authAttempts: 0, createdAt: Date.now() });
      sipServer.send(msg, trunk.port || 5060, trunk.host, (err) => {
        if (err) console.error(`[SIP REGISTER] Error sending to ${trunk.host}:`, err.message);
      });
    }
  } catch (err) {
    console.error('[SIP REGISTER] DB error:', err.message);
  }
}

// ---------------------------------------------------------
// 3. Audio Utilities (WAV Header + RTP Packetizer)
// ---------------------------------------------------------
function buildWavFromPcm16(pcmInt16, sampleRate = 8000) {
  const dataByteLength = pcmInt16.length * 2;
  const buffer = Buffer.alloc(44 + dataByteLength);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataByteLength, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataByteLength, 40);
  Buffer.from(pcmInt16.buffer, pcmInt16.byteOffset, pcmInt16.byteLength).copy(buffer, 44);
  return buffer;
}

function computeRms(int16Samples) {
  let sumSq = 0;
  for (let i = 0; i < int16Samples.length; i++) {
    sumSq += int16Samples[i] * int16Samples[i];
  }
  return Math.sqrt(sumSq / (int16Samples.length || 1));
}

function sendUlawOverRtp(callState, ulawBuffer) {
  if (!callState || callState.closed || !callState.remoteRtpIp || !callState.remoteRtpPort) {
    return Promise.resolve();
  }

  // Strip WAV header if TTS returned a RIFF container around ulaw bytes
  let rawAudio = ulawBuffer;
  if (rawAudio.length > 44 && rawAudio.slice(0, 4).toString() === 'RIFF') {
    const dataIdx = rawAudio.indexOf('data');
    if (dataIdx >= 0 && dataIdx + 8 < rawAudio.length) {
      rawAudio = rawAudio.slice(dataIdx + 8);
    }
  }

  // Convert u-law (PCMU) to A-law (PCMA) when negotiated codec is payload type 8
  if (callState.codecPayloadType === 8) {
    rawAudio = Buffer.from(alaw.encode(mulaw.decode(rawAudio)));
  }

  callState.isSpeaking = true;
  const CHUNK_SIZE = 160; // 20ms at 8kHz

  return new Promise((resolve) => {
    let offset = 0;
    const timer = setInterval(() => {
      if (callState.closed || offset >= rawAudio.length) {
        clearInterval(timer);
        callState.isSpeaking = false;
        resolve();
        return;
      }

      const end = Math.min(offset + CHUNK_SIZE, rawAudio.length);
      const payload = rawAudio.slice(offset, end);
      offset = end;

      const rtpHeader = Buffer.alloc(12);
      rtpHeader[0] = 0x80; // V=2
      rtpHeader[1] = callState.codecPayloadType === 8 ? 8 : 0; // PCMU=0, PCMA=8
      rtpHeader.writeUInt16BE(callState.rtpSeq & 0xffff, 2);
      rtpHeader.writeUInt32BE(callState.rtpTimestamp >>> 0, 4);
      rtpHeader.writeUInt32BE(callState.ssrc >>> 0, 8);

      callState.rtpSeq += 1;
      callState.rtpTimestamp += payload.length;

      const packet = Buffer.concat([rtpHeader, payload]);
      callState.rtpPacketsOut = (callState.rtpPacketsOut || 0) + 1;
      callState.rtpSocket.send(packet, callState.remoteRtpPort, callState.remoteRtpIp, () => {});
      const aiPcm = callState.codecPayloadType === 8 ? alaw.decode(payload) : mulaw.decode(payload);
      recordCallPcmChunk(callState, aiPcm);
      if (callState.browserAudioListeners?.size) {
        emitBrowserAudioFrame(callState, aiPcm, 'ai');
      }
    }, 20);
  });
}

/** Send one already-encoded G.711 payload (20 ms) as a single RTP packet. Used by streaming engines. */
function sendRtpPayload(callState, payload) {
  if (!callState || callState.closed || !callState.remoteRtpIp || !callState.remoteRtpPort) return;
  const rtpHeader = Buffer.alloc(12);
  rtpHeader[0] = 0x80; // V=2
  rtpHeader[1] = callState.codecPayloadType === 8 ? 8 : 0; // PCMU=0, PCMA=8
  rtpHeader.writeUInt16BE(callState.rtpSeq & 0xffff, 2);
  rtpHeader.writeUInt32BE(callState.rtpTimestamp >>> 0, 4);
  rtpHeader.writeUInt32BE(callState.ssrc >>> 0, 8);
  callState.rtpSeq += 1;
  callState.rtpTimestamp += payload.length;
  callState.rtpPacketsOut = (callState.rtpPacketsOut || 0) + 1;
  const packet = Buffer.concat([rtpHeader, payload]);
  callState.rtpSocket.send(packet, callState.remoteRtpPort, callState.remoteRtpIp, () => {});

  const aiPcm = callState.codecPayloadType === 8 ? alaw.decode(payload) : mulaw.decode(payload);
  recordCallPcmChunk(callState, aiPcm);
  if (callState.browserAudioListeners?.size) {
    emitBrowserAudioFrame(callState, aiPcm, 'ai');
  }

  // 3-Way Calling Dual-Audio Mirror: forward AI outbound audio to Supervisor SIP leg too
  if (
    callState.supervisorRtpSocket &&
    callState.supervisorRtpIp &&
    callState.supervisorRtpPort &&
    (callState.interceptMode === 'LISTEN' ||
      callState.interceptMode === 'WHISPER' ||
      callState.interceptMode === 'BARGE')
  ) {
    const supHdr = Buffer.alloc(12);
    supHdr[0] = 0x80;
    supHdr[1] = callState.codecPayloadType === 8 ? 8 : 0;
    callState.supSeq = ((callState.supSeq || 0) + 1) & 0xffff;
    callState.supTimestamp = ((callState.supTimestamp || 0) + payload.length) >>> 0;
    supHdr.writeUInt16BE(callState.supSeq, 2);
    supHdr.writeUInt32BE(callState.supTimestamp, 4);
    supHdr.writeUInt32BE((callState.ssrc ^ 0x11111111) >>> 0, 8);
    callState.supervisorRtpSocket.send(
      Buffer.concat([supHdr, payload]),
      callState.supervisorRtpPort,
      callState.supervisorRtpIp,
      () => {}
    );
  }
}

// ---------------------------------------------------------
// 4a. RapidX engine (realtime speech-to-speech session)
// ---------------------------------------------------------
function startRapidXEngine(callState, greeting) {
  const session = createRapidXSession({
    callState,
    config: callState.realtimeConfig || undefined,
    sendFrame: (payload) => sendRtpPayload(callState, payload),
    onTransfer: (target) => {
      if (callState.routing?.isOfficeOpen === false) {
        appendCallEvent(callState, 'TRANSFER_BLOCKED_CLOSED', 'warn', `Blocked transfer to Ext ${target} because office is closed/holiday.`);
        return;
      }
      const ext = resolveTargetExtensionNumber(target, callState.routing?.extensions || []) || target;
      console.log(`[SIP] AI initiated call transfer to extension: ${ext}`);
      appendCallEvent(callState, 'SIP_REFER', 'info', `AI initiated transfer to Ext ${ext}`);
      sendSipRefer(callState, ext);
    },
    onHangup: () => sendSipBye(callState),
    onToolCall: async (name, args) => {
      const phone = String(args?.phone || callState.callerNumber || '').trim();
      const email = String(args?.email || '').trim();
      if (name === 'send_otp') {
        const res = await fetchAppProxy('/api/org/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId: callState.organizationId,
            phone: phone || undefined,
            email: email || undefined,
            purpose: String(args?.purpose || 'Voice Document Verification'),
          }),
        });
        const data = await res.json().catch(() => ({}));
        appendCallEvent(
          callState,
          'OTP_SENT',
          res.ok ? 'info' : 'warn',
          res.ok ? `OTP sent to ${phone || email}` : `OTP send failed: ${data.error || res.status}`
        );
        return data;
      }
      if (name === 'verify_otp_and_send_docs') {
        const res = await fetchAppProxy('/api/org/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId: callState.organizationId,
            phone: phone || undefined,
            email: email || undefined,
            code: String(args?.otpCode || '').trim(),
            sendDocuments: true,
            documentQuery: String(args?.documentQuery || '').trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        appendCallEvent(
          callState,
          'OTP_DOCS_DISPATCH',
          res.ok && data.verified ? 'info' : 'warn',
          res.ok && data.verified
            ? `OTP verified; documents dispatched (${(data.dispatch?.channels || []).join(', ') || 'CRM logged'})`
            : `OTP verification failed: ${data.error || 'Invalid code'}`
        );
        return data;
      }
      if (name === 'get_availability' || name === 'check_calendar_slots') {
        const targetDate = String(args?.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const qs = new URLSearchParams({
          organizationId: String(callState.organizationId || ''),
          date: targetDate,
          ...(args?.staffId ? { staffId: String(args.staffId) } : {}),
          ...(args?.staffQuery ? { staffQuery: String(args.staffQuery) } : {}),
        });
        const res = await fetchAppProxy(`/api/calendar/availability?${qs.toString()}`, {
          method: 'GET',
        });
        const data = await res.json().catch(() => ({}));
        if (data?.staff?.id) {
          callState.lastResolvedStaffId = data.staff.id;
        }
        appendCallEvent(
          callState,
          'CALENDAR_SLOTS_CHECKED',
          res.ok ? 'info' : 'warn',
          res.ok
            ? `Checked live DB+Google availability (${(data.availableSlots || []).length} open slots)`
            : `Calendar unavailable: ${data.error || res.status}`
        );
        return data;
      }
      if (name === 'book_appointment') {
        const resolvedStaffId = String(args?.staffId || callState.lastResolvedStaffId || '').trim() || undefined;
        const staffQuery = String(args?.staffQuery || args?.purpose || '').trim() || undefined;
        const res = await fetchAppProxy('/api/appointments/book-from-call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId: callState.organizationId,
            ...(resolvedStaffId ? { staffId: resolvedStaffId } : {}),
            ...(staffQuery ? { staffQuery } : {}),
            startIso: String(args?.startIso || ''),
            ...(args?.endIso ? { endIso: String(args.endIso) } : {}),
            callerName: String(args?.callerName || args?.personName || 'Caller'),
            callerPhone: String(args?.callerPhone || args?.personPhone || callState.callerNumber || ''),
            ...(String(args?.callerEmail || args?.personEmail || '').trim()
              ? { callerEmail: String(args?.callerEmail || args?.personEmail || '').trim() }
              : {}),
            purpose: String(args?.purpose || 'Scheduled Appointment'),
            source: 'ai_voice',
          }),
        });
        const data = await res.json().catch(() => ({}));
        appendCallEvent(
          callState,
          res.status === 409 ? 'CALENDAR_BOOKING_CONFLICT' : 'CALENDAR_BOOKED',
          res.ok && data.ok ? 'info' : 'warn',
          res.ok && data.ok
            ? `Booked appointment (${data.appointment?.calendarSyncStatus || 'confirmed'}) for ${args?.callerName || args?.personName || callState.callerNumber}`
            : `Calendar booking ${res.status === 409 ? 'conflict' : 'failed'}: ${data.error || res.status}`
        );
        return data;
      }
      return { error: 'Unsupported tool' };
    },
  });
  callState.rapidx = session;

  // Never leave a caller in silence: if the realtime session cannot run, fall back to the
  // cascaded STT -> LLM -> TTS pipeline for the rest of the call.
  session.on('failed', ({ reason, spokeAudio }) => {
    if (callState.rapidx === session) callState.rapidx = null;
    callState.voiceEngine = ENGINES.CASCADE;
    if (callState.closed) return;
    console.warn(`[CALL ${callState.callId}] RapidX engine unavailable (${reason}); continuing on cascade pipeline.`);
    appendCallEvent(callState, 'RAPIDX_FALLBACK', 'warn', `Nexus engine unavailable (${reason}); falling back to Cascade STT/LLM/TTS`);
    persistCallSnapshot(callState);
    if (!spokeAudio && greeting) {
      callState.history.push({ role: 'agent', text: greeting });
      void speakTextToCall(callState, greeting);
    }
  });

  console.log(`[CALL ${callState.callId}] Voice engine: RapidX`);
  appendCallEvent(callState, 'RAPIDX_START', 'info', 'Started Nexus realtime voice engine');
  session.start({ greeting });
  return session;
}

function stopVoiceEngine(callState) {
  if (callState && callState.rapidx) {
    try {
      callState.rapidx.close();
    } catch {
      // ignore
    }
    callState.rapidx = null;
  }
}

// ---------------------------------------------------------
// 4b. Cascade AI Pipeline Execution (Next.js /api/proxy/*)
// ---------------------------------------------------------
// HMAC token accepted by the Next.js middleware for /api/proxy/* (see src/lib/internal-gateway-auth.ts).
// Without it the session middleware redirected gateway requests to /login HTML, so no AI audio played.
const GATEWAY_TOKEN_HEADER = 'x-nexus-gateway-token';
const GATEWAY_TOKEN_CONTEXT = 'nexus-sip-gateway-internal-v1';
function computeGatewayToken(secret = ENCRYPTION_KEY) {
  return crypto.createHmac('sha256', String(secret)).update(GATEWAY_TOKEN_CONTEXT).digest('hex');
}

function getAppProxyCandidates() {
  const port = process.env.PORT || '3000';
  const configured = String(APP_BASE_URL || '').trim().replace(/\/+$/, '');
  // Loopback first: the web app runs on the same VPS, so avoid Cloudflare/public DNS round-trips.
  return [...new Set([`http://127.0.0.1:${port}`, 'http://127.0.0.1:3000', configured].filter(Boolean))];
}

async function fetchAppProxy(pathname, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set(GATEWAY_TOKEN_HEADER, computeGatewayToken());
  const requestInit = { ...init, headers, redirect: 'manual' };

  let lastError = null;
  let lastResponse = null;
  for (const base of getAppProxyCandidates()) {
    try {
      const res = await fetch(`${base}${pathname}`, requestInit);
      // A redirect (e.g. to /login), missing route, or gateway error means this base is not the
      // up-to-date app: remember it and try the next candidate instead of treating HTML as audio.
      const retryable = res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400) || [404, 502, 503, 504].includes(res.status);
      if (!retryable) return res;
      lastResponse = res;
    } catch (err) {
      lastError = err;
    }
  }
  if (lastResponse) return lastResponse;
  throw lastError || new Error(`All proxy endpoints unreachable for ${pathname}`);
}

/**
 * Sends a signed HMAC-SHA256 webhook from sip-gateway.js to Next.js /api/crm/route-call
 * with timestamp replay protection headers, callId idempotency key, and 3-attempt backoff retry.
 */
async function sendCallWebhook(payload, opts = {}) {
  const secret = String(
    opts.secret || process.env.SIP_WEBHOOK_SECRET || ENCRYPTION_KEY || ''
  ).trim();
  const maxAttempts = Math.max(1, Number(opts.maxAttempts || 3));
  const baseDelayMs = Number(opts.baseDelayMs ?? 500);
  const fetchFn = opts.fetchImpl || fetchAppProxyOrUrl;
  const sleepFn = opts.sleepImpl || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const nowSec = typeof opts.nowSec === 'number' ? opts.nowSec : Math.floor(Date.now() / 1000);

  const rawBody = JSON.stringify(payload || {});
  const timestamp = String(nowSec);
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const headers = {
    'Content-Type': 'application/json',
    'x-webhook-timestamp': timestamp,
    'x-webhook-signature': `sha256=${signature}`,
    'x-idempotency-key': String(payload?.callId || ''),
    [GATEWAY_TOKEN_HEADER]: computeGatewayToken(),
  };

  async function fetchAppProxyOrUrl(pathname, init) {
    if (opts.appUrl) {
      return fetch(`${String(opts.appUrl).replace(/\/+$/, '')}${pathname}`, init);
    }
    return fetchAppProxy(pathname, init);
  }

  const endpointPath = String(opts.endpoint || '/api/calls/route-ticket');
  let lastError = null;
  let lastRes = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchFn(endpointPath, {
        method: 'POST',
        headers,
        body: rawBody,
      });
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        return res;
      }
      lastRes = res;
    } catch (err) {
      lastError = err;
    }
    if (attempt < maxAttempts) {
      await sleepFn(baseDelayMs * Math.pow(3, attempt - 1));
    }
  }
  if (lastRes) return lastRes;
  throw lastError || new Error('sendCallWebhook failed after retries');
}

// Bounded in-memory TTS cache for repeated static announcements (greetings / holidays / after-hours)
const staticTtsCache = new Map();
const STATIC_TTS_CACHE_TTL_MS = 30 * 60_000;
const STATIC_TTS_CACHE_MAX = 64;

function getStaticTtsCacheKey(organizationId, text) {
  return `${organizationId || 'global'}:${crypto.createHash('sha1').update(String(text || '')).digest('hex')}`;
}

async function speakTextToCall(callState, text, opts = {}) {
  if (!text || callState.closed) return;
  try {
    const cacheable = Boolean(opts.cacheable) && text.length <= 420;
    const cacheKey = cacheable ? getStaticTtsCacheKey(callState.organizationId, text) : null;
    if (cacheKey && staticTtsCache.has(cacheKey)) {
      const hit = staticTtsCache.get(cacheKey);
      if (Date.now() - hit.ts < STATIC_TTS_CACHE_TTL_MS) {
        appendCallEvent(
          callState,
          'TTS_CACHE_HIT',
          'info',
          `Streaming cached TTS audio (${hit.buf.length} bytes, Rs 0 TTS API cost)`
        );
        await sendUlawOverRtp(callState, hit.buf);
        persistCallSnapshot(callState);
        return;
      }
      staticTtsCache.delete(cacheKey);
    }

    const res = await fetchAppProxy('/api/proxy/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        organizationId: callState.organizationId || undefined,
        format: 'ulaw_8000',
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const detail = `HTTP ${res.status}${res.status >= 300 && res.status < 400 ? ' redirect (gateway token rejected?)' : ''}: ${errText}`;
      console.error('[TTS] Error:', detail);
      appendCallEvent(callState, 'TTS_ERROR', 'error', detail.slice(0, 260));
      persistCallSnapshot(callState);
      return;
    }
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      const bodyText = await res.text().catch(() => '');
      const detail = `TTS returned ${contentType} instead of audio: ${bodyText}`;
      console.error('[TTS] Error:', detail.slice(0, 260));
      appendCallEvent(callState, 'TTS_ERROR', 'error', detail.slice(0, 260));
      persistCallSnapshot(callState);
      return;
    }
    const audioBuf = Buffer.from(await res.arrayBuffer());
    if (!callState.apiUsage) {
      callState.apiUsage = { engine: callState.voiceEngine || 'cascade', model: '', inputTokens: 0, outputTokens: 0, totalTokens: 0, sttSeconds: 0, ttsChars: 0 };
    }
    callState.apiUsage.ttsChars = (callState.apiUsage.ttsChars || 0) + text.length;
    if (cacheKey && audioBuf.length > 0 && audioBuf.length < 512 * 1024) {
      if (staticTtsCache.size >= STATIC_TTS_CACHE_MAX) {
        const oldestKey = staticTtsCache.keys().next().value;
        if (oldestKey) staticTtsCache.delete(oldestKey);
      }
      staticTtsCache.set(cacheKey, { buf: audioBuf, ts: Date.now() });
    }
    appendCallEvent(
      callState,
      'TTS_AUDIO_SENT',
      'info',
      `Streaming ${audioBuf.length} bytes TTS audio to ${callState.remoteRtpIp}:${callState.remoteRtpPort}`
    );
    await sendUlawOverRtp(callState, audioBuf);
    persistCallSnapshot(callState);
  } catch (err) {
    console.error('[TTS] Request failed:', err.message);
    appendCallEvent(callState, 'TTS_ERROR', 'error', err.message);
    persistCallSnapshot(callState);
  }
}

async function handleCallerUtterance(callState, pcmChunks) {
  if (callState.closed || callState.processingTurn) return;
  callState.processingTurn = true;
  callState.lastSpeechAt = Date.now();

  try {
    const totalLen = pcmChunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Int16Array(totalLen);
    let pos = 0;
    for (const c of pcmChunks) {
      merged.set(c, pos);
      pos += c.length;
    }

    if (!callState.apiUsage) {
      callState.apiUsage = { engine: callState.voiceEngine || 'cascade', model: '', inputTokens: 0, outputTokens: 0, totalTokens: 0, sttSeconds: 0, ttsChars: 0 };
    }
    callState.apiUsage.sttSeconds = (callState.apiUsage.sttSeconds || 0) + totalLen / 8000;

    const wavBuffer = buildWavFromPcm16(merged, 8000);
    const formData = new FormData();
    formData.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'caller.wav');
    if (callState.organizationId) {
      formData.append('organizationId', callState.organizationId);
    }

    const sttRes = await fetchAppProxy('/api/proxy/stt', {
      method: 'POST',
      body: formData,
    });
    if (!sttRes.ok) {
      const sttErr = await sttRes.text();
      console.error('[STT] Error:', sttErr);
      appendCallEvent(callState, 'STT_ERROR', 'error', sttErr.slice(0, 260));
      persistCallSnapshot(callState);
      return;
    }

    const userText = stripVoiceAudioTags((await sttRes.text()).trim());
    if (!userText) return;

    console.log(`[CALL ${callState.callId}] Caller (${callState.callerId}): ${userText}`);
    appendCallEvent(callState, 'STT_TRANSCRIPT', 'info', `Caller said: "${userText.slice(0, 120)}"`);
    callState.history.push({ role: 'user', text: userText });

    const llmRes = await fetchAppProxy('/api/proxy/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: userText,
        history: callState.history.slice(0, -1).slice(-8),
        knowledgeContext: callState.knowledgeContext,
        organizationId: callState.organizationId || undefined,
      }),
    });

    const pTok = Number(llmRes.headers?.get?.('x-nexus-prompt-tokens') || 0);
    const oTok = Number(llmRes.headers?.get?.('x-nexus-output-tokens') || 0);
    const tTok = Number(llmRes.headers?.get?.('x-nexus-total-tokens') || pTok + oTok);
    const usedModel = llmRes.headers?.get?.('x-nexus-llm-model') || '';
    if (usedModel) callState.apiUsage.model = usedModel;
    callState.apiUsage.inputTokens = (callState.apiUsage.inputTokens || 0) + pTok;
    callState.apiUsage.outputTokens = (callState.apiUsage.outputTokens || 0) + oTok;
    callState.apiUsage.totalTokens = (callState.apiUsage.totalTokens || 0) + tTok;

    const llmData = await llmRes.json();
    if (!llmRes.ok) {
      console.error('[LLM] Error:', llmData.error || llmRes.statusText);
      appendCallEvent(callState, 'LLM_ERROR', 'error', String(llmData.error || llmRes.statusText).slice(0, 260));
      persistCallSnapshot(callState);
      return;
    }

    let replyText = stripVoiceAudioTags(String(llmData.response || '').trim());
    let speechText = String(llmData.speechText || llmData.response || '').trim();
    const transferMatch = replyText.match(/\[TRANSFER:([^\]]+)\]/i);
    if (transferMatch) {
      replyText = replyText.replace(transferMatch[0], '').trim();
      speechText = speechText.replace(transferMatch[0], '').trim();
    }

    if (callState.voicemailMode) {
      callState.voicemailMode = false;
      replyText = 'तपाईंको भ्वाइसमेल सन्देश सुरक्षित गरिएको छ। धन्यवाद।';
      speechText = replyText;
      callState.history.push({ role: 'agent', text: replyText });
      await speakTextToCall(callState, speechText);
      sendSipBye(callState);
      return;
    }

    if (replyText) {
      console.log(`[CALL ${callState.callId}] AI Reply: ${replyText}`);
      callState.history.push({ role: 'agent', text: replyText });
      await speakTextToCall(callState, speechText || replyText);
    }

    if (transferMatch) {
      if (callState.routing?.isOfficeOpen === false) {
        appendCallEvent(callState, 'TRANSFER_BLOCKED_CLOSED', 'warn', `Blocked Cascade transfer (${transferMatch[1].trim()}) while office is closed.`);
      } else {
        const targetExt = transferMatch[1].trim();
        console.log(`[SIP] AI initiated call transfer to extension: ${targetExt}`);
        sendSipRefer(callState, targetExt);
      }
    }
  } catch (err) {
    console.error(`[CALL ${callState.callId}] Turn error:`, err.message);
  } finally {
    callState.processingTurn = false;
  }
}

// ---------------------------------------------------------
// 5. Trunk & Organization Matching + Call Record Saving
// ---------------------------------------------------------
function normalizeDidDigits(val) {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('977') && digits.length > 6) return digits.slice(3).replace(/^0+/, '');
  return digits.replace(/^0+/, '');
}

function didMatches(storedDid, targets) {
  const rawStored = String(storedDid || '').trim();
  if (!rawStored) return false;
  const normStored = normalizeDidDigits(rawStored);
  for (const t of targets) {
    const rawTarget = String(t || '').trim();
    if (!rawTarget) continue;
    if (rawStored === rawTarget) return true;
    const normTarget = normalizeDidDigits(rawTarget);
    if (normStored && normTarget && (normStored === normTarget || normStored.endsWith(normTarget) || normTarget.endsWith(normStored))) {
      return true;
    }
  }
  return false;
}

const hostIpCache = new Map();
async function resolveHostToIp(host) {
  if (!host) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host;
  const cached = hostIpCache.get(host);
  if (cached && cached.expiresAt > Date.now()) return cached.ip;
  try {
    const res = await dns.lookup(host, { family: 4 });
    hostIpCache.set(host, { ip: res.address, expiresAt: Date.now() + 300_000 });
    return res.address;
  } catch {
    return null;
  }
}

function stripTechPrefix(target, techPrefix) {
  const raw = String(target || '').trim();
  const prefix = String(techPrefix || '').trim();
  if (!raw || !prefix) return raw;
  if (raw.startsWith(prefix) && raw.length > prefix.length) {
    return raw.slice(prefix.length).trim();
  }
  return raw;
}

function matchesTrunkExt(trunk, targets) {
  if (!trunk || !trunk.inboundExtension) return false;
  const ext = trunk.inboundExtension.trim();
  return targets.some((tgt) => {
    const raw = String(tgt || '').trim();
    if (!raw) return false;
    return raw === ext || stripTechPrefix(raw, trunk.techPrefix) === ext;
  });
}

function matchesTrunkDid(trunk, targets) {
  if (!trunk || !trunk.didsJson) return false;
  try {
    const list = Array.isArray(trunk.didsJson) ? trunk.didsJson : JSON.parse(String(trunk.didsJson));
    if (!Array.isArray(list)) return false;
    const expandedTargets = [];
    for (const tgt of targets) {
      const raw = String(tgt || '').trim();
      if (!raw) continue;
      expandedTargets.push(raw);
      const stripped = stripTechPrefix(raw, trunk.techPrefix);
      if (stripped && stripped !== raw) expandedTargets.push(stripped);
    }
    return list.some((d) => didMatches(d, expandedTargets));
  } catch {
    return false;
  }
}

async function resolveTrunkForCall(extension, toUser, remoteIp, prismaClient = prisma) {
  const trunks = await prismaClient.organizationSipTrunk.findMany({
    where: { status: 'ACTIVE' },
    include: { organization: true },
    orderBy: { updatedAt: 'desc' },
  });

  const targets = [extension, toUser].filter(Boolean);
  const isIpTrunk = (t) =>
    t.connectionMode === 'IP_TO_IP_TRUNK_MODE' || t.connectionMode === 'IP_TO_IP_TRUNK';

  // Resolve any domain-based trunk hosts to IPs for whitelist matching
  const resolvedTrunkIps = new Map();
  await Promise.all(
    trunks.map(async (t) => {
      resolvedTrunkIps.set(t.id, await resolveHostToIp(t.host));
    })
  );

  // 1. Prioritize trusted IP match for IP_TO_IP_TRUNK_MODE (+ matching extension/DID if multiple)
  const ipMatchedTrunks = trunks.filter(
    (t) => t.host === remoteIp || resolvedTrunkIps.get(t.id) === remoteIp
  );
  let matched =
    ipMatchedTrunks.find((t) => matchesTrunkExt(t, targets)) ||
    ipMatchedTrunks.find((t) => matchesTrunkDid(t, targets)) ||
    ipMatchedTrunks.find((t) => isIpTrunk(t)) ||
    ipMatchedTrunks[0];

  // 2. If not matched by IP, check SIP_REGISTER_MODE trunks by extension / DID
  if (!matched) {
    const regTrunks = trunks.filter((t) => !isIpTrunk(t));
    matched =
      regTrunks.find((t) => matchesTrunkExt(t, targets)) ||
      regTrunks.find((t) => matchesTrunkDid(t, targets));
  }

  // Reject untrusted remote IP if IP-to-IP trunks exist and sender isn't localhost or a configured host
  if (!matched && trunks.length > 0 && remoteIp !== '127.0.0.1' && remoteIp !== LOCAL_IP) {
    return { trusted: false, organizationId: null, organizationName: '', trunk: null, knowledgeContext: '' };
  }

  if (!matched && trunks.length > 0) matched = trunks[0];

  if (matched) {
    const [kbs, primaryAgent, extensions, recordingFeature, receptionistFeature, callNotesFeature] = await Promise.all([
      prismaClient.knowledgeBase.findMany({
        where: { organizationId: matched.organizationId },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true, content: true, updatedAt: true },
      }),
      prismaClient.aIAgent.findFirst({
        where: { organizationId: matched.organizationId },
        orderBy: { createdAt: 'asc' },
        select: { greeting: true, systemPrompt: true, confidenceThreshold: true, fallbackTarget: true },
      }),
      prismaClient.officeExtension.findMany({
        where: { organizationId: matched.organizationId, allowAiTransfer: true },
        orderBy: { extensionNumber: 'asc' },
        select: { extensionNumber: true, label: true, assignedName: true, status: true, forwardToNumber: true },
      }),
      prismaClient.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: matched.organizationId,
            featureKey: 'THREE_WAY_CALLING',
          },
        },
        select: { configData: true },
      }),
      prismaClient.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: matched.organizationId,
            featureKey: 'TRANSFERS',
          },
        },
        select: { isEnabledByAdmin: true, configData: true },
      }),
      prismaClient.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: matched.organizationId,
            featureKey: 'CALL_NOTES',
          },
        },
        select: { configData: true },
      }),
    ]);
    const recpCfg = (receptionistFeature && receptionistFeature.configData) || {};
    const receptionistGreeting = recpCfg.greeting || primaryAgent?.greeting || '';
    const effectiveAfterHours =
      recpCfg.afterHoursAutoAnswer === false
        ? matched.organization?.afterHoursTarget || 'Voicemail'
        : 'Voicemail';
    const effectiveFallback =
      recpCfg.defaultTransferExt
        ? `Ext ${recpCfg.defaultTransferExt}`
        : primaryAgent?.fallbackTarget || 'Voicemail';
    const URGENT_NOTICE_TTL_MS = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const expiredUrgentIds = [];
    const urgentKbs = kbs.filter((k) => {
      if (!String(k.name || '').startsWith('[URGENT_NOTICE]')) return false;
      const updatedMs = k.updatedAt ? new Date(k.updatedAt).getTime() : nowMs;
      if (!Number.isNaN(updatedMs) && nowMs - updatedMs >= URGENT_NOTICE_TTL_MS) {
        if (k.id) expiredUrgentIds.push(k.id);
        return false;
      }
      return true;
    });
    if (expiredUrgentIds.length > 0 && prismaClient.knowledgeBase?.deleteMany) {
      void prismaClient.knowledgeBase
        .deleteMany({ where: { id: { in: expiredUrgentIds } } })
        .catch(() => {});
    }
    const officeHourKbs = kbs.filter((k) => String(k.name || '').startsWith('[OFFICE_HOURS]'));
    const calendarKbs = kbs.filter((k) => String(k.name || '').startsWith('[OFFICE_CALENDAR]'));
    const regularKbs = kbs.filter((k) => {
      const n = String(k.name || '');
      return (
        !n.startsWith('[URGENT_NOTICE]') &&
        !n.startsWith('[OFFICE_HOURS]') &&
        !n.startsWith('[OFFICE_CALENDAR]')
      );
    });

    const calendarKbContent = calendarKbs.map((k) => String(k.content || '')).join('\n');
    const nepalNow = new Date(Date.now() + 5.75 * 60 * 60 * 1000);
    const nepalDateYmd = `${nepalNow.getUTCFullYear()}-${String(nepalNow.getUTCMonth() + 1).padStart(2, '0')}-${String(nepalNow.getUTCDate()).padStart(2, '0')}`;
    const officeSchedule = parseOfficeScheduleFromKb(officeHourKbs[0]?.content);
    const bhStatus = isWithinBusinessHours(matched.organization?.businessHours || null, calendarKbContent, officeSchedule);
    const schedulePart = [
      `=== CURRENT OFFICE STATUS & CALENDAR (${nepalDateYmd} Nepal Time) ===`,
      `Status: ${bhStatus.isOpen ? 'OPEN' : `CLOSED (${bhStatus.reason}${bhStatus.holidayName ? `: ${bhStatus.holidayName}` : ''})`} | Hours: ${bhStatus.start} - ${bhStatus.end}`,
      ...officeHourKbs.map((k) => `[${k.name}]\n${String(k.content || '').slice(0, 1500)}`),
      ...calendarKbs.map((k) => `[${k.name}]\n${String(k.content || '').slice(0, 2000)}`),
    ]
      .filter(Boolean)
      .join('\n\n');

    const urgentPart =
      urgentKbs.length > 0
        ? '=== URGENT ACTIVE NOTICE BOARD (HIGHEST PRIORITY TODAY) ===\n' +
          urgentKbs.map((k) => `[${k.name}]\n${String(k.content || '').slice(0, 2500)}`).join('\n\n')
        : '';
    // Keep total KB under ~9,500 chars so Gemini Live / Cascade doesn't pay huge prompt-token fees every turn
    const MAX_REGULAR_KB_CHARS = 9500;
    let remainingKbBudget = MAX_REGULAR_KB_CHARS;
    const regularChunks = [];
    for (const k of regularKbs) {
      if (remainingKbBudget <= 200) break;
      const text = String(k.content || '');
      const sliceLen = Math.min(2500, remainingKbBudget);
      const capped = text.slice(0, sliceLen);
      remainingKbBudget -= capped.length;
      regularChunks.push(`[${k.name}]\n${capped}`);
    }
    const kbPart =
      regularChunks.length > 0
        ? 'USE THIS KNOWLEDGE BASE & WEBSITE CONTEXT TO ANSWER CALLER QUESTIONS:\n' + regularChunks.join('\n\n')
        : '';
    const promptPart = primaryAgent?.systemPrompt ? `BEHAVIOR INSTRUCTIONS:\n${primaryAgent.systemPrompt}` : '';
    const cleanGreetingForPrompt = sanitizeGreetingForSpeech(receptionistGreeting);
    const rawSector = String(((callNotesFeature && callNotesFeature.configData) || {}).industrySector || '').trim();
    const orgNameLower = String(matched.organization?.name || '').toLowerCase();
    const sectorRecipient = (() => {
      const s = rawSector.toLowerCase();
      if (s.includes('e-governance') || s.includes('water') || s.includes('electricity') || s.includes('utilit')) return 'Consumer';
      if (s.includes('government') || s.includes('municipality') || (!rawSector && /municipality|nagarpalika|ward|government/.test(orgNameLower))) return 'Citizen';
      if (s.includes('hospital') || s.includes('health') || (!rawSector && /hospital|clinic|medical/.test(orgNameLower))) return 'Patient';
      if (s.includes('hotel') || s.includes('hospitality') || (!rawSector && /hotel|resort/.test(orgNameLower))) return 'Guest';
      if (s.includes('school') || s.includes('college') || (!rawSector && /school|college|academy|university/.test(orgNameLower))) return 'Student';
      if (s.includes('auto')) return 'Vehicle Owner';
      if (s.includes('manufacturing')) return 'Buyer / Dealer';
      if (s.includes('insurance') || s.includes('remittance')) return 'Policyholder';
      if (s.includes('financial') || s.includes('cooperative')) return 'Account Holder';
      if (s.includes('telecom') || s.includes('isp')) return 'Subscriber';
      if (s.includes('real estate')) return 'Prospect';
      if (s.includes('retail')) return 'Customer';
      if (s.includes('logistics')) return 'Consignee';
      if (s.includes('manpower') || s.includes('foreign employment')) return 'Candidate';
      if (s.includes('ngo') || s.includes('ingo')) return 'Beneficiary';
      if (s.includes('media') || s.includes('event')) return 'Audience / Sponsor';
      if (s.includes('private')) return 'Visitor / Client';
      return 'Client';
    })();
    const fallbackExt = resolveTargetExtensionNumber(effectiveFallback, extensions);
    const routingRulePart = bhStatus.isOpen
      ? `CALL ROUTING & ESCALATION POLICY:
- Sector Persona: Address and refer to callers as "${sectorRecipient}" (Sector: ${rawSector || sectorRecipient}).
- Opening Greeting Rule: When the office is OPEN, speak the exact configured greeting verbatim ("${cleanGreetingForPrompt || 'configured greeting'}") and never invent a different welcome. When the office is CLOSED or on a HOLIDAY, state the closure/holiday reason directly and ask what information the caller needs from the Knowledge Base.
- AI Confidence Threshold: ${Math.round(((primaryAgent?.confidenceThreshold ?? 0.8)) * 100)}%. Primary Language: ${recpCfg.language || 'ne-NP'}. If unsure or caller needs human help, transfer to fallback: ${effectiveFallback}${fallbackExt ? ` (append [TRANSFER:${fallbackExt}])` : ''}.`
      : `CLOSED / HOLIDAY NO-TRANSFER POLICY:
- Status Today: OFFICE IS CLOSED (${bhStatus.reason}${bhStatus.holidayName ? `: ${bhStatus.holidayName}` : ''}).
- CRITICAL RULE: Because the office is CLOSED or on a HOLIDAY today, NO staff or officers are available in office right now and calls CANNOT be transferred to any extension or department. NEVER call transfer_call or output [TRANSFER:<ext>].
- Clearly tell the caller that live transfers are not available today because the office is closed, answer their inquiry from the Knowledge Base, or offer to book an appointment for the next working day.`;
    const extPart =
      bhStatus.isOpen && extensions.length > 0
        ? 'OFFICE EXTENSIONS FOR HUMAN TRANSFER (append [TRANSFER:<ext>] when caller asks for a department or staff):\n' +
          extensions
            .map((e) => `- Ext ${e.extensionNumber}: ${e.label}${e.assignedName ? ` (${e.assignedName})` : ''} [${e.status}]`)
            .join('\n')
        : '';
    const recCfg = (recordingFeature && recordingFeature.configData) || {};
    return {
      trusted: true,
      organizationId: matched.organizationId,
      organizationName: String(recpCfg.spokenName || '').trim() || matched.organization?.name || 'Organization',
      trunk: matched,
      agentGreeting: cleanGreetingForPrompt,
      routing: {
        isOfficeOpen: bhStatus.isOpen,
        businessHours: matched.organization?.businessHours || null,
        calendarKbContent,
        officeSchedule,
        afterHoursTarget: effectiveAfterHours,
        confidenceThreshold: primaryAgent?.confidenceThreshold ?? 0.8,
        fallbackTarget: effectiveFallback,
        extensions,
        autoRecord: recCfg.autoRecord !== false,
        whisperTone: recCfg.whisperTone !== false,
      },
      knowledgeContext: [schedulePart, urgentPart, promptPart, routingRulePart, kbPart, extPart].filter(Boolean).join('\n\n'),
    };
  }

  const fallbackOrg = await prismaClient.organization.findFirst({ select: { id: true, name: true } });
  return {
    trusted: true,
    organizationId: fallbackOrg?.id || null,
    organizationName: fallbackOrg?.name || 'AI Assistant',
    trunk: null,
    agentGreeting: '',
    knowledgeContext: '',
  };
}

async function finalizeCallRecord(callState, prismaClient = prisma) {
  if (!callState.dbCallId || callState.savedFinal) return;
  callState.savedFinal = true;

  const durationSeconds = Math.max(1, Math.round((Date.now() - callState.startedAt) / 1000));
  const transcriptText = callState.history
    .map((m) => `${m.role === 'agent' ? 'AI' : `Caller (${callState.callerId})`}: ${stripVoiceAudioTags(m.text)}`)
    .join('\n');
  const summaryText =
    callState.history.length > 0
      ? `Caller ${callState.callerId} called Ext ${callState.extension}. Turns: ${callState.history.length}. Last AI reply: ${
          stripVoiceAudioTags(callState.history[callState.history.length - 1].text)
        }`
      : `Call connected from ${callState.callerId} to Ext ${callState.extension} with no speech detected.`;

  try {
    let recordingUrl = null;
    if (Array.isArray(callState.recordedChunks) && callState.recordedChunks.length > 0) {
      const recDir = path.join(process.cwd(), 'public', 'recordings');
      fs.mkdirSync(recDir, { recursive: true });
      const totalLen = callState.recordedChunks.reduce((acc, c) => acc + c.length, 0);
      const mergedPcm = new Int16Array(totalLen);
      let offset = 0;
      for (const ch of callState.recordedChunks) {
        mergedPcm.set(ch, offset);
        offset += ch.length;
      }
      const wavBuf = buildWavFromPcm16(mergedPcm, 8000);
      const fileName = `rec-${callState.dbCallId || Date.now()}.wav`;
      fs.writeFileSync(path.join(recDir, fileName), wavBuf);
      recordingUrl = `/api/org/recordings/${fileName}`;
    }

    const hadAiConversation =
      durationSeconds > 0 &&
      (Number(callState.rtpPacketsOut) > 0 || (Array.isArray(callState.history) && callState.history.length > 0));

    let billingCfg = null;
    if (prismaClient.billingConfig?.findFirst) {
      try {
        billingCfg = await prismaClient.billingConfig.findFirst({
          select: { customerPricePerMinute: true, providerCostPerMinute: true },
        });
      } catch {
        billingCfg = null;
      }
    }

    const usageStats = callState.apiUsage || {};
    const estimatedApiCost = hadAiConversation
      ? estimateCallApiCost({
          engine: usageStats.engine || callState.voiceEngine || 'cascade',
          model: usageStats.model || callState.realtimeConfig?.model || '',
          durationSeconds,
          inputTokens: Number(usageStats.inputTokens || 0),
          outputTokens: Number(usageStats.outputTokens || 0),
          textInputTokens: Number(usageStats.textInputTokens || 0),
          audioInputTokens: Number(usageStats.audioInputTokens || 0),
          textOutputTokens: Number(usageStats.textOutputTokens || 0),
          audioOutputTokens: Number(usageStats.audioOutputTokens || 0),
          sttSeconds: Number(usageStats.sttSeconds || 0),
          ttsChars: Number(usageStats.ttsChars || 0),
          overrideCostPerMinuteNpr: Number(billingCfg?.providerCostPerMinute || 0),
        })
      : { usd: 0, npr: 0, usdToNpr: 136, source: 'no-ai-audio' };
    callState.estimatedApiCost = estimatedApiCost;

    await prismaClient.call.update({
      where: { id: callState.dbCallId },
      data: {
        status: callState.voicemailLeft ? 'VOICEMAIL' : 'COMPLETED',
        durationSeconds,
        transcriptText: transcriptText || null,
        summaryText,
        recordingUrl: recordingUrl || undefined,
        ...(callState.failureReason ? { failureReason: callState.failureReason } : {}),
        providerMetadata: buildCallMetadata(callState),
        endedAt: new Date(),
      },
    });
    console.log(
      `[DB] Saved Call Summary & Transcript for ${callState.callId} (${durationSeconds}s, Est API Cost: Rs ${estimatedApiCost.npr})`
    );

    // Automatic Round-up Call Minute & Balance Deduction (per-org custom Rs/min rate)
    if (
      hadAiConversation &&
      callState.organizationId &&
      callState.dbCallId &&
      prismaClient?.organizationBalance &&
      prismaClient?.usageRecord
    ) {
      try {
        const alreadyBilled = await prismaClient.usageRecord.findFirst({
          where: { callId: callState.dbCallId },
          select: { id: true },
        });
        if (!alreadyBilled) {
          const billedMinutes = Math.max(1, Math.ceil(durationSeconds / 60));
          const [activePkg, currentBal] = await Promise.all([
            prismaClient.packageAssignment?.findFirst
              ? prismaClient.packageAssignment.findFirst({
                  where: { organizationId: callState.organizationId, status: 'ACTIVE' },
                  orderBy: { purchasedAt: 'desc' },
                  select: { ratePerMinuteAtPurchase: true },
                })
              : null,
            prismaClient.organizationBalance.findUnique({
              where: { organizationId: callState.organizationId },
              select: { remainingMinutes: true },
            }),
          ]);
          const ratePerMin =
            (activePkg?.ratePerMinuteAtPurchase && activePkg.ratePerMinuteAtPurchase > 0
              ? activePkg.ratePerMinuteAtPurchase
              : null) ??
            billingCfg?.customerPricePerMinute ??
            8;
          const prevRemaining = currentBal?.remainingMinutes ?? 0;
          const deductAmount = Math.min(prevRemaining, billedMinutes);
          const nextRemaining = Math.max(0, prevRemaining - billedMinutes);
          const costAmount = Number((billedMinutes * ratePerMin).toFixed(2));

          if (deductAmount > 0 && prismaClient.organizationBalance.updateMany) {
            await prismaClient.organizationBalance.updateMany({
              where: { organizationId: callState.organizationId, remainingMinutes: { gte: deductAmount } },
              data: { remainingMinutes: { decrement: deductAmount } },
            });
          } else if (prevRemaining > 0 && prismaClient.organizationBalance.update) {
            await prismaClient.organizationBalance.update({
              where: { organizationId: callState.organizationId },
              data: { remainingMinutes: 0 },
            });
          }

          await prismaClient.usageRecord.create({
            data: {
              organizationId: callState.organizationId,
              callId: callState.dbCallId,
              billableMinutes: billedMinutes,
              providerCost: estimatedApiCost.npr,
              customerPrice: costAmount,
            },
          });

          if (prismaClient.call?.update) {
            await prismaClient.call
              .update({
                where: { id: callState.dbCallId },
                data: {
                  billableMinutes: billedMinutes,
                  costNPR: costAmount,
                },
              })
              .catch(() => {});
          }

          if (prismaClient.billingTransaction?.create) {
            await prismaClient.billingTransaction.create({
              data: {
                organizationId: callState.organizationId,
                type: 'DEDUCTION',
                minutes: -billedMinutes,
                balanceAfter: nextRemaining,
                description: `AI Voice Call (${durationSeconds}s -> ${billedMinutes} min @ Rs ${ratePerMin}/min)`,
                referenceId: callState.dbCallId,
              },
            });
          }
          console.log(
            `[BILLING] Deducted ${billedMinutes} min (Rs ${costAmount}) for ${callState.organizationId}; remaining: ${nextRemaining} min`
          );
        }
      } catch (billErr) {
        console.error('[BILLING] Failed to deduct call minutes:', billErr.message);
      }
    }

    // AI Auto-CRM Sync: Contact + Call Note + Automatic Support Ticket
    if (callState.organizationId && callState.callerId && callState.callerId !== 'Unknown') {
      const cleanDigits = String(callState.callerId).replace(/\D/g, '');
      const tail = cleanDigits.length > 9 ? cleanDigits.slice(-9) : cleanDigits;
      const existingContacts = await prismaClient.crmContact.findMany({
        where: { organizationId: callState.organizationId },
      });
      let contact = existingContacts.find((c) => {
        const cDigits = String(c.phone || '').replace(/\D/g, '');
        return c.phone === callState.callerId || (tail && cDigits.endsWith(tail));
      });
      if (!contact) {
        contact = await prismaClient.crmContact.create({
          data: {
            organizationId: callState.organizationId,
            name: `Caller ${callState.callerId}`,
            phone: String(callState.callerId),
          },
        });
      }

      const orgUser = await prismaClient.user.findFirst({
        where: { organizationId: callState.organizationId },
        select: { id: true },
      });
      if (orgUser) {
        await prismaClient.crmNote.create({
          data: {
            organizationId: callState.organizationId,
            contactId: contact.id,
            authorId: orgUser.id,
            content: `[AI Call Summary • ${durationSeconds}s] ${summaryText}`,
          },
        });
      }

      const combinedText = `${transcriptText} ${summaryText}`.toLowerCase();

      // Update AI Cold Calling Lead & Campaign if this call belongs to a cold calling campaign
      if (callState.coldCallLeadId) {
        let outcome = 'NO_ANSWER';
        if (callState.history.length > 1 || durationSeconds >= 12) {
          if (
            combinedText.includes('[transfer:') ||
            combinedText.includes('interested') ||
            combinedText.includes('yes') ||
            combinedText.includes('चाहियो') ||
            combinedText.includes('मिल्छ') ||
            combinedText.includes('पठाउनुस्')
          ) {
            outcome = 'HOT_LEAD';
          } else if (
            combinedText.includes('busy') ||
            combinedText.includes('call later') ||
            combinedText.includes('व्यस्त') ||
            combinedText.includes('पछि')
          ) {
            outcome = 'CALLBACK';
          } else {
            outcome = 'NOT_INTERESTED';
          }
        }
        await prismaClient.coldCallLead.update({
          where: { id: callState.coldCallLeadId },
          data: {
            status: 'COMPLETED',
            outcome,
            aiSummary: summaryText,
            transcript: transcriptText || null,
          },
        }).catch(() => {});

        if (callState.campaignId) {
          await prismaClient.campaign.update({
            where: { id: callState.campaignId },
            data: {
              processedCount: { increment: 1 },
              ...(outcome === 'HOT_LEAD' || outcome === 'CALLBACK'
                ? { successCount: { increment: 1 } }
                : {}),
            },
          }).catch(() => {});
        }
      }

      if (
        combinedText.includes('complaint') ||
        combinedText.includes('issue') ||
        combinedText.includes('problem') ||
        combinedText.includes('callback') ||
        combinedText.includes('समस्या') ||
        combinedText.includes('गुनासो')
      ) {
        await prismaClient.crmTicket.create({
          data: {
            organizationId: callState.organizationId,
            contactId: contact.id,
            title: `Follow-up from call with ${contact.name}`,
            description: summaryText,
            status: 'OPEN',
            priority: 'MEDIUM',
          },
        });
      }

      if (hadAiConversation && (transcriptText || summaryText)) {
        void sendCallWebhook({
          callId: String(callState.dbCallId || callState.callId || `call-${Date.now()}`),
          organizationId: callState.organizationId,
          transcript: transcriptText || summaryText,
          phone: String(callState.callerId || ''),
          title: `Voice Call (${callState.callerId})`,
          metadata: {
            dbCallId: callState.dbCallId,
            extension: callState.extension || null,
            durationSeconds,
          },
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.error('[DB] Failed to save call summary:', err.message);
  }
}

function sendSipRefer(callState, targetExtension) {
  const pabxIp = callState.pabxIp;
  const pabxPort = callState.pabxPort;
  const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
  const referMsg = [
    `REFER sip:${callState.callerId}@${pabxIp}:${pabxPort} SIP/2.0`,
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=${branch};rport`,
    'Max-Forwards: 70',
    `From: ${callState.localToHeader}`,
    `To: ${callState.remoteFromHeader}`,
    `Call-ID: ${callState.callId}`,
    `CSeq: ${callState.localCseq++} REFER`,
    `Refer-To: <sip:${targetExtension}@${pabxIp}>`,
    `Referred-By: <sip:nexus@${LOCAL_IP}:${SIP_PORT}>`,
    'Content-Length: 0',
    '',
    '',
  ].join('\r\n');

  sipServer.send(referMsg, pabxPort, pabxIp, (err) => {
    if (err) console.error('[SIP REFER] Error:', err.message);
    else console.log(`[SIP] Sent REFER to ${pabxIp}:${pabxPort} -> Ext ${targetExtension}`);
  });
}

function sendSipBye(callState) {
  if (!callState || callState.closed) return;
  callState.closed = true;
  if (callState.greetingTimer) {
    clearTimeout(callState.greetingTimer);
    callState.greetingTimer = null;
  }
  if (callState.rtpWatchTimer) {
    clearTimeout(callState.rtpWatchTimer);
    callState.rtpWatchTimer = null;
  }
  if (callState.callGuardTimer) {
    clearInterval(callState.callGuardTimer);
    callState.callGuardTimer = null;
  }
  const pabxIp = callState.pabxIp;
  const pabxPort = callState.pabxPort || 5060;
  const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
  const isOutbound = String(callState.callId || '').startsWith('out-');
  const byeMsg = [
    `BYE sip:${callState.callerId}@${pabxIp}:${pabxPort} SIP/2.0`,
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=${branch};rport`,
    'Max-Forwards: 70',
    `From: ${isOutbound ? callState.remoteFromHeader : callState.localToHeader}`,
    `To: ${isOutbound ? callState.localToHeader : callState.remoteFromHeader}`,
    `Call-ID: ${callState.callId}`,
    `CSeq: ${callState.localCseq++} BYE`,
    'Content-Length: 0',
    '',
    '',
  ].join('\r\n');

  sipServer.send(byeMsg, pabxPort, pabxIp, (err) => {
    if (err) console.error('[SIP BYE OUT] Error:', err.message);
    else console.log(`[SIP] Sent BYE to ${pabxIp}:${pabxPort} for ${callState.callId}`);
  });

  stopVoiceEngine(callState);
  closeBrowserAudioListeners(callState);

  if (callState.supervisorRtpSocket) {
    try {
      callState.supervisorRtpSocket.close();
    } catch {
      // ignore
    }
  }
  try {
    callState.rtpSocket.close();
  } catch {
    // ignore
  }
  activeCalls.delete(callState.callId);
  void finalizeCallRecord(callState);
}

async function initiateSupervisorBridge(parentCallState, supervisorExtension, mode) {
  if (!supervisorExtension || !parentCallState.organizationId) {
    return { bridged: false, reason: 'No supervisor extension selected' };
  }
  const trunk = await prisma.organizationSipTrunk.findFirst({
    where: { organizationId: parentCallState.organizationId, status: 'ACTIVE' },
    orderBy: { updatedAt: 'desc' },
  });
  if (!trunk) {
    return { bridged: false, reason: 'No active SIP Trunk found for supervisor bridge' };
  }

  const supCallId = `sup-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@${LOCAL_IP}`;
  const fromTag = crypto.randomBytes(4).toString('hex');
  const { rtpSocket: supRtpSocket, rtpPort: supRtpPort } = await bindAvailableRtpSocket(trunk);

  parentCallState.supervisorRtpSocket = supRtpSocket;
  parentCallState.supervisorRtpPort = null;
  parentCallState.supervisorRtpIp = trunk.host;
  parentCallState.supervisorExtension = supervisorExtension;

  // In BARGE mode, forward Supervisor SIP phone RTP audio back into caller's live RTP stream
  supRtpSocket.on('message', (rtpPacket) => {
    if (
      parentCallState.closed ||
      parentCallState.interceptMode !== 'BARGE' ||
      !parentCallState.remoteRtpIp ||
      !parentCallState.remoteRtpPort
    ) {
      return;
    }
    parentCallState.rtpSocket.send(
      rtpPacket,
      parentCallState.remoteRtpPort,
      parentCallState.remoteRtpIp
    );
  });

  pendingSupervisorLegs.set(supCallId, {
    parentCallId: parentCallState.callId,
    trunk,
    dialNumber: supervisorExtension,
    rtpPort: supRtpPort,
    fromTag,
    cseq: 1,
    rtpSocket: supRtpSocket,
    mode,
  });

  const inviteMsg = buildOutboundInvite({
    trunk,
    dialNumber: supervisorExtension,
    rtpPort: supRtpPort,
    callId: supCallId,
    cseqNum: 1,
    fromTag,
  });
  sipServer.send(inviteMsg, trunk.port || 5060, trunk.host);
  console.log(`[SIP 3-WAY] Dialing supervisor Ext ${supervisorExtension} (${mode}) -> ${supCallId}`);
  return { bridged: true, supervisorCallId: supCallId };
}

function attachRtpVadHandler(rtpSocket, callState) {
  let speechActive = false;
  let silenceFrames = 0;
  let utteranceChunks = [];
  let symmetricLearned = false;

  rtpSocket.on('message', (rtpPacket, rtpRinfo) => {
    if (callState.closed || rtpPacket.length <= 12) return;
    callState.rtpPacketsIn = (callState.rtpPacketsIn || 0) + 1;
    if (callState.rtpPacketsIn === 1) {
      appendCallEvent(
        callState,
        'RTP_INBOUND_FIRST',
        'info',
        `First caller RTP packet received from ${rtpRinfo?.address || callState.remoteRtpIp}:${rtpRinfo?.port || callState.remoteRtpPort}`
      );
    }

    // Symmetric RTP (RFC 4961): learn actual remote NAT IP:port from incoming media packets
    if (
      !symmetricLearned &&
      rtpRinfo &&
      rtpRinfo.address &&
      rtpRinfo.port > 0 &&
      (!callState.remoteRtpIp ||
        !callState.remoteRtpPort ||
        isPrivateOrVirtualIpv4(callState.remoteRtpIp) ||
        rtpRinfo.address !== callState.remoteRtpIp ||
        rtpRinfo.port !== callState.remoteRtpPort)
    ) {
      symmetricLearned = true;
      if (callState.remoteRtpIp !== rtpRinfo.address || callState.remoteRtpPort !== rtpRinfo.port) {
        console.log(
          `[RTP ${callState.callId}] Symmetric RTP target updated: ${callState.remoteRtpIp}:${callState.remoteRtpPort} -> ${rtpRinfo.address}:${rtpRinfo.port}`
        );
        appendCallEvent(
          callState,
          'RTP_SYMMETRIC_LEARNED',
          'info',
          `Symmetric RTP updated ${callState.remoteRtpIp}:${callState.remoteRtpPort} -> ${rtpRinfo.address}:${rtpRinfo.port}`
        );
        callState.remoteRtpIp = rtpRinfo.address;
        callState.remoteRtpPort = rtpRinfo.port;
      }
    }

    // Live 3-Way RTP Mirroring: forward caller RTP audio directly to Supervisor SIP leg
    if (
      callState.supervisorRtpSocket &&
      callState.supervisorRtpIp &&
      callState.supervisorRtpPort &&
      (callState.interceptMode === 'LISTEN' ||
        callState.interceptMode === 'WHISPER' ||
        callState.interceptMode === 'BARGE')
    ) {
      callState.supervisorRtpSocket.send(
        rtpPacket,
        callState.supervisorRtpPort,
        callState.supervisorRtpIp
      );
    }

    const payloadType = rtpPacket[1] & 0x7f;
    if (payloadType !== 0 && payloadType !== 8) return; // Ignore DTMF 101 etc.

    const payload = rtpPacket.slice(12);
    const pcm = payloadType === 8 ? alaw.decode(payload) : mulaw.decode(payload);

    emitBrowserAudioFrame(callState, pcm, 'caller');
    recordCallPcmChunk(callState, pcm);

    // Voice recording handled via recordCallPcmChunk above (auto-records both Caller & AI audio)

    // RapidX engine streams all caller audio; turn detection and barge-in happen in the engine.
    if (callState.rapidx) {
      callState.rapidx.pushCallerPcm(pcm);
      return;
    }

    if (callState.isSpeaking || callState.processingTurn) {
      return;
    }

    const rms = computeRms(pcm);

    if (rms > 450) {
      callState.lastSpeechAt = Date.now();
      speechActive = true;
      silenceFrames = 0;
      utteranceChunks.push(pcm);
    } else if (speechActive) {
      utteranceChunks.push(pcm);
      silenceFrames += 1;
      if (silenceFrames >= 30) {
        const captured = utteranceChunks;
        speechActive = false;
        silenceFrames = 0;
        utteranceChunks = [];
        if (captured.length >= 16) {
          if (callState.voicemailMode) callState.voicemailLeft = true;
          handleCallerUtterance(callState, captured);
        }
      }
    }
  });
}

function negotiateCodecPayloadType(remotePayloadTypes, preferredCodec) {
  const preferPcma = String(preferredCodec || '').toUpperCase() === 'PCMA';
  if (preferPcma) {
    if (remotePayloadTypes.includes(8)) return 8;
    if (remotePayloadTypes.includes(0)) return 0;
    return 8;
  }
  if (remotePayloadTypes.includes(0)) return 0;
  if (remotePayloadTypes.includes(8)) return 8;
  return 0;
}

function buildOutboundInvite({ trunk, dialNumber, rtpPort, callId, cseqNum, fromTag, authHeader = null }) {
  const host = trunk.host;
  const port = trunk.port || 5060;
  const fromUser = trunk.username || 'nexus';
  const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
  const sdp = buildSdp(rtpPort, trunk.audioCodec || 'PCMU');

  const lines = [
    `INVITE sip:${dialNumber}@${host}:${port} SIP/2.0`,
    `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=${branch};rport`,
    'Max-Forwards: 70',
    `From: <sip:${fromUser}@${host}>;tag=${fromTag}`,
    `To: <sip:${dialNumber}@${host}:${port}>`,
    `Call-ID: ${callId}`,
    `CSeq: ${cseqNum} INVITE`,
    `Contact: <sip:${fromUser}@${LOCAL_IP}:${SIP_PORT}>`,
    'User-Agent: Nexus-Voice-AI/1.0',
    'Content-Type: application/sdp',
  ];
  if (authHeader) lines.push(authHeader);
  lines.push(`Content-Length: ${Buffer.byteLength(sdp, 'utf8')}`, '', sdp);
  return lines.join('\r\n');
}

function buildDigestAuthHeader(headerName, username, password, method, uri, challenge) {
  const cleanUser = String(username || '').trim();
  const cleanPass = String(password || '').trim();
  const ha1 = md5(`${cleanUser}:${challenge.realm}:${cleanPass}`);
  const ha2 = md5(`${method}:${uri}`);
  const cnonce = crypto.randomBytes(4).toString('hex');
  const nc = '00000001';
  const responseHash = challenge.qop
    ? md5(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${challenge.qop}:${ha2}`)
    : md5(`${ha1}:${challenge.nonce}:${ha2}`);

  return `${headerName}: Digest username="${cleanUser}", realm="${challenge.realm}", nonce="${challenge.nonce}", uri="${uri}", response="${responseHash}", algorithm=MD5${
    challenge.qop ? `, qop=${challenge.qop}, nc=${nc}, cnonce="${cnonce}"` : ''
  }${challenge.opaque ? `, opaque="${challenge.opaque}"` : ''}`;
}

async function initiateOutboundCall({ dialNumber, toNumber, organizationId, script, coldCallLeadId, campaignId, systemContext }) {
  const trunk = organizationId
    ? await prisma.organizationSipTrunk.findFirst({
        where: { organizationId, status: 'ACTIVE' },
        include: { organization: true },
        orderBy: { updatedAt: 'desc' },
      })
    : await prisma.organizationSipTrunk.findFirst({
        where: { status: 'ACTIVE' },
        include: { organization: true },
        orderBy: { updatedAt: 'desc' },
      });

  if (!trunk) {
    throw new Error('No active SIP Trunk configured for outbound calling');
  }

  const resolvedEngine = await resolveVoiceEngine({ prisma, trunk, decrypt: safeDecrypt });
  const callId = `out-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@${LOCAL_IP}`;
  const fromTag = crypto.randomBytes(4).toString('hex');
  const { rtpSocket, rtpPort } = await bindAvailableRtpSocket(trunk);

  const [kbs, primaryAgent, extensions] = await Promise.all([
    prisma.knowledgeBase.findMany({
      where: { organizationId: trunk.organizationId },
      select: { content: true },
    }),
    prisma.aIAgent.findFirst({
      where: { organizationId: trunk.organizationId },
      orderBy: { createdAt: 'asc' },
      select: { greeting: true, systemPrompt: true },
    }),
    prisma.officeExtension.findMany({
      where: { organizationId: trunk.organizationId, allowAiTransfer: true },
      orderBy: { extensionNumber: 'asc' },
      select: { extensionNumber: true, label: true, assignedName: true, status: true },
    }),
  ]);
  const kbPart = kbs.length > 0 ? 'USE THIS CONTEXT TO ANSWER:\n' + kbs.map((k) => k.content).join('\n') : '';
  const promptPart = primaryAgent?.systemPrompt ? `BEHAVIOR INSTRUCTIONS:\n${primaryAgent.systemPrompt}` : '';
  const extPart =
    extensions.length > 0
      ? 'OFFICE EXTENSIONS FOR HUMAN TRANSFER (append [TRANSFER:<ext>] if caller requests staff):\n' +
        extensions
          .map((e) => `- Ext ${e.extensionNumber}: ${e.label}${e.assignedName ? ` (${e.assignedName})` : ''} [${e.status}]`)
          .join('\n')
      : '';
  const campaignPart = systemContext ? `COLD CALL CAMPAIGN BRIEF:\n${systemContext}` : '';
  const knowledgeContext = [campaignPart, promptPart, kbPart, extPart].filter(Boolean).join('\n\n');

  const dbCall = await prisma.call.create({
    data: {
      organizationId: trunk.organizationId,
      direction: 'OUTBOUND',
    routing: { autoRecord: true },
    recordedChunks: [],
    interceptMode: 'NONE',
      fromNumber: trunk.username || 'NexusAI',
      toNumber: toNumber || dialNumber,
      status: 'INITIATED',
      providerCallId: callId,
    },
  });

  const callState = {
    callId,
    dbCallId: dbCall.id,
    coldCallLeadId: coldCallLeadId || null,
    campaignId: campaignId || null,
    trunkId: trunk.id,
    organizationId: trunk.organizationId,
    organizationName: trunk.organization?.name || 'Organization',
    knowledgeContext,
    callerId: toNumber || dialNumber,
    extension: dialNumber,
    pabxIp: trunk.host,
    pabxPort: trunk.port || 5060,
    remoteRtpIp: trunk.host,
    remoteRtpPort: null,
    codecPayloadType: 0,
    rtpSocket,
    rtpPort,
    rtpSeq: Math.floor(Math.random() * 10000),
    rtpTimestamp: Math.floor(Math.random() * 100000),
    ssrc: Math.floor(Math.random() * 0xffffffff),
    remoteFromHeader: `<sip:${trunk.username || 'nexus'}@${trunk.host}>;tag=${fromTag}`,
    localToHeader: `<sip:${dialNumber}@${trunk.host}:${trunk.port || 5060}>`,
    localCseq: 1,
    startedAt: Date.now(),
    lastSpeechAt: Date.now(),
    history: [],
    isSpeaking: false,
    processingTurn: false,
    greeted: false,
    closed: false,
    savedFinal: false,
    direction: 'OUTBOUND',
    routing: { autoRecord: true },
    recordedChunks: [],
    interceptMode: 'NONE',
    voiceEngine: resolvedEngine.engine,
    realtimeConfig: resolvedEngine.config,
    apiUsage: {
      engine: resolvedEngine.engine,
      model: resolvedEngine.config?.model || '',
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      sttSeconds: 0,
      ttsChars: 0,
      silenceFramesSaved: 0,
      audioFramesSent: 0,
    },
    initialScript: script || primaryAgent?.greeting || '',
  };

  attachRtpVadHandler(rtpSocket, callState);
  pendingOutboundCalls.set(callId, { trunk, dialNumber, rtpPort, fromTag, cseq: 1, callState });

  const inviteMsg = buildOutboundInvite({ trunk, dialNumber, rtpPort, callId, cseqNum: 1, fromTag });
  sipServer.send(inviteMsg, trunk.port || 5060, trunk.host);
  console.log(`[SIP OUTBOUND] Sending INVITE sip:${dialNumber}@${trunk.host}:${trunk.port || 5060} (${callId})`);

  return { callId, dbCallId: dbCall.id, sipDialString: `SIP/${dialNumber}@trunk` };
}

// ---------------------------------------------------------
// 6. Main SIP UDP Server Loop
// ---------------------------------------------------------
function bindUdpSocket(socket, port) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (typeof socket.removeListener === 'function') {
        socket.removeListener('error', onError);
        socket.removeListener('listening', onListening);
      }
    };
    const onError = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const onListening = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    socket.once('error', onError);
    socket.once('listening', onListening);
    try {
      socket.bind(port, onListening);
    } catch (err) {
      onError(err);
    }
  });
}

async function handleSipMessage(msg, rinfo, deps = {}) {
  const sendFn = deps.sendFn || ((payload, port, address) => sipServer.send(payload, port, address));
  const prismaClient = deps.prismaClient || prisma;
  const resolveVoiceEngineFn = deps.resolveVoiceEngineFn || resolveVoiceEngine;
  const createRtpSocketFn = deps.createRtpSocketFn || (() => dgram.createSocket('udp4'));

  const message = Buffer.isBuffer(msg) ? msg.toString('utf8') : String(msg || '');
  const firstLine = message.split(/\r?\n/)[0] || '';
  let inviteCallId = null;

  try {
    // Handle Digest Auth Challenge (401 / 407) for SIP REGISTER or Outbound INVITE
    if (firstLine.startsWith('SIP/2.0 401') || firstLine.startsWith('SIP/2.0 407')) {
      const callId = getHeader(message, 'Call-ID');
      const authLine = getHeader(message, 'WWW-Authenticate') || getHeader(message, 'Proxy-Authenticate');
      if (!authLine) return;
      const challenge = parseDigestChallenge(authLine);
      const headerName = firstLine.startsWith('SIP/2.0 407') ? 'Proxy-Authorization' : 'Authorization';

      const pendingReg = pendingRegistrations.get(callId);
      if (pendingReg) {
        const { trunk, cseq, authAttempts = 0 } = pendingReg;
        if (authAttempts >= 1) {
          pendingRegistrations.delete(callId);
          const pwdLen = String(safeDecrypt(trunk.encryptedPassword) || '').trim().length;
          console.error(
            `[SIP REGISTER] Auth rejected (401/407) for ${trunk.username}@${trunk.host} (realm=${challenge.realm || 'none'}, qop=${challenge.qop || 'none'}, pwdLen=${pwdLen}); stopping retry loop until next cycle.`
          );
          return;
        }
        const password = safeDecrypt(trunk.encryptedPassword);
        if (!password) {
          pendingRegistrations.delete(callId);
          console.error(`[SIP REGISTER] Missing or unreadable password for ${trunk.username}@${trunk.host}`);
          return;
        }
        const uri = `sip:${trunk.host}:${trunk.port || 5060}`;
        const authValue = buildDigestAuthHeader(headerName, trunk.username, password, 'REGISTER', uri, challenge);
        const nextCseq = Math.max(cseq, registerCseqMap.get(trunk.id) || 0) + 1;
        registerCseqMap.set(trunk.id, nextCseq);
        const { msg: regMsg } = buildRegisterRequest(trunk, nextCseq, authValue, callId);
        pendingRegistrations.set(callId, { trunk, cseq: nextCseq, authAttempts: authAttempts + 1, createdAt: Date.now() });
        sendFn(regMsg, trunk.port || 5060, trunk.host);
        return;
      }

      const pendingOut = pendingOutboundCalls.get(callId);
      if (pendingOut && pendingOut.trunk.username) {
        const { trunk, dialNumber, rtpPort, fromTag, cseq, authAttempts = 0 } = pendingOut;
        if (authAttempts >= 1) {
          pendingOutboundCalls.delete(callId);
          console.error(`[SIP OUTBOUND] Auth rejected (401/407) for ${dialNumber}; stopping retry loop.`);
          return;
        }
        const password = safeDecrypt(trunk.encryptedPassword);
        const uri = `sip:${dialNumber}@${trunk.host}:${trunk.port || 5060}`;
        // ACK the 401/407 before retrying INVITE
        const ackMsg = [
          `ACK ${uri} SIP/2.0`,
          `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=z9hG4bK-${crypto.randomBytes(6).toString('hex')}`,
          `From: ${getHeader(message, 'From')}`,
          `To: ${getHeader(message, 'To')}`,
          `Call-ID: ${callId}`,
          `CSeq: ${cseq} ACK`,
          'Content-Length: 0',
          '',
          '',
        ].join('\r\n');
        sendFn(ackMsg, trunk.port || 5060, trunk.host);

        const authValue = buildDigestAuthHeader(headerName, trunk.username, password, 'INVITE', uri, challenge);
        const nextCseq = cseq + 1;
        pendingOut.cseq = nextCseq;
        const retryInvite = buildOutboundInvite({
          trunk,
          dialNumber,
          rtpPort,
          callId,
          cseqNum: nextCseq,
          fromTag,
          authHeader: authValue,
        });
        sendFn(retryInvite, trunk.port || 5060, trunk.host);
      }

      const pendingSup = pendingSupervisorLegs.get(callId);
      if (pendingSup && pendingSup.trunk.username) {
        const { trunk, dialNumber, rtpPort, fromTag, cseq } = pendingSup;
        const password = safeDecrypt(trunk.encryptedPassword);
        const uri = `sip:${dialNumber}@${trunk.host}:${trunk.port || 5060}`;
        const ackMsg = [
          `ACK ${uri} SIP/2.0`,
          `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=z9hG4bK-${crypto.randomBytes(6).toString('hex')}`,
          `From: ${getHeader(message, 'From')}`,
          `To: ${getHeader(message, 'To')}`,
          `Call-ID: ${callId}`,
          `CSeq: ${cseq} ACK`,
          'Content-Length: 0',
          '',
          '',
        ].join('\r\n');
        sendFn(ackMsg, trunk.port || 5060, trunk.host);

        const authValue = buildDigestAuthHeader(headerName, trunk.username, password, 'INVITE', uri, challenge);
        const nextCseq = cseq + 1;
        pendingSup.cseq = nextCseq;
        const retrySupInvite = buildOutboundInvite({
          trunk,
          dialNumber,
          rtpPort,
          callId,
          cseqNum: nextCseq,
          fromTag,
          authHeader: authValue,
        });
        sendFn(retrySupInvite, trunk.port || 5060, trunk.host);
      }
      return;
    }

    if (firstLine.startsWith('SIP/2.0 200') && getHeader(message, 'CSeq').includes('REGISTER')) {
      const callId = getHeader(message, 'Call-ID');
      const pending = pendingRegistrations.get(callId);
      if (pending) {
        console.log(`[SIP REGISTER] Registered ${pending.trunk.username}@${pending.trunk.host}`);
        if (!global.__activeSipRegistrations) global.__activeSipRegistrations = new Map();
        global.__activeSipRegistrations.set(`${pending.trunk.username}@${pending.trunk.host}`, {
          host: pending.trunk.host,
          port: pending.trunk.port || 5060,
          username: pending.trunk.username,
          lastRegisteredAt: Date.now(),
        });
        pendingRegistrations.delete(callId);
      }
      return;
    }

    // Handle 200 OK for Outbound INVITE or Supervisor 3-Way INVITE
    if (firstLine.startsWith('SIP/2.0 200') && getHeader(message, 'CSeq').includes('INVITE')) {
      const callId = getHeader(message, 'Call-ID');
      const pendingSup = pendingSupervisorLegs.get(callId);
      if (pendingSup) {
        pendingSupervisorLegs.delete(callId);
        const { parentCallId, trunk, dialNumber, cseq } = pendingSup;
        const sdpInfo = parseSdp(message);
        const parentCall = activeCalls.get(parentCallId);
        if (parentCall && !parentCall.closed) {
          parentCall.supervisorRtpIp = sdpInfo.remoteIp || trunk.host;
          parentCall.supervisorRtpPort = sdpInfo.remotePort;
        }
        const uri = `sip:${dialNumber}@${trunk.host}:${trunk.port || 5060}`;
        const ackMsg = [
          `ACK ${uri} SIP/2.0`,
          `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=z9hG4bK-${crypto.randomBytes(6).toString('hex')}`,
          `From: ${getHeader(message, 'From')}`,
          `To: ${getHeader(message, 'To')}`,
          `Call-ID: ${callId}`,
          `CSeq: ${cseq} ACK`,
          'Content-Length: 0',
          '',
          '',
        ].join('\r\n');
        sendFn(ackMsg, trunk.port || 5060, trunk.host);
        console.log(`[SIP 3-WAY] Supervisor Ext ${dialNumber} answered & linked to ${parentCallId}`);
        return;
      }

      const pendingOut = pendingOutboundCalls.get(callId);
      if (pendingOut) {
        pendingOutboundCalls.delete(callId);
        const { trunk, dialNumber, cseq, callState } = pendingOut;
        const sdpInfo = parseSdp(message);
        callState.remoteRtpIp = sdpInfo.remoteIp || trunk.host;
        callState.remoteRtpPort = sdpInfo.remotePort;
        callState.codecPayloadType = negotiateCodecPayloadType(sdpInfo.payloadTypes, trunk.audioCodec);
        callState.localToHeader = getHeader(message, 'To') || callState.localToHeader;
        activeCalls.set(callId, callState);

        const uri = `sip:${dialNumber}@${trunk.host}:${trunk.port || 5060}`;
        const ackMsg = [
          `ACK ${uri} SIP/2.0`,
          `Via: SIP/2.0/UDP ${LOCAL_IP}:${SIP_PORT};branch=z9hG4bK-${crypto.randomBytes(6).toString('hex')}`,
          `From: ${getHeader(message, 'From')}`,
          `To: ${getHeader(message, 'To')}`,
          `Call-ID: ${callId}`,
          `CSeq: ${cseq} ACK`,
          'Content-Length: 0',
          '',
          '',
        ].join('\r\n');
        sendFn(ackMsg, trunk.port || 5060, trunk.host);

        if (callState.dbCallId) {
          prismaClient.call.update({ where: { id: callState.dbCallId }, data: { status: 'ANSWERED' } }).catch(() => {});
        }

        callState.greeted = true;
        const greeting =
          callState.initialScript ||
          `नमस्ते, म ${callState.organizationName} बाट बोल्दै छु। के हजुरसँग एक मिनेट समय छ?`;
        if (callState.voiceEngine === ENGINES.RAPIDX) {
          startRapidXEngine(callState, greeting);
        } else {
          callState.history.push({ role: 'agent', text: greeting });
          speakTextToCall(callState, greeting);
        }
      }
      return;
    }

    // Handle SIP OPTIONS (PABX Peer Monitoring / Keepalive)
    if (firstLine.startsWith('OPTIONS ')) {
      const okRes = buildSipResponse(200, 'OK', message, ['Accept: application/sdp'], '', { rinfo });
      sendFn(okRes, rinfo.port, rinfo.address);
      return;
    }

    // Handle CANCEL for an in-flight INVITE
    if (firstLine.startsWith('CANCEL ')) {
      const callId = getHeader(message, 'Call-ID');
      const inFlight = inFlightInvites.get(callId);
      const activeCall = activeCalls.get(callId);
      const toTag = inFlight?.toTag || activeCall?.toTag;
      const contactUser = inFlight?.contactUser || activeCall?.contactUser;
      sendFn(
        buildSipResponse(200, 'OK', message, [], '', { toTag, contactUser, rinfo }),
        rinfo.port,
        rinfo.address
      );
      if (inFlight && !inFlight.cancelled) {
        inFlight.cancelled = true;
        pushGatewayLog('warn', 'SIP_CANCEL_487', `Caller cancelled INVITE ${callId} before answer`, { callId });
        if (inFlight.dbCallId && prismaClient?.call?.update) {
          prismaClient.call
            .update({
              where: { id: inFlight.dbCallId },
              data: {
                status: 'CANCELLED',
                failureReason: 'Caller cancelled / hung up while ringing (SIP 487)',
                endedAt: new Date(),
                providerMetadata: {
                  pabxIp: inFlight.rinfo?.address || null,
                  pabxPort: inFlight.rinfo?.port || null,
                  events: [
                    ...(Array.isArray(inFlight.events) ? inFlight.events : []),
                    {
                      ts: new Date().toISOString(),
                      stage: 'SIP_CANCEL_487',
                      level: 'warn',
                      message: 'Caller sent CANCEL while ringing; replied 487 Request Terminated',
                    },
                  ],
                },
              },
            })
            .catch(() => {});
        }
        if (!inFlight.finalResponseSent) {
          inFlight.finalResponseSent = true;
          sendFn(
            buildSipResponse(487, 'Request Terminated', inFlight.inviteMessage, [], '', {
              toTag: inFlight.toTag,
              contactUser: inFlight.contactUser,
              rinfo: inFlight.rinfo,
            }),
            inFlight.rinfo.port,
            inFlight.rinfo.address
          );
        }
      }
      return;
    }

    // Handle Incoming SIP INVITE
    if (firstLine.startsWith('INVITE ')) {
      const callId = getHeader(message, 'Call-ID') || `call-${Date.now()}`;
      inviteCallId = callId;
      if (activeCalls.has(callId)) return; // retransmission after answer

      const existingInFlight = inFlightInvites.get(callId);
      if (existingInFlight) {
        if (existingInFlight.ring180 && !existingInFlight.cancelled) {
          sendFn(existingInFlight.ring180, rinfo.port, rinfo.address);
        }
        return;
      }

      const toTag = `nexus-${crypto.randomBytes(4).toString('hex')}`;
      const inviteState = {
        callId,
        toTag,
        cancelled: false,
        inviteMessage: message,
        rinfo,
        ring180: null,
        contactUser: 'nexus',
        finalResponseSent: false,
        dbCallId: null,
        events: [],
      };
      inFlightInvites.set(callId, inviteState);

      let rtpSocket = null;
      try {
        const fromHeader = getHeader(message, 'From');
        const toHeader = getHeader(message, 'To');
        const callerId = extractSipUser(fromHeader);
        const toUser = extractSipUser(toHeader);
        const reqUriMatch = firstLine.match(/^INVITE\s+sip:([^@;\s>]+)/i);
        const extension = (reqUriMatch ? reqUriMatch[1] : toUser) || 'Unknown';
        const sdpInfo = parseSdp(message);

        console.log(`\n[SIP INVITE] Caller: ${callerId} -> Ext/DID: ${extension} (To: ${toUser}) from ${rinfo.address}:${rinfo.port}`);
        inviteState.events.push({
          ts: new Date().toISOString(),
          stage: 'SIP_INVITE_RECEIVED',
          level: 'info',
          message: `INVITE from ${callerId} -> ${extension} (To: ${toUser}) via ${rinfo.address}:${rinfo.port} (SDP ${sdpInfo.remoteIp || 'none'}:${sdpInfo.remotePort || 0})`,
        });
        pushGatewayLog('info', 'SIP_INVITE_RECEIVED', `INVITE ${callerId} -> ${extension} from ${rinfo.address}:${rinfo.port}`, { callId });

        const orgCtx = await resolveTrunkForCall(extension, toUser, rinfo.address, prismaClient);
        if (inviteState.cancelled) return;

        const contactUser = orgCtx.trunk?.username || 'nexus';
        inviteState.contactUser = contactUser;

        if (!orgCtx.trusted) {
          const rejectMsg = `Rejected untrusted INVITE from ${rinfo.address}:${rinfo.port} (Caller: ${callerId}, To: ${extension})`;
          console.warn(`[SIP SECURITY] ${rejectMsg}`);
          pushGatewayLog('error', 'SIP_REJECTED_403', rejectMsg, { callId });
          recordGatewayWebhookEvent(prismaClient, {
            organizationId: orgCtx.organizationId || null,
            status: 'REJECTED',
            payload: {
              stage: 'SIP_REJECTED_403',
              callId,
              callerId,
              extension,
              toUser,
              remoteIp: rinfo.address,
              remotePort: rinfo.port,
              reason: rejectMsg,
            },
          });
          inviteState.finalResponseSent = true;
          sendFn(
            buildSipResponse(403, 'Forbidden', message, [], '', { toTag, contactUser, rinfo }),
            rinfo.port,
            rinfo.address
          );
          return;
        }

        // Enforce Channel Limit (maxConcurrentCalls) for the matched trunk
        if (orgCtx.trunk?.id && orgCtx.trunk.maxConcurrentCalls > 0) {
          const currentTrunkCalls = Array.from(activeCalls.values()).filter(
            (c) => c.trunkId === orgCtx.trunk.id && !c.closed
          ).length;
          if (currentTrunkCalls >= orgCtx.trunk.maxConcurrentCalls) {
            const busyMsg = `486 Busy Here: Channel limit (${orgCtx.trunk.maxConcurrentCalls}) reached for trunk ${orgCtx.trunk.providerLabel}`;
            console.warn(`[SIP] ${busyMsg}`);
            pushGatewayLog('warn', 'SIP_BUSY_486', busyMsg, { callId, organizationId: orgCtx.organizationId });
            if (orgCtx.organizationId && prismaClient?.call?.create) {
              prismaClient.call
                .create({
                  data: {
                    organizationId: orgCtx.organizationId,
                    direction: 'INBOUND',
                    fromNumber: callerId,
                    toNumber: extension,
                    status: 'BUSY',
                    failureReason: busyMsg,
                    startedAt: new Date(),
                    endedAt: new Date(),
                    providerCallId: callId,
                    providerMetadata: {
                      trunkLabel: orgCtx.trunk?.providerLabel || null,
                      pabxIp: rinfo.address,
                      pabxPort: rinfo.port,
                      events: [
                        ...inviteState.events,
                        { ts: new Date().toISOString(), stage: 'SIP_BUSY_486', level: 'warn', message: busyMsg },
                      ],
                    },
                  },
                })
                .catch(() => {});
            }
            inviteState.finalResponseSent = true;
            sendFn(
              buildSipResponse(486, 'Busy Here', message, [], '', { toTag, contactUser, rinfo }),
              rinfo.port,
              rinfo.address
            );
            return;
          }
        }

        // Send 100 Trying & 180 Ringing immediately using the transaction's single toTag
        sendFn(
          buildSipResponse(100, 'Trying', message, [], '', { contactUser, rinfo }),
          rinfo.port,
          rinfo.address
        );
        const ring180 = buildSipResponse(180, 'Ringing', message, [], '', { toTag, contactUser, rinfo });
        inviteState.ring180 = ring180;
        sendFn(ring180, rinfo.port, rinfo.address);
        inviteState.events.push({
          ts: new Date().toISOString(),
          stage: 'SIP_RINGING_180',
          level: 'info',
          message: `Sent 100 Trying & 180 Ringing (Contact sip:${contactUser}@${LOCAL_IP}:${SIP_PORT})`,
        });

        let dbCallId = null;
        if (orgCtx.organizationId) {
          try {
            const dbCall = await prismaClient.call.create({
              data: {
                organizationId: orgCtx.organizationId,
                direction: 'INBOUND',
                fromNumber: callerId,
                toNumber: extension,
                status: 'RINGING',
                startedAt: new Date(),
                providerCallId: callId,
                providerMetadata: {
                  trunkLabel: orgCtx.trunk?.providerLabel || null,
                  pabxIp: rinfo.address,
                  pabxPort: rinfo.port,
                  events: inviteState.events,
                },
              },
            });
            dbCallId = dbCall.id;
            inviteState.dbCallId = dbCallId;
          } catch (err) {
            console.error('[DB] Call create error:', err.message);
          }
        }
        if (inviteState.cancelled) return;

        const bound = await bindAvailableRtpSocket(orgCtx.trunk, createRtpSocketFn);
        const rtpPort = bound.rtpPort;
        rtpSocket = bound.rtpSocket;
        rtpSocket.on('error', (err) => {
          console.error(`[RTP ${callId}] Socket error on port ${rtpPort}:`, err.message);
          pushGatewayLog('error', 'RTP_SOCKET_ERROR', `Port ${rtpPort}: ${err.message}`, { callId });
        });

        const resolvedEngine = await resolveVoiceEngineFn({
          prisma: prismaClient,
          trunk: orgCtx.trunk,
          decrypt: safeDecrypt,
        });
        if (inviteState.cancelled) {
          try {
            rtpSocket.close();
          } catch {
            // ignore
          }
          return;
        }

        const preferredCodec = orgCtx.trunk?.audioCodec || 'PCMU';
        const ok200 = buildSipResponse(
          200,
          'OK',
          message,
          ['Content-Type: application/sdp'],
          buildSdp(rtpPort, preferredCodec, sdpInfo),
          { toTag, contactUser, rinfo }
        );
        const localToHeaderMatch = ok200.match(/^To:\s*(.+)$/im);

        const callState = {
          callId,
          dbCallId,
          toTag,
          contactUser,
          trunkId: orgCtx.trunk?.id || null,
          trunkLabel: orgCtx.trunk?.providerLabel || null,
          organizationId: orgCtx.organizationId,
          organizationName: orgCtx.organizationName,
          direction: 'INBOUND',
          voiceEngine: resolvedEngine.engine,
          realtimeConfig: resolvedEngine.config,
          agentGreeting: orgCtx.agentGreeting || '',
          routing: orgCtx.routing || {
            businessHours: null,
            afterHoursTarget: 'Voicemail',
            confidenceThreshold: 0.8,
            fallbackTarget: 'Voicemail',
            extensions: [],
            autoRecord: true,
            whisperTone: true,
          },
          interceptMode: 'NONE',
          recordedChunks: [],
          voicemailMode: false,
          voicemailLeft: false,
          knowledgeContext: orgCtx.knowledgeContext,
          callerId,
          extension,
          pabxIp: rinfo.address,
          pabxPort: rinfo.port,
          remoteRtpIp:
            sdpInfo.remoteIp && (!isPrivateOrVirtualIpv4(sdpInfo.remoteIp) || isPrivateOrVirtualIpv4(rinfo.address))
              ? sdpInfo.remoteIp
              : rinfo.address,
          remoteRtpPort: sdpInfo.remotePort,
          codecPayloadType: negotiateCodecPayloadType(sdpInfo.payloadTypes, preferredCodec),
          rtpSocket,
          rtpPort,
          rtpPacketsIn: 0,
          rtpPacketsOut: 0,
          failureReason: null,
          events: [...inviteState.events],
          rtpSeq: Math.floor(Math.random() * 10000),
          rtpTimestamp: Math.floor(Math.random() * 100000),
          ssrc: Math.floor(Math.random() * 0xffffffff),
          remoteFromHeader: fromHeader,
          localToHeader: localToHeaderMatch ? localToHeaderMatch[1].trim() : toHeader,
          localCseq: 1,
          startedAt: Date.now(),
          lastSpeechAt: Date.now(),
          history: [],
          isSpeaking: false,
          processingTurn: false,
          greeted: false,
          closed: false,
          savedFinal: false,
          greetingTimer: null,
          rtpWatchTimer: null,
          callGuardTimer: null,
          apiUsage: {
            engine: resolvedEngine.engine,
            model: resolvedEngine.config?.model || '',
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            sttSeconds: 0,
            ttsChars: 0,
            silenceFramesSaved: 0,
            audioFramesSent: 0,
          },
        };

        const runInitialInboundStep = async () => {
          if (callState.greetingTimer) {
            clearTimeout(callState.greetingTimer);
            callState.greetingTimer = null;
          }
          if (callState.greeted || callState.closed) return;
          callState.greeted = true;
          const bh = isWithinBusinessHours(
            callState.routing?.businessHours,
            callState.routing?.calendarKbContent,
            callState.routing?.officeSchedule
          );
          if (!bh.isOpen) {
            const afterTarget = callState.routing?.afterHoursTarget || 'Voicemail';
            const transferExt = resolveTargetExtensionNumber(
              afterTarget,
              callState.routing?.extensions || []
            );
            if (transferExt) {
              // Do not open an expensive Gemini Live session just to read a fixed transfer announcement
              const msgAfter = `नमस्ते, ${orgCtx.organizationName} मा फोन गर्नुभएकोमा धन्यवाद। कार्यालय समय ${spokenTimeNe(bh.start)}देखि ${spokenTimeNe(bh.end)}सम्म मात्र हो। तपाईंको कल अफ-आवर डेस्कमा पठाइँदैछ।`;
              callState.history.push({ role: 'agent', text: msgAfter });
              await speakTextToCall(callState, msgAfter, { cacheable: true });
              sendSipRefer(callState, transferExt);
              return;
            }
            callState.voicemailMode = true;
            const vmPrompt =
              bh.reason === 'HOLIDAY'
                ? `आज ${bh.holidayName || 'सार्वजनिक बिदा'} को कारण ${orgCtx.organizationName} बन्द छ। यदि तपाईंलाई कुनै जानकारी चाहिएको छ भने कृपया सोध्नुहोस्।`
                : bh.reason === 'WEEKLY_CLOSED'
                  ? `आज साप्ताहिक बिदाको दिन भएकाले ${orgCtx.organizationName} बन्द छ। यदि तपाईंलाई कुनै जानकारी चाहिएको छ भने कृपया सोध्नुहोस्।`
                  : `नमस्ते, ${orgCtx.organizationName} मा फोन गर्नुभएकोमा धन्यवाद। हाल कार्यालय बन्द छ। कार्यालय समय ${spokenTimeNe(bh.start)}देखि ${spokenTimeNe(bh.end)}सम्म हो। यदि तपाईंलाई कुनै जानकारी चाहिएको छ भने कृपया सोध्नुहोस्।`;
            if (callState.voiceEngine === ENGINES.RAPIDX) {
              startRapidXEngine(callState, vmPrompt);
              return;
            }
            callState.history.push({ role: 'agent', text: vmPrompt });
            await speakTextToCall(callState, vmPrompt, { cacheable: true });
            return;
          }

          const greeting =
            sanitizeGreetingForSpeech(callState.agentGreeting) ||
            `नमस्ते, म ${orgCtx.organizationName} को एआई सहायक हुँ। म तपाईंलाई कसरी सहयोग गर्न सक्छु?`;
          if (callState.voiceEngine === ENGINES.RAPIDX) {
            startRapidXEngine(callState, greeting);
            return;
          }
          callState.history.push({ role: 'agent', text: greeting });
          await speakTextToCall(callState, greeting, { cacheable: true });
        };
        callState.runInitialInboundStep = runInitialInboundStep;

        attachRtpVadHandler(rtpSocket, callState);

        if (inviteState.cancelled) {
          try {
            rtpSocket.close();
          } catch {
            // ignore
          }
          return;
        }

        inviteState.finalResponseSent = true;
        activeCalls.set(callId, callState);
        sendFn(ok200, rinfo.port, rinfo.address);
        console.log(`[SIP] Answered ${callId} on RTP port ${rtpPort} -> Org: ${orgCtx.organizationName}`);
        appendCallEvent(
          callState,
          'SIP_ANSWERED_200',
          'info',
          `Sent 200 OK (local RTP ${LOCAL_IP}:${rtpPort}, remote RTP ${callState.remoteRtpIp}:${callState.remoteRtpPort}, engine: ${callState.voiceEngine})`
        );
        persistCallSnapshot(callState, prismaClient, {
          status: 'ANSWERED',
          answeredAt: new Date(),
        });

        // Fallback greeting if ACK arrives or after 400ms
        callState.greetingTimer = setTimeout(() => {
          void runInitialInboundStep();
        }, 400);
        if (typeof callState.greetingTimer.unref === 'function') {
          callState.greetingTimer.unref();
        }

        // Diagnostic check 4s after pickup: detect silent firewall/NAT RTP drops
        callState.rtpWatchTimer = setTimeout(() => {
          if (callState.closed) return;
          if ((callState.rtpPacketsIn || 0) === 0) {
            appendCallEvent(
              callState,
              'RTP_NO_INBOUND_AUDIO',
              'warn',
              `No incoming RTP audio arrived on UDP ${rtpPort} within 4s (check router/firewall RTP ports ${orgCtx.trunk?.rtpPortRange || '10000-20000'})`
            );
            persistCallSnapshot(callState, prismaClient);
          }
        }, 4000);
        if (typeof callState.rtpWatchTimer.unref === 'function') {
          callState.rtpWatchTimer.unref();
        }

        // Idle-silence & max-call-duration guard so hung calls never drain Gemini credits indefinitely
        const maxCallMs = parseInt(process.env.SIP_MAX_CALL_MS || '300000', 10) || 300000;
        const idleHangupMs = parseInt(process.env.SIP_IDLE_HANGUP_MS || '45000', 10) || 45000;
        if (typeof setInterval === 'function') {
          callState.callGuardTimer = setInterval(() => {
            if (callState.closed) {
              clearInterval(callState.callGuardTimer);
              callState.callGuardTimer = null;
              return;
            }
            const now = Date.now();
            const elapsed = now - callState.startedAt;
            const idleFor = now - (callState.lastSpeechAt || callState.startedAt);
            if (elapsed >= maxCallMs) {
              appendCallEvent(callState, 'CALL_MAX_DURATION_TIMEOUT', 'warn', `Max call limit (${Math.round(maxCallMs / 1000)}s) reached; hanging up to prevent excess API spend`);
              sendSipBye(callState);
            } else if (elapsed >= 25000 && idleFor >= idleHangupMs && !callState.rapidx?.isSpeaking && !callState.isSpeaking) {
              appendCallEvent(callState, 'CALL_IDLE_SILENCE_TIMEOUT', 'warn', `Caller silent for ${Math.round(idleFor / 1000)}s; auto-ending call`);
              sendSipBye(callState);
            }
          }, 5000);
          if (typeof callState.callGuardTimer.unref === 'function') {
            callState.callGuardTimer.unref();
          }
        }
      } catch (err) {
        if (rtpSocket) {
          try {
            rtpSocket.close();
          } catch {
            // ignore
          }
        }
        if (!inviteState.cancelled && !inviteState.finalResponseSent) {
          const errMessage = err?.message || String(err);
          console.error(`[SIP INVITE] Error processing ${callId}:`, errMessage);
          pushGatewayLog('error', 'SIP_INVITE_ERROR', errMessage, { callId });
          if (inviteState.dbCallId && prismaClient?.call?.update) {
            prismaClient.call
              .update({
                where: { id: inviteState.dbCallId },
                data: {
                  status: 'FAILED',
                  failureReason: `500 Internal Error: ${errMessage}`,
                  endedAt: new Date(),
                  providerMetadata: {
                    pabxIp: rinfo.address,
                    pabxPort: rinfo.port,
                    events: [
                      ...inviteState.events,
                      { ts: new Date().toISOString(), stage: 'SIP_INVITE_ERROR', level: 'error', message: errMessage },
                    ],
                  },
                },
              })
              .catch(() => {});
          }
          inviteState.finalResponseSent = true;
          sendFn(
            buildSipResponse(500, 'Server Internal Error', message, [], '', {
              toTag: inviteState.toTag,
              contactUser: inviteState.contactUser,
              rinfo,
            }),
            rinfo.port,
            rinfo.address
          );
        }
      } finally {
        inFlightInvites.delete(callId);
      }
      return;
    }

    // Handle ACK
    if (firstLine.startsWith('ACK ')) {
      const callId = getHeader(message, 'Call-ID');
      const callState = activeCalls.get(callId);
      if (callState) {
        appendCallEvent(callState, 'SIP_ACK_RECEIVED', 'info', 'Caller/PABX ACK received; media dialog confirmed');
      }
      if (callState && !callState.greeted && !callState.closed && callState.runInitialInboundStep) {
        void callState.runInitialInboundStep();
      }
      return;
    }

    // Handle BYE (Hangup)
    if (firstLine.startsWith('BYE ')) {
      const callId = getHeader(message, 'Call-ID');
      const callState = activeCalls.get(callId);
      sendFn(
        buildSipResponse(200, 'OK', message, [], '', {
          toTag: callState?.toTag,
          contactUser: callState?.contactUser,
          rinfo,
        }),
        rinfo.port,
        rinfo.address
      );
      if (callState) {
        console.log(`[SIP BYE] Call Ended: ${callId}`);
        callState.closed = true;
        if (callState.greetingTimer) {
          clearTimeout(callState.greetingTimer);
          callState.greetingTimer = null;
        }
        if (callState.rtpWatchTimer) {
          clearTimeout(callState.rtpWatchTimer);
          callState.rtpWatchTimer = null;
        }
        if (callState.callGuardTimer) {
          clearInterval(callState.callGuardTimer);
          callState.callGuardTimer = null;
        }
        appendCallEvent(
          callState,
          'SIP_BYE_ENDED',
          'info',
          `Call ended (RTP In: ${callState.rtpPacketsIn || 0} pkts, RTP Out: ${callState.rtpPacketsOut || 0} pkts)`
        );
        stopVoiceEngine(callState);
        closeBrowserAudioListeners(callState);
        if (callState.supervisorRtpSocket) {
          try {
            callState.supervisorRtpSocket.close();
          } catch {
            // ignore
          }
        }
        try {
          callState.rtpSocket.close();
        } catch {
          // ignore
        }
        activeCalls.delete(callId);
        await finalizeCallRecord(callState, prismaClient);
      }
    }
  } catch (err) {
    console.error('[SIP] Unhandled message processing error:', err?.message || err);
    if (firstLine.startsWith('INVITE ')) {
      const inFlight = inviteCallId ? inFlightInvites.get(inviteCallId) : null;
      if (!inFlight?.cancelled && !inFlight?.finalResponseSent && (!inviteCallId || !activeCalls.has(inviteCallId))) {
        sendFn(
          buildSipResponse(500, 'Server Internal Error', message, [], '', {
            toTag: inFlight?.toTag,
            contactUser: inFlight?.contactUser,
            rinfo,
          }),
          rinfo.port,
          rinfo.address
        );
      }
      if (inviteCallId) inFlightInvites.delete(inviteCallId);
    }
  }
}

const controlServer = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${SIP_CONTROL_PORT}`);
  if (req.method === 'POST' && reqUrl.pathname === '/register-trunks') {
    registerSipTrunks()
      .then(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      })
      .catch((err) => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    return;
  }
  if (req.method === 'GET' && reqUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        sipPort: SIP_PORT,
        rtpRange: `${RTP_START_PORT}-${RTP_END_PORT}`,
        advertisedIp: LOCAL_IP,
        activeCalls: activeCalls.size,
      })
    );
    return;
  }
  if (req.method === 'GET' && reqUrl.pathname === '/registrations') {
    const regs = global.__activeSipRegistrations
      ? Array.from(global.__activeSipRegistrations.values())
      : [];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, registrations: regs }));
    return;
  }
  if (req.method === 'GET' && reqUrl.pathname === '/logs') {
    const orgFilter = reqUrl.searchParams.get('organizationId') || '';
    const logs = orgFilter
      ? gatewayLogBuffer.filter((entry) => !entry.organizationId || entry.organizationId === orgFilter)
      : gatewayLogBuffer;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, logs }));
    return;
  }
  if (req.method === 'GET' && reqUrl.pathname === '/calls/audio-stream') {
    const callId = String(reqUrl.searchParams.get('callId') || '');
    const orgId = String(reqUrl.searchParams.get('organizationId') || '');
    const target = activeCalls.get(callId);
    if (!target || target.closed) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Active call not found or already ended' }));
      return;
    }
    if (orgId && target.organizationId && target.organizationId !== orgId) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Cross-organization stream denied' }));
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ callId: target.callId, sampleRate: 8000 })}\n\n`);
    if (!target.browserAudioListeners) target.browserAudioListeners = new Set();
    target.browserAudioListeners.add(res);
    req.on('close', () => {
      target.browserAudioListeners?.delete(res);
    });
    return;
  }
  if (req.method === 'GET' && reqUrl.pathname === '/calls') {
    const orgFilter = reqUrl.searchParams.get('organizationId') || '';
    const calls = Array.from(activeCalls.values())
      .filter((c) => !c.closed && (!orgFilter || c.organizationId === orgFilter))
      .map((c) => {
        const dur = Math.max(0, Math.round((Date.now() - c.startedAt) / 1000));
        const u = c.apiUsage || {};
        const est = estimateCallApiCost({
          engine: u.engine || c.voiceEngine || 'cascade',
          model: u.model || c.realtimeConfig?.model || '',
          durationSeconds: dur,
          inputTokens: Number(u.inputTokens || 0),
          outputTokens: Number(u.outputTokens || 0),
          textInputTokens: Number(u.textInputTokens || 0),
          audioInputTokens: Number(u.audioInputTokens || 0),
          textOutputTokens: Number(u.textOutputTokens || 0),
          audioOutputTokens: Number(u.audioOutputTokens || 0),
          sttSeconds: Number(u.sttSeconds || 0),
          ttsChars: Number(u.ttsChars || 0),
        });
        return {
          callId: c.callId,
          dbCallId: c.dbCallId || null,
          organizationId: c.organizationId || null,
          organizationName: c.organizationName || 'Organization',
          callerId: c.callerId || 'Unknown',
          extension: c.extension || 'AI',
          direction: c.direction || (String(c.callId || '').startsWith('out-') ? 'OUTBOUND' : 'INBOUND'),
          startedAt: c.startedAt,
          durationSeconds: dur,
          voiceEngine: c.voiceEngine || 'cascade',
          model: u.model || c.realtimeConfig?.model || 'gemini-2.5-flash',
          totalTokens: Number(u.totalTokens || 0),
          estimatedApiNpr: est.npr,
          estimatedApiUsd: est.usd,
          interceptMode: c.interceptMode || 'NONE',
          autoRecord: Boolean(c.routing?.autoRecord),
          supervisorLinked: Boolean(c.supervisorRtpPort),
        };
      });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, calls }));
    return;
  }
  if (req.method === 'POST' && reqUrl.pathname === '/control') {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const target = activeCalls.get(String(body.callId || ''));
        if (!target || target.closed) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Active call not found or already ended' }));
          return;
        }
        if (body.organizationId && target.organizationId && target.organizationId !== body.organizationId) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Cross-organization control denied' }));
          return;
        }

        const mode = String(body.mode || '').toUpperCase();
        if (mode === 'DROP') {
          sendSipBye(target);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, detail: `Sent SIP BYE and dropped call ${target.callId}` }));
          return;
        }

        if (mode === 'TRANSFER') {
          const ext = String(body.supervisorExtension || '').trim();
          if (!ext) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Target extension is required for transfer' }));
            return;
          }
          sendSipRefer(target, ext);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, detail: `SIP REFER transfer sent to Ext ${ext}` }));
          return;
        }

        if (mode === 'LISTEN' || mode === 'WHISPER' || mode === 'BARGE') {
          target.interceptMode = mode;
          if (!target.routing) target.routing = {};
          target.routing.autoRecord = body.autoRecord !== false;
          if (!target.recordedChunks) target.recordedChunks = [];

          const supExt = String(body.supervisorExtension || '').trim();
          let bridgeDetail = `${mode} mode active on call ${target.callId}`;
          if (supExt && !target.supervisorRtpSocket) {
            const bridge = await initiateSupervisorBridge(target, supExt, mode);
            if (bridge.bridged) {
              bridgeDetail = `${mode} active — ringing Supervisor Ext ${supExt} to bridge live audio`;
            }
          } else if (supExt && target.supervisorRtpSocket) {
            bridgeDetail = `${mode} active on linked Supervisor Ext ${supExt}`;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, detail: bridgeDetail }));
          return;
        }

        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid control mode' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }
  if (req.method === 'POST' && reqUrl.pathname === '/outbound') {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        if (!body.dialNumber) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'dialNumber is required' }));
          return;
        }
        const result = await initiateOutboundCall(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

let gatewayStarted = false;
function startGateway() {
  if (gatewayStarted) return;
  gatewayStarted = true;

  sipServer.on('message', (msg, rinfo) => {
    void handleSipMessage(msg, rinfo);
  });

  sipServer.on('error', (err) => {
    console.error(`[SIP] Socket error on UDP ${SIP_PORT}:`, err.message);
  });

  sipServer.on('listening', () => {
    const address = sipServer.address();
    console.log(`[SIP] Gateway listening for PABX on UDP ${address.address}:${address.port} (Advertised IP: ${LOCAL_IP})`);
    resolvePublicIpFallback().finally(() => {
      registerSipTrunks();
    });
    setInterval(registerSipTrunks, 55_000);
  });

  sipServer.bind(SIP_PORT);

  controlServer.on('error', (err) => {
    console.error(`[SIP CONTROL] Server error on 127.0.0.1:${SIP_CONTROL_PORT}:`, err.message);
  });

  controlServer.listen(SIP_CONTROL_PORT, '127.0.0.1', () => {
    console.log(`[SIP CONTROL] Outbound trigger listening on http://127.0.0.1:${SIP_CONTROL_PORT}/outbound`);
  });

  // PM2 Permission-Gated Auto-Dialer Queue Poller (uses PostgreSQL FOR UPDATE SKIP LOCKED + Calendar/Quiet-Hours gates)
  const autoDialPollMs = Number(process.env.AUTO_DIALER_POLL_MS || 60_000);
  if (process.env.AUTO_DIALER_ENABLED !== '0' && autoDialPollMs >= 10_000) {
    const workerId = `pm2-${process.env.pm_id || process.pid}`;
    const tick = async () => {
      try {
        await fetchAppProxy('/api/outreach/auto-dial/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workerId }),
        });
      } catch (err) {
        console.warn('[AUTO-DIALER] Poll tick skipped:', err?.message || err);
      }
    };
    setInterval(() => void tick(), autoDialPollMs);
  }
}

if (require.main === module) {
  startGateway();
}

module.exports = {
  activeCalls,
  inFlightInvites,
  rewriteResponseVia,
  buildSipResponse,
  stripTechPrefix,
  matchesTrunkExt,
  matchesTrunkDid,
  resolveTrunkForCall,
  bindUdpSocket,
  bindAvailableRtpSocket,
  parseSdp,
  buildSdp,
  handleSipMessage,
  startGateway,
  computeGatewayToken,
  getAppProxyCandidates,
  fetchAppProxy,
  sendCallWebhook,
  speakTextToCall,
  isWithinBusinessHours,
  spokenTimeNe,
  normalizeHoursPair,
  buildRegisterRequest,
  parseDigestChallenge,
  buildDigestAuthHeader,
  registerCseqMap,
  pendingRegistrations,
  GATEWAY_TOKEN_HEADER,
};

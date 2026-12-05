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
const pendingRegistrations = new Map(); // callId -> trunk info for Digest auth retry
const pendingOutboundCalls = new Map(); // callId -> outbound invite state
const pendingSupervisorLegs = new Map(); // supCallId -> { parentCallId, trunk, cseq, fromTag, rtpSocket, rtpPort, mode }
let nextRtpOffset = 0;

function stripVoiceAudioTags(text) {
  return String(text || '')
    .replace(/\[(?:empathetically|confidently|warmly|excitedly|patiently|enthusiastically|seriously|chuckles|laughing|sighs)\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();
}

function isWithinBusinessHours(businessHours) {
  if (!businessHours || !businessHours.start || !businessHours.end) {
    return { isOpen: true, start: '09:00', end: '17:00' };
  }
  const offsetMin =
    typeof businessHours.timezoneOffsetMinutes === 'number'
      ? businessHours.timezoneOffsetMinutes
      : 345; // Default Nepal Standard Time (+05:45)
  const nowUtcMs = Date.now() + offsetMin * 60_000;
  const localNow = new Date(nowUtcMs);
  const currentMins = localNow.getUTCHours() * 60 + localNow.getUTCMinutes();

  const [sH, sM] = String(businessHours.start).split(':').map(Number);
  const [eH, eM] = String(businessHours.end).split(':').map(Number);
  if (Number.isNaN(sH) || Number.isNaN(eH)) {
    return { isOpen: true, start: String(businessHours.start), end: String(businessHours.end) };
  }
  const startMins = sH * 60 + (sM || 0);
  const endMins = eH * 60 + (eM || 0);
  const isOpen =
    startMins <= endMins
      ? currentMins >= startMins && currentMins <= endMins
      : currentMins >= startMins || currentMins <= endMins;
  return {
    isOpen,
    start: String(businessHours.start),
    end: String(businessHours.end),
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
  return {
    remoteIp: ipMatch ? ipMatch[1].trim() : null,
    remotePort: portMatch ? parseInt(portMatch[1], 10) : null,
    payloadTypes: portMatch ? portMatch[2].trim().split(/\s+/).map(Number) : [0],
  };
}

function buildSdp(rtpPort, preferredCodec = 'PCMU') {
  const sessionId = Math.floor(Date.now() / 1000);
  const preferPcma = String(preferredCodec || '').toUpperCase() === 'PCMA';
  const codecsOrder = preferPcma ? '8 0 101' : '0 8 101';
  const codecLines = preferPcma
    ? ['a=rtpmap:8 PCMA/8000', 'a=rtpmap:0 PCMU/8000']
    : ['a=rtpmap:0 PCMU/8000', 'a=rtpmap:8 PCMA/8000'];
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
    '',
  ].join('\r\n');
}

function buildSipResponse(statusCode, statusText, reqText, extraHeaders = [], body = '') {
  const vias = getAllHeaders(reqText, 'Via');
  const from = getHeader(reqText, 'From');
  let to = getHeader(reqText, 'To');
  if (to && !/;\s*tag=/i.test(to) && statusCode !== 100) {
    to = `${to};tag=nexus-${crypto.randomBytes(4).toString('hex')}`;
  }
  const callId = getHeader(reqText, 'Call-ID');
  const cseq = getHeader(reqText, 'CSeq');

  const lines = [`SIP/2.0 ${statusCode} ${statusText}`];
  vias.forEach((v) => lines.push(`Via: ${v}`));
  if (from) lines.push(`From: ${from}`);
  if (to) lines.push(`To: ${to}`);
  if (callId) lines.push(`Call-ID: ${callId}`);
  if (cseq) lines.push(`CSeq: ${cseq}`);
  lines.push(`Contact: <sip:nexus@${LOCAL_IP}:${SIP_PORT}>`);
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
  const qopMatch = headerVal.match(/qop="?([^",\s]+)"?/i);
  if (qopMatch) params.qop = qopMatch[1];
  return params;
}

function buildRegisterRequest(trunk, cseqNum = 1, authHeader = null, callIdOverride = null) {
  const host = trunk.host;
  const port = trunk.port || 5060;
  const user = trunk.username;
  const branch = `z9hG4bK-${crypto.randomBytes(6).toString('hex')}`;
  const tag = crypto.randomBytes(4).toString('hex');
  const callId = callIdOverride || `reg-${trunk.id}@${LOCAL_IP}`;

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
      const { msg, callId } = buildRegisterRequest(trunk, 1);
      pendingRegistrations.set(callId, { trunk, cseq: 1 });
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
      callState.rtpSocket.send(packet, callState.remoteRtpPort, callState.remoteRtpIp);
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
  callState.rtpSocket.send(Buffer.concat([rtpHeader, payload]), callState.remoteRtpPort, callState.remoteRtpIp);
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
      const ext = resolveTargetExtensionNumber(target, callState.routing?.extensions || []) || target;
      console.log(`[SIP] AI initiated call transfer to extension: ${ext}`);
      sendSipRefer(callState, ext);
    },
    onHangup: () => sendSipBye(callState),
  });
  callState.rapidx = session;

  // Never leave a caller in silence: if the realtime session cannot run, fall back to the
  // cascaded STT -> LLM -> TTS pipeline for the rest of the call.
  session.on('failed', ({ reason, spokeAudio }) => {
    if (callState.rapidx === session) callState.rapidx = null;
    callState.voiceEngine = ENGINES.CASCADE;
    if (callState.closed) return;
    console.warn(`[CALL ${callState.callId}] RapidX engine unavailable (${reason}); continuing on cascade pipeline.`);
    if (!spokeAudio && greeting) {
      callState.history.push({ role: 'agent', text: greeting });
      void speakTextToCall(callState, greeting);
    }
  });

  console.log(`[CALL ${callState.callId}] Voice engine: RapidX`);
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
async function speakTextToCall(callState, text) {
  if (!text || callState.closed) return;
  try {
    const res = await fetch(`${APP_BASE_URL}/api/proxy/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        organizationId: callState.organizationId || undefined,
        format: 'ulaw_8000',
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error('[TTS] Error:', errText);
      return;
    }
    const audioBuf = Buffer.from(await res.arrayBuffer());
    await sendUlawOverRtp(callState, audioBuf);
  } catch (err) {
    console.error('[TTS] Request failed:', err.message);
  }
}

async function handleCallerUtterance(callState, pcmChunks) {
  if (callState.closed || callState.processingTurn) return;
  callState.processingTurn = true;

  try {
    const totalLen = pcmChunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Int16Array(totalLen);
    let pos = 0;
    for (const c of pcmChunks) {
      merged.set(c, pos);
      pos += c.length;
    }

    const wavBuffer = buildWavFromPcm16(merged, 8000);
    const formData = new FormData();
    formData.append('file', new Blob([wavBuffer], { type: 'audio/wav' }), 'caller.wav');
    if (callState.organizationId) {
      formData.append('organizationId', callState.organizationId);
    }

    const sttRes = await fetch(`${APP_BASE_URL}/api/proxy/stt`, {
      method: 'POST',
      body: formData,
    });
    if (!sttRes.ok) {
      console.error('[STT] Error:', await sttRes.text());
      return;
    }

    const userText = stripVoiceAudioTags((await sttRes.text()).trim());
    if (!userText) return;

    console.log(`[CALL ${callState.callId}] Caller (${callState.callerId}): ${userText}`);
    callState.history.push({ role: 'user', text: userText });

    const llmRes = await fetch(`${APP_BASE_URL}/api/proxy/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: userText,
        history: callState.history.slice(0, -1),
        knowledgeContext: callState.knowledgeContext,
        organizationId: callState.organizationId || undefined,
      }),
    });

    const llmData = await llmRes.json();
    if (!llmRes.ok) {
      console.error('[LLM] Error:', llmData.error || llmRes.statusText);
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
      const targetExt = transferMatch[1].trim();
      console.log(`[SIP] AI initiated call transfer to extension: ${targetExt}`);
      sendSipRefer(callState, targetExt);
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

async function resolveTrunkForCall(extension, toUser, remoteIp) {
  const trunks = await prisma.organizationSipTrunk.findMany({
    where: { status: 'ACTIVE' },
    include: { organization: true },
    orderBy: { updatedAt: 'desc' },
  });

  const targets = [extension, toUser].filter(Boolean);
  const isIpTrunk = (t) =>
    t.connectionMode === 'IP_TO_IP_TRUNK_MODE' || t.connectionMode === 'IP_TO_IP_TRUNK';

  const matchesTrunkDid = (t) => {
    if (!t.didsJson) return false;
    try {
      const list = Array.isArray(t.didsJson) ? t.didsJson : JSON.parse(String(t.didsJson));
      return Array.isArray(list) && list.some((d) => didMatches(d, targets));
    } catch {
      return false;
    }
  };

  const matchesTrunkExt = (t) =>
    t.inboundExtension && targets.some((tgt) => t.inboundExtension.trim() === String(tgt).trim());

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
    ipMatchedTrunks.find(matchesTrunkExt) ||
    ipMatchedTrunks.find(matchesTrunkDid) ||
    ipMatchedTrunks.find((t) => isIpTrunk(t)) ||
    ipMatchedTrunks[0];

  // 2. If not matched by IP, check SIP_REGISTER_MODE trunks by extension / DID
  if (!matched) {
    const regTrunks = trunks.filter((t) => !isIpTrunk(t));
    matched = regTrunks.find(matchesTrunkExt) || regTrunks.find(matchesTrunkDid);
  }

  // Reject untrusted remote IP if IP-to-IP trunks exist and sender isn't localhost or a configured host
  if (!matched && trunks.length > 0 && remoteIp !== '127.0.0.1' && remoteIp !== LOCAL_IP) {
    return { trusted: false, organizationId: null, organizationName: '', trunk: null, knowledgeContext: '' };
  }

  if (!matched && trunks.length > 0) matched = trunks[0];

  if (matched) {
    const [kbs, primaryAgent, extensions, recordingFeature, receptionistFeature] = await Promise.all([
      prisma.knowledgeBase.findMany({
        where: { organizationId: matched.organizationId },
        orderBy: { updatedAt: 'desc' },
        select: { name: true, content: true },
      }),
      prisma.aIAgent.findFirst({
        where: { organizationId: matched.organizationId },
        orderBy: { createdAt: 'asc' },
        select: { greeting: true, systemPrompt: true, confidenceThreshold: true, fallbackTarget: true },
      }),
      prisma.officeExtension.findMany({
        where: { organizationId: matched.organizationId, allowAiTransfer: true },
        orderBy: { extensionNumber: 'asc' },
        select: { extensionNumber: true, label: true, assignedName: true, status: true, forwardToNumber: true },
      }),
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: matched.organizationId,
            featureKey: 'THREE_WAY_CALLING',
          },
        },
        select: { configData: true },
      }),
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: matched.organizationId,
            featureKey: 'TRANSFERS',
          },
        },
        select: { isEnabledByAdmin: true, configData: true },
      }),
    ]);
    const recpCfg = (receptionistFeature && receptionistFeature.configData) || {};
    const receptionistGreeting = recpCfg.greeting || primaryAgent?.greeting || '';
    const effectiveAfterHours =
      recpCfg.afterHoursAutoAnswer === false
        ? matched.organization?.afterHoursTarget || 'Voicemail'
        : matched.organization?.afterHoursTarget || 'Voicemail';
    const effectiveFallback =
      recpCfg.defaultTransferExt
        ? `Ext ${recpCfg.defaultTransferExt}`
        : primaryAgent?.fallbackTarget || 'Voicemail';
    const urgentKbs = kbs.filter((k) => String(k.name || '').startsWith('[URGENT_NOTICE]'));
    const regularKbs = kbs.filter((k) => !String(k.name || '').startsWith('[URGENT_NOTICE]'));
    const urgentPart =
      urgentKbs.length > 0
        ? '=== URGENT ACTIVE NOTICE BOARD (HIGHEST PRIORITY TODAY) ===\n' +
          urgentKbs.map((k) => `[${k.name}]\n${k.content}`).join('\n\n')
        : '';
    const kbPart =
      regularKbs.length > 0
        ? 'USE THIS KNOWLEDGE BASE CONTEXT TO ANSWER:\n' + regularKbs.map((k) => `[${k.name}]\n${k.content}`).join('\n')
        : '';
    const promptPart = primaryAgent?.systemPrompt ? `BEHAVIOR INSTRUCTIONS:\n${primaryAgent.systemPrompt}` : '';
    const fallbackExt = resolveTargetExtensionNumber(effectiveFallback, extensions);
    const routingRulePart = `CALL ROUTING & ESCALATION POLICY:
- AI Confidence Threshold: ${Math.round(((primaryAgent?.confidenceThreshold ?? 0.8)) * 100)}%. Primary Language: ${recpCfg.language || 'ne-NP'}. If unsure or caller needs human help, transfer to fallback: ${effectiveFallback}${fallbackExt ? ` (append [TRANSFER:${fallbackExt}])` : ''}.`;
    const extPart =
      extensions.length > 0
        ? 'OFFICE EXTENSIONS FOR HUMAN TRANSFER (append [TRANSFER:<ext>] when caller asks for a department or staff):\n' +
          extensions
            .map((e) => `- Ext ${e.extensionNumber}: ${e.label}${e.assignedName ? ` (${e.assignedName})` : ''} [${e.status}]`)
            .join('\n')
        : '';
    const recCfg = (recordingFeature && recordingFeature.configData) || {};
    return {
      trusted: true,
      organizationId: matched.organizationId,
      organizationName: matched.organization?.name || 'Organization',
      trunk: matched,
      agentGreeting: receptionistGreeting,
      routing: {
        businessHours: matched.organization?.businessHours || null,
        afterHoursTarget: effectiveAfterHours,
        confidenceThreshold: primaryAgent?.confidenceThreshold ?? 0.8,
        fallbackTarget: effectiveFallback,
        extensions,
        autoRecord: recCfg.autoRecord !== false,
        whisperTone: recCfg.whisperTone !== false,
      },
      knowledgeContext: [urgentPart, promptPart, routingRulePart, kbPart, extPart].filter(Boolean).join('\n\n'),
    };
  }

  const fallbackOrg = await prisma.organization.findFirst({ select: { id: true, name: true } });
  return {
    trusted: true,
    organizationId: fallbackOrg?.id || null,
    organizationName: fallbackOrg?.name || 'AI Assistant',
    trunk: null,
    agentGreeting: '',
    knowledgeContext: '',
  };
}

async function finalizeCallRecord(callState) {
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
      recordingUrl = `/recordings/${fileName}`;
    }

    await prisma.call.update({
      where: { id: callState.dbCallId },
      data: {
        status: callState.voicemailLeft ? 'VOICEMAIL' : 'COMPLETED',
        durationSeconds,
        transcriptText: transcriptText || null,
        summaryText,
        recordingUrl: recordingUrl || undefined,
        endedAt: new Date(),
      },
    });
    console.log(`[DB] Saved Call Summary & Transcript for ${callState.callId} (${durationSeconds}s)`);

    // AI Auto-CRM Sync: Contact + Call Note + Automatic Support Ticket
    if (callState.organizationId && callState.callerId && callState.callerId !== 'Unknown') {
      const cleanDigits = String(callState.callerId).replace(/\D/g, '');
      const tail = cleanDigits.length > 9 ? cleanDigits.slice(-9) : cleanDigits;
      const existingContacts = await prisma.crmContact.findMany({
        where: { organizationId: callState.organizationId },
      });
      let contact = existingContacts.find((c) => {
        const cDigits = String(c.phone || '').replace(/\D/g, '');
        return c.phone === callState.callerId || (tail && cDigits.endsWith(tail));
      });
      if (!contact) {
        contact = await prisma.crmContact.create({
          data: {
            organizationId: callState.organizationId,
            name: `Caller ${callState.callerId}`,
            phone: String(callState.callerId),
          },
        });
      }

      const orgUser = await prisma.user.findFirst({
        where: { organizationId: callState.organizationId },
        select: { id: true },
      });
      if (orgUser) {
        await prisma.crmNote.create({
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
        await prisma.coldCallLead.update({
          where: { id: callState.coldCallLeadId },
          data: {
            status: 'COMPLETED',
            outcome,
            aiSummary: summaryText,
            transcript: transcriptText || null,
          },
        }).catch(() => {});

        if (callState.campaignId) {
          await prisma.campaign.update({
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
        await prisma.crmTicket.create({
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
  const supRtpPort = allocateRtpPort(trunk);
  const supRtpSocket = dgram.createSocket('udp4');
  await new Promise((resolve) => supRtpSocket.bind(supRtpPort, resolve));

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

  rtpSocket.on('message', (rtpPacket) => {
    if (callState.closed || rtpPacket.length <= 12) return;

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

    // Record audio chunks when Auto-Record on Intercept is enabled & supervisor intercepted
    if (
      callState.routing?.autoRecord &&
      callState.interceptMode &&
      callState.interceptMode !== 'NONE' &&
      callState.recordedChunks &&
      callState.recordedChunks.length < 30000
    ) {
      callState.recordedChunks.push(pcm);
    }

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
      speechActive = true;
      silenceFrames = 0;
      utteranceChunks.push(pcm);
    } else if (speechActive) {
      utteranceChunks.push(pcm);
      silenceFrames += 1;
      if (silenceFrames >= 42) {
        const captured = utteranceChunks;
        speechActive = false;
        silenceFrames = 0;
        utteranceChunks = [];
        if (captured.length >= 20) {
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
  const ha1 = md5(`${username}:${challenge.realm}:${password}`);
  const ha2 = md5(`${method}:${uri}`);
  const cnonce = crypto.randomBytes(4).toString('hex');
  const nc = '00000001';
  const responseHash = challenge.qop
    ? md5(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${challenge.qop}:${ha2}`)
    : md5(`${ha1}:${challenge.nonce}:${ha2}`);

  return `${headerName}: Digest username="${username}", realm="${challenge.realm}", nonce="${challenge.nonce}", uri="${uri}", response="${responseHash}", algorithm=MD5${
    challenge.qop ? `, qop=${challenge.qop}, nc=${nc}, cnonce="${cnonce}"` : ''
  }`;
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
  const rtpPort = allocateRtpPort(trunk);
  const rtpSocket = dgram.createSocket('udp4');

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
      fromNumber: trunk.username || 'NexusAI',
      toNumber: toNumber || dialNumber,
      status: 'INITIATED',
      providerCallId: callId,
    },
  });

  await new Promise((resolve) => rtpSocket.bind(rtpPort, resolve));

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
    history: [],
    isSpeaking: false,
    processingTurn: false,
    greeted: false,
    closed: false,
    savedFinal: false,
    direction: 'OUTBOUND',
    voiceEngine: resolvedEngine.engine,
    realtimeConfig: resolvedEngine.config,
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
sipServer.on('message', async (msg, rinfo) => {
  const message = msg.toString('utf8');
  const firstLine = message.split(/\r?\n/)[0] || '';

  // Handle Digest Auth Challenge (401 / 407) for SIP REGISTER or Outbound INVITE
  if (firstLine.startsWith('SIP/2.0 401') || firstLine.startsWith('SIP/2.0 407')) {
    const callId = getHeader(message, 'Call-ID');
    const authLine = getHeader(message, 'WWW-Authenticate') || getHeader(message, 'Proxy-Authenticate');
    if (!authLine) return;
    const challenge = parseDigestChallenge(authLine);
    const headerName = firstLine.startsWith('SIP/2.0 407') ? 'Proxy-Authorization' : 'Authorization';

    const pendingReg = pendingRegistrations.get(callId);
    if (pendingReg) {
      const { trunk, cseq } = pendingReg;
      const password = safeDecrypt(trunk.encryptedPassword);
      const uri = `sip:${trunk.host}:${trunk.port || 5060}`;
      const authValue = buildDigestAuthHeader(headerName, trunk.username, password, 'REGISTER', uri, challenge);
      const nextCseq = cseq + 1;
      const { msg: regMsg } = buildRegisterRequest(trunk, nextCseq, authValue, callId);
      pendingRegistrations.set(callId, { trunk, cseq: nextCseq });
      sipServer.send(regMsg, trunk.port || 5060, trunk.host);
      return;
    }

    const pendingOut = pendingOutboundCalls.get(callId);
    if (pendingOut && pendingOut.trunk.username) {
      const { trunk, dialNumber, rtpPort, fromTag, cseq } = pendingOut;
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
      sipServer.send(ackMsg, trunk.port || 5060, trunk.host);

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
      sipServer.send(retryInvite, trunk.port || 5060, trunk.host);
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
      sipServer.send(ackMsg, trunk.port || 5060, trunk.host);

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
      sipServer.send(retrySupInvite, trunk.port || 5060, trunk.host);
    }
    return;
  }

  if (firstLine.startsWith('SIP/2.0 200') && getHeader(message, 'CSeq').includes('REGISTER')) {
    const callId = getHeader(message, 'Call-ID');
    const pending = pendingRegistrations.get(callId);
    if (pending) {
      console.log(`[SIP REGISTER] Registered ${pending.trunk.username}@${pending.trunk.host}`);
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
      sipServer.send(ackMsg, trunk.port || 5060, trunk.host);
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
      sipServer.send(ackMsg, trunk.port || 5060, trunk.host);

      if (callState.dbCallId) {
        prisma.call.update({ where: { id: callState.dbCallId }, data: { status: 'ANSWERED' } }).catch(() => {});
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
    const okRes = buildSipResponse(200, 'OK', message, ['Accept: application/sdp']);
    sipServer.send(okRes, rinfo.port, rinfo.address);
    return;
  }

  // Handle Incoming SIP INVITE
  if (firstLine.startsWith('INVITE ')) {
    const callId = getHeader(message, 'Call-ID') || `call-${Date.now()}`;
    if (activeCalls.has(callId)) return; // retransmission

    const fromHeader = getHeader(message, 'From');
    const toHeader = getHeader(message, 'To');
    const callerId = extractSipUser(fromHeader);
    const toUser = extractSipUser(toHeader);
    const reqUriMatch = firstLine.match(/^INVITE\s+sip:([^@;\s>]+)/i);
    const extension = (reqUriMatch ? reqUriMatch[1] : toUser) || 'Unknown';
    const sdpInfo = parseSdp(message);

    console.log(`\n[SIP INVITE] Caller: ${callerId} -> Ext/DID: ${extension} (To: ${toUser}) from ${rinfo.address}:${rinfo.port}`);

    const orgCtx = await resolveTrunkForCall(extension, toUser, rinfo.address);
    if (!orgCtx.trusted) {
      console.warn(`[SIP SECURITY] Rejected untrusted INVITE from ${rinfo.address}:${rinfo.port}`);
      sipServer.send(buildSipResponse(403, 'Forbidden', message), rinfo.port, rinfo.address);
      return;
    }

    // Enforce Channel Limit (maxConcurrentCalls) for the matched trunk
    if (orgCtx.trunk?.id && orgCtx.trunk.maxConcurrentCalls > 0) {
      const currentTrunkCalls = Array.from(activeCalls.values()).filter(
        (c) => c.trunkId === orgCtx.trunk.id && !c.closed
      ).length;
      if (currentTrunkCalls >= orgCtx.trunk.maxConcurrentCalls) {
        console.warn(`[SIP] Channel limit (${orgCtx.trunk.maxConcurrentCalls}) reached for trunk ${orgCtx.trunk.providerLabel}`);
        sipServer.send(buildSipResponse(486, 'Busy Here', message), rinfo.port, rinfo.address);
        return;
      }
    }

    // Send 100 Trying & 180 Ringing immediately
    sipServer.send(buildSipResponse(100, 'Trying', message), rinfo.port, rinfo.address);
    sipServer.send(buildSipResponse(180, 'Ringing', message), rinfo.port, rinfo.address);
    let dbCallId = null;
    if (orgCtx.organizationId) {
      try {
        const dbCall = await prisma.call.create({
          data: {
            organizationId: orgCtx.organizationId,
            fromNumber: callerId,
            toNumber: extension,
            status: 'ANSWERED',
            providerCallId: callId,
          },
        });
        dbCallId = dbCall.id;
      } catch (err) {
        console.error('[DB] Call create error:', err.message);
      }
    }

    const rtpPort = allocateRtpPort(orgCtx.trunk);
    const rtpSocket = dgram.createSocket('udp4');

    const resolvedEngine = await resolveVoiceEngine({ prisma, trunk: orgCtx.trunk, decrypt: safeDecrypt });
    const preferredCodec = orgCtx.trunk?.audioCodec || 'PCMU';
    const ok200 = buildSipResponse(200, 'OK', message, ['Content-Type: application/sdp'], buildSdp(rtpPort, preferredCodec));
    const localToHeaderMatch = ok200.match(/^To:\s*(.+)$/im);

    const callState = {
      callId,
      dbCallId,
      trunkId: orgCtx.trunk?.id || null,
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
      remoteRtpIp: sdpInfo.remoteIp || rinfo.address,
      remoteRtpPort: sdpInfo.remotePort,
      codecPayloadType: negotiateCodecPayloadType(sdpInfo.payloadTypes, preferredCodec),
      rtpSocket,
      rtpPort,
      rtpSeq: Math.floor(Math.random() * 10000),
      rtpTimestamp: Math.floor(Math.random() * 100000),
      ssrc: Math.floor(Math.random() * 0xffffffff),
      remoteFromHeader: fromHeader,
      localToHeader: localToHeaderMatch ? localToHeaderMatch[1].trim() : toHeader,
      localCseq: 1,
      startedAt: Date.now(),
      history: [],
      isSpeaking: false,
      processingTurn: false,
      greeted: false,
      closed: false,
      savedFinal: false,
    };

    const runInitialInboundStep = async () => {
      if (callState.greeted || callState.closed) return;
      callState.greeted = true;
      const bh = isWithinBusinessHours(callState.routing?.businessHours);
      if (!bh.isOpen) {
        const afterTarget = callState.routing?.afterHoursTarget || 'Voicemail';
        const transferExt = resolveTargetExtensionNumber(
          afterTarget,
          callState.routing?.extensions || []
        );
        if (transferExt) {
          const msgAfter = `नमस्ते, ${orgCtx.organizationName} मा फोन गर्नुभएकोमा धन्यवाद। कार्यालय समय ${bh.start} देखि ${bh.end} सम्म मात्र हो। तपाईंको कल अफ-आवर डेस्कमा पठाइँदैछ।`;
          callState.history.push({ role: 'agent', text: msgAfter });
          await speakTextToCall(callState, msgAfter);
          sendSipRefer(callState, transferExt);
          return;
        }
        callState.voicemailMode = true;
        const vmPrompt = `नमस्ते, ${orgCtx.organizationName} मा फोन गर्नुभएकोमा धन्यवाद। हाल कार्यालय समय समाप्त भएको छ (${bh.start} - ${bh.end})। कृपया आफ्नो सन्देश छोड्नुहोस्।`;
        callState.history.push({ role: 'agent', text: vmPrompt });
        await speakTextToCall(callState, vmPrompt);
        return;
      }

      const greeting =
        callState.agentGreeting ||
        `नमस्ते, म ${orgCtx.organizationName} को एआई सहायक हुँ। म तपाईंलाई कसरी सहयोग गर्न सक्छु?`;
      if (callState.voiceEngine === ENGINES.RAPIDX) {
        startRapidXEngine(callState, greeting);
        return;
      }
      callState.history.push({ role: 'agent', text: greeting });
      await speakTextToCall(callState, greeting);
    };
    callState.runInitialInboundStep = runInitialInboundStep;

    attachRtpVadHandler(rtpSocket, callState);

    rtpSocket.bind(rtpPort, () => {
      activeCalls.set(callId, callState);
      sipServer.send(ok200, rinfo.port, rinfo.address);
      console.log(`[SIP] Answered ${callId} on RTP port ${rtpPort} -> Org: ${orgCtx.organizationName}`);

      // Fallback greeting if ACK arrives or after 400ms
      setTimeout(() => {
        void runInitialInboundStep();
      }, 400);
    });
    return;
  }

  // Handle ACK
  if (firstLine.startsWith('ACK ')) {
    const callId = getHeader(message, 'Call-ID');
    const callState = activeCalls.get(callId);
    if (callState && !callState.greeted && !callState.closed && callState.runInitialInboundStep) {
      void callState.runInitialInboundStep();
    }
    return;
  }

  // Handle BYE (Hangup)
  if (firstLine.startsWith('BYE ')) {
    const callId = getHeader(message, 'Call-ID');
    sipServer.send(buildSipResponse(200, 'OK', message), rinfo.port, rinfo.address);
    const callState = activeCalls.get(callId);
    if (callState) {
      console.log(`[SIP BYE] Call Ended: ${callId}`);
      callState.closed = true;
      stopVoiceEngine(callState);
      try {
        callState.rtpSocket.close();
      } catch {
        // ignore
      }
      activeCalls.delete(callId);
      await finalizeCallRecord(callState);
    }
  }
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
  if (req.method === 'GET' && reqUrl.pathname === '/calls') {
    const orgFilter = reqUrl.searchParams.get('organizationId') || '';
    const calls = Array.from(activeCalls.values())
      .filter((c) => !c.closed && (!orgFilter || c.organizationId === orgFilter))
      .map((c) => ({
        callId: c.callId,
        dbCallId: c.dbCallId || null,
        callerId: c.callerId || 'Unknown',
        extension: c.extension || 'AI',
        direction: c.direction || (String(c.callId || '').startsWith('out-') ? 'OUTBOUND' : 'INBOUND'),
        startedAt: c.startedAt,
        durationSeconds: Math.max(0, Math.round((Date.now() - c.startedAt) / 1000)),
        interceptMode: c.interceptMode || 'NONE',
        autoRecord: Boolean(c.routing?.autoRecord),
        supervisorLinked: Boolean(c.supervisorRtpPort),
      }));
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

controlServer.on('error', (err) => {
  console.error(`[SIP CONTROL] Server error on 127.0.0.1:${SIP_CONTROL_PORT}:`, err.message);
});

controlServer.listen(SIP_CONTROL_PORT, '127.0.0.1', () => {
  console.log(`[SIP CONTROL] Outbound trigger listening on http://127.0.0.1:${SIP_CONTROL_PORT}/outbound`);
});

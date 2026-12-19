'use strict';

/**
 * RapidX engine: realtime speech-to-speech voice engine for Nexus AI call.
 *
 * Replaces the cascaded STT -> LLM -> TTS turn loop with one streaming session:
 *   caller RTP (G.711 8 kHz) -> 16 kHz PCM -> realtime model -> 24 kHz PCM -> G.711 8 kHz RTP.
 * The model handles turn detection and barge-in. Transfers and hang-ups arrive as tool calls.
 *
 * Backend: Google Gemini Live (see ./live-client.js). Internal only; never surfaced in the UI.
 */
const { EventEmitter } = require('events');
const { LiveClient } = require('./live-client');
const {
  FRAME_SAMPLES,
  decodeG711,
  encodeG711,
  upsample8kTo16k,
  downsampleTo8k,
} = require('./audio');

const ENGINE_ID = 'rapidx';
const DEFAULT_MODEL = 'gemini-4-live';
const DEFAULT_VOICE = 'Kore';
const READY_TIMEOUT_MS = 8000;
const FRAME_MS = 20;
// Buffer ~40 ms of speech before a reply starts, and again after an underrun, so network jitter
// from the model never turns into choppy audio while keeping response latency fast.
const PREBUFFER_SAMPLES = 320;
const TRANSFER_TAG = /\[TRANSFER:([^\]]+)\]/i;

const TOOL_DECLARATIONS = [
  {
    name: 'transfer_call',
    description:
      'Transfer the caller to a human staff member or department extension. Say a short handoff sentence first, then call this.',
    parameters: {
      type: 'OBJECT',
      properties: {
        extension: {
          type: 'STRING',
          description: 'Target office extension number (for example "100"), or the department name.',
        },
        reason: { type: 'STRING', description: 'Short reason for the transfer.' },
      },
      required: ['extension'],
    },
  },
  {
    name: 'end_call',
    description:
      'Hang up the call after the conversation is finished and you have said goodbye.',
    parameters: {
      type: 'OBJECT',
      properties: { reason: { type: 'STRING', description: 'Short reason for ending the call.' } },
    },
  },
  {
    name: 'send_otp',
    description:
      'Send a 6-digit SMS/Email OTP verification code to a caller who requests personal documents, lab reports, statements, certificates, or receipts. Confirm or use their phone/email first.',
    parameters: {
      type: 'OBJECT',
      properties: {
        phone: { type: 'STRING', description: 'Caller mobile number (e.g. 98XXXXXXXX). Optional if email provided.' },
        email: { type: 'STRING', description: 'Caller email address if provided.' },
        purpose: { type: 'STRING', description: 'Short purpose such as Lab Report or Account Statement.' },
      },
    },
  },
  {
    name: 'verify_otp_and_send_docs',
    description:
      'Verify the 6-digit OTP spoken by the caller and automatically send their requested report/document via WhatsApp and Email.',
    parameters: {
      type: 'OBJECT',
      properties: {
        otpCode: { type: 'STRING', description: 'The 6-digit OTP code spoken by the caller.' },
        phone: { type: 'STRING', description: 'Caller mobile number.' },
        email: { type: 'STRING', description: 'Caller email address if provided.' },
        documentQuery: { type: 'STRING', description: 'Document or report name requested by caller (e.g. blood report, tax receipt, transcript).' },
      },
      required: ['otpCode'],
    },
  },
  {
    name: 'get_availability',
    description:
      'Check real-time conflict-free appointment slots from PostgreSQL schedules and Google Calendar FreeBusy for a date (YYYY-MM-DD) and optional staffId or executive role (e.g. "नगरप्रमुख", "उपप्रमुख", "Mayor", "Deputy Mayor").',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING', description: 'Target date in YYYY-MM-DD format.' },
        staffId: { type: 'STRING', description: 'Optional StaffMember ID from the Knowledge Base.' },
        staffQuery: { type: 'STRING', description: 'Optional executive role, title, or department e.g. नगरप्रमुख, मेयर, उपप्रमुख, उपमेयर, CAO.' },
      },
      required: ['date'],
    },
  },
  {
    name: 'check_calendar_slots',
    description:
      'Check real-time available appointment/visit/booking slots on the organization Google Calendar for a given date (YYYY-MM-DD).',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: { type: 'STRING', description: 'Target date in YYYY-MM-DD format.' },
        staffId: { type: 'STRING', description: 'Optional StaffMember ID from the Knowledge Base.' },
        staffQuery: { type: 'STRING', description: 'Optional executive role/department e.g. नगरप्रमुख, उपप्रमुख.' },
      },
      required: ['date'],
    },
  },
  {
    name: 'book_appointment',
    description:
      'Book a confirmed conflict-free appointment using PostgreSQL transaction locking, Google Calendar event creation, CRM record logging, and department email/WhatsApp confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        staffId: { type: 'STRING', description: 'Optional StaffMember ID returned by get_availability.' },
        staffQuery: { type: 'STRING', description: 'Optional executive role/title e.g. नगरप्रमुख, मेयर, उपप्रमुख.' },
        startIso: { type: 'STRING', description: 'Exact ISO 8601 slot startIso chosen from get_availability.' },
        endIso: { type: 'STRING', description: 'Optional ISO 8601 endIso.' },
        personName: { type: 'STRING', description: 'Full name of the guest, patient, student, or client.' },
        personPhone: { type: 'STRING', description: 'Mobile number of the person booking.' },
        personEmail: { type: 'STRING', description: 'Optional email address for calendar invite.' },
        purpose: { type: 'STRING', description: 'Purpose of the appointment or visit.' },
      },
      required: ['startIso', 'personName'],
    },
  },
];

/** 'low' | 'high' -> START_SENSITIVITY_LOW etc.; anything else uses the default. */
function sensitivity(kind, value, fallback) {
  const v = String(value || fallback).toUpperCase();
  return `${kind}_SENSITIVITY_${v === 'HIGH' ? 'HIGH' : v === 'LOW' ? 'LOW' : fallback}`;
}

function readRapidXConfig(env = process.env) {
  return {
    apiKey:
      env.RAPIDX_GEMINI_API_KEY ||
      env.GEMINI_API_KEY ||
      env.GOOGLE_API_KEY ||
      env.GOOGLE_GENERATIVE_AI_API_KEY ||
      '',
    model: env.RAPIDX_GEMINI_MODEL || DEFAULT_MODEL,
    voiceName: env.RAPIDX_GEMINI_VOICE || DEFAULT_VOICE,
    languageCode: env.RAPIDX_LANGUAGE_CODE || undefined,
    silenceDurationMs: parseInt(env.RAPIDX_SILENCE_MS || '350', 10) || 350,
    startSensitivity: sensitivity('START', env.RAPIDX_START_SENSITIVITY, 'LOW'),
    endSensitivity: sensitivity('END', env.RAPIDX_END_SENSITIVITY, 'HIGH'),
    prefixPaddingMs: parseInt(env.RAPIDX_PREFIX_PADDING_MS || '80', 10) || 80,
    endpoint: env.RAPIDX_LIVE_ENDPOINT || undefined,
    silenceGate: env.RAPIDX_SILENCE_GATE !== '0',
    vadRmsThreshold: parseInt(env.RAPIDX_VAD_RMS || '220', 10) || 220,
    trailingHoldFrames: parseInt(env.RAPIDX_TRAILING_HOLD_FRAMES || '30', 10) || 30,
  };
}

function pcmFrameRms(pcm) {
  if (!pcm || !pcm.length) return 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    sum += v * v;
  }
  return Math.sqrt(sum / pcm.length);
}

function buildSystemInstruction({ organizationName, knowledgeContext, direction }) {
  const role =
    direction === 'OUTBOUND'
      ? `You are a friendly, professional voice agent calling on behalf of ${organizationName || 'the organization'}.`
      : `You are a warm, friendly, professional AI receptionist for ${organizationName || 'the organization'}.`;
  return [
    `${role} You are speaking with a person on a live phone call.`,
    "Reply in the Nepali language unless the caller speaks English or another language; then match the caller's language.",
    'Keep every reply short, clear and conversational, like natural speech on a phone call. Never read out markup, lists, symbols or tags.',
    'Start replies with a brief natural acknowledgement and vary it.',
    "Whenever the caller asks about today's notices, announcements, schedules, rules or updates, check the URGENT ACTIVE NOTICE BOARD first and answer from it exactly.",
    'CALL CONTROL: Where any instruction below says to append [TRANSFER:<ext>], do NOT say the tag. Instead say one short handoff sentence and call the transfer_call tool with that extension. When the conversation is finished and you have said goodbye, call the end_call tool.',
    'DOCUMENT VERIFICATION & DELIVERY: If a caller asks for personal reports, certificates, statements, receipts, or files, NEVER disclose confidential details before verification. First ask/confirm their mobile number or email, call send_otp, ask them to speak the 6-digit OTP they received, and then call verify_otp_and_send_docs. Only after verify_otp_and_send_docs returns verified=true may you read the verifiedReports returned for that caller and confirm WhatsApp/Email delivery.',
    'CALENDAR BOOKING: When a caller asks to book an appointment, visit, demo, table, or service slot, first ask for their preferred date, call get_availability (or check_calendar_slots), speak only open times returned by the tool, collect their name and mobile number, and call book_appointment. If a slot conflict (409) is returned, offer the alternativeSlots returned by the tool.',
    knowledgeContext || '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

class RapidXSession extends EventEmitter {
  /**
   * @param {object} opts
   * @param {object} opts.callState  gateway call state (codecPayloadType, history, organizationName, knowledgeContext, direction)
   * @param {(payload: Buffer) => void} opts.sendFrame  send one 20 ms G.711 payload as RTP
   * @param {(target: string) => void} [opts.onTransfer]
   * @param {() => void} [opts.onHangup]
   * @param {object} [opts.config]  overrides for readRapidXConfig()
   * @param {Function} [opts.WebSocketImpl]  injectable for tests
   * @param {Function} [opts.setIntervalImpl] / [opts.clearIntervalImpl] injectable timers
   */
  constructor(opts) {
    super();
    this.callState = opts.callState;
    this.sendFrame = opts.sendFrame;
    this.onTransfer = opts.onTransfer || (() => {});
    this.onHangup = opts.onHangup || (() => {});
    this.onToolCall = opts.onToolCall || null;
    const overrides = Object.fromEntries(
      Object.entries(opts.config || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    this.config = { ...readRapidXConfig(), ...overrides };
    this.logger = opts.logger || console;
    this.WebSocketImpl = opts.WebSocketImpl;
    this.setIntervalImpl = opts.setIntervalImpl || setInterval;
    this.clearIntervalImpl = opts.clearIntervalImpl || clearInterval;
    this.setTimeoutImpl = opts.setTimeoutImpl || setTimeout;
    this.clearTimeoutImpl = opts.clearTimeoutImpl || clearTimeout;

    this.client = null;
    this.ready = false;
    this.closed = false;
    this.failed = false;
    this.spokeAudio = false;
    this.queue = []; // Int16Array chunks of 8 kHz PCM awaiting playout
    this.queuedSamples = 0;
    this.downsampleCarry = new Int16Array(0);
    this.upsampleState = {};
    this.playing = false;
    this.nextDue = 0;
    this.nowImpl = opts.nowImpl || Date.now;
    this.userText = '';
    this.agentText = '';
    this.modelTurnActive = false;
    this.pendingAction = null; // { type: 'transfer', target } | { type: 'hangup' }
    this.pacer = null;
    this.readyTimer = null;
    this.greetingAudioTimer = null;
    // Silence gate state: avoids streaming continuous silent frames to Gemini Live
    this.silenceGate = this.config.silenceGate !== false;
    this.vadRmsThreshold = Number(this.config.vadRmsThreshold || 220);
    this.trailingHoldFrames = Number(this.config.trailingHoldFrames || 30);
    this.initialGraceFrames = 12;
    this.framesSeen = 0;
    this.inSpeechBurst = false;
    this.trailingLeft = 0;
    this.preRoll = [];
    this.silenceFramesSaved = 0;
    this.audioFramesSent = 0;
  }

  get id() {
    return ENGINE_ID;
  }

  start({ greeting } = {}) {
    if (!this.config.apiKey) {
      this._fail('missing API key');
      return this;
    }
    const cs = this.callState;
    this.client = new LiveClient({
      apiKey: this.config.apiKey,
      endpoint: this.config.endpoint,
      WebSocketImpl: this.WebSocketImpl,
      logger: this.logger,
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.clearTimeoutImpl(this.readyTimer);
      this.logger.log(`[RapidX ${cs.callId}] session ready`);
      if (greeting) {
        this.client.sendText(
          `[The phone call has just connected.] Greet the caller now by saying exactly this, then wait for them: "${greeting}"`
        );
        this.greetingAudioTimer = this.setTimeoutImpl(() => {
          if (!this.closed && !this.failed && !this.spokeAudio) {
            this._fail('no greeting audio from realtime model within 5.5s');
          }
        }, 5500);
      }
    });
    this.client.on('audio', (pcm, rate) => this._enqueueModelAudio(pcm, rate));
    this.client.on('inputTranscript', (t) => {
      this.userText += t;
    });
    this.client.on('outputTranscript', (t) => {
      if (this.userText.trim()) this._flushUser();
      this.agentText += t;
    });
    this.client.on('interrupted', () => this._onInterrupted());
    this.client.on('turnComplete', () => this._onTurnComplete());
    this.client.on('toolCall', (calls) => this._onToolCalls(calls));
    this.client.on('goAway', (timeLeft) => {
      this.logger.warn(`[RapidX ${cs.callId}] backend goAway, timeLeft=${JSON.stringify(timeLeft)}`);
    });
    this.client.on('usage', (usage) => {
      if (!cs.apiUsage) {
        cs.apiUsage = { engine: ENGINE_ID, model: this.config.model || DEFAULT_MODEL };
      }
      cs.apiUsage.engine = ENGINE_ID;
      cs.apiUsage.model = this.config.model || cs.apiUsage.model || DEFAULT_MODEL;
      cs.apiUsage.inputTokens = Math.max(cs.apiUsage.inputTokens || 0, Number(usage.promptTokenCount || 0));
      cs.apiUsage.outputTokens = Math.max(cs.apiUsage.outputTokens || 0, Number(usage.responseTokenCount || 0));
      cs.apiUsage.totalTokens = Math.max(cs.apiUsage.totalTokens || 0, Number(usage.totalTokenCount || 0));
      cs.apiUsage.textInputTokens = Math.max(cs.apiUsage.textInputTokens || 0, Number(usage.textInputTokens || 0));
      cs.apiUsage.audioInputTokens = Math.max(cs.apiUsage.audioInputTokens || 0, Number(usage.audioInputTokens || 0));
      cs.apiUsage.textOutputTokens = Math.max(cs.apiUsage.textOutputTokens || 0, Number(usage.textOutputTokens || 0));
      cs.apiUsage.audioOutputTokens = Math.max(cs.apiUsage.audioOutputTokens || 0, Number(usage.audioOutputTokens || 0));
      cs.apiUsage.silenceFramesSaved = this.silenceFramesSaved;
      cs.apiUsage.audioFramesSent = this.audioFramesSent;
    });
    this.client.on('error', (err) => {
      this.logger.error(`[RapidX ${cs.callId}] socket error: ${err.message}`);
      if (!this.ready) this._fail(err.message);
    });
    this.client.on('close', ({ code, reason, expected }) => {
      if (expected || this.closed) return;
      // Read the close reason: 1011 can mean billing/quota, not only a bad request.
      this._fail(`socket closed ${code}${reason ? `: ${reason}` : ''}`);
    });

    this.client.connect({
      model: this.config.model,
      voiceName: this.config.voiceName,
      languageCode: this.config.languageCode,
      silenceDurationMs: this.config.silenceDurationMs,
      startSensitivity: this.config.startSensitivity,
      endSensitivity: this.config.endSensitivity,
      prefixPaddingMs: this.config.prefixPaddingMs,
      systemInstruction: buildSystemInstruction({
        organizationName: cs.organizationName,
        knowledgeContext: cs.knowledgeContext,
        direction: cs.direction,
      }),
      tools: TOOL_DECLARATIONS,
    });

    this.readyTimer = this.setTimeoutImpl(() => {
      if (!this.ready) this._fail('realtime session setup timed out');
    }, READY_TIMEOUT_MS);
    // Poll finely and send on a drift-corrected 20 ms schedule (a bare 20 ms timer runs slow and
    // starves the carrier's jitter buffer, which is heard as crackle).
    this.nextDue = this.nowImpl() + FRAME_MS;
    this.pacer = this.setIntervalImpl(() => this._pace(), 5);
    return this;
  }

  /** Feed one RTP audio payload from the caller. */
  pushCallerRtp(payload, payloadType) {
    if (this.closed || !this.ready) return;
    this.pushCallerPcm(decodeG711(payload, payloadType));
  }

  pushCallerPcm(pcm8k) {
    if (this.closed || !this.ready) return;
    this.framesSeen += 1;
    if (!this.silenceGate) {
      this.audioFramesSent += 1;
      this.client.sendAudio(upsample8kTo16k(pcm8k, this.upsampleState));
      return;
    }

    const rms = pcmFrameRms(pcm8k);
    const hasSpeech = rms >= this.vadRmsThreshold;

    if (hasSpeech) {
      if (this.callState) this.callState.lastSpeechAt = this.nowImpl();
      if (!this.inSpeechBurst) {
        this.inSpeechBurst = true;
        for (const buffered of this.preRoll) {
          this.audioFramesSent += 1;
          this.client.sendAudio(upsample8kTo16k(buffered, this.upsampleState));
        }
        this.preRoll = [];
      }
      this.trailingLeft = this.trailingHoldFrames;
      this.audioFramesSent += 1;
      this.client.sendAudio(upsample8kTo16k(pcm8k, this.upsampleState));
      return;
    }

    // Initial short warm-up frames pass through so handshake/tests work immediately
    if (this.framesSeen <= this.initialGraceFrames && !this.inSpeechBurst) {
      this.audioFramesSent += 1;
      this.client.sendAudio(upsample8kTo16k(pcm8k, this.upsampleState));
      return;
    }

    if (this.inSpeechBurst) {
      if (this.trailingLeft > 0) {
        this.trailingLeft -= 1;
        this.audioFramesSent += 1;
        this.client.sendAudio(upsample8kTo16k(pcm8k, this.upsampleState));
        if (this.trailingLeft === 0) {
          this.inSpeechBurst = false;
          this.client.endAudioStream();
        }
        return;
      }
      this.inSpeechBurst = false;
    }

    // Pure silence: keep tiny 4-frame pre-roll locally, drop streaming to Gemini Live
    this.silenceFramesSaved += 1;
    this.preRoll.push(pcm8k);
    if (this.preRoll.length > 4) this.preRoll.shift();
  }

  get isSpeaking() {
    return this.queuedSamples > 0;
  }

  _enqueueModelAudio(pcm, rate) {
    if (this.closed) return;
    this.modelTurnActive = true;
    const { pcm8k, carry } = downsampleTo8k(pcm, rate, this.downsampleCarry);
    this.downsampleCarry = carry;
    if (pcm8k.length) {
      if (this.greetingAudioTimer) {
        this.clearTimeoutImpl(this.greetingAudioTimer);
        this.greetingAudioTimer = null;
      }
      this.queue.push(pcm8k);
      this.queuedSamples += pcm8k.length;
      this.spokeAudio = true;
    }
  }

  _takeFrame() {
    const frame = new Int16Array(FRAME_SAMPLES);
    let filled = 0;
    while (filled < FRAME_SAMPLES && this.queue.length) {
      const head = this.queue[0];
      const n = Math.min(FRAME_SAMPLES - filled, head.length);
      frame.set(head.subarray(0, n), filled);
      filled += n;
      if (n === head.length) this.queue.shift();
      else this.queue[0] = head.subarray(n);
    }
    this.queuedSamples -= filled;
    return filled === 0 ? null : frame; // a short final frame is zero-padded (silence)
  }

  /** Runs every few ms; sends one frame for each 20 ms that has elapsed (catching up after a stall). */
  _pace() {
    if (this.closed) return;
    const now = this.nowImpl();
    if (now - this.nextDue > FRAME_MS * 5) this.nextDue = now; // long stall: resync instead of bursting
    for (let sent = 0; this.nextDue <= now && sent < 5; sent++) {
      this._tick();
      this.nextDue += FRAME_MS;
    }
  }

  _silenceFrame() {
    return encodeG711(new Int16Array(FRAME_SAMPLES), this.callState.codecPayloadType);
  }

  /**
   * One 20 ms slot. Always sends a packet: speech when there is some, otherwise silence, so the RTP
   * stream (and its timestamps) stays continuous and the far end's jitter buffer never re-syncs.
   */
  _tick() {
    if (this.closed) return;
    if (!this.playing && this.queuedSamples > 0 && (this.queuedSamples >= PREBUFFER_SAMPLES || !this.modelTurnActive)) {
      this.playing = true;
    }
    if (this.playing) {
      const enough = this.queuedSamples >= FRAME_SAMPLES || !this.modelTurnActive;
      const frame = enough ? this._takeFrame() : null;
      if (frame) {
        this.sendFrame(encodeG711(frame, this.callState.codecPayloadType));
        return;
      }
      this.playing = false; // ran dry: rebuffer before resuming
    }
    this.sendFrame(this._silenceFrame());
    if (this.pendingAction && !this.modelTurnActive && this.queuedSamples === 0) this._runPendingAction();
  }

  _onInterrupted() {
    this.queue = [];
    this.queuedSamples = 0;
    this.downsampleCarry = new Int16Array(0);
    this.playing = false;
    if (this.agentText.trim()) this._flushAgent();
  }

  _onTurnComplete() {
    this.modelTurnActive = false;
    if (this.userText.trim()) this._flushUser();
    if (this.agentText.trim()) this._flushAgent();
  }

  _flushUser() {
    const text = this.userText.trim();
    this.userText = '';
    if (!text) return;
    this.callState.history.push({ role: 'user', text });
    this.logger.log(`[CALL ${this.callState.callId}] Caller (${this.callState.callerId}): ${text}`);
  }

  _flushAgent() {
    let text = this.agentText.trim();
    this.agentText = '';
    if (!text) return;
    const tag = TRANSFER_TAG.exec(text);
    if (tag) {
      text = text.replace(tag[0], '').trim();
      if (!this.pendingAction) this.pendingAction = { type: 'transfer', target: tag[1].trim() };
    }
    if (!text) return;
    this.callState.history.push({ role: 'agent', text });
    this.logger.log(`[CALL ${this.callState.callId}] AI Reply: ${text}`);
  }

  async _onToolCalls(calls) {
    const responses = [];
    for (const call of calls) {
      const args = call.args || {};
      if (call.name === 'transfer_call' && args.extension) {
        if (this.callState?.routing?.isOfficeOpen === false) {
          responses.push({
            id: call.id,
            name: call.name,
            response: {
              ok: false,
              error:
                'Transfer denied: The office is CLOSED or on a HOLIDAY today. Tell the caller politely that live transfers to staff or extensions are unavailable today, and offer to answer from the Knowledge Base or book an appointment for when the office reopens.',
            },
          });
          continue;
        }
        this.pendingAction = { type: 'transfer', target: String(args.extension) };
        responses.push({ id: call.id, name: call.name, response: { result: 'transfer started' } });
      } else if (call.name === 'end_call') {
        if (!this.pendingAction) this.pendingAction = { type: 'hangup' };
        responses.push({ id: call.id, name: call.name, response: { result: 'call ending' } });
      } else if (
        (call.name === 'send_otp' ||
          call.name === 'verify_otp_and_send_docs' ||
          call.name === 'get_availability' ||
          call.name === 'check_calendar_slots' ||
          call.name === 'book_appointment') &&
        typeof this.onToolCall === 'function'
      ) {
        try {
          const result = await this.onToolCall(call.name, args);
          responses.push({ id: call.id, name: call.name, response: result || { ok: true } });
        } catch (err) {
          responses.push({
            id: call.id,
            name: call.name,
            response: { ok: false, error: err?.message || 'tool execution failed' },
          });
        }
      } else {
        responses.push({ id: call.id, name: call.name, response: { error: 'unknown or invalid tool call' } });
      }
    }
    if (responses.length && this.client && !this.closed) this.client.sendToolResponse(responses);
    // Tool calls end the model's speech for this turn; act once queued audio has played out.
    this.modelTurnActive = false;
  }

  _runPendingAction() {
    const action = this.pendingAction;
    this.pendingAction = null;
    if (action.type === 'transfer') {
      this.logger.log(`[RapidX ${this.callState.callId}] transfer -> ${action.target}`);
      this.emit('transfer', action.target);
      this.onTransfer(action.target);
    } else if (action.type === 'hangup') {
      this.logger.log(`[RapidX ${this.callState.callId}] agent ended call`);
      this.emit('hangup');
      this.onHangup();
    }
  }

  _fail(reason) {
    if (this.failed || this.closed) return;
    this.failed = true;
    this.logger.error(`[RapidX ${this.callState.callId}] engine failed: ${reason}`);
    const spokeAudio = this.spokeAudio;
    this.close();
    this.emit('failed', { reason, spokeAudio });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.clearIntervalImpl(this.pacer);
    this.clearTimeoutImpl(this.readyTimer);
    if (this.greetingAudioTimer) {
      this.clearTimeoutImpl(this.greetingAudioTimer);
      this.greetingAudioTimer = null;
    }
    this._onTurnComplete();
    if (this.callState) {
      if (!this.callState.apiUsage) {
        this.callState.apiUsage = { engine: ENGINE_ID, model: this.config.model || DEFAULT_MODEL };
      }
      this.callState.apiUsage.silenceFramesSaved = this.silenceFramesSaved;
      this.callState.apiUsage.audioFramesSent = this.audioFramesSent;
    }
    this.queue = [];
    this.queuedSamples = 0;
    if (this.client) this.client.close();
  }
}

function createRapidXSession(opts) {
  return new RapidXSession(opts);
}

module.exports = {
  ENGINE_ID,
  DEFAULT_MODEL,
  DEFAULT_VOICE,
  TOOL_DECLARATIONS,
  RapidXSession,
  createRapidXSession,
  readRapidXConfig,
  buildSystemInstruction,
};

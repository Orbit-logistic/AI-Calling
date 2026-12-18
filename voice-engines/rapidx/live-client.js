'use strict';

/**
 * RapidX engine realtime backend client.
 *
 * Thin raw-WebSocket client for the Google Gemini Live API (BidiGenerateContent).
 * The backend identity never leaves the server: nothing here is exposed to the UI.
 *
 * Events:
 *  - 'ready'                       setupComplete received
 *  - 'audio' (Int16Array, rate)    model speech chunk (16-bit PCM)
 *  - 'inputTranscript' (text)      caller speech transcription chunk
 *  - 'outputTranscript' (text)     model speech transcription chunk
 *  - 'interrupted'                 caller barged in; drop queued audio
 *  - 'turnComplete'
 *  - 'toolCall' ([{id,name,args}])
 *  - 'goAway' (timeLeft)
 *  - 'close' ({code, reason})
 *  - 'error' (Error)
 */
const { EventEmitter } = require('events');
const { base64ToInt16, int16ToBase64, parseRateFromMime, MODEL_INPUT_RATE } = require('./audio');

const LIVE_ENDPOINT =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

function buildLiveUrl(apiKey, endpoint = LIVE_ENDPOINT) {
  return `${endpoint}?key=${encodeURIComponent(apiKey)}`;
}

function buildSetupMessage({
  model,
  voiceName,
  systemInstruction,
  tools = [],
  languageCode,
  silenceDurationMs = 350,
  startSensitivity = 'START_SENSITIVITY_LOW',
  endSensitivity = 'END_SENSITIVITY_HIGH',
  prefixPaddingMs = 80,
}) {
  const modelName = String(model || '').startsWith('models/') ? model : `models/${model}`;
  const speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName } } };
  if (languageCode) speechConfig.languageCode = languageCode;
  const setup = {
    model: modelName,
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig,
    },
    systemInstruction: { parts: [{ text: systemInstruction || '' }] },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        disabled: false,
        // LOW start sensitivity: 8 kHz line noise and echo must not count as the caller talking
        // (it would cut the agent off mid-word). Padding keeps the first syllable of a caller's words.
        startOfSpeechSensitivity: startSensitivity,
        endOfSpeechSensitivity: endSensitivity,
        prefixPaddingMs,
        silenceDurationMs,
      },
      activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
    },
  };
  if (tools.length) setup.tools = [{ functionDeclarations: tools }];
  return { setup };
}

class LiveClient extends EventEmitter {
  constructor({ apiKey, WebSocketImpl, endpoint, logger = console } = {}) {
    super();
    if (!apiKey) throw new Error('RapidX engine: missing realtime API key');
    this.apiKey = apiKey;
    this.endpoint = endpoint || LIVE_ENDPOINT;
    this.WebSocketImpl = WebSocketImpl || require('ws');
    this.logger = logger;
    this.ws = null;
    this.ready = false;
    this.closed = false;
  }

  connect(setupOptions) {
    const ws = new this.WebSocketImpl(buildLiveUrl(this.apiKey, this.endpoint));
    this.ws = ws;
    ws.on('open', () => {
      this._send(buildSetupMessage(setupOptions));
    });
    ws.on('message', (data) => this._onMessage(data));
    ws.on('error', (err) => this.emit('error', err instanceof Error ? err : new Error(String(err))));
    ws.on('close', (code, reason) => {
      const wasClosed = this.closed;
      this.closed = true;
      this.ready = false;
      this.emit('close', { code, reason: reason ? String(reason) : '', expected: wasClosed });
    });
    return this;
  }

  _send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify(obj));
    return true;
  }

  _onMessage(data) {
    let msg;
    try {
      msg = JSON.parse(typeof data === 'string' ? data : Buffer.from(data).toString('utf8'));
    } catch {
      return;
    }

    if (msg.setupComplete) {
      this.ready = true;
      this.emit('ready');
      return;
    }

    if (msg.toolCall && Array.isArray(msg.toolCall.functionCalls)) {
      this.emit('toolCall', msg.toolCall.functionCalls);
    }

    if (msg.goAway) this.emit('goAway', msg.goAway.timeLeft);

    if (msg.usageMetadata) {
      const um = msg.usageMetadata;
      let textInputTokens = 0;
      let audioInputTokens = 0;
      let textOutputTokens = 0;
      let audioOutputTokens = 0;
      if (Array.isArray(um.promptTokensDetails)) {
        for (const d of um.promptTokensDetails) {
          const cnt = Number(d?.tokenCount || 0);
          if (String(d?.modality || '').toUpperCase() === 'AUDIO') audioInputTokens += cnt;
          else textInputTokens += cnt;
        }
      }
      if (Array.isArray(um.responseTokensDetails)) {
        for (const d of um.responseTokensDetails) {
          const cnt = Number(d?.tokenCount || 0);
          if (String(d?.modality || '').toUpperCase() === 'AUDIO') audioOutputTokens += cnt;
          else textOutputTokens += cnt;
        }
      }
      this.emit('usage', {
        promptTokenCount: Number(um.promptTokenCount || 0),
        responseTokenCount: Number(um.responseTokenCount || um.candidatesTokenCount || 0),
        totalTokenCount: Number(um.totalTokenCount || 0),
        textInputTokens,
        audioInputTokens,
        textOutputTokens,
        audioOutputTokens,
      });
    }

    const sc = msg.serverContent;
    if (!sc) return;

    if (sc.interrupted) this.emit('interrupted');

    const parts = (sc.modelTurn && sc.modelTurn.parts) || [];
    for (const part of parts) {
      const inline = part.inlineData;
      if (inline && inline.data && String(inline.mimeType || 'audio/pcm').startsWith('audio/')) {
        this.emit('audio', base64ToInt16(inline.data), parseRateFromMime(inline.mimeType));
      }
    }

    if (sc.inputTranscription && sc.inputTranscription.text) {
      this.emit('inputTranscript', sc.inputTranscription.text);
    }
    if (sc.outputTranscription && sc.outputTranscription.text) {
      this.emit('outputTranscript', sc.outputTranscription.text);
    }
    if (sc.turnComplete) this.emit('turnComplete');
  }

  /** Stream caller audio (16 kHz 16-bit PCM). */
  sendAudio(pcm16k) {
    if (!this.ready) return false;
    return this._send({
      realtimeInput: {
        audio: { data: int16ToBase64(pcm16k), mimeType: `audio/pcm;rate=${MODEL_INPUT_RATE}` },
      },
    });
  }

  /** Tell the model the caller's audio has ended so it answers without waiting for more. */
  endAudioStream() {
    if (!this.ready) return false;
    return this._send({ realtimeInput: { audioStreamEnd: true } });
  }

  /** Send a complete text turn (used to make the agent speak first). */
  sendText(text) {
    if (!this.ready) return false;
    return this._send({
      clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true },
    });
  }

  sendToolResponse(functionResponses) {
    return this._send({ toolResponse: { functionResponses } });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    try {
      if (this.ws) this.ws.close(1000, 'call ended');
    } catch {
      // ignore
    }
  }
}

module.exports = { LiveClient, buildSetupMessage, buildLiveUrl, LIVE_ENDPOINT };

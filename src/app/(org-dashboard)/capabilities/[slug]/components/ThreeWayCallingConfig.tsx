'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Check,
  Headphones,
  Mic,
  PhoneCall,
  PhoneOff,
  Radio,
  Save,
  Settings,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

interface LiveCallItem {
  callId: string;
  dbCallId: string | null;
  callerId: string;
  extension: string;
  direction: string;
  startedAt: number;
  durationSeconds: number;
  interceptMode: string;
  autoRecord: boolean;
  supervisorLinked: boolean;
}

interface RecentCallRecord {
  id: string;
  direction: string;
  fromNumber: string;
  toNumber: string;
  status: string;
  durationSeconds: number | null;
  summaryText: string | null;
  createdAt: string;
}

interface ExtensionOption {
  id: string;
  extensionNumber: string;
  label: string;
  assignedName?: string | null;
  status: string;
}

export default function ThreeWayCallingConfig() {
  const [liveCalls, setLiveCalls] = useState<LiveCallItem[]>([]);
  const [recentCalls, setRecentCalls] = useState<RecentCallRecord[]>([]);
  const [extensions, setExtensions] = useState<ExtensionOption[]>([]);
  const [gatewayOnline, setGatewayOnline] = useState(false);
  const [hasActiveTrunk, setHasActiveTrunk] = useState(false);

  const [autoRecord, setAutoRecord] = useState(true);
  const [whisperTone, setWhisperTone] = useState(true);
  const [supervisorExtension, setSupervisorExtension] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyCallId, setBusyCallId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showCallLogsModal, setShowCallLogsModal] = useState(false);
  const [logDirectionFilter, setLogDirectionFilter] = useState('ALL');
  const [logStatusFilter, setLogStatusFilter] = useState('ALL');

  // Browser live speaker audio streaming state
  const [listeningCallId, setListeningCallId] = useState<string | null>(null);
  const [browserAudioMuted, setBrowserAudioMuted] = useState(false);
  const [browserAudioStatus, setBrowserAudioStatus] = useState<string>('');
  const eventSourceRef = useRef<EventSource | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = browserAudioMuted;
  }, [browserAudioMuted]);

  const stopBrowserAudio = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    nextPlayTimeRef.current = 0;
    setListeningCallId(null);
    setBrowserAudioStatus('');
  }, []);

  useEffect(() => {
    return () => stopBrowserAudio();
  }, [stopBrowserAudio]);

  const toggleBrowserAudio = useCallback(
    (callId: string) => {
      if (listeningCallId === callId) {
        stopBrowserAudio();
        return;
      }
      stopBrowserAudio();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        setFeedback({ type: 'err', text: 'Browser does not support Web Audio playback.' });
        return;
      }
      const ctx = new AudioCtx({ sampleRate: 8000 });
      void ctx.resume().catch(() => {});
      audioCtxRef.current = ctx;
      nextPlayTimeRef.current = ctx.currentTime + 0.06;

      const es = new EventSource(
        `/api/org/three-way-calling/stream?callId=${encodeURIComponent(callId)}`
      );
      eventSourceRef.current = es;
      setListeningCallId(callId);
      setBrowserAudioStatus('Connecting live Caller + AI browser audio...');

      es.addEventListener('connected', () => {
        setBrowserAudioStatus('Listening live in Chrome speakers (Caller + AI)');
      });

      es.onmessage = (ev) => {
        if (mutedRef.current || !audioCtxRef.current) return;
        try {
          const pkt = JSON.parse(ev.data) as { sampleRate?: number; pcmBase64?: string };
          if (!pkt.pcmBase64) return;
          const bin = atob(pkt.pcmBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const int16 = new Int16Array(bytes.buffer);
          if (int16.length === 0) return;

          const audioCtx = audioCtxRef.current;
          const buf = audioCtx.createBuffer(1, int16.length, pkt.sampleRate || 8000);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < int16.length; i++) ch[i] = int16[i] / 32768;

          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(audioCtx.destination);
          const now = audioCtx.currentTime;
          if (nextPlayTimeRef.current < now) nextPlayTimeRef.current = now + 0.02;
          if (nextPlayTimeRef.current - now > 0.6) nextPlayTimeRef.current = now + 0.04;
          src.start(nextPlayTimeRef.current);
          nextPlayTimeRef.current += buf.duration;
        } catch {
          // ignore malformed audio frame
        }
      };

      es.addEventListener('ended', () => {
        stopBrowserAudio();
      });

      es.onerror = () => {
        setBrowserAudioStatus('Live browser audio disconnected.');
        stopBrowserAudio();
      };
    },
    [listeningCallId, stopBrowserAudio]
  );

  const fetchControlRoom = useCallback(async (isInitial = false) => {
    try {
      const res = await fetch('/api/org/three-way-calling', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        settings?: { autoRecord?: boolean; whisperTone?: boolean; supervisorExtension?: string };
        extensions?: ExtensionOption[];
        gatewayOnline?: boolean;
        hasActiveTrunk?: boolean;
        liveCalls?: LiveCallItem[];
        recentCalls?: RecentCallRecord[];
      };
      if (isInitial && data.settings) {
        setAutoRecord(data.settings.autoRecord ?? true);
        setWhisperTone(data.settings.whisperTone ?? true);
        setSupervisorExtension(data.settings.supervisorExtension || '');
      }
      if (Array.isArray(data.extensions)) setExtensions(data.extensions);
      setGatewayOnline(Boolean(data.gatewayOnline));
      setHasActiveTrunk(Boolean(data.hasActiveTrunk));
      if (Array.isArray(data.liveCalls)) setLiveCalls(data.liveCalls);
      if (Array.isArray(data.recentCalls)) setRecentCalls(data.recentCalls);
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchControlRoom(true);
    })();
    const timer = setInterval(() => {
      if (active) void fetchControlRoom(false);
    }, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [fetchControlRoom]);

  useEffect(() => {
    if (!showCallLogsModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCallLogsModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCallLogsModal]);

  const handleSaveSettings = async (
    nextAuto = autoRecord,
    nextTone = whisperTone,
    nextExt = supervisorExtension
  ) => {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/three-way-calling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_SETTINGS',
          autoRecord: nextAuto,
          whisperTone: nextTone,
          supervisorExtension: nextExt,
        }),
      });
      const out = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !out.success) {
        setFeedback({ type: 'err', text: out.error || 'Failed to save supervisor settings.' });
        return;
      }
      setFeedback({ type: 'ok', text: 'Supervisor Intercept & Recording settings saved to database.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleControlAction = async (
    callId: string,
    mode: 'LISTEN' | 'WHISPER' | 'BARGE' | 'DROP'
  ) => {
    setBusyCallId(callId);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/three-way-calling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONTROL',
          callId,
          mode,
          targetExtension: supervisorExtension,
          autoRecord,
          whisperTone,
        }),
      });
      const out = (await res.json()) as { success?: boolean; detail?: string; error?: string };
      if (!res.ok || !out.success) {
        setFeedback({ type: 'err', text: out.error || 'Failed to execute control command.' });
        return;
      }
      setFeedback({ type: 'ok', text: out.detail || `${mode} command executed on SIP call.` });
      await fetchControlRoom(false);
    } finally {
      setBusyCallId(null);
    }
  };

  const formatDuration = (secs: number | null | undefined) => {
    const s = Math.max(0, Number(secs) || 0);
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 text-[#1e1b4b]">
      {/* Curved Glossy Crystal Header matching Call Routing & Transfers */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
            3-Way Calling &amp; Supervisor Intercept
          </h1>
          <p className="text-purple-950/75 font-medium text-xs sm:text-sm mt-1">
            Monitor live calls silently, coach staff via Whisper, barge into 3-way conferences, or send instant SIP BYE hangups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showGuide ? 'Hide User Manual' : 'User Manual'}</span>
          </button>

          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handleSaveSettings()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-lg hover:opacity-95 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Saving...' : 'Save Config'}</span>
          </button>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="crystal-glass-box rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-black text-purple-900/65 uppercase tracking-wider mb-1">
              Live SIP Calls Now
            </p>
            <h3 className="text-3xl font-black text-[#1e1b4b] flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-purple-700" />
              <span>{liveCalls.length}</span>
            </h3>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
              liveCalls.length > 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-purple-100 text-purple-800'
            }`}
          >
            {liveCalls.length > 0 ? 'On Air' : 'Standby'}
          </span>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-black text-purple-900/65 uppercase tracking-wider mb-1">
              PBX Trunk Link
            </p>
            <h3 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Radio className={`w-5 h-5 ${hasActiveTrunk ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>{hasActiveTrunk ? 'Trunk Connected' : 'Not Provisioned'}</span>
            </h3>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
              hasActiveTrunk ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {hasActiveTrunk ? 'Ready' : 'Setup Needed'}
          </span>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-black text-purple-900/65 uppercase tracking-wider mb-1">
              SIP Gateway Engine
            </p>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="relative flex h-3 w-3">
                {gatewayOnline && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    gatewayOnline ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
              </span>
              <h3 className="text-lg font-black text-[#1e1b4b]">
                {gatewayOnline ? 'UDP 5060 Online' : 'Gateway Offline'}
              </h3>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/80 border border-purple-200 text-purple-900 text-[11px] font-black">
            {extensions.length} Ext
          </span>
        </div>
      </div>

      {/* Config Settings — Full-Width Crystal Container */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-900/10 pb-3.5">
          <h3 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <Settings className="w-5 h-5 text-purple-700" />
            <span>Supervisor Intercept &amp; Recording Settings</span>
          </h3>
          <span className="text-[11px] font-bold text-purple-800">
            Synced with SIP Gateway (:5061)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="crystal-glass-box rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-black text-[#1e1b4b]">Auto-Record on Intercept</p>
              <p className="text-xs font-medium text-purple-950/70">
                Save WAV call audio automatically whenever a supervisor listens or barges in.
              </p>
            </div>
            <button
              type="button"
              aria-label="Toggle Auto-Record on Intercept"
              onClick={() => {
                const next = !autoRecord;
                setAutoRecord(next);
                void handleSaveSettings(next, whisperTone, supervisorExtension);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                autoRecord ? 'bg-purple-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  autoRecord ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="crystal-glass-box rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-black text-[#1e1b4b]">Whisper Tone Notification</p>
              <p className="text-xs font-medium text-purple-950/70">
                Play an alert tone before Whisper Coaching starts on an active extension call.
              </p>
            </div>
            <button
              type="button"
              aria-label="Toggle Whisper Notification"
              onClick={() => {
                const next = !whisperTone;
                setWhisperTone(next);
                void handleSaveSettings(autoRecord, next, supervisorExtension);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                whisperTone ? 'bg-purple-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  whisperTone ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="crystal-glass-box rounded-2xl p-4 space-y-2">
            <label htmlFor="supervisor-ext-select" className="block text-sm font-black text-[#1e1b4b]">
              Supervisor SIP Desk / Extension
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                id="supervisor-ext-select"
                aria-label="Pick Supervisor Office Extension"
                value={extensions.some((e) => e.extensionNumber === supervisorExtension) ? supervisorExtension : ''}
                onChange={(e) => setSupervisorExtension(e.target.value)}
                className="flex-1 rounded-xl bg-white/90 border border-purple-200 px-3 py-2 text-xs font-black text-[#1e1b4b] outline-none"
              >
                <option value="">-- Pick Extension --</option>
                {extensions.map((ext) => (
                  <option key={ext.id} value={ext.extensionNumber}>
                    Ext {ext.extensionNumber} — {ext.label}
                    {ext.assignedName ? ` (${ext.assignedName})` : ''}
                  </option>
                ))}
              </select>
              <input
                id="supervisor-ext-custom"
                type="text"
                aria-label="Or type any PABX extension number"
                value={supervisorExtension}
                onChange={(e) => setSupervisorExtension(e.target.value)}
                placeholder="Or type ext (e.g. 101)"
                className="w-full sm:w-36 rounded-xl bg-white/90 border border-purple-200 px-3 py-2 text-xs font-black text-[#1e1b4b] outline-none"
              />
            </div>
            <p className="text-[11px] font-medium text-purple-950/65">
              Choose an office extension (or type any PABX number) to ring on Ext Listen/Whisper/Barge — or use <strong>Browser Listen</strong> below without a phone.
            </p>
          </div>
        </div>

        {showGuide && (
          <div className="rounded-2xl bg-gradient-to-br from-purple-700/8 to-violet-600/10 border border-purple-300/70 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-black text-[#1e1b4b] flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-indigo-700" />
                1. Listen (Silent Monitor)
              </div>
              <p className="text-purple-950/75 font-medium leading-relaxed">
                Quietly monitor an ongoing call between your staff agent and the customer for quality assurance. Streams one-way RTP audio to your selected Supervisor SIP extension without alerting the caller or agent.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-black text-[#1e1b4b] flex items-center gap-1.5">
                <Mic className="w-4 h-4 text-amber-700" />
                2. Whisper (Agent Coaching)
              </div>
              <p className="text-purple-950/75 font-medium leading-relaxed">
                Speak privately to your agent during a live call while keeping the customer muted from your voice. Ideal for coaching new team members or providing real-time guidance on complex inquiries.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-black text-[#1e1b4b] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-purple-700" />
                3. Barge / 3-Way Conference
              </div>
              <p className="text-purple-950/75 font-medium leading-relaxed">
                Join the live conversation as a third participant so the customer, agent, and supervisor can speak together in a 3-way conference bridge, or click the red Hangup button to send a real SIP BYE and end the call immediately.
              </p>
            </div>
          </div>
        )}

        {browserAudioStatus && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 border bg-sky-50 border-sky-200 text-sky-900"
          >
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 animate-pulse shrink-0" />
              <span>{browserAudioStatus}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={browserAudioMuted}
                onClick={() => setBrowserAudioMuted((m) => !m)}
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-[11px] font-bold hover:bg-sky-100 inline-flex items-center gap-1"
              >
                {browserAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{browserAudioMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={stopBrowserAudio}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
              >
                Stop Listening
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs font-extrabold flex items-center gap-2 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Live Call Control Room Table */}
      <div className="crystal-glass-box rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-purple-900/10 flex flex-wrap items-center justify-between gap-2 bg-white/60">
          <div>
            <h3 className="text-base sm:text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-700" />
              <span>Live SIP Call Control Room</span>
            </h3>
            <p className="text-xs font-medium text-purple-950/70 mt-0.5">
              Real-time calls currently running through your company&apos;s SIP Trunk &amp; AI PBX engine.
            </p>
          </div>
          <span className="text-[11px] font-bold text-purple-900 bg-purple-50 border border-purple-200 px-3 py-1 rounded-full">
            Auto-refresh every 4s
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-purple-50/70 border-b border-purple-900/10">
              <tr>
                <th className="px-5 py-3.5 text-[11px] font-black text-purple-950/65 uppercase tracking-wider whitespace-nowrap">
                  Target Extension / Line
                </th>
                <th className="px-5 py-3.5 text-[11px] font-black text-purple-950/65 uppercase tracking-wider whitespace-nowrap">
                  Caller / Customer
                </th>
                <th className="px-5 py-3.5 text-[11px] font-black text-purple-950/65 uppercase tracking-wider whitespace-nowrap">
                  Duration
                </th>
                <th className="px-5 py-3.5 text-[11px] font-black text-purple-950/65 uppercase tracking-wider whitespace-nowrap">
                  Intercept Mode
                </th>
                <th className="px-5 py-3.5 text-[11px] font-black text-purple-950/65 uppercase tracking-wider text-right whitespace-nowrap">
                  Live Control
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-900/10">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs font-bold text-purple-900/60">
                    Checking live SIP Gateway sessions...
                  </td>
                </tr>
              ) : liveCalls.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center space-y-1">
                    <div className="text-xs font-black text-[#1e1b4b]">
                      No live calls active right now on this company&apos;s SIP Trunk
                    </div>
                    <div className="text-[11px] font-medium text-purple-950/65">
                      {hasActiveTrunk
                        ? 'Incoming or outbound SIP calls connected via your PABX will appear here automatically in real time.'
                        : 'Assign an active SIP Trunk & configure Office Extensions first to see live calls here.'}
                    </div>
                  </td>
                </tr>
              ) : (
                liveCalls.map((call) => (
                  <tr key={call.callId} className="hover:bg-purple-50/40 transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-black text-xs text-[#1e1b4b]">Ext {call.extension}</div>
                      <div className="text-[10px] font-bold text-purple-800">{call.direction}</div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap font-mono text-xs font-bold text-slate-700">
                      {call.callerId}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap font-mono text-xs font-bold text-[#1e1b4b]">
                      {formatDuration(call.durationSeconds)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black ${
                          call.interceptMode === 'NONE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : call.interceptMode === 'WHISPER'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-purple-100 text-purple-900'
                        }`}
                      >
                        {call.interceptMode === 'NONE' ? 'Active AI/PBX' : call.interceptMode}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="flex justify-end items-center gap-1.5">
                        <button
                          type="button"
                          aria-pressed={listeningCallId === call.callId}
                          aria-label={
                            listeningCallId === call.callId
                              ? `Stop listening in browser to call ${call.callerId}`
                              : `Listen in browser speaker to call ${call.callerId}`
                          }
                          onClick={() => toggleBrowserAudio(call.callId)}
                          className={`px-2.5 py-2 min-h-[36px] text-[11px] font-bold rounded-lg border inline-flex items-center gap-1 transition ${
                            listeningCallId === call.callId
                              ? 'bg-sky-600 text-white border-sky-700'
                              : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{listeningCallId === call.callId ? 'Stop Browser' : 'Browser Listen'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyCallId === call.callId}
                          aria-label={`Ring Ext ${supervisorExtension || 'Supervisor'} to Listen to ${call.callerId}`}
                          onClick={() => void handleControlAction(call.callId, 'LISTEN')}
                          className="px-2.5 py-2 min-h-[36px] text-[11px] font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center gap-1"
                        >
                          <Headphones className="w-3.5 h-3.5" />
                          <span>Ext Listen</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyCallId === call.callId}
                          onClick={() => void handleControlAction(call.callId, 'WHISPER')}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg inline-flex items-center gap-1"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Whisper</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyCallId === call.callId}
                          onClick={() => void handleControlAction(call.callId, 'BARGE')}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg inline-flex items-center gap-1"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Barge</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyCallId === call.callId}
                          onClick={() => void handleControlAction(call.callId, 'DROP')}
                          title="Send SIP BYE & Drop Call"
                          className="p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                        >
                          <PhoneOff className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Database Calls Audit Log (Compact Trigger + Scrollable Dialog Box) */}
      <div className="crystal-glass-box rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black text-[#1e1b4b]">
              Recent Company Call Logs (Database Synced)
            </h4>
            <p className="text-xs font-semibold text-purple-950/65">
              {recentCalls.length} recent call record{recentCalls.length === 1 ? '' : 's'} synced — open dialog to filter &amp; scroll.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCallLogsModal(true)}
          className="px-4 py-2.5 rounded-2xl bg-purple-800 text-white text-xs font-black hover:bg-purple-900 shadow-sm inline-flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>View Call Logs ({recentCalls.length})</span>
        </button>
      </div>

      {showCallLogsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="call-logs-dialog-title"
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-purple-950/40 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCallLogsModal(false);
          }}
        >
          <div className="crystal-glass-box rounded-3xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-white/80">
            <div className="p-4 sm:p-5 border-b border-purple-900/10 flex flex-wrap items-center justify-between gap-3 bg-white/75">
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-purple-700" />
                <h4 id="call-logs-dialog-title" className="text-base font-black text-[#1e1b4b]">
                  Recent Company Call Logs ({recentCalls.length})
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="call-log-dir-filter" className="sr-only">
                  Filter by direction
                </label>
                <select
                  id="call-log-dir-filter"
                  value={logDirectionFilter}
                  onChange={(e) => setLogDirectionFilter(e.target.value)}
                  className="bg-white border border-purple-200 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="ALL">All Directions</option>
                  <option value="INBOUND">INBOUND</option>
                  <option value="OUTBOUND">OUTBOUND</option>
                </select>
                <label htmlFor="call-log-status-filter" className="sr-only">
                  Filter by status
                </label>
                <select
                  id="call-log-status-filter"
                  value={logStatusFilter}
                  onChange={(e) => setLogStatusFilter(e.target.value)}
                  className="bg-white border border-purple-200 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="RINGING">RINGING</option>
                  <option value="FAILED">FAILED</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowCallLogsModal(false)}
                  aria-label="Close Call Logs dialog"
                  className="p-2 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto overflow-x-auto flex-1 bg-white/40">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-purple-50 border-b border-purple-900/10 text-purple-950/75 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-black">Direction</th>
                    <th className="px-5 py-3 font-black">From</th>
                    <th className="px-5 py-3 font-black">To / Ext</th>
                    <th className="px-5 py-3 font-black">Status</th>
                    <th className="px-5 py-3 font-black">Duration</th>
                    <th className="px-5 py-3 font-black">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-900/10">
                  {recentCalls
                    .filter(
                      (rc) =>
                        (logDirectionFilter === 'ALL' || rc.direction === logDirectionFilter) &&
                        (logStatusFilter === 'ALL' || rc.status === logStatusFilter)
                    )
                    .map((rc) => (
                      <tr key={rc.id} className="hover:bg-white/60">
                        <td className="px-5 py-3 font-black text-purple-900">{rc.direction}</td>
                        <td className="px-5 py-3 font-mono font-bold text-[#1e1b4b]">{rc.fromNumber}</td>
                        <td className="px-5 py-3 font-mono font-bold text-slate-700">{rc.toNumber}</td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 font-black">
                            {rc.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono font-bold">{formatDuration(rc.durationSeconds)}</td>
                        <td className="px-5 py-3 max-w-sm text-purple-950/75 whitespace-normal">
                          {rc.summaryText || '—'}
                        </td>
                      </tr>
                    ))}
                  {recentCalls.filter(
                    (rc) =>
                      (logDirectionFilter === 'ALL' || rc.direction === logDirectionFilter) &&
                      (logStatusFilter === 'ALL' || rc.status === logStatusFilter)
                  ).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-purple-950/60 font-semibold">
                        No call logs match the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

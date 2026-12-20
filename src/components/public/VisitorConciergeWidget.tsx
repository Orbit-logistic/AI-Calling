'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  PhoneCall,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  links?: Array<{ label: string; href: string }>;
}

type WidgetView = 'launcher' | 'chat' | 'voice';

const QUICK_PROMPTS = [
  'नेपालमा कल र मेसेजको रेट कति छ?',
  'What does AI Cold Calling do?',
  'Explain Customer 360° CRM',
  'How do I start a Free Trial?',
];

function downsampleBuffer(samples: Float32Array, inputRate: number, targetRate = 16000): Int16Array {
  if (inputRate === targetRate) {
    const out = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcIdx = i * ratio;
    const idx = Math.floor(srcIdx);
    const frac = srcIdx - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(samples.length - 1, idx + 1)] ?? s0;
    const val = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    result[i] = val < 0 ? val * 0x8000 : val * 0x7fff;
  }
  return result;
}

function encodeFloatChunksToWav16k(chunks: Float32Array[], sampleRate: number): Blob {
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  const pcm16k = downsampleBuffer(merged, sampleRate, 16000);
  const dataBytes = pcm16k.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let byteOffset = 44;
  for (let i = 0; i < pcm16k.length; i++) {
    view.setInt16(byteOffset, pcm16k[i], true);
    byteOffset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export interface VisitorConciergeWidgetProps {
  organizationId?: string;
  organizationName?: string;
  initialTitle?: string;
  initialWelcome?: string;
  embedded?: boolean;
  avatarSrc?: string;
}

export function VisitorConciergeWidget({
  organizationId,
  organizationName,
  initialTitle,
  initialWelcome,
  embedded = false,
  avatarSrc,
}: VisitorConciergeWidgetProps = {}) {
  const resolvedAvatarSrc =
    avatarSrc || (organizationId ? '/images/nepali-ai-avatar.svg' : '/images/nexus-concierge-avatar.jpg');
  const [minimized, setMinimized] = useState(!embedded);
  const [view, setView] = useState<WidgetView>('launcher');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('talk') === '1') {
      setMinimized(false);
      setView('voice');
    } else if (params.get('chat') === '1') {
      setMinimized(false);
      setView('chat');
    }
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        initialWelcome ||
        'नमस्ते! म Nexus AI सहायक हुँ। तपाईं जुनसुकै भाषामा प्रश्न सोध्न वा बोल्न सक्नुहुन्छ। Hello! Ask me anything in any language by Voice or Chat.',
      links: organizationId
        ? undefined
        : [
            { label: 'AI Cold Calling', href: '/products/ai-cold-calling' },
            { label: 'Official Trial', href: '/free-trial' },
          ],
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Visitor identity for Super Admin Enquiries
  const [sessionId] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const [showContactBar, setShowContactBar] = useState(false);
  const [visitorName, setVisitorName] = useState('');
  const [visitorContact, setVisitorContact] = useState('');
  const [contactSaved, setContactSaved] = useState(false);

  // Voice Concierge state (Nexus Engine realtime)
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Tap mic & speak in any language');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const wavChunksRef = useRef<Float32Array[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const isListeningRef = useRef(false);
  const viewRef = useRef<WidgetView>('launcher');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const msgCounterRef = useRef(1);

  const switchView = (nextView: WidgetView) => {
    viewRef.current = nextView;
    setView(nextView);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, view]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      processorRef.current?.disconnect();
      sourceNodeRef.current?.disconnect();
      void audioCtxRef.current?.close().catch(() => {});
      currentAudioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const playAudioBase64OrSpeech = async (audioBase64?: string, mimeType?: string, fallbackText?: string) => {
    currentAudioRef.current?.pause();
    if (audioBase64) {
      setIsSpeaking(true);
      try {
        const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`);
        currentAudioRef.current = audio;
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          void audio.play().catch(() => resolve());
        });
        setIsSpeaking(false);
        return;
      } catch {
        setIsSpeaking(false);
      }
    }

    if (fallbackText) {
      await speakViaTtsOrBrowser(fallbackText);
    }
  };

  const speakViaTtsOrBrowser = async (text: string) => {
    setIsSpeaking(true);
    try {
      const ttsRes = await fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'tts',
          text,
          ...(organizationId ? { organizationId } : {}),
        }),
      });
      const ttsData = (await ttsRes.json()) as { audioBase64?: string; mimeType?: string };
      if (ttsData.audioBase64) {
        const audio = new Audio(`data:${ttsData.mimeType || 'audio/mpeg'};base64,${ttsData.audioBase64}`);
        currentAudioRef.current = audio;
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          void audio.play().catch(() => resolve());
        });
        setIsSpeaking(false);
        return;
      }
    } catch {
      // Fallback cleanly to browser speech synthesis below
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      await new Promise<void>((resolve) => {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = /[\u0900-\u097F]/.test(text) ? 'ne-NP' : 'en-US';
        const fallbackTimer = setTimeout(() => {
          setIsSpeaking(false);
          resolve();
        }, 15000);
        utter.onend = () => {
          clearTimeout(fallbackTimer);
          setIsSpeaking(false);
          resolve();
        };
        utter.onerror = () => {
          clearTimeout(fallbackTimer);
          setIsSpeaking(false);
          resolve();
        };
        window.speechSynthesis.speak(utter);
      });
    } else {
      setIsSpeaking(false);
    }
  };

  const playOneRingBell = async () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(440, now);
      osc2.frequency.setValueAtTime(480, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
      gain.gain.setValueAtTime(0.14, now + 0.58);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.74);
      osc2.stop(now + 0.74);
      await new Promise((resolve) => setTimeout(resolve, 750));
      await ctx.close().catch(() => {});
    } catch {
      // Ignore if browser blocks Web Audio before interaction
    }
  };

  const askConcierge = async (promptText: string, speakAnswer = false) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `u-${msgCounterRef.current++}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setIsSending(true);

    try {
      const res = await fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          message: trimmed,
          sessionId,
          ...(organizationId ? { organizationId } : {}),
          visitorName: visitorName.trim() || undefined,
          visitorContact: visitorContact.trim() || undefined,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        error?: string;
        links?: Array<{ label: string; href: string }>;
      };
      const replyText =
        data.reply ||
        data.error ||
        'Nexus helps your organization automate voice outreach, extensions, and CRM workflows.';

      const botId = `a-${msgCounterRef.current++}`;
      setMessages((prev) => [
        ...prev,
        {
          id: botId,
          role: 'assistant',
          text: replyText,
          links: data.links,
        },
      ]);

      if (speakAnswer) {
        setVoiceStatus('Nexus AI is speaking...');
        await speakViaTtsOrBrowser(replyText);
        setVoiceStatus('Tap mic to continue speaking');
      }
    } catch {
      const errId = `e-${msgCounterRef.current++}`;
      setMessages((prev) => [
        ...prev,
        {
          id: errId,
          role: 'assistant',
          text: 'Unable to reach Nexus AI right now. You can explore Products above or click Start Free Trial.',
          links: [{ label: 'Start Official Trial', href: '/free-trial' }],
        },
      ]);
      setVoiceStatus('Tap mic to try again');
    } finally {
      setIsSending(false);
    }
  };

  const submitVoiceBlob = async (blob: Blob, fileName: string) => {
    if (blob.size < 400) {
      setVoiceStatus('Recording too short — please speak clearly.');
      return;
    }

    setIsSending(true);
    setVoiceStatus('Connecting to Nexus Engine...');
    const fd = new FormData();
    fd.append('file', blob, fileName);
    fd.append('sessionId', sessionId);
    if (organizationId) fd.append('organizationId', organizationId);
    if (visitorName.trim()) fd.append('visitorName', visitorName.trim());
    if (visitorContact.trim()) fd.append('visitorContact', visitorContact.trim());

    try {
      const voiceRes = await fetch('/api/public/concierge', { method: 'POST', body: fd });
      const data = (await voiceRes.json()) as {
        transcript?: string;
        reply?: string;
        error?: string;
        audioBase64?: string;
        mimeType?: string;
        links?: Array<{ label: string; href: string }>;
      };

      const spokenQuestion = (data.transcript || '').trim();
      const replyText = (data.reply || data.error || '').trim();

      if (replyText) {
        const additions: ChatMessage[] = [];
        if (spokenQuestion) {
          additions.push({
            id: `u-${msgCounterRef.current++}`,
            role: 'user',
            text: spokenQuestion,
          });
        }
        additions.push({
          id: `a-${msgCounterRef.current++}`,
          role: 'assistant',
          text: replyText,
          links: data.links,
        });
        setMessages((prev) => [...prev, ...additions]);
        setVoiceStatus('Nexus Engine is speaking...');
        await playAudioBase64OrSpeech(data.audioBase64, data.mimeType, replyText);
        if (viewRef.current === 'voice') {
          setIsSending(false);
          void startVoiceCapture(true);
          return;
        }
        setVoiceStatus('Tap mic to continue talking');
      } else if (spokenQuestion) {
        await askConcierge(spokenQuestion, true);
      } else {
        setVoiceStatus('Could not hear clearly — tap mic & speak again or use Let\'s Chat.');
      }
    } catch {
      setVoiceStatus('Voice connection interrupted — please retry or switch to Chat.');
    } finally {
      setIsSending(false);
    }
  };

  const stopVoiceCapture = async (skipSubmit = false) => {
    if (!isListeningRef.current) return;
    isListeningRef.current = false;
    setIsListening(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      return;
    }

    try {
      processorRef.current?.disconnect();
      sourceNodeRef.current?.disconnect();
      gainNodeRef.current?.disconnect();
      const sampleRate = audioCtxRef.current?.sampleRate || 16000;
      await audioCtxRef.current?.close().catch(() => {});
      streamRef.current?.getTracks().forEach((t) => t.stop());

      const chunks = wavChunksRef.current;
      wavChunksRef.current = [];
      if (skipSubmit) {
        setVoiceStatus('Tap mic & speak in any language');
        return;
      }
      const wavBlob = encodeFloatChunksToWav16k(chunks, sampleRate);
      await submitVoiceBlob(wavBlob, 'nexus-voice-query.wav');
    } catch {
      setVoiceStatus('Voice processing failed — tap mic to retry.');
    }
  };

  const startVoiceCapture = async (autoContinue = false) => {
    if (isListeningRef.current) {
      await stopVoiceCapture();
      return;
    }

    currentAudioRef.current?.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setVoiceStatus('Listening... Speak now (auto-sends when you pause)');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        wavChunksRef.current = [];
        const source = ctx.createMediaStreamSource(stream);
        sourceNodeRef.current = source;
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;
        const zeroGain = ctx.createGain();
        zeroGain.gain.value = 0;
        gainNodeRef.current = zeroGain;

        let startedAt = 0;
        let speechDetected = false;
        let lastSpeechAt = 0;

        processor.onaudioprocess = (event) => {
          if (!isListeningRef.current) return;
          const input = event.inputBuffer.getChannelData(0);
          wavChunksRef.current.push(new Float32Array(input));

          let sumSq = 0;
          for (let i = 0; i < input.length; i++) {
            sumSq += input[i] * input[i];
          }
          const rms = Math.sqrt(sumSq / Math.max(1, input.length));
          const now = Date.now();
          if (!startedAt) {
            startedAt = now;
            lastSpeechAt = now;
          }
          if (rms > 0.015) {
            speechDetected = true;
            lastSpeechAt = now;
          } else if (speechDetected && now - lastSpeechAt >= 700) {
            void stopVoiceCapture(false);
          } else if (now - startedAt >= 12000) {
            void stopVoiceCapture(!speechDetected);
          } else if (autoContinue && !speechDetected && now - startedAt >= 8500) {
            void stopVoiceCapture(true);
          }
        };
        source.connect(processor);
        processor.connect(zeroGain);
        zeroGain.connect(ctx.destination);
        isListeningRef.current = true;
        setIsListening(true);
        return;
      }

      // Fallback to MediaRecorder
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        await submitVoiceBlob(blob, 'voice-query.webm');
      };
      recorder.start();
      isListeningRef.current = true;
      setIsListening(true);
    } catch {
      setVoiceStatus('Microphone permission needed to talk live.');
    }
  };

  const startVoiceCallSession = async () => {
    switchView('voice');
    setVoiceStatus('Ringing Nexus AI...');
    try {
      const welcomePromise = fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'welcome',
          ...(organizationId ? { organizationId } : {}),
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as Promise<{
        reply?: string;
        audioBase64?: string;
        mimeType?: string;
      } | null>;

      const [, welcomeData] = await Promise.all([playOneRingBell(), welcomePromise]);
      if (viewRef.current !== 'voice') return;

      const greetingText =
        welcomeData?.reply?.trim() ||
        'नमस्ते! Nexus AI Call मा स्वागत छ। म तपाईंलाई कसरी सहयोग गर्न सक्छु? Welcome to Nexus AI Call! How can I help you?';

      setMessages((prev) => [
        ...prev,
        { id: `a-${msgCounterRef.current++}`, role: 'assistant', text: greetingText },
      ]);
      setVoiceStatus('Nexus AI is speaking...');
      await playAudioBase64OrSpeech(welcomeData?.audioBase64, welcomeData?.mimeType, greetingText);
      if (viewRef.current === 'voice') {
        void startVoiceCapture(true);
      }
    } catch {
      if (viewRef.current === 'voice') {
        setVoiceStatus('Tap mic & speak in any language');
      }
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorContact.trim() && !visitorName.trim()) return;
    try {
      const res = await fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enquiry',
          sessionId,
          ...(organizationId ? { organizationId } : {}),
          visitorName: visitorName.trim(),
          visitorContact: visitorContact.trim(),
          message: messages[messages.length - 1]?.text || 'Visitor requested callback',
        }),
      });
      if (res.ok) {
        setContactSaved(true);
        setTimeout(() => {
          setShowContactBar(false);
          setContactSaved(false);
        }, 1200);
      }
    } catch {
      // Ignore transient contact error
    }
  };

  // Minimized Compact Pill at Bottom-Right
  if (minimized) {
    return (
      <div className="fixed bottom-5 right-5 z-50">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Open Nexus AI Concierge"
          className="group flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#2e1065]/95 to-[#4c1d95]/95 backdrop-blur-xl border border-purple-300/45 text-white shadow-[0_12px_32px_rgba(109,40,217,0.5)] hover:scale-105 transition-transform"
        >
          <span className="relative w-10 h-10 rounded-full overflow-hidden border border-white/60 shrink-0">
            <Image
              src={resolvedAvatarSrc}
              alt={organizationName ? `${organizationName} AI Assistant` : 'Nexus AI Advisor'}
              fill
              sizes="40px"
              unoptimized={resolvedAvatarSrc.endsWith('.svg')}
              className="object-cover"
            />
          </span>
          <div className="text-left">
            <div className="text-xs font-black tracking-tight flex items-center gap-1">
              <span className="max-w-[160px] truncate">{organizationName || initialTitle || 'Nexus AI'}</span>
              <Maximize2 className="w-3 h-3 text-purple-200 shrink-0" />
            </div>
            <div className="text-[10px] font-semibold text-purple-200">
              Let&apos;s Talk &amp; Chat
            </div>
          </div>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Nexus AI Assistant Concierge"
      className="fixed bottom-5 right-5 z-50 flex flex-col items-end"
    >
      {/* Top-Right Circular Minimize / Collapse Control */}
      <button
        type="button"
        onClick={() => setMinimized(true)}
        aria-label="Minimize Nexus AI Concierge"
        title="Minimize widget"
        className="-mb-3 mr-1 z-20 w-7 h-7 rounded-full bg-[#1e1b4b] hover:bg-purple-800 border border-purple-300/50 text-white flex items-center justify-center shadow-lg transition-colors"
      >
        <Minimize2 className="w-3.5 h-3.5" />
      </button>

      {/* Glowing Crystal-Dark-Violet Glassmorphism Card */}
      <div
        className={`rounded-2xl overflow-hidden border border-purple-300/40 bg-[#170f3d]/95 backdrop-blur-2xl text-white shadow-[0_0_32px_rgba(124,58,237,0.45),0_20px_50px_-12px_rgba(30,27,75,0.65)] transition-all duration-200 ${
          view === 'launcher' ? 'w-56 sm:w-60' : 'w-80 sm:w-96'
        }`}
      >
        {view === 'launcher' && (
          <>
            {/* Portrait Visual */}
            <div className="relative h-36 w-full overflow-hidden">
              <Image
                src={resolvedAvatarSrc}
                alt={organizationName ? `${organizationName} AI Assistant` : 'Nexus AI Advisor'}
                fill
                sizes="240px"
                unoptimized={resolvedAvatarSrc.endsWith('.svg')}
                className="object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#170f3d] via-transparent to-purple-900/20"
              />
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1e1b4b]/75 border border-purple-300/35 backdrop-blur-md text-[10px] font-bold text-purple-100 max-w-[190px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="truncate">{organizationName ? `${organizationName} AI` : 'Nexus AI Online'}</span>
              </span>
            </div>

            {/* Action Buttons Matched to Theme */}
            <div className="px-3.5 pb-3 pt-1 space-y-2">
              <button
                type="button"
                onClick={() => void startVoiceCallSession()}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-700/85 to-violet-700/85 hover:from-purple-600 hover:to-violet-600 border border-purple-300/45 text-white text-xs font-black tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(124,58,237,0.4)] transition-all"
              >
                <Mic className="w-3.5 h-3.5 text-purple-200" />
                <span>LET&apos;S TALK</span>
              </button>

              <button
                type="button"
                onClick={() => switchView('chat')}
                className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-purple-300/40 text-purple-50 text-xs font-black tracking-wider uppercase flex items-center justify-center gap-2 transition-all"
              >
                <MessageSquare className="w-3.5 h-3.5 text-purple-200" />
                <span>LET&apos;S CHAT</span>
              </button>

              <div className="pt-1 flex items-center justify-end gap-1.5 text-[10px] font-bold text-purple-200/85">
                <Sparkles className="w-3 h-3 text-purple-300" />
                <span>POWERED BY</span>
                <span className="font-black text-white">Nexus AI</span>
              </div>
            </div>
          </>
        )}

        {view !== 'launcher' && (
          <div className="flex flex-col h-[440px]">
            {/* Expanded Subheader */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#2e1065] to-[#3b1578] border-b border-purple-300/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isListeningRef.current) void stopVoiceCapture(true);
                    currentAudioRef.current?.pause();
                    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                    switchView('launcher');
                  }}
                  aria-label="Back to Concierge Launcher"
                  className="p-1 rounded-lg hover:bg-white/15 text-purple-100"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-purple-300/60 shrink-0">
                  <Image
                    src={resolvedAvatarSrc}
                    alt={organizationName ? `${organizationName} AI Assistant` : 'Nexus AI Advisor'}
                    fill
                    sizes="32px"
                    unoptimized={resolvedAvatarSrc.endsWith('.svg')}
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="text-xs font-black text-white leading-tight">
                    {initialTitle || organizationName || 'Nexus AI Concierge'}
                  </div>
                  <div className="text-[10px] font-semibold text-purple-200">
                    {view === 'voice' ? 'Nexus Engine • Multilingual Voice' : 'Ask Anything • Any Language'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-white/10 rounded-full p-0.5 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    if (viewRef.current !== 'voice') void startVoiceCallSession();
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                    view === 'voice' ? 'bg-purple-600 text-white' : 'text-purple-100'
                  }`}
                >
                  Talk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isListeningRef.current) void stopVoiceCapture(true);
                    switchView('chat');
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                    view === 'chat' ? 'bg-purple-600 text-white' : 'text-purple-100'
                  }`}
                >
                  Chat
                </button>
              </div>
            </div>

            {/* Optional Visitor Callback / Contact Bar */}
            <div className="px-3 py-1.5 bg-black/25 border-b border-white/10 flex items-center justify-between gap-2 text-[10px]">
              <span className="text-purple-200/80 truncate">
                {visitorContact
                  ? `Callback: ${visitorName || 'Visitor'} (${visitorContact})`
                  : 'Want our team to follow up?'}
              </span>
              <button
                type="button"
                onClick={() => setShowContactBar((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-purple-600 text-white font-bold shrink-0"
              >
                <PhoneCall className="w-2.5 h-2.5" />
                <span>{showContactBar ? 'Hide' : 'Leave Contact'}</span>
              </button>
            </div>

            {showContactBar && (
              <form onSubmit={handleSaveContact} className="p-2.5 bg-[#22124d] border-b border-purple-300/20 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="Your Name"
                    className="bg-white/10 border border-purple-300/30 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-purple-200/50 outline-none"
                  />
                  <input
                    type="text"
                    value={visitorContact}
                    onChange={(e) => setVisitorContact(e.target.value)}
                    placeholder="Phone / WhatsApp / Email"
                    className="bg-white/10 border border-purple-300/30 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-purple-200/50 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-[11px] font-bold text-white flex items-center justify-center gap-1"
                >
                  {contactSaved ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Saved for Super Admin!
                    </>
                  ) : (
                    'Save Contact for Callback'
                  )}
                </button>
              </form>
            )}

            {view === 'voice' ? (
              <div className="flex-1 p-4 flex flex-col justify-between overflow-y-auto">
                <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                  {messages.slice(-5).map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-2xl text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-purple-600/35 border border-purple-400/30 ml-6 text-white'
                          : 'bg-white/10 border border-white/15 mr-4 text-purple-50'
                      }`}
                    >
                      <p>{m.text}</p>
                      {m.links && m.links.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {m.links.map((l) => (
                            <Link
                              key={l.href}
                              href={l.href}
                              target={l.href.startsWith('http') ? '_blank' : undefined}
                              rel={l.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-700/80 hover:bg-purple-600 text-[10px] font-bold text-white"
                            >
                              {l.label} <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {isSending && (
                    <div className="p-2.5 rounded-2xl bg-white/10 text-[11px] text-purple-200 mr-12 animate-pulse">
                      Nexus Engine processing voice...
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/15 flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startVoiceCapture()}
                    disabled={isSending}
                    className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl transition-all ${
                      isListening
                        ? 'bg-gradient-to-r from-orange-500 to-rose-500 scale-105 ring-4 ring-rose-400/40'
                        : 'bg-gradient-to-r from-purple-600 to-violet-600 hover:scale-105 ring-4 ring-purple-400/25'
                    }`}
                    aria-label={isListening ? 'Stop voice recording' : 'Start voice query'}
                  >
                    {isListening ? (
                      <MicOff className="w-7 h-7 text-white" />
                    ) : isSpeaking ? (
                      <Volume2 className="w-7 h-7 text-white animate-pulse" />
                    ) : (
                      <Mic className="w-7 h-7 text-white" />
                    )}
                  </button>
                  <p className="text-[11px] font-semibold text-purple-200 text-center">
                    {voiceStatus}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Scrollable Chat History */}
                <div className="flex-1 p-3.5 overflow-y-auto space-y-3">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-2xl text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-gradient-to-r from-purple-700 to-violet-700 ml-8 text-white shadow-sm'
                          : 'bg-white/10 border border-white/15 mr-6 text-purple-50'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.text}</p>
                      {m.links && m.links.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {m.links.map((l) => (
                            <Link
                              key={l.href}
                              href={l.href}
                              target={l.href.startsWith('http') ? '_blank' : undefined}
                              rel={l.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-purple-600 text-[10px] font-bold text-white transition-colors"
                            >
                              {l.label} <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {isSending && (
                    <div className="p-2.5 rounded-2xl bg-white/10 text-[11px] text-purple-200 mr-12 animate-pulse">
                      Thinking...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Starter Prompts */}
                <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => void askConcierge(qp, false)}
                      className="shrink-0 px-2.5 py-1 rounded-full bg-white/10 hover:bg-purple-700/70 border border-purple-300/25 text-[10px] font-semibold text-purple-100 transition-colors"
                    >
                      {qp}
                    </button>
                  ))}
                </div>

                {/* Message Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askConcierge(inputText, false);
                  }}
                  className="p-2.5 border-t border-white/15 flex items-center gap-2 bg-black/20"
                >
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Ask in Nepali, English, or any language..."
                    aria-label="Ask Nexus AI Concierge"
                    className="flex-1 bg-white/10 border border-purple-300/30 rounded-xl px-3 py-2 text-xs text-white placeholder:text-purple-200/50 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !inputText.trim()}
                    aria-label="Send message"
                    className="p-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 disabled:opacity-45 text-white shadow-md"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

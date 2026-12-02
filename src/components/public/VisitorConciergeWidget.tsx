'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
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
  'What does AI Cold Calling do?',
  'Explain Customer 360° CRM',
  'How do Smart Office Extensions work?',
];

export function VisitorConciergeWidget() {
  const [minimized, setMinimized] = useState(true);
  const [view, setView] = useState<WidgetView>('launcher');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'नमस्ते! म Nexus AI सहायक हुँ। Nexus का सेवा र सुविधाबारे सोध्नुहोस्। Hello! I can also help with Nexus products and services.',
      links: [
        { label: 'AI Cold Calling', href: '/products/ai-cold-calling' },
        { label: 'Official Trial', href: '/free-trial' },
      ],
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Voice Concierge state
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Tap microphone to ask by voice');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const msgCounterRef = useRef(1);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, view]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakResponse = async (text: string) => {
    setIsSpeaking(true);
    try {
      const ttsRes = await fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tts', text }),
      });
      const ttsData = await ttsRes.json();

      if (ttsData.audioBase64) {
        const audio = new Audio(`data:${ttsData.mimeType || 'audio/mpeg'};base64,${ttsData.audioBase64}`);
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        await audio.play();
        return;
      }
    } catch {
      // Fallback cleanly to browser speech synthesis below
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setIsSpeaking(false);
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
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      const replyText =
        data.reply || 'Nexus helps your organization automate voice outreach, extensions, and CRM workflows.';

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
        setVoiceStatus('Nexus AI is replying...');
        await speakResponse(replyText);
        setVoiceStatus('Tap microphone to continue');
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
      setVoiceStatus('Tap microphone to try again');
    } finally {
      setIsSending(false);
    }
  };

  const startVoiceCapture = async () => {
    if (isListening) {
      // Stop recording cleanly
      mediaRecorderRef.current?.stop();
      setIsListening(false);
      return;
    }

    setVoiceStatus('Listening... click mic to finish');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setVoiceStatus('Recording too short — please speak clearly.');
          return;
        }

        setVoiceStatus('Transcribing via Nexus Speech AI...');
        const fd = new FormData();
        fd.append('file', blob, 'voice-query.webm');

        try {
          const sttRes = await fetch('/api/public/concierge', { method: 'POST', body: fd });
          const sttJson = await sttRes.json();
          const transcript = (sttJson.transcript || '').trim();

          if (transcript) {
            await askConcierge(transcript, true);
          } else {
            setVoiceStatus('Cloud STT pending activation — try typing in Let\'s Chat or speak using browser dictation.');
          }
        } catch {
          setVoiceStatus('Voice upload error — please switch to Let\'s Chat or retry.');
        }
      };

      recorder.start();
      setIsListening(true);
    } catch {
      setVoiceStatus('Microphone permission needed to talk live.');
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
              src="/images/nexus-concierge-avatar.jpg"
              alt="Nexus AI Advisor"
              fill
              sizes="40px"
              className="object-cover"
            />
          </span>
          <div className="text-left">
            <div className="text-xs font-black tracking-tight flex items-center gap-1">
              <span>Nexus AI</span>
              <Maximize2 className="w-3 h-3 text-purple-200" />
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
                src="/images/nexus-concierge-avatar.jpg"
                alt="Nexus AI Advisor"
                fill
                sizes="240px"
                className="object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#170f3d] via-transparent to-purple-900/20"
              />
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1e1b4b]/75 border border-purple-300/35 backdrop-blur-md text-[10px] font-bold text-purple-100">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
                Nexus AI Online
              </span>
            </div>

            {/* Action Buttons Matched to Theme */}
            <div className="px-3.5 pb-3 pt-1 space-y-2">
              <button
                type="button"
                onClick={() => setView('voice')}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-700/85 to-violet-700/85 hover:from-purple-600 hover:to-violet-600 border border-purple-300/45 text-white text-xs font-black tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(124,58,237,0.4)] transition-all"
              >
                <Mic className="w-3.5 h-3.5 text-purple-200" />
                <span>LET&apos;S TALK</span>
              </button>

              <button
                type="button"
                onClick={() => setView('chat')}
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
          <div className="flex flex-col h-[420px]">
            {/* Expanded Subheader */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#2e1065] to-[#3b1578] border-b border-purple-300/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isListening) {
                      mediaRecorderRef.current?.stop();
                      setIsListening(false);
                    }
                    setView('launcher');
                  }}
                  aria-label="Back to Concierge Launcher"
                  className="p-1 rounded-lg hover:bg-white/15 text-purple-100"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-purple-300/60 shrink-0">
                  <Image
                    src="/images/nexus-concierge-avatar.jpg"
                    alt="Nexus AI Advisor"
                    fill
                    sizes="32px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="text-xs font-black text-white leading-tight">
                    Nexus AI Concierge
                  </div>
                  <div className="text-[10px] font-semibold text-purple-200">
                    {view === 'voice' ? 'Nepali & English Voice' : 'Interactive Product AI'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-white/10 rounded-full p-0.5 border border-white/15">
                <button
                  type="button"
                  onClick={() => setView('voice')}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                    view === 'voice' ? 'bg-purple-600 text-white' : 'text-purple-100'
                  }`}
                >
                  Talk
                </button>
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                    view === 'chat' ? 'bg-purple-600 text-white' : 'text-purple-100'
                  }`}
                >
                  Chat
                </button>
              </div>
            </div>

            {view === 'voice' ? (
              <div className="flex-1 p-4 flex flex-col justify-between overflow-y-auto">
                <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                  {messages.slice(-4).map((m) => (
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
                </div>

                <div className="pt-4 border-t border-white/15 flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    onClick={startVoiceCapture}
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
                      <p>{m.text}</p>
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
                      onClick={() => askConcierge(qp, false)}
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
                    askConcierge(inputText, false);
                  }}
                  className="p-2.5 border-t border-white/15 flex items-center gap-2 bg-black/20"
                >
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Ask about Nexus features..."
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

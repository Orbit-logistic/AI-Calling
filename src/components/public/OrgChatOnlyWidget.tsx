'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Maximize2, MessageSquare, Minimize2, Send, Sparkles, UserCheck } from 'lucide-react';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export function OrgChatOnlyWidget({
  organizationId,
  organizationName,
  initialTitle,
  initialWelcome,
}: {
  organizationId: string;
  organizationName: string;
  initialTitle: string;
  initialWelcome: string;
}) {
  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: initialWelcome || `नमस्कार ! ${organizationName} मा स्वागत छ। म के सहयोग गर्न सक्छु?`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [showContactForm, setShowContactForm] = useState(false);
  const [visitorName, setVisitorName] = useState('');
  const [visitorContact, setVisitorContact] = useState('');
  const [sessionId] = useState(() => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/public/org-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          message: text,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          sessionId,
          visitorName: visitorName.trim() || undefined,
          visitorContact: visitorContact.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            data.reply ||
            data.error ||
            'माफ गर्नुहोस्, अहिले उत्तर दिन सकिएन। कृपया पुनः प्रयास गर्नुहोस्।',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'नेटवर्क समस्या देखियो। कृपया पुनः प्रयास गर्नुहोस्।',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label={`Open ${organizationName} AI Chat`}
          className="flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#2e1065] to-[#4c1d95] border border-purple-300/50 text-white shadow-2xl hover:scale-105 transition-transform"
        >
          <span className="relative w-10 h-10 rounded-full overflow-hidden border border-white/60 shrink-0">
            <Image
              src="/images/nepali-namaskar-avatar.jpg"
              alt={`${organizationName} AI Assistant`}
              fill
              sizes="40px"
              className="object-cover object-top"
            />
          </span>
          <div className="text-left">
            <div className="text-xs font-black tracking-tight flex items-center gap-1">
              <span className="max-w-[170px] truncate">{organizationName}</span>
              <Maximize2 className="w-3 h-3 text-purple-200 shrink-0" />
            </div>
            <div className="text-[10px] font-semibold text-purple-200 flex items-center gap-1">
              <MessageSquare className="w-2.5 h-2.5" /> Chat Support
            </div>
          </div>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={`${organizationName} AI Chat Assistant`}
      className="fixed bottom-3 right-3 z-50 w-[calc(100vw-1.5rem)] max-w-[390px] rounded-2xl overflow-hidden border border-purple-300/45 bg-[#170f3d]/95 backdrop-blur-2xl text-white shadow-2xl flex flex-col h-[540px] max-h-[calc(100vh-1.5rem)]"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-gradient-to-r from-[#2e1065] to-[#4c1d95] border-b border-purple-300/20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative w-9 h-9 rounded-full overflow-hidden border border-white/60 shrink-0">
            <Image
              src="/images/nepali-namaskar-avatar.jpg"
              alt={`${organizationName} AI Assistant`}
              fill
              sizes="36px"
              className="object-cover object-top"
            />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-black text-white truncate">
              {initialTitle || organizationName}
            </div>
            <div className="text-[10px] text-emerald-300 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Online
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowContactForm((v) => !v)}
            aria-label="Leave contact details"
            title="Leave Contact"
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-purple-100 inline-flex items-center gap-1"
          >
            <UserCheck className="w-3 h-3" /> Contact
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize chat widget"
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Optional Contact Info Bar */}
      {showContactForm && (
        <div className="px-3.5 py-2.5 bg-purple-950/80 border-b border-purple-300/20 grid grid-cols-2 gap-2 text-xs">
          <input
            type="text"
            value={visitorName}
            onChange={(e) => setVisitorName(e.target.value)}
            placeholder="Your Name"
            aria-label="Your Name"
            className="rounded-lg bg-white/10 border border-purple-300/30 px-2.5 py-1.5 text-xs text-white placeholder:text-purple-200/60"
          />
          <input
            type="text"
            value={visitorContact}
            onChange={(e) => setVisitorContact(e.target.value)}
            placeholder="Phone or Email"
            aria-label="Phone or Email"
            className="rounded-lg bg-white/10 border border-purple-300/30 px-2.5 py-1.5 text-xs text-white placeholder:text-purple-200/60"
          />
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-purple-600 text-white rounded-br-sm'
                  : 'bg-white/12 text-purple-50 border border-purple-300/20 rounded-bl-sm'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-3.5 py-2 bg-white/10 text-purple-200 text-[11px] animate-pulse">
              Typing reply...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="p-3 bg-[#120b30] border-t border-purple-300/20 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="नेपाली वा English मा सोध्नुहोस्..."
          aria-label="Ask a question in Nepali or English"
          className="flex-1 rounded-xl bg-white/10 border border-purple-300/30 px-3 py-2 text-xs text-white placeholder:text-purple-200/60 focus:outline-none focus:ring-2 focus:ring-purple-400"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="p-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white disabled:opacity-50 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
      <div className="px-3.5 pb-2.5 pt-1 bg-[#120b30] flex items-center justify-end gap-1.5 text-[10px] font-bold text-purple-200/85">
        <Sparkles className="w-3 h-3 text-purple-300" />
        <span>POWERED BY</span>
        <span className="font-black text-white">Nexus AI</span>
      </div>
    </aside>
  );
}

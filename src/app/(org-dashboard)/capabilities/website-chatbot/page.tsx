'use client';

import React, { useEffect, useState } from 'react';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';
import {
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Globe,
  MessageSquare,
  Mic,
  Save,
  Sparkles,
} from 'lucide-react';

export default function WebsiteChatbotPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  const [orgId, setOrgId] = useState('');
  const [orgName, setOrgName] = useState('Organization');

  const [enabled, setEnabled] = useState(true);
  const [widgetTitle, setWidgetTitle] = useState('Nexus Web Assistant');
  const [welcomeMessage, setWelcomeMessage] = useState(
    'Hello! Ask anything by voice or chat about our services, timings, or follow-ups.'
  );
  const [language, setLanguage] = useState('bilingual');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [syncToCrm, setSyncToCrm] = useState(true);
  const [allowedDomain, setAllowedDomain] = useState('');
  const [origin, setOrigin] = useState('https://your-nexus-domain.com');

  useEffect(() => {
    fetch('/api/org/receptionist-chatbot')
      .then((res) => res.json())
      .then((data) => {
        setOrigin(window.location.origin);
        if (!data.error) {
          setOrgId(data.organizationId || '');
          setOrgName(data.organizationName || 'Organization');
          setEnabled(Boolean(data.chatbot?.enabled ?? true));
          const cfg = data.chatbot?.config || {};
          setWidgetTitle(cfg.widgetTitle || `${data.organizationName || 'Nexus'} AI Assistant`);
          setWelcomeMessage(
            cfg.welcomeMessage ||
              'Hello! Ask anything by voice or chat about our services, timings, or follow-ups.'
          );
          setLanguage(cfg.language || 'bilingual');
          setVoiceEnabled(Boolean(cfg.voiceEnabled ?? true));
          setChatEnabled(Boolean(cfg.chatEnabled ?? true));
          setSyncToCrm(Boolean(cfg.syncToCrm ?? true));
          setAllowedDomain(cfg.allowedDomain || '');
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const orgSlug = orgName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const embedSnippet = `<!-- Nexus Website Voice + Chat AI Widget (${orgName}) -->
<iframe
  src="${origin}/embed/widget/${orgSlug || orgId}"
  title="${widgetTitle}"
  allow="microphone; autoplay"
  style="position:fixed;bottom:16px;right:16px;width:420px;height:620px;max-width:100vw;max-height:100vh;border:0;z-index:9999;background:transparent;"
></iframe>`;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch('/api/org/receptionist-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'website-chatbot',
          enabled,
          config: {
            widgetTitle,
            welcomeMessage,
            language,
            voiceEnabled,
            chatEnabled,
            syncToCrm,
            allowedDomain,
          },
        }),
      });
      if (res.ok) {
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(embedSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center items-center">
        <div className="animate-spin rounded-full h-9 w-9 border-2 border-purple-700 border-t-transparent" />
      </div>
    );
  }

  return (
    <ClientModuleGate moduleSlug="website_chatbot" moduleTitle="Website Voice AI Chatbot">
    <div className="space-y-6 pb-10">
      <div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-frosted-card text-[11px] font-extrabold uppercase tracking-wider text-purple-900 mb-2">
          <Globe className="w-3.5 h-3.5 text-purple-700" /> Website Voice AI Chatbot
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
          {orgName} — Embeddable Website Voice &amp; Chat Concierge
        </h1>
        <p className="text-sm font-medium text-purple-950/70 mt-1">
          Configure how your AI Concierge greets visitors by voice (Let&apos;s Talk) or chat
          (Let&apos;s Chat) on your official website and syncs leads into Customer CRM.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 glass-frosted-card rounded-3xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-purple-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-700" />
              <h2 className="text-base font-black text-[#1e1b4b]">Widget Appearance &amp; Behavior</h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1e1b4b] cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-purple-400 text-purple-700"
              />
              Widget Live
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
                Widget Display Name
              </label>
              <input
                type="text"
                value={widgetTitle}
                onChange={(e) => setWidgetTitle(e.target.value)}
                className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
                Supported Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
              >
                <option value="bilingual">Nepali &amp; English (Auto-Detect)</option>
                <option value="ne-NP">Nepali Primary</option>
                <option value="en-US">English Primary</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
              Welcome Message
            </label>
            <textarea
              rows={2}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              className="w-full rounded-2xl p-3 text-sm border border-purple-300/40"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-purple-950/75 mb-1.5">
              Authorized Website Domain (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. municipality.gov.np"
              value={allowedDomain}
              onChange={(e) => setAllowedDomain(e.target.value)}
              className="w-full rounded-xl p-2.5 text-sm border border-purple-300/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-center gap-2 p-3 rounded-2xl bg-white/70 border border-white text-xs font-bold text-[#1e1b4b] cursor-pointer">
              <input
                type="checkbox"
                checked={voiceEnabled}
                onChange={(e) => setVoiceEnabled(e.target.checked)}
                className="rounded text-purple-700"
              />
              <span>
                <Mic className="w-3.5 h-3.5 inline mr-1 text-purple-700" />
                Voice (Let&apos;s Talk)
              </span>
            </label>
            <label className="flex items-center gap-2 p-3 rounded-2xl bg-white/70 border border-white text-xs font-bold text-[#1e1b4b] cursor-pointer">
              <input
                type="checkbox"
                checked={chatEnabled}
                onChange={(e) => setChatEnabled(e.target.checked)}
                className="rounded text-purple-700"
              />
              <span>
                <MessageSquare className="w-3.5 h-3.5 inline mr-1 text-purple-700" />
                Text (Let&apos;s Chat)
              </span>
            </label>
            <label className="flex items-center gap-2 p-3 rounded-2xl bg-white/70 border border-white text-xs font-bold text-[#1e1b4b] cursor-pointer">
              <input
                type="checkbox"
                checked={syncToCrm}
                onChange={(e) => setSyncToCrm(e.target.checked)}
                className="rounded text-purple-700"
              />
              <span>Sync Leads to CRM</span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Website Chatbot Settings Saved!
              </span>
            ) : (
              <span className="text-[11px] font-medium text-purple-950/60">
                Powered seamlessly by your organization Knowledge Base &amp; Google Cloud AI.
              </span>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Widget Config'}
            </button>
          </div>
        </form>

        {/* Right Live Preview & Copy Embed Code */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-3xl bg-gradient-to-br from-[#170f3d] via-[#27155f] to-[#1e1b4b] text-white p-6 border border-purple-300/35 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-black">
                <Bot className="w-4 h-4 text-purple-300" /> {widgetTitle}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-purple-600/60 text-[10px] font-black">
                {enabled ? 'LIVE PREVIEW' : 'PAUSED'}
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15 text-xs text-purple-50 leading-relaxed">
              {welcomeMessage}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-center text-[11px] font-black uppercase">
                LET&apos;S TALK
              </div>
              <div className="py-2.5 rounded-xl bg-white/15 border border-purple-300/35 text-center text-[11px] font-black uppercase">
                LET&apos;S CHAT
              </div>
            </div>
            <div className="text-[10px] font-bold text-purple-200 text-right">
              POWERED BY Nexus AI
            </div>
          </div>

          <div className="glass-frosted-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#1e1b4b] inline-flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-purple-700" /> Website Embed Code
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1 rounded-xl bg-purple-700/12 hover:bg-purple-700 hover:text-white text-purple-900 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <pre className="p-3 rounded-2xl bg-[#170f3d] text-purple-100 text-[10px] font-mono overflow-x-auto leading-relaxed">
              {embedSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
    </ClientModuleGate>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Webhook,
  Save,
  Send,
  Bot,
  User,
  KeyRound,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
  Globe,
} from 'lucide-react';
import { OMNICHANNEL_CREDENTIAL_FIELDS } from '@/lib/omnichannel-credentials';
import type { OmnichannelProvider } from '@/lib/omnichannel-credentials';
import { Icons } from './OmnichannelAdminClient';

type ChannelKey = OmnichannelProvider | 'WEB_CHAT';

interface IntegrationRecord {
  provider: OmnichannelProvider;
  status: string;
  isActive: boolean;
  isConfigured: boolean;
}

interface PlatformMessage {
  id: string;
  senderType: string;
  content: string;
  createdAt: string;
}

interface PlatformConversation {
  id: string;
  contactId: string;
  contactName?: string | null;
  platform: string;
  aiStatus: string;
  lastMessageAt: string;
  messages: PlatformMessage[];
}

const PROVIDERS: Array<{
  id: ChannelKey;
  name: string;
  icon: (props: React.SVGProps<SVGSVGElement>) => React.ReactNode;
  color: string;
  webhookPath: string;
}> = [
  { id: 'WHATSAPP', name: 'WhatsApp Business', icon: Icons.WhatsApp, color: 'text-emerald-600', webhookPath: '/api/webhooks/meta' },
  { id: 'MESSENGER', name: 'FB Messenger', icon: Icons.Messenger, color: 'text-blue-600', webhookPath: '/api/webhooks/meta' },
  { id: 'INSTAGRAM', name: 'Instagram DMs', icon: Icons.Instagram, color: 'text-pink-600', webhookPath: '/api/webhooks/meta' },
  { id: 'TIKTOK', name: 'TikTok Shop & DMs', icon: Icons.TikTok, color: 'text-slate-900', webhookPath: '/api/webhooks/tiktok?orgId=nexus-ai-official' },
  { id: 'TELEGRAM', name: 'Telegram Bot', icon: Icons.Telegram, color: 'text-sky-600', webhookPath: '/api/webhooks/telegram?orgId=nexus-ai-official' },
  { id: 'CUSTOM_WEBHOOK', name: 'Custom Webhook', icon: Webhook, color: 'text-indigo-600', webhookPath: '/api/webhooks/custom?orgId=nexus-ai-official' },
  { id: 'WEB_CHAT', name: 'Website Chat (Widget)', icon: Globe, color: 'text-violet-600', webhookPath: '/api/public/concierge' },
];

export default function NexusOfficialOmnichannelPanel() {
  const [selectedProvider, setSelectedProvider] = useState<ChannelKey>('WHATSAPP');
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [editingCredentials, setEditingCredentials] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [conversations, setConversations] = useState<PlatformConversation[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [loadingInbox, setLoadingInbox] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/nexus-omnichannel/status');
      if (res.ok) {
        const data = await res.json();
        setIntegrations(data.integrations || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchInbox = useCallback(async () => {
    setLoadingInbox(true);
    try {
      const res = await fetch('/api/admin/nexus-omnichannel/inbox');
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingInbox(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchInbox();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchInbox();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [fetchStatus, fetchInbox]);

  const activeProviderMeta = PROVIDERS.find((p) => p.id === selectedProvider)!;
  const activeRecord = integrations.find((i) => i.provider === selectedProvider);
  const isWebChat = selectedProvider === 'WEB_CHAT';
  const isConfigured = isWebChat || Boolean(activeRecord?.isConfigured && activeRecord?.isActive);
  const fields = isWebChat ? [] : OMNICHANNEL_CREDENTIAL_FIELDS[selectedProvider as OmnichannelProvider];

  const origin =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? window.location.origin
      : 'https://nexusaicall.com';
  const callbackUrl = `${origin}${activeProviderMeta.webhookPath}`;

  const handleProviderSelect = (id: ChannelKey) => {
    setSelectedProvider(id);
    setCredentials({});
    setEditingCredentials(false);
    setNotice(null);
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/nexus-omnichannel/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: selectedProvider, credentials }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: data.error || 'Failed to save credentials' });
      } else {
        setNotice({
          type: 'success',
          text:
            selectedProvider === 'TELEGRAM' && data.telegramWebhookSet
              ? 'Telegram Bot connected and webhook registered automatically!'
              : `${activeProviderMeta.name} connected! Inbound messages will auto-reply from Nexus AI Knowledge Base & Website.`,
        });
        setEditingCredentials(false);
        setCredentials({});
        await fetchStatus();
      }
    } catch {
      setNotice({ type: 'error', text: 'Network error while saving configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const filteredChats = conversations.filter((c) => {
    const norm = c.platform === 'IG_DM' ? 'INSTAGRAM' : c.platform;
    return norm === selectedProvider;
  });
  const activeChat = filteredChats.find((c) => c.id === selectedChatId) || filteredChats[0] || null;

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch('/api/admin/nexus-omnichannel/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: activeChat.id, text: replyText }),
      });
      if (res.ok) {
        setReplyText('');
        await fetchInbox();
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleAiStatus = async (chat: PlatformConversation) => {
    const nextTakeover = chat.aiStatus === 'AI_ACTIVE';
    await fetch('/api/admin/nexus-omnichannel/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: chat.id, takeover: nextTakeover }),
    });
    await fetchInbox();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-purple-50 to-sky-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Nexus AI Official Omnichannel (Direct Client Connect)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Every message received on WhatsApp, FB Messenger, Instagram, TikTok, Telegram, or Custom Webhook
              automatically replies using your <strong>Super Admin Knowledge Base</strong> and{' '}
              <strong>nexusaicall.com Website Info</strong>.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/admin/knowledge-base"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
          >
            Edit Nexus Knowledge Base
          </a>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> Auto-AI Active
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: 6 Social Channels */}
        <div className="lg:col-span-4 bg-white/85 backdrop-blur-md rounded-2xl border border-slate-200 p-4 shadow-sm h-fit">
          <div className="flex items-center justify-between mb-4 px-1">
            <h3 className="text-sm font-bold text-slate-800">Social Channels</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
              All Channels Open
            </span>
          </div>
          <div className="space-y-1.5">
            {PROVIDERS.map((p) => {
              const Icon = p.icon;
              const rec = integrations.find((i) => i.provider === p.id);
              const connected = p.id === 'WEB_CHAT' || Boolean(rec?.isConfigured && rec?.isActive);
              const isSelected = selectedProvider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleProviderSelect(p.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-all border ${
                    isSelected
                      ? 'bg-indigo-50/90 border-indigo-200 shadow-sm'
                      : 'bg-white/60 border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-5 h-5 shrink-0 ${p.color}`} />
                    <span className={`text-sm font-semibold truncate ${isSelected ? 'text-indigo-900' : 'text-slate-700'}`}>
                      {p.name}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                      connected ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {connected ? 'Connected' : 'Unlocked'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Channel Configuration + Live Inbox */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{activeProviderMeta.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your API credentials and webhook details below to connect Nexus AI directly to this platform.
                </p>
              </div>
              {isConfigured && !editingCredentials && !isWebChat && (
                <button
                  type="button"
                  onClick={() => setEditingCredentials(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Update Credentials
                </button>
              )}
            </div>

            {notice && (
              <div
                className={`mb-4 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                  notice.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                {notice.text}
              </div>
            )}

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 mb-5">
              <div className="text-xs font-semibold text-indigo-900 mb-2">
                Callback Webhook URL:{' '}
                <span className="font-mono font-normal text-indigo-700 break-all">{callbackUrl}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedWebhook ? 'Copied' : 'Copy'}
              </button>
            </div>

            {isConfigured && !editingCredentials ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <div className="text-sm font-bold text-slate-900">
                  {activeProviderMeta.name} is Connected & Auto-Replying
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Client messages on {activeProviderMeta.name} are answered automatically using Nexus AI Knowledge Base & Website Info.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-4">
                <div className="text-center pb-2">
                  <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto mb-2">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Unlocked & Ready to Configure</h4>
                  <p className="text-xs text-slate-500">
                    All secrets are encrypted with AES-256 before saving.
                  </p>
                </div>

                {fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">{field.label}</label>
                    <input
                      type={field.type}
                      required
                      placeholder={field.placeholder}
                      value={credentials[field.key] || ''}
                      onChange={(e) =>
                        setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))}

                <div className="flex items-center justify-end gap-2 pt-2">
                  {editingCredentials && (
                    <button
                      type="button"
                      onClick={() => setEditingCredentials(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Saving...' : `Connect ${activeProviderMeta.name}`}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Live Nexus AI Social Inbox */}
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Live {activeProviderMeta.name} Inbox ({filteredChats.length})
                </h4>
                <p className="text-xs text-slate-500">
                  Live Auto-Refresh (5s) • View real-time client chats & AI auto-replies, or switch to Human Takeover anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchInbox}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {filteredChats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                No {activeProviderMeta.name} conversations yet. Once clients message your connected channel, their chats and AI replies appear here.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {filteredChats.map((chat) => (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => setSelectedChatId(chat.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        activeChat?.id === chat.id
                          ? 'bg-indigo-50 border-indigo-200'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {chat.contactName || chat.contactId}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            chat.aiStatus === 'AI_ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {chat.aiStatus === 'AI_ACTIVE' ? 'AI' : 'Human'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-1">
                        {chat.messages[chat.messages.length - 1]?.content || '...'}
                      </p>
                    </button>
                  ))}
                </div>

                {activeChat && (
                  <div className="md:col-span-8 flex flex-col border border-slate-200 rounded-xl bg-slate-50/40 overflow-hidden">
                    <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {activeChat.contactName || activeChat.contactId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleAiStatus(activeChat)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 hover:bg-slate-50"
                      >
                        {activeChat.aiStatus === 'AI_ACTIVE' ? (
                          <>
                            <User className="w-3 h-3 text-amber-600" /> Switch to Human Takeover
                          </>
                        ) : (
                          <>
                            <Bot className="w-3 h-3 text-emerald-600" /> Resume AI Auto-Reply
                          </>
                        )}
                      </button>
                    </div>

                    <div className="p-3 space-y-2.5 max-h-60 overflow-y-auto flex-1">
                      {activeChat.messages.map((msg) => {
                        const isCustomer = msg.senderType === 'CUSTOMER';
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isCustomer ? 'justify-start' : 'justify-end'}`}
                          >
                            <div
                              className={`max-w-[82%] rounded-xl px-3 py-2 text-xs ${
                                isCustomer
                                  ? 'bg-white border border-slate-200 text-slate-800'
                                  : msg.senderType === 'AI'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-emerald-600 text-white'
                              }`}
                              style={isCustomer ? undefined : { color: '#ffffff' }}
                            >
                              <div className="text-[10px] opacity-75 mb-0.5 font-semibold">
                                {isCustomer ? 'Client' : msg.senderType === 'AI' ? 'Nexus AI' : 'Super Admin'}
                              </div>
                              {msg.content}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={handleReplySubmit} className="p-2.5 bg-white border-t border-slate-200 flex gap-2">
                      <input
                        type="text"
                        placeholder="Send manual reply..."
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" /> Send
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

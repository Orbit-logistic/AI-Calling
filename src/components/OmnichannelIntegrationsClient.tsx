'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  AlertCircle,
  Webhook,
  Globe,
  Clock,
  Save,
  MessageCircle,
  Send,
  Bot,
  User,
  KeyRound,
  RefreshCw,
  Search,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import ClientModuleGate from '@/components/layout/ClientModuleGate';
import { OMNICHANNEL_CREDENTIAL_FIELDS } from '@/lib/omnichannel-credentials';
import type { OmnichannelProvider } from '@/lib/omnichannel-credentials';

interface OmnichannelIntegrationRecord {
  provider: string;
  status?: string;
  isActive?: boolean;
  isConfigured?: boolean;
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

type SvgIconProps = React.SVGProps<SVGSVGElement>;

export const Icons = {
  WhatsApp: (props: SvgIconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  ),
  Messenger: (props: SvgIconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 0C5.373 0 0 4.974 0 11.111c0 3.498 1.744 6.614 4.469 8.654V24l4.088-2.242c1.092.3 2.246.464 3.443.464 6.627 0 12-4.975 12-11.111C24 4.974 18.627 0 12 0zm1.191 14.954l-3.046-3.266-5.963 3.266 6.554-6.963 3.125 3.266 5.882-3.266-6.552 6.963z" />
    </svg>
  ),
  Instagram: (props: SvgIconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
    </svg>
  ),
  TikTok: (props: SvgIconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  ),
  Telegram: (props: SvgIconProps) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.14.18-.357.223-.548.223l.188-2.85 5.18-4.686c.223-.195-.054-.282-.346-.086l-6.4 4.024-2.76-.86c-.6-.185-.613-.6.125-.89l10.81-4.167c.5-.19.95.115.794.908z" />
    </svg>
  ),
};

export default function OmnichannelIntegrationsClient() {
  const [selectedProvider, setSelectedProvider] = useState<OmnichannelProvider>('WHATSAPP');
  const [integrations, setIntegrations] = useState<OmnichannelIntegrationRecord[]>([]);
  const [isModuleUnlocked, setIsModuleUnlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCredentials, setEditingCredentials] = useState(false);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Per-platform live messages state
  const [platformChats, setPlatformChats] = useState<PlatformConversation[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatSearch, setChatSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const providers: { id: OmnichannelProvider; name: string; icon: (props: SvgIconProps) => React.ReactNode; color: string }[] = [
    { id: 'WHATSAPP', name: 'WhatsApp Business', icon: Icons.WhatsApp, color: 'text-green-500' },
    { id: 'MESSENGER', name: 'FB Messenger', icon: Icons.Messenger, color: 'text-blue-500' },
    { id: 'INSTAGRAM', name: 'Instagram DMs', icon: Icons.Instagram, color: 'text-pink-500' },
    { id: 'TIKTOK', name: 'TikTok Shop & DMs', icon: Icons.TikTok, color: 'text-black dark:text-white' },
    { id: 'TELEGRAM', name: 'Telegram Bot', icon: Icons.Telegram, color: 'text-sky-500' },
    { id: 'CUSTOM_WEBHOOK', name: 'Custom Webhook', icon: Webhook, color: 'text-slate-500' },
  ];

  const reloadStatus = useCallback(async () => {
    const res = await fetch('/api/org/omnichannel/status', { cache: 'no-store' });
    const data = (await res.json()) as {
      integrations?: OmnichannelIntegrationRecord[];
      isOmnichannelUnlocked?: boolean;
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || 'Could not load integration status.');
    setIntegrations(data.integrations || []);
    setIsModuleUnlocked(Boolean(data.isOmnichannelUnlocked));
  }, []);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/org/omnichannel/status', { cache: 'no-store' });
        const data = (await res.json()) as {
          integrations?: OmnichannelIntegrationRecord[];
          isOmnichannelUnlocked?: boolean;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Could not load integration status.');
        if (active) {
          setIntegrations(data.integrations || []);
          setIsModuleUnlocked(Boolean(data.isOmnichannelUnlocked));
        }
      } catch (error) {
        if (active) {
          setNotice({
            type: 'error',
            text: error instanceof Error ? error.message : 'Could not load integration status.',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const currentIntegration = integrations.find((i) => i.provider === selectedProvider);
  const isActive = currentIntegration?.status === 'ACTIVE' && currentIntegration.isConfigured;
  const isApproved = !isActive && (currentIntegration?.status === 'APPROVED' || isModuleUnlocked);
  const isPending = !isActive && !isApproved && currentIntegration?.status === 'PENDING';
  const credentialFields = OMNICHANNEL_CREDENTIAL_FIELDS[selectedProvider];

  const loadPlatformConversations = useCallback(
    async (showSpinner = false) => {
      if (!isActive) {
        setPlatformChats([]);
        setSelectedChatId(null);
        return;
      }
      if (showSpinner) setChatsLoading(true);
      try {
        const res = await fetch(
          `/api/org/omnichannel/inbox?platform=${encodeURIComponent(selectedProvider)}`,
          { cache: 'no-store' }
        );
        const data = (await res.json()) as { conversations?: PlatformConversation[] };
        if (res.ok && Array.isArray(data.conversations)) {
          setPlatformChats(data.conversations);
          setSelectedChatId((prev) => {
            if (prev && data.conversations?.some((c) => c.id === prev)) return prev;
            return data.conversations?.[0]?.id || null;
          });
        }
      } catch {
        // Ignore transient polling failures
      } finally {
        if (showSpinner) setChatsLoading(false);
      }
    },
    [isActive, selectedProvider]
  );

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    const loadInitial = async () => {
      if (active) await loadPlatformConversations(true);
    };
    void loadInitial();
    const interval = setInterval(() => {
      if (active) void loadPlatformConversations(false);
    }, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isActive, selectedProvider, loadPlatformConversations]);

  const handleRequestActivation = async () => {
    setRequesting(true);
    setNotice(null);
    try {
      const res = await fetch('/api/org/omnichannel/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: selectedProvider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to request approval.');
      setNotice({ type: 'success', text: 'Request sent. A Super Admin must approve it before setup is available.' });
      await reloadStatus();
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Network error while requesting approval.',
      });
    } finally {
      setRequesting(false);
    }
  };

  const handleSaveCredentials = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/org/omnichannel/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: selectedProvider, credentials }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save integration credentials.');
      setNotice({
        type: 'success',
        text: 'Credentials saved & encrypted. Platform connected and listening for messages!',
      });
      setCredentials({});
      setEditingCredentials(false);
      await reloadStatus();
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Network error while saving credentials.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || !selectedChatId) return;
    setSendingReply(true);
    const textToSend = replyText.trim();
    setReplyText('');
    try {
      await fetch('/api/org/omnichannel/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: selectedChatId,
          text: textToSend,
          takeover: true,
        }),
      });
      await loadPlatformConversations(false);
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleAiStatus = async (conv: PlatformConversation, takeover: boolean) => {
    await fetch('/api/org/omnichannel/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: conv.id, takeover }),
    });
    await loadPlatformConversations(false);
  };

  const webhookCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/meta`
      : 'https://nexusaicall.com/api/webhooks/meta';

  const handleCopyWebhook = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(webhookCallbackUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    }
  };

  const filteredChats = platformChats.filter((c) => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.contactName || '').toLowerCase().includes(q) ||
      c.contactId.toLowerCase().includes(q) ||
      c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  const activeChat =
    filteredChats.find((c) => c.id === selectedChatId) || filteredChats[0] || null;

  const selectedProviderInfo = providers.find((p) => p.id === selectedProvider);

  return (
    <ClientModuleGate moduleSlug="omnichannel" moduleTitle="Omnichannel Integrations">
      <div className="h-full flex flex-col overflow-y-auto">
        <div className="flex-none p-8 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Omnichannel Integrations</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Connect each social platform with your own API credentials and view all platform messages right here.
                </p>
              </div>
            </div>
            <Link
              href="/social-commerce/inbox"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-xs hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-900 dark:text-indigo-300"
            >
              Open All-Platform Unified Inbox <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="flex-1 p-8 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Provider Selection */}
          <div className="lg:col-span-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-slate-800/50 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Social Channels</h3>
                {isModuleUnlocked && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    All Channels Open
                  </span>
                )}
              </div>
              <div className="p-2 space-y-1">
                {providers.map((p) => {
                  const isSelected = selectedProvider === p.id;
                  const PIcon = p.icon;
                  const pRec = integrations.find((i) => i.provider === p.id);
                  const pActive = pRec?.status === 'ACTIVE' && pRec?.isConfigured;
                  const pUnlocked = !pActive && (pRec?.status === 'APPROVED' || isModuleUnlocked);
                  const pPending = !pActive && !pUnlocked && pRec?.status === 'PENDING';

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProvider(p.id);
                        setCredentials({});
                        setEditingCredentials(false);
                        setNotice(null);
                        setChatSearch('');
                        setPlatformChats([]);
                        setSelectedChatId(null);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 font-bold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center ${
                          isSelected ? 'bg-white dark:bg-slate-800 shadow-sm' : ''
                        }`}
                      >
                        <PIcon className={`w-4 h-4 ${p.color}`} />
                      </div>
                      <span className="text-sm text-left">{p.name}</span>
                      <span className="ml-auto flex items-center gap-1.5">
                        {pActive ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            Connected
                          </span>
                        ) : pUnlocked ? (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            Unlocked
                          </span>
                        ) : pPending ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            Pending
                          </span>
                        ) : null}
                        {isSelected && <CheckCircle2 className="w-4 h-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Platform Credentials + Live Platform Messages */}
          <div className="lg:col-span-8">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm flex flex-col h-full min-h-[520px]">
              <div className="p-6 border-b border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {selectedProviderInfo?.name}
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Connected &amp; Active
                      </span>
                    )}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {isActive
                      ? `Viewing live ${selectedProviderInfo?.name} conversations and connection settings.`
                      : 'Enter your API credentials and webhook details below to connect this platform.'}
                  </p>
                </div>

                {isActive && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadPlatformConversations(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Refresh Chats
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCredentials((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {editingCredentials ? 'Back to Messages' : 'Edit API Credentials'}
                    </button>
                  </div>
                )}
              </div>

              {notice && (
                <div
                  role="status"
                  className={`mx-6 mt-4 rounded-xl border p-3 text-sm ${
                    notice.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {/* Body */}
              {loading ? (
                <div className="flex-1 p-8 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
                </div>
              ) : isActive && !editingCredentials ? (
                <div className="flex-1 flex flex-col p-4 gap-4">
                  {/* Webhook URL helper bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-xs dark:border-indigo-500/20 dark:bg-indigo-500/10">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-indigo-800 dark:text-indigo-200 shrink-0">Webhook URL:</span>
                      <code className="font-mono text-indigo-700 dark:text-indigo-300 truncate">
                        {webhookCallbackUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyWebhook}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-indigo-700 border border-indigo-200 hover:bg-indigo-50 dark:bg-slate-900 dark:border-indigo-500/30 dark:text-indigo-300"
                    >
                      {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedWebhook ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  {/* Embedded Platform Conversations & Messages */}
                  <div className="flex-1 min-h-[420px] rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col md:flex-row bg-slate-50/50 dark:bg-slate-950/40">
                    {/* Conversations List */}
                    <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/10 flex flex-col bg-white dark:bg-slate-900/60">
                      <div className="p-3 border-b border-slate-100 dark:border-white/5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={chatSearch}
                            onChange={(e) => setChatSearch(e.target.value)}
                            placeholder={`Search ${selectedProviderInfo?.name} chats...`}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto max-h-[380px]">
                        {chatsLoading && platformChats.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500">Loading messages...</div>
                        ) : filteredChats.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                            <p className="font-semibold text-slate-700 dark:text-slate-300">
                              No {selectedProviderInfo?.name} messages yet
                            </p>
                            <p>
                              Point your {selectedProviderInfo?.name} webhook to the callback URL above and incoming customer messages will appear here.
                            </p>
                          </div>
                        ) : (
                          filteredChats.map((chat) => {
                            const lastMsg = chat.messages[0]?.content || 'No messages';
                            const selected = activeChat?.id === chat.id;
                            return (
                              <button
                                key={chat.id}
                                type="button"
                                onClick={() => setSelectedChatId(chat.id)}
                                className={`w-full text-left p-3.5 border-b border-slate-100 dark:border-white/5 transition-colors ${
                                  selected
                                    ? 'bg-indigo-50 dark:bg-indigo-500/15'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                    {chat.contactName || chat.contactId}
                                  </span>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {new Date(chat.lastMessageAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{lastMsg}</p>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Active Conversation Thread */}
                    {activeChat ? (
                      <div className="flex-1 flex flex-col bg-white dark:bg-slate-950/60">
                        <div className="p-3.5 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900/60">
                          <div>
                            <div className="font-bold text-sm text-slate-900 dark:text-white">
                              {activeChat.contactName || activeChat.contactId}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">{activeChat.contactId}</div>
                          </div>
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                            <button
                              type="button"
                              onClick={() => void handleToggleAiStatus(activeChat, false)}
                              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                                activeChat.aiStatus === 'AI_ACTIVE'
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                              }`}
                            >
                              <Bot className="w-3.5 h-3.5" /> AI Auto
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleAiStatus(activeChat, true)}
                              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                                activeChat.aiStatus === 'HUMAN_TAKEOVER'
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                              }`}
                            >
                              <User className="w-3.5 h-3.5" /> Human
                            </button>
                          </div>
                        </div>

                        <div className="flex-1 overflow-y-auto max-h-[300px] p-4 flex flex-col-reverse gap-3">
                          {activeChat.messages.map((msg) => {
                            const isMe = msg.senderType !== 'CUSTOMER';
                            return (
                              <div
                                key={msg.id}
                                className={`flex gap-2 max-w-[80%] ${isMe ? 'ml-auto flex-row-reverse' : ''}`}
                              >
                                <div
                                  className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                                    isMe
                                      ? 'bg-indigo-600 text-white rounded-tr-xs'
                                      : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100 rounded-tl-xs'
                                  }`}
                                >
                                  {msg.content}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="p-3 border-t border-slate-200 dark:border-white/10 flex items-center gap-2 bg-white dark:bg-slate-900/60">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSendReply();
                              }
                            }}
                            placeholder={`Reply on ${selectedProviderInfo?.name}...`}
                            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-slate-950 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={sendingReply || !replyText.trim()}
                            onClick={() => void handleSendReply()}
                            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 p-2.5 text-white transition"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
                        <MessageCircle className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          {selectedProviderInfo?.name} is Connected &amp; Ready
                        </p>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm">
                          All messages and conversations received on {selectedProviderInfo?.name} will appear right here automatically.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (isApproved || (isActive && editingCredentials)) ? (
                <div className="flex-1 p-8 flex flex-col items-center justify-center bg-slate-50/50 dark:bg-slate-900/50 m-4 rounded-2xl border border-slate-200 border-dashed dark:border-white/10">
                  <div className="w-full max-w-2xl text-left">
                    <div className="text-center mb-6">
                      <div className="w-16 h-16 mx-auto bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center mb-4 border border-indigo-200 dark:border-indigo-800/50">
                        <CheckCircle2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">
                        {isActive
                          ? `Update ${selectedProviderInfo?.name} Credentials`
                          : currentIntegration?.status === 'APPROVED'
                          ? 'Request Approved'
                          : 'Unlocked & Ready to Configure'}
                      </h3>
                      <p className="text-slate-500 dark:text-slate-400 text-sm">
                        Enter your {selectedProviderInfo?.name} API credentials and IDs below. All secrets are encrypted before saving.
                      </p>
                    </div>

                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/80 px-4 py-2.5 text-xs dark:border-indigo-500/20 dark:bg-indigo-500/10">
                      <div className="min-w-0">
                        <span className="font-bold text-indigo-800 dark:text-indigo-200">Callback Webhook URL: </span>
                        <code className="font-mono text-indigo-700 dark:text-indigo-300 break-all">
                          {webhookCallbackUrl}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyWebhook}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-indigo-700 border border-indigo-200 hover:bg-indigo-50 dark:bg-slate-900 dark:border-indigo-500/30 dark:text-indigo-300"
                      >
                        {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedWebhook ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    <form onSubmit={handleSaveCredentials} className="space-y-4">
                      {credentialFields.map((field) => (
                        <div key={field.key}>
                          <label
                            htmlFor={`credential-${field.key}`}
                            className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            {field.label}
                          </label>
                          <input
                            id={`credential-${field.key}`}
                            required
                            type={field.type}
                            value={credentials[field.key] || ''}
                            onChange={(event) =>
                              setCredentials({ ...credentials, [field.key]: event.target.value })
                            }
                            autoComplete="off"
                            placeholder={field.placeholder}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                          />
                        </div>
                      ))}
                      <button
                        type="submit"
                        disabled={saving}
                        className="w-full px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
                      >
                        {saving ? 'Saving Credentials...' : <><Save className="w-4 h-4" /> Save &amp; Connect {selectedProviderInfo?.name}</>}
                      </button>
                    </form>
                  </div>
                </div>
              ) : isPending ? (
                <div className="flex-1 p-8 flex flex-col items-center justify-center text-center bg-slate-50/50 dark:bg-slate-900/50 m-4 rounded-2xl border border-slate-200 border-dashed dark:border-white/10">
                  <div className="w-20 h-20 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center mb-6 shadow-sm border border-amber-200 dark:border-amber-800/50">
                    <Clock className="w-10 h-10 text-amber-600 dark:text-amber-400" />
                  </div>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">Pending Approval</h3>
                  <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    Your request is with the Super Admin. Once approved, the credential setup form will appear here.
                  </p>
                </div>
              ) : (
                <div className="flex-1 p-8 flex flex-col items-center justify-center text-center bg-slate-50/50 dark:bg-slate-900/50 m-4 rounded-2xl border border-slate-200 border-dashed dark:border-white/10">
                  <div className="w-20 h-20 bg-slate-200 dark:bg-slate-800 rounded-full flex items-center justify-center mb-6 shadow-sm border border-slate-300 dark:border-slate-700">
                    <AlertCircle className="w-10 h-10 text-slate-500 dark:text-slate-400" />
                  </div>
                  <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">Not Connected</h3>
                  <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed mb-8">
                    Request approval from the Super Admin. After approval, you can configure the provider credentials here.
                  </p>
                  <button
                    type="button"
                    onClick={handleRequestActivation}
                    disabled={requesting}
                    className="px-8 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-sm shadow-indigo-200 dark:shadow-none transition-all text-sm"
                  >
                    {requesting ? 'Requesting...' : 'Request Approval'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ClientModuleGate>
  );
}

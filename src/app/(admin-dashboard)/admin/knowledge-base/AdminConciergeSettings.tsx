'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BookOpen,
  Bot,
  Check,
  FileText,
  Globe,
  KeyRound,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_REALTIME_VOICE, REALTIME_CATEGORY, REALTIME_VOICES } from '@/lib/ai/voice-engine';

type KnowledgeEntry = {
  id: string;
  title: string;
  content: string;
  sourceType?: string;
  sourceUrl?: string | null;
  fileName?: string | null;
  isActive: boolean;
  updatedAt: string;
};

type ProviderCategory = 'REALTIME' | 'LLM' | 'STT' | 'TTS';

type ProviderConfig = {
  id: string;
  category: ProviderCategory;
  providerName: string;
  baseUrl: string;
  modelId: string;
  hasApiKey: boolean;
  voiceId: string | null;
  isDefault: boolean;
  isActive: boolean;
};

type ConciergeEnquiryItem = {
  id: string;
  sessionId: string | null;
  channel: string;
  language: string;
  visitorName: string | null;
  visitorContact: string | null;
  question: string;
  answer: string;
  engineUsed: string | null;
  status: string;
  adminNotes: string | null;
  createdAt: string;
};

type EnquiryCounts = {
  total: number;
  newCount: number;
  voiceCount: number;
  chatCount: number;
};

type NexusStatusState = {
  connected: boolean;
  activeProvider: string | null;
  activeVoice: string;
  activeModel: string;
  source: string;
  globalNodes: Array<{
    id: string;
    providerName: string;
    modelId: string;
    voiceId: string | null;
    isDefault: boolean;
    status: string;
  }>;
};

type KnowledgeForm = {
  id: string | null;
  title: string;
  content: string;
  url: string;
  file: File | null;
  isActive: boolean;
};

type ProviderForm = {
  id: string | null;
  category: ProviderCategory;
  providerName: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  voiceId: string;
  isDefault: boolean;
  isActive: boolean;
};

const providerDefaults: Record<
  ProviderCategory,
  Omit<ProviderForm, 'id' | 'apiKey' | 'isDefault' | 'isActive'>
> = {
  REALTIME: {
    category: 'REALTIME',
    providerName: 'Nexus engine',
    baseUrl: 'nexus://realtime',
    modelId: 'default',
    voiceId: DEFAULT_REALTIME_VOICE,
  },
  LLM: {
    category: 'LLM',
    providerName: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    modelId: 'gemini-3.8-flash',
    voiceId: '',
  },
  STT: {
    category: 'STT',
    providerName: 'Google Cloud Speech',
    baseUrl: 'https://speech.googleapis.com/v1/speech:recognize',
    modelId: 'default',
    voiceId: '',
  },
  TTS: {
    category: 'TTS',
    providerName: 'ElevenLabs',
    baseUrl: 'https://api.elevenlabs.io',
    modelId: 'eleven_multilingual_v2',
    voiceId: '',
  },
};

const emptyKnowledgeForm: KnowledgeForm = {
  id: null,
  title: '',
  content: '',
  url: '',
  file: null,
  isActive: true,
};

function newProviderForm(category: ProviderCategory = 'REALTIME'): ProviderForm {
  return {
    ...providerDefaults[category],
    id: null,
    apiKey: '',
    isDefault: true,
    isActive: true,
  };
}

async function getErrorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

function formatLanguageBadge(lang: string): string {
  if (lang === 'ne') return 'Nepali';
  if (lang === 'ne-Latn') return 'Roman Nepali';
  if (lang === 'hi') return 'Hindi';
  return 'English';
}

export function AdminConciergeSettings({
  defaultTab = 'knowledge',
}: {
  defaultTab?: 'knowledge' | 'enquiries' | 'providers';
}) {
  const [activeTab, setActiveTab] = useState<'knowledge' | 'enquiries' | 'providers'>(defaultTab);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [enquiries, setEnquiries] = useState<ConciergeEnquiryItem[]>([]);
  const [enquiryCounts, setEnquiryCounts] = useState<EnquiryCounts>({
    total: 0,
    newCount: 0,
    voiceCount: 0,
    chatCount: 0,
  });
  const [nexusStatus, setNexusStatus] = useState<NexusStatusState | null>(null);
  const [testingNexus, setTestingNexus] = useState(false);
  const [nexusTestMsg, setNexusTestMsg] = useState('');

  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('ALL');
  const [enquiryChannelFilter, setEnquiryChannelFilter] = useState('ALL');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [knowledgeForm, setKnowledgeForm] = useState<KnowledgeForm | null>(null);
  const [providerForm, setProviderForm] = useState<ProviderForm | null>(null);

  const loadEnquiries = useCallback(
    async (status = enquiryStatusFilter, channel = enquiryChannelFilter, q = enquirySearch) => {
      const params = new URLSearchParams();
      if (status !== 'ALL') params.set('status', status);
      if (channel !== 'ALL') params.set('channel', channel);
      if (q.trim()) params.set('q', q.trim());
      const res = await fetch(`/api/admin/concierge/enquiries?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        enquiries?: ConciergeEnquiryItem[];
        counts?: EnquiryCounts;
      };
      if (Array.isArray(data.enquiries)) {
        setEnquiries(data.enquiries);
        setNotesDraft((prev) => {
          const next = { ...prev };
          for (const item of data.enquiries || []) {
            if (next[item.id] === undefined) next[item.id] = item.adminNotes || '';
          }
          return next;
        });
      }
      if (data.counts) setEnquiryCounts(data.counts);
    },
    [enquiryStatusFilter, enquiryChannelFilter, enquirySearch]
  );

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const [knowledgeResponse, providersResponse, nexusRes, enquiriesRes] = await Promise.all([
        fetch('/api/admin/concierge/knowledge', { cache: 'no-store' }),
        fetch('/api/admin/concierge/providers', { cache: 'no-store' }),
        fetch('/api/admin/concierge/nexus-status', { cache: 'no-store' }),
        fetch('/api/admin/concierge/enquiries', { cache: 'no-store' }),
      ]);
      if (!knowledgeResponse.ok) {
        throw new Error(await getErrorMessage(knowledgeResponse, 'Could not load concierge knowledge.'));
      }
      if (!providersResponse.ok) {
        throw new Error(await getErrorMessage(providersResponse, 'Could not load AI providers.'));
      }
      setEntries((await knowledgeResponse.json()) as KnowledgeEntry[]);
      setProviders((await providersResponse.json()) as ProviderConfig[]);
      if (nexusRes.ok) {
        setNexusStatus((await nexusRes.json()) as NexusStatusState);
      }
      if (enquiriesRes.ok) {
        const enqData = (await enquiriesRes.json()) as {
          enquiries?: ConciergeEnquiryItem[];
          counts?: EnquiryCounts;
        };
        if (Array.isArray(enqData.enquiries)) setEnquiries(enqData.enquiries);
        if (enqData.counts) setEnquiryCounts(enqData.counts);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load concierge settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/admin/concierge/knowledge', { cache: 'no-store' }).then(async (r) => {
        if (!r.ok) throw new Error(await getErrorMessage(r, 'Could not load concierge knowledge.'));
        return (await r.json()) as KnowledgeEntry[];
      }),
      fetch('/api/admin/concierge/providers', { cache: 'no-store' }).then(async (r) => {
        if (!r.ok) throw new Error(await getErrorMessage(r, 'Could not load AI providers.'));
        return (await r.json()) as ProviderConfig[];
      }),
      fetch('/api/admin/concierge/nexus-status', { cache: 'no-store' }).then((r) =>
        r.ok ? (r.json() as Promise<NexusStatusState>) : null
      ),
      fetch('/api/admin/concierge/enquiries', { cache: 'no-store' }).then((r) =>
        r.ok
          ? (r.json() as Promise<{ enquiries?: ConciergeEnquiryItem[]; counts?: EnquiryCounts }>)
          : null
      ),
    ])
      .then(([loadedEntries, loadedProviders, loadedNexus, loadedEnquiries]) => {
        if (!active) return;
        setEntries(loadedEntries);
        setProviders(loadedProviders);
        if (loadedNexus) setNexusStatus(loadedNexus);
        if (loadedEnquiries?.enquiries) setEnquiries(loadedEnquiries.enquiries);
        if (loadedEnquiries?.counts) setEnquiryCounts(loadedEnquiries.counts);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load concierge settings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const saveKnowledge = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!knowledgeForm) return;
    if (!knowledgeForm.content.trim() && !knowledgeForm.url.trim() && !knowledgeForm.file) {
      setError('Enter knowledge text, attach a document file, or provide a web link.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const resolvedTitle =
      knowledgeForm.title.trim() ||
      knowledgeForm.content.trim().split(/\r?\n/)[0]?.trim().slice(0, 80) ||
      '';
    try {
      let response: Response;
      if (knowledgeForm.file) {
        const fd = new FormData();
        fd.append('title', resolvedTitle);
        fd.append('content', knowledgeForm.content.trim());
        if (knowledgeForm.url.trim()) fd.append('url', knowledgeForm.url.trim());
        fd.append('isActive', String(knowledgeForm.isActive));
        fd.append('file', knowledgeForm.file);
        response = await fetch(
          knowledgeForm.id
            ? `/api/admin/concierge/knowledge/${knowledgeForm.id}`
            : '/api/admin/concierge/knowledge',
          {
            method: knowledgeForm.id ? 'PATCH' : 'POST',
            body: fd,
          }
        );
      } else {
        response = await fetch(
          knowledgeForm.id
            ? `/api/admin/concierge/knowledge/${knowledgeForm.id}`
            : '/api/admin/concierge/knowledge',
          {
            method: knowledgeForm.id ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: resolvedTitle,
              content: knowledgeForm.content.trim(),
              ...(knowledgeForm.url.trim() ? { url: knowledgeForm.url.trim() } : {}),
              isActive: knowledgeForm.isActive,
            }),
          }
        );
      }
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, 'Could not save this knowledge entry.'));
      }
      setKnowledgeForm(null);
      setNotice('AI Agent knowledge saved & synced with Nexus Engine.');
      await loadSettings();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this knowledge entry.');
    } finally {
      setSaving(false);
    }
  };

  const deleteKnowledge = async (entry: KnowledgeEntry) => {
    if (!window.confirm(`Delete "${entry.title}" from the AI Agent knowledge base?`)) return;
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/admin/concierge/knowledge/${entry.id}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, 'Could not delete this knowledge entry.'));
      }
      setNotice('Knowledge entry deleted.');
      await loadSettings();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this knowledge entry.');
    }
  };

  const saveProvider = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!providerForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        providerForm.id
          ? `/api/admin/concierge/providers/${providerForm.id}`
          : '/api/admin/concierge/providers',
        {
          method: providerForm.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(providerForm),
        }
      );
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, 'Could not save this AI provider.'));
      }
      setProviderForm(null);
      setNotice('AI provider settings saved.');
      await loadSettings();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this AI provider.');
    } finally {
      setSaving(false);
    }
  };

  const deleteProvider = async (provider: ProviderConfig) => {
    if (!window.confirm(`Delete ${provider.providerName} from the public AI Agent settings?`)) return;
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/admin/concierge/providers/${provider.id}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, 'Could not delete this AI provider.'));
      }
      setNotice('AI provider deleted.');
      await loadSettings();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this AI provider.');
    }
  };

  const editProvider = (provider: ProviderConfig) => {
    setProviderForm({
      id: provider.id,
      category: provider.category,
      providerName: provider.providerName,
      baseUrl: provider.baseUrl,
      modelId: provider.modelId,
      apiKey: '',
      voiceId: provider.voiceId || '',
      isDefault: provider.isDefault,
      isActive: provider.isActive,
    });
  };

  const handleUpdateEnquiry = async (
    id: string,
    payload: { status?: string; adminNotes?: string }
  ) => {
    try {
      const res = await fetch(`/api/admin/concierge/enquiries/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setNotice('Enquiry updated.');
        await loadEnquiries();
      }
    } catch {
      setError('Failed to update enquiry.');
    }
  };

  const handleDeleteEnquiry = async (id: string) => {
    if (!window.confirm('Delete this client enquiry record?')) return;
    try {
      const res = await fetch(`/api/admin/concierge/enquiries/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotice('Enquiry deleted.');
        await loadEnquiries();
      }
    } catch {
      setError('Failed to delete enquiry.');
    }
  };

  const handleTestNexusEngine = async (nodeId: string) => {
    setTestingNexus(true);
    setNexusTestMsg('');
    try {
      const res = await fetch(`/api/admin/ai-engines/${nodeId}/test-realtime`, { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setNexusTestMsg(data.message || (data.ok ? 'Nexus Engine is working.' : 'Test failed.'));
    } catch {
      setNexusTestMsg('Could not reach Nexus Engine test endpoint.');
    } finally {
      setTestingNexus(false);
    }
  };

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-violet-700 text-white shadow-sm">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-lg text-gray-900">
                  Public Nexus AI Agent &amp; Knowledge Space
                </h2>
                {nexusStatus?.connected ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                    Connected to Nexus Engine ({nexusStatus.activeVoice})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Nexus Engine Not Configured
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 mt-1">
                Train your multilingual AI Agent with text, attached files, and web links — powered by{' '}
                <strong>Nexus engine</strong> for live voice (&quot;Let&apos;s Talk&quot;) &amp; chat (&quot;Let&apos;s Chat&quot;), and track all visitor enquiries below.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="AI Agent Settings">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'knowledge'}
            onClick={() => setActiveTab('knowledge')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
              activeTab === 'knowledge' ? 'bg-violet-700 text-white shadow-sm' : 'bg-white text-gray-700 border'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Knowledge Base ({entries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'enquiries'}
            onClick={() => setActiveTab('enquiries')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
              activeTab === 'enquiries' ? 'bg-violet-700 text-white shadow-sm' : 'bg-white text-gray-700 border'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Client Enquiries
            {enquiryCounts.newCount > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                {enquiryCounts.newCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'providers'}
            onClick={() => setActiveTab('providers')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${
              activeTab === 'providers' ? 'bg-violet-700 text-white shadow-sm' : 'bg-white text-gray-700 border'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Nexus Engine &amp; Providers
          </button>
        </div>
      </div>

      <div className="p-5">
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-4 rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700">
            {notice}
          </p>
        )}

        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Loading AI Agent settings…</p>
        ) : activeTab === 'knowledge' ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <p className="text-sm text-gray-600">
                Add verified text, upload documents (PDF, DOCX, TXT, CSV), or index website links. Active entries guide both Voice and Chat responses in any language.
              </p>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setKnowledgeForm({ ...emptyKnowledgeForm });
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-violet-800 shadow-sm"
              >
                <Plus className="h-4 w-4" /> Add knowledge
              </button>
            </div>

            {entries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                No AI Agent knowledge entries yet. Click <strong>Add knowledge</strong> to upload a file, add a web link, or enter verified company answers.
              </div>
            ) : (
              <div className="space-y-3">
                {entries.map((entry) => (
                  <article key={entry.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4 hover:border-violet-200 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-gray-900">{entry.title}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            entry.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {entry.isActive ? 'Active' : 'Paused'}
                        </span>
                        {entry.sourceType === 'FILE' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-800">
                            <Paperclip className="h-3 w-3" /> {entry.fileName || 'Attached File'}
                          </span>
                        )}
                        {entry.sourceType === 'URL' && entry.sourceUrl && (
                          <a
                            href={entry.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-xs font-semibold text-sky-800 hover:underline max-w-xs truncate"
                          >
                            <Globe className="h-3 w-3 shrink-0" /> {entry.sourceUrl}
                          </a>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600 line-clamp-3">{entry.content}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setKnowledgeForm({
                            id: entry.id,
                            title: entry.title,
                            content: entry.content,
                            url: entry.sourceUrl || '',
                            file: null,
                            isActive: entry.isActive,
                          })
                        }
                        aria-label={`Edit ${entry.title}`}
                        className="rounded-md border p-2 text-gray-600 hover:bg-gray-50"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteKnowledge(entry)}
                        aria-label={`Delete ${entry.title}`}
                        className="rounded-md border p-2 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'enquiries' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border bg-gray-50 p-3">
                <div className="text-xs font-semibold text-gray-500">Total Enquiries</div>
                <div className="text-2xl font-bold text-gray-900 mt-0.5">{enquiryCounts.total}</div>
              </div>
              <div className="rounded-lg border bg-rose-50/70 border-rose-200 p-3">
                <div className="text-xs font-semibold text-rose-700">New Unreviewed</div>
                <div className="text-2xl font-bold text-rose-800 mt-0.5">{enquiryCounts.newCount}</div>
              </div>
              <div className="rounded-lg border bg-violet-50/70 border-violet-200 p-3">
                <div className="text-xs font-semibold text-violet-700">Voice (&quot;Let&apos;s Talk&quot;)</div>
                <div className="text-2xl font-bold text-violet-900 mt-0.5">{enquiryCounts.voiceCount}</div>
              </div>
              <div className="rounded-lg border bg-sky-50/70 border-sky-200 p-3">
                <div className="text-xs font-semibold text-sky-700">Chat (&quot;Let&apos;s Chat&quot;)</div>
                <div className="text-2xl font-bold text-sky-900 mt-0.5">{enquiryCounts.chatCount}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search questions, answers, phone, or name..."
                  className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <select
                value={enquiryChannelFilter}
                onChange={(e) => {
                  setEnquiryChannelFilter(e.target.value);
                  void loadEnquiries(enquiryStatusFilter, e.target.value, enquirySearch);
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="ALL">All Channels</option>
                <option value="VOICE">Voice (Let&apos;s Talk)</option>
                <option value="CHAT">Chat (Let&apos;s Chat)</option>
              </select>
              <select
                value={enquiryStatusFilter}
                onChange={(e) => {
                  setEnquiryStatusFilter(e.target.value);
                  void loadEnquiries(e.target.value, enquiryChannelFilter, enquirySearch);
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="NEW">New</option>
                <option value="REVIEWED">Reviewed</option>
                <option value="CONTACTED">Contacted</option>
                <option value="RESOLVED">Resolved</option>
              </select>
              <button
                type="button"
                onClick={() => void loadEnquiries()}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                <RefreshCw className="h-4 w-4" /> Refresh
              </button>
            </div>

            {enquiries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                No visitor enquiries found yet. Every question asked via &quot;Let&apos;s Talk&quot; or &quot;Let&apos;s Chat&quot; appears here automatically.
              </div>
            ) : (
              <div className="space-y-3">
                {enquiries.map((item) => (
                  <article key={item.id} className="rounded-xl border border-gray-200 p-4 space-y-3 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            item.channel === 'VOICE'
                              ? 'bg-violet-100 text-violet-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {item.channel === 'VOICE' ? <Mic className="h-3 w-3" /> : <MessageSquare className="h-3 w-3" />}
                          {item.channel === 'VOICE' ? "Voice (Let's Talk)" : "Chat (Let's Chat)"}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
                          {formatLanguageBadge(item.language)}
                        </span>
                        {item.engineUsed && (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            {item.engineUsed}
                          </span>
                        )}
                        {(item.visitorName || item.visitorContact) && (
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                            {[item.visitorName, item.visitorContact].filter(Boolean).join(' • ')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                        <select
                          value={item.status}
                          onChange={(e) => void handleUpdateEnquiry(item.id, { status: e.target.value })}
                          className="rounded-md border border-gray-300 px-2 py-1 text-xs font-semibold"
                        >
                          <option value="NEW">NEW</option>
                          <option value="REVIEWED">REVIEWED</option>
                          <option value="CONTACTED">CONTACTED</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEnquiry(item.id)}
                          aria-label="Delete enquiry"
                          className="rounded-md border p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                        <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">
                          Client Question
                        </div>
                        <p className="text-sm text-gray-900 whitespace-pre-wrap">{item.question}</p>
                      </div>
                      <div className="rounded-lg bg-violet-50/50 border border-violet-100 p-3">
                        <div className="text-[11px] font-bold uppercase text-violet-700 mb-1">
                          AI Agent Answer
                        </div>
                        <p className="text-sm text-gray-800 whitespace-pre-wrap">{item.answer}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={notesDraft[item.id] ?? item.adminNotes ?? ''}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Add Super Admin follow-up note..."
                        className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateEnquiry(item.id, {
                            adminNotes: notesDraft[item.id] ?? '',
                          })
                        }
                        className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        Save Note
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Global Nexus Engine Connection Status */}
            <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-gray-900 flex items-center gap-2">
                    <Activity className="h-4 w-4 text-violet-700" />
                    Nexus Engine Connection
                  </h3>
                  <p className="text-xs text-gray-600 mt-0.5">
                    The public AI Agent automatically uses the active default <strong>Nexus engine</strong> node from AI Engines unless overridden below.
                  </p>
                </div>
                <Link
                  href="/admin/ai-engines"
                  className="text-xs font-bold text-violet-700 hover:underline"
                >
                  Manage Global AI Engines →
                </Link>
              </div>

              {nexusStatus?.globalNodes && nexusStatus.globalNodes.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {nexusStatus.globalNodes.map((node) => (
                    <div
                      key={node.id}
                      className="rounded-lg bg-white border border-violet-200 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-sm text-gray-900 flex items-center gap-2">
                          <span>{node.providerName}</span>
                          {node.isDefault && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Active Default
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500">
                          Voice: {node.voiceId || DEFAULT_REALTIME_VOICE} · Status: {node.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={testingNexus}
                        onClick={() => void handleTestNexusEngine(node.id)}
                        className="rounded-md border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-800 hover:bg-violet-100"
                      >
                        {testingNexus ? 'Testing...' : 'Test Live'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-700">
                  No global Nexus engine node found yet. Add one in AI Engines or click &quot;Add provider&quot; below and choose Nexus engine (REALTIME).
                </p>
              )}

              {nexusTestMsg && (
                <p className="text-xs font-semibold text-violet-900 bg-white border border-violet-200 rounded-md p-2">
                  {nexusTestMsg}
                </p>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <p className="text-sm text-gray-600">
                  Optional AI Agent-specific overrides (API keys are encrypted at rest and never sent back to browsers).
                </p>
                <button
                  type="button"
                  onClick={() => setProviderForm(newProviderForm('REALTIME'))}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-sm font-bold text-white hover:bg-violet-800"
                >
                  <Plus className="h-4 w-4" /> Add provider
                </button>
              </div>
              {providers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                  No custom concierge overrides configured — currently using the active global Nexus engine &amp; Gemini setup.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {providers.map((provider) => (
                    <article key={provider.id} className="rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-gray-900">{provider.providerName}</h3>
                            {provider.isDefault && (
                              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">
                                Default {provider.category === REALTIME_CATEGORY ? 'Nexus Engine' : provider.category}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-gray-500">
                            {provider.category} · {provider.modelId}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            provider.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {provider.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
                        <KeyRound className="h-3.5 w-3.5" />
                        {provider.hasApiKey ? 'API key configured' : 'No API key configured'}
                        {provider.voiceId ? ` · Voice ${provider.voiceId}` : ''}
                      </p>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => editProvider(provider)}
                          className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteProvider(provider)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Concierge Knowledge Modal (Text + File Attachment + Web Link) */}
      {knowledgeForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveKnowledge} className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900">
                {knowledgeForm.id ? 'Edit concierge knowledge' : 'Add concierge knowledge'}
              </h3>
              <button
                type="button"
                onClick={() => setKnowledgeForm(null)}
                aria-label="Close"
                className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
            <div className="space-y-4">
              <label className="block text-sm font-medium text-gray-700">
                Title
                <input
                  maxLength={160}
                  value={knowledgeForm.title}
                  onChange={(event) => setKnowledgeForm({ ...knowledgeForm, title: event.target.value })}
                  placeholder="e.g., Company Brochure, Pricing FAQ, Welcome Guide (auto-filled if file/link attached)"
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5 text-sm"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-gray-700 rounded-lg border border-dashed border-violet-300 bg-violet-50/40 p-3 cursor-pointer">
                  <span className="flex items-center gap-1.5 font-semibold text-violet-900">
                    <Paperclip className="h-4 w-4" /> Attach File (PDF, DOCX, TXT, CSV)
                  </span>
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json,.pdf,.doc,.docx"
                    onChange={(event) =>
                      setKnowledgeForm({
                        ...knowledgeForm,
                        file: event.target.files?.[0] || null,
                      })
                    }
                    className="mt-2 block w-full text-xs text-gray-600"
                  />
                  {knowledgeForm.file && (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <FileText className="h-3.5 w-3.5" /> {knowledgeForm.file.name}
                    </span>
                  )}
                </label>

                <label className="block text-sm font-medium text-gray-700 rounded-lg border border-dashed border-sky-300 bg-sky-50/40 p-3">
                  <span className="flex items-center gap-1.5 font-semibold text-sky-900">
                    <Globe className="h-4 w-4" /> Web Link URL (Auto-Indexed)
                  </span>
                  <input
                    type="url"
                    value={knowledgeForm.url}
                    onChange={(event) => setKnowledgeForm({ ...knowledgeForm, url: event.target.value })}
                    placeholder="https://nexusaicall.com/pricing"
                    className="mt-2 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-gray-700">
                Verified Nexus information {knowledgeForm.file || knowledgeForm.url.trim() ? '(Optional notes)' : ''}
                <textarea
                  maxLength={50000}
                  rows={7}
                  value={knowledgeForm.content}
                  onChange={(event) => setKnowledgeForm({ ...knowledgeForm, content: event.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5 text-sm"
                  placeholder="Add accurate product, pricing, onboarding, Nepali Q&A, or extra notes. If you attached a file or web link above, you can leave this blank or add extra instructions."
                />
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={knowledgeForm.isActive}
                  onChange={(event) => setKnowledgeForm({ ...knowledgeForm, isActive: event.target.checked })}
                />
                Use this entry in concierge answers
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t pt-4">
              <button
                type="button"
                onClick={() => setKnowledgeForm(null)}
                className="rounded-md border px-4 py-2 text-sm font-semibold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? 'Indexing & Saving…' : 'Save knowledge'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Provider Modal */}
      {providerForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveProvider} className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900">
                {providerForm.id ? 'Edit AI provider' : 'Add AI provider'}
              </h3>
              <button
                type="button"
                onClick={() => setProviderForm(null)}
                aria-label="Close"
                className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-700">
                Provider type
                <select
                  value={providerForm.category}
                  onChange={(event) => {
                    const category = event.target.value as ProviderCategory;
                    setProviderForm({
                      ...providerForm,
                      ...(!providerForm.id ? providerDefaults[category] : {}),
                      category,
                    });
                  }}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                >
                  <option value="REALTIME">Nexus engine (Realtime Voice + Multilingual)</option>
                  <option value="LLM">Chat / language model</option>
                  <option value="STT">Speech to text</option>
                  <option value="TTS">Text to speech</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Provider name
                <input
                  required
                  maxLength={120}
                  autoComplete="off"
                  value={providerForm.providerName}
                  onChange={(event) => setProviderForm({ ...providerForm, providerName: event.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                />
              </label>
              {providerForm.category !== 'REALTIME' && (
                <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                  API endpoint
                  <input
                    required
                    type="url"
                    autoComplete="url"
                    value={providerForm.baseUrl}
                    onChange={(event) => setProviderForm({ ...providerForm, baseUrl: event.target.value })}
                    className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-gray-700">
                Model ID
                <input
                  required
                  maxLength={200}
                  autoComplete="off"
                  value={providerForm.modelId}
                  onChange={(event) => setProviderForm({ ...providerForm, modelId: event.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                />
              </label>
              {providerForm.category === 'REALTIME' && (
                <label className="block text-sm font-medium text-gray-700">
                  Nexus Engine Voice
                  <select
                    value={providerForm.voiceId || DEFAULT_REALTIME_VOICE}
                    onChange={(event) => setProviderForm({ ...providerForm, voiceId: event.target.value })}
                    className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                  >
                    {REALTIME_VOICES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {providerForm.category === 'TTS' && (
                <label className="block text-sm font-medium text-gray-700">
                  Voice ID
                  <input
                    autoComplete="off"
                    value={providerForm.voiceId}
                    onChange={(event) => setProviderForm({ ...providerForm, voiceId: event.target.value })}
                    className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                API key
                <input
                  type="password"
                  autoComplete="new-password"
                  value={providerForm.apiKey}
                  onChange={(event) => setProviderForm({ ...providerForm, apiKey: event.target.value })}
                  placeholder={providerForm.id ? 'Leave blank to keep the current key' : 'Paste provider API key'}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-5">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={providerForm.isDefault}
                  onChange={(event) => setProviderForm({ ...providerForm, isDefault: event.target.checked })}
                />
                Use as default for {providerForm.category}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={providerForm.isActive}
                  onChange={(event) => setProviderForm({ ...providerForm, isActive: event.target.checked })}
                />
                Active
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t pt-4">
              <button
                type="button"
                onClick={() => setProviderForm(null)}
                className="rounded-md border px-4 py-2 text-sm font-semibold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                <Check className="h-4 w-4" /> {saving ? 'Saving…' : 'Save provider'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

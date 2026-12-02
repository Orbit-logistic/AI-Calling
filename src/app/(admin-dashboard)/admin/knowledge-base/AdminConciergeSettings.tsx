'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Check, KeyRound, Pencil, Plus, Trash2, X } from 'lucide-react';

type KnowledgeEntry = {
  id: string;
  title: string;
  content: string;
  isActive: boolean;
  updatedAt: string;
};

type ProviderCategory = 'LLM' | 'STT' | 'TTS';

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

type KnowledgeForm = {
  id: string | null;
  title: string;
  content: string;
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

const providerDefaults: Record<ProviderCategory, Omit<ProviderForm, 'id' | 'apiKey' | 'isDefault' | 'isActive' | 'voiceId'>> = {
  LLM: {
    category: 'LLM',
    providerName: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    modelId: 'gemini-3.8-flash',
  },
  STT: {
    category: 'STT',
    providerName: 'Google Cloud Speech',
    baseUrl: 'https://speech.googleapis.com/v1/speech:recognize',
    modelId: 'default',
  },
  TTS: {
    category: 'TTS',
    providerName: 'ElevenLabs',
    baseUrl: 'https://api.elevenlabs.io',
    modelId: 'eleven_multilingual_v2',
  },
};

const emptyKnowledgeForm: KnowledgeForm = {
  id: null,
  title: '',
  content: '',
  isActive: true,
};

function newProviderForm(category: ProviderCategory = 'LLM'): ProviderForm {
  return {
    ...providerDefaults[category],
    id: null,
    apiKey: '',
    voiceId: '',
    isDefault: true,
    isActive: true,
  };
}

async function getErrorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

async function fetchSettings() {
  const [knowledgeResponse, providersResponse] = await Promise.all([
    fetch('/api/admin/concierge/knowledge', { cache: 'no-store' }),
    fetch('/api/admin/concierge/providers', { cache: 'no-store' }),
  ]);
  if (!knowledgeResponse.ok) {
    throw new Error(await getErrorMessage(knowledgeResponse, 'Could not load concierge knowledge.'));
  }
  if (!providersResponse.ok) {
    throw new Error(await getErrorMessage(providersResponse, 'Could not load AI providers.'));
  }
  return {
    entries: (await knowledgeResponse.json()) as KnowledgeEntry[],
    providers: (await providersResponse.json()) as ProviderConfig[],
  };
}

export function AdminConciergeSettings() {
  const [activeTab, setActiveTab] = useState<'knowledge' | 'providers'>('knowledge');
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [knowledgeForm, setKnowledgeForm] = useState<KnowledgeForm | null>(null);
  const [providerForm, setProviderForm] = useState<ProviderForm | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const settings = await fetchSettings();
      setEntries(settings.entries);
      setProviders(settings.providers);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load concierge settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchSettings()
      .then((settings) => {
        if (active) {
          setEntries(settings.entries);
          setProviders(settings.providers);
        }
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
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        knowledgeForm.id
          ? `/api/admin/concierge/knowledge/${knowledgeForm.id}`
          : '/api/admin/concierge/knowledge',
        {
          method: knowledgeForm.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(knowledgeForm),
        }
      );
      if (!response.ok) {
        throw new Error(await getErrorMessage(response, 'Could not save this knowledge entry.'));
      }
      setKnowledgeForm(null);
      setNotice('Concierge knowledge saved.');
      await loadSettings();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this knowledge entry.');
    } finally {
      setSaving(false);
    }
  };

  const deleteKnowledge = async (entry: KnowledgeEntry) => {
    if (!window.confirm(`Delete "${entry.title}" from the public concierge knowledge base?`)) return;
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
    if (!window.confirm(`Delete ${provider.providerName} from the public concierge settings?`)) return;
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

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-white">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-violet-100 text-violet-700">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-gray-900">Public Nexus AI Concierge</h2>
            <p className="text-sm text-gray-600 mt-1">
              Manage the knowledge and AI providers used by the visitor widget on the website.
            </p>
          </div>
        </div>
        <div className="mt-5 flex gap-2" role="tablist" aria-label="Concierge settings">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'knowledge'}
            onClick={() => setActiveTab('knowledge')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${
              activeTab === 'knowledge' ? 'bg-violet-700 text-white' : 'bg-white text-gray-700 border'
            }`}
          >
            Knowledge base
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'providers'}
            onClick={() => setActiveTab('providers')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${
              activeTab === 'providers' ? 'bg-violet-700 text-white' : 'bg-white text-gray-700 border'
            }`}
          >
            AI providers &amp; API keys
          </button>
        </div>
      </div>

      <div className="p-5">
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Loading concierge settings…</p>
        ) : activeTab === 'knowledge' ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <p className="text-sm text-gray-600">
                Active entries are provided as reference when answering visitor questions.
              </p>
              <button
                type="button"
                onClick={() => setKnowledgeForm({ ...emptyKnowledgeForm })}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-sm font-bold text-white hover:bg-violet-800"
              >
                <Plus className="h-4 w-4" /> Add knowledge
              </button>
            </div>
            {entries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                No global concierge knowledge yet. Add verified Nexus information for the website AI to use.
              </div>
            ) : (
              <div className="space-y-3">
                {entries.map((entry) => (
                  <article key={entry.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-gray-900">{entry.title}</h3>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          entry.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {entry.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600 line-clamp-3">{entry.content}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setKnowledgeForm({
                          id: entry.id,
                          title: entry.title,
                          content: entry.content,
                          isActive: entry.isActive,
                        })}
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
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <p className="text-sm text-gray-600">
                API keys are encrypted at rest and never sent back to the browser.
              </p>
              <button
                type="button"
                onClick={() => setProviderForm(newProviderForm())}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-sm font-bold text-white hover:bg-violet-800"
              >
                <Plus className="h-4 w-4" /> Add provider
              </button>
            </div>
            {providers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                No concierge providers configured. Add Gemini for chat, and Google or ElevenLabs for voice.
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
                              Default {provider.category}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{provider.category} · {provider.modelId}</p>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        provider.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                      }`}>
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
        )}
      </div>

      {knowledgeForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveKnowledge} className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900">
                {knowledgeForm.id ? 'Edit concierge knowledge' : 'Add concierge knowledge'}
              </h3>
              <button type="button" onClick={() => setKnowledgeForm(null)} aria-label="Close" className="rounded-md p-1 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <label className="block text-sm font-medium text-gray-700">
                Title
                <input
                  required
                  maxLength={160}
                  value={knowledgeForm.title}
                  onChange={(event) => setKnowledgeForm({ ...knowledgeForm, title: event.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Verified Nexus information
                <textarea
                  required
                  maxLength={50000}
                  rows={9}
                  value={knowledgeForm.content}
                  onChange={(event) => setKnowledgeForm({ ...knowledgeForm, content: event.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 p-2.5"
                  placeholder="Add accurate product, pricing, onboarding, or company information."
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
              <button type="button" onClick={() => setKnowledgeForm(null)} className="rounded-md border px-4 py-2 text-sm font-semibold text-gray-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-md bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {saving ? 'Saving…' : 'Save knowledge'}
              </button>
            </div>
          </form>
        </div>
      )}

      {providerForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveProvider} className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900">
                {providerForm.id ? 'Edit AI provider' : 'Add AI provider'}
              </h3>
              <button type="button" onClick={() => setProviderForm(null)} aria-label="Close" className="rounded-md p-1 text-gray-500 hover:bg-gray-100">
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
            <p className="mt-3 text-xs text-gray-500">
              Gemini works for chat, Google Cloud or ElevenLabs for voice, and OpenAI-compatible HTTPS endpoints can be configured.
            </p>
            <div className="mt-6 flex justify-end gap-2 border-t pt-4">
              <button type="button" onClick={() => setProviderForm(null)} className="rounded-md border px-4 py-2 text-sm font-semibold text-gray-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                <Check className="h-4 w-4" /> {saving ? 'Saving…' : 'Save provider'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

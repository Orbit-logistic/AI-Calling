'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bot,
  CheckCircle2,
  Cpu,
  FlaskConical,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AI_ENGINE_PRESETS,
  getPresetByKey,
  resolveSelectValueForAssignedNode,
  type TaskAiProtocol,
} from '@/lib/ai/presets';
import { REALTIME_ENGINE_LABEL, TASK_AI_CATEGORY, TASK_AI_LABEL } from '@/lib/ai/voice-engine';
import type { TaskAiAssignmentMode } from '@/lib/ai/task-ai-assignment';

export interface GlobalTaskAiOption {
  id: string;
  providerName: string;
  baseUrl: string;
  modelId: string;
  isDefault: boolean;
  customHeadersJson?: string | null;
}

export interface OrgTaskAiNodeSummary {
  id: string;
  nodeType: string;
  nodeName: string;
  baseUrl: string;
  modelId: string | null;
  headersJson?: Record<string, string> | null;
  hasApiKey: boolean;
}

export interface OrgVoiceSummary {
  realtimeNodeName: string | null;
  cascadeNodesCount: number;
}

function inferProtocolFromNode(
  baseUrl?: string | null,
  headers?: Record<string, string> | null
): TaskAiProtocol {
  const hint = headers?.['x-nexus-protocol'];
  if (hint === 'ANTHROPIC' || hint === 'GEMINI' || hint === 'OPENAI_COMPATIBLE') {
    return hint;
  }
  const url = String(baseUrl || '').toLowerCase();
  if (url.includes('api.anthropic.com')) return 'ANTHROPIC';
  if (url.includes('generativelanguage.googleapis.com')) return 'GEMINI';
  return 'OPENAI_COMPATIBLE';
}

export default function OrgTaskAiClient({
  organizationId,
  organizationName,
  initialTaskNode,
  globalTaskAiNodes,
  voiceSummary,
}: {
  organizationId: string;
  organizationName: string;
  initialTaskNode: OrgTaskAiNodeSummary | null;
  globalTaskAiNodes: GlobalTaskAiOption[];
  voiceSummary: OrgVoiceSummary;
}) {
  const router = useRouter();
  const taskAiPresets = useMemo(
    () => AI_ENGINE_PRESETS.filter((p) => p.category === TASK_AI_CATEGORY),
    []
  );

  const initialSelection = useMemo(() => {
    if (!initialTaskNode) {
      return {
        mode: 'global_default' as TaskAiAssignmentMode,
        selectedValue: '',
        name: '',
        baseUrl: '',
        modelId: '',
        protocol: 'OPENAI_COMPATIBLE' as TaskAiProtocol,
      };
    }

    const matched = resolveSelectValueForAssignedNode(
      initialTaskNode,
      globalTaskAiNodes.map((n) => ({
        id: n.id,
        category: TASK_AI_CATEGORY,
        providerName: n.providerName,
        baseUrl: n.baseUrl,
        modelId: n.modelId,
      }))
    );

    const matchedGlobalNode = globalTaskAiNodes.find((n) => n.id === matched);
    const matchedPreset = matched.startsWith('preset:')
      ? getPresetByKey(matched.replace('preset:', ''))
      : undefined;

    if (
      matchedPreset &&
      initialTaskNode.nodeName === matchedPreset.name &&
      (initialTaskNode.modelId || matchedPreset.modelId) === matchedPreset.modelId
    ) {
      return {
        mode: 'preset' as TaskAiAssignmentMode,
        selectedValue: matched,
        name: initialTaskNode.nodeName,
        baseUrl: initialTaskNode.baseUrl,
        modelId: initialTaskNode.modelId || '',
        protocol: inferProtocolFromNode(initialTaskNode.baseUrl, initialTaskNode.headersJson),
      };
    }
    if (matchedGlobalNode && initialTaskNode.nodeName === matchedGlobalNode.providerName) {
      return {
        mode: 'global_node' as TaskAiAssignmentMode,
        selectedValue: matched,
        name: initialTaskNode.nodeName,
        baseUrl: initialTaskNode.baseUrl,
        modelId: initialTaskNode.modelId || '',
        protocol: inferProtocolFromNode(initialTaskNode.baseUrl, initialTaskNode.headersJson),
      };
    }

    return {
      mode: 'custom' as TaskAiAssignmentMode,
      selectedValue: '',
      name: initialTaskNode.nodeName,
      baseUrl: initialTaskNode.baseUrl,
      modelId: initialTaskNode.modelId || '',
      protocol: inferProtocolFromNode(initialTaskNode.baseUrl, initialTaskNode.headersJson),
    };
  }, [initialTaskNode, globalTaskAiNodes]);

  const [savedNode, setSavedNode] = useState<OrgTaskAiNodeSummary | null>(initialTaskNode);
  const [mode, setMode] = useState<TaskAiAssignmentMode>(initialSelection.mode);
  const [selectedCatalogOrPreset, setSelectedCatalogOrPreset] = useState<string>(
    initialSelection.selectedValue ||
      (globalTaskAiNodes[0] ? globalTaskAiNodes[0].id : `preset:${taskAiPresets[0]?.key || 'task_freeai'}`)
  );
  const [catalogApiKeyOverride, setCatalogApiKeyOverride] = useState('');
  const [customName, setCustomName] = useState(initialSelection.name);
  const [customBaseUrl, setCustomBaseUrl] = useState(initialSelection.baseUrl);
  const [customModelId, setCustomModelId] = useState(initialSelection.modelId);
  const [customApiKey, setCustomApiKey] = useState('');
  const [customProtocol, setCustomProtocol] = useState<TaskAiProtocol>(initialSelection.protocol);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const globalDefault = globalTaskAiNodes.find((n) => n.isDefault) || globalTaskAiNodes[0] || null;
  const unusedTaskPresets = taskAiPresets.filter(
    (p) => !globalTaskAiNodes.some((g) => g.providerName === p.name || g.baseUrl === p.endpoint)
  );

  const effectiveMode: TaskAiAssignmentMode =
    mode === 'global_default'
      ? 'global_default'
      : mode === 'custom'
        ? 'custom'
        : selectedCatalogOrPreset.startsWith('preset:')
          ? 'preset'
          : 'global_node';

  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      let payload: Record<string, unknown>;
      if (effectiveMode === 'global_default') {
        payload = { mode: 'global_default' };
      } else if (effectiveMode === 'preset') {
        payload = {
          mode: 'preset',
          presetKey: selectedCatalogOrPreset.replace('preset:', ''),
          ...(catalogApiKeyOverride.trim() ? { apiKey: catalogApiKeyOverride.trim() } : {}),
          keepExistingKey: Boolean(savedNode?.hasApiKey && !catalogApiKeyOverride.trim()),
        };
      } else if (effectiveMode === 'global_node') {
        payload = {
          mode: 'global_node',
          globalNodeId: selectedCatalogOrPreset,
          ...(catalogApiKeyOverride.trim() ? { apiKey: catalogApiKeyOverride.trim() } : {}),
          keepExistingKey: Boolean(savedNode?.hasApiKey && !catalogApiKeyOverride.trim()),
        };
      } else {
        if (!customBaseUrl.trim()) {
          setStatusMessage({ ok: false, text: 'Enter a Base URL for the custom Task AI endpoint.' });
          setSaving(false);
          return;
        }
        payload = {
          mode: 'custom',
          nodeName: customName.trim() || `${organizationName} Task AI`,
          baseUrl: customBaseUrl.trim(),
          modelId: customModelId.trim() || 'default',
          protocol: customProtocol,
          ...(customApiKey.trim()
            ? { apiKey: customApiKey.trim() }
            : { keepExistingKey: Boolean(savedNode?.hasApiKey) }),
        };
      }

      const res = await fetch(`/api/admin/organizations/${organizationId}/task-ai`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        node?: OrgTaskAiNodeSummary | null;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setStatusMessage({ ok: false, text: json.error || 'Failed to save Task AI settings.' });
        return;
      }

      setSavedNode(json.node ?? null);
      setCatalogApiKeyOverride('');
      setCustomApiKey('');
      setStatusMessage({
        ok: true,
        text: json.node
          ? `Saved ${TASK_AI_LABEL} (${json.node.nodeName}) for ${organizationName}. Voice / ${REALTIME_ENGINE_LABEL} was NOT touched.`
          : `${organizationName} now uses the Global Default ${TASK_AI_LABEL}. Voice / ${REALTIME_ENGINE_LABEL} was NOT touched.`,
      });
      router.refresh();
    } catch {
      setStatusMessage({ ok: false, text: 'Network error while saving Task AI configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      let body: Record<string, unknown> = { category: TASK_AI_CATEGORY };

      if (effectiveMode === 'custom') {
        if (!customBaseUrl.trim()) {
          setTestResult({ ok: false, text: 'Enter a Base URL before testing.' });
          setTesting(false);
          return;
        }
        const canReuseSavedKey =
          Boolean(savedNode?.id && savedNode.hasApiKey) &&
          customBaseUrl.trim() === savedNode?.baseUrl;
        body = {
          ...body,
          baseUrl: customBaseUrl.trim(),
          modelId: customModelId.trim() || 'default',
          protocol: customProtocol,
          ...(customApiKey.trim()
            ? { apiKey: customApiKey.trim() }
            : canReuseSavedKey
              ? { orgNodeId: savedNode!.id }
              : {}),
        };
      } else if (effectiveMode === 'preset') {
        const preset = getPresetByKey(selectedCatalogOrPreset.replace('preset:', ''));
        if (!preset) {
          setTestResult({ ok: false, text: 'Select a valid Task AI preset.' });
          setTesting(false);
          return;
        }
        const canReuseSavedKey =
          Boolean(savedNode?.id && savedNode.hasApiKey) &&
          preset.endpoint === savedNode?.baseUrl;
        body = {
          ...body,
          baseUrl: preset.endpoint,
          modelId: preset.modelId,
          protocol: preset.protocol,
          authType: preset.authType,
          authHeaderName: preset.authHeaderName,
          ...(catalogApiKeyOverride.trim()
            ? { apiKey: catalogApiKeyOverride.trim() }
            : canReuseSavedKey
              ? { orgNodeId: savedNode!.id }
              : {}),
        };
      } else if (effectiveMode === 'global_node') {
        const selectedGlobal = globalTaskAiNodes.find((n) => n.id === selectedCatalogOrPreset);
        const canUseOrgKey =
          !catalogApiKeyOverride.trim() &&
          Boolean(savedNode?.id && savedNode.hasApiKey) &&
          Boolean(selectedGlobal && selectedGlobal.baseUrl === savedNode?.baseUrl);
        body = {
          ...body,
          ...(canUseOrgKey ? { orgNodeId: savedNode!.id } : { nodeId: selectedCatalogOrPreset }),
          ...(catalogApiKeyOverride.trim() ? { apiKey: catalogApiKeyOverride.trim() } : {}),
        };
      } else if (savedNode?.id) {
        body = { ...body, orgNodeId: savedNode.id };
      } else if (globalDefault?.id) {
        body = { ...body, nodeId: globalDefault.id };
      } else {
        setTestResult({
          ok: false,
          text: 'No Global Default Task AI node exists yet. Choose a Preset or Custom API below.',
        });
        setTesting(false);
        return;
      }

      const res = await fetch('/api/admin/ai-engines/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;

      setTestResult({
        ok: Boolean(res.ok && json?.success),
        text: json?.message || (res.ok ? 'Test completed.' : 'Test failed.'),
      });
    } catch {
      setTestResult({ ok: false, text: 'Network error while testing Task AI.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow border border-violet-200/80 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold flex items-center gap-2 text-[#1e1b4b]">
              <Bot className="h-5 w-5 text-violet-700" />
              {TASK_AI_LABEL} Setup (Non-Voice Tasks)
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              Voice / {REALTIME_ENGINE_LABEL} Untouched
            </span>
          </div>
          <p className="text-xs text-gray-600 mt-1">
            Dedicated AI engine for this client&apos;s non-voice workflows: order capture, complaint desk routing,
            student document checks, CRM summaries, and RAG. Live voice calls stay strictly on{' '}
            <b>
              {voiceSummary.realtimeNodeName
                ? voiceSummary.realtimeNodeName
                : voiceSummary.cascadeNodesCount > 0
                  ? 'Cascade Voice Pipeline'
                  : `Global ${REALTIME_ENGINE_LABEL}`}
            </b>
            .
          </p>
        </div>

        <Link
          href="/admin/ai-engines"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-200 bg-violet-50 text-violet-800 text-xs font-bold hover:bg-violet-100 shrink-0 self-start"
        >
          <Cpu className="w-3.5 h-3.5" />
          Manage Global AI Catalog →
        </Link>
      </div>

      {/* Current active binding summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-violet-50/70 border border-violet-200 p-3.5 flex items-start justify-between gap-2">
          <div>
            <div className="font-bold text-violet-900 uppercase tracking-wider text-[10px]">
              Current Organization Task AI
            </div>
            {savedNode ? (
              <div className="mt-1 space-y-0.5">
                <div className="font-bold text-sm text-gray-900">
                  {savedNode.nodeName}{' '}
                  <span className="font-mono text-xs text-violet-700">({savedNode.modelId || 'default'})</span>
                </div>
                <div className="font-mono text-[11px] text-gray-600 truncate max-w-md">{savedNode.baseUrl}</div>
                <div className="text-[11px] font-semibold text-emerald-700">
                  {savedNode.hasApiKey ? 'Encrypted client API key saved' : 'No org-specific key (public/none)'}
                </div>
              </div>
            ) : globalDefault ? (
              <div className="mt-1 space-y-0.5">
                <div className="font-bold text-sm text-gray-900">
                  Using Global Default: {globalDefault.providerName}
                </div>
                <div className="font-mono text-[11px] text-gray-600">
                  Model: {globalDefault.modelId} · {globalDefault.baseUrl}
                </div>
              </div>
            ) : (
              <div className="mt-1 text-amber-800 font-semibold">
                Not configured yet — choose a preset or custom API below to enable Task AI for {organizationName}.
              </div>
            )}
          </div>
          {savedNode && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-700 text-white text-[10px] font-bold shrink-0">
              <CheckCircle2 className="w-3 h-3" /> Client Override
            </span>
          )}
        </div>

        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <div className="font-bold text-gray-500 uppercase tracking-wider text-[10px]">
            Active Voice Engine (Isolated)
          </div>
          <div className="mt-1 font-bold text-sm text-gray-900">
            {voiceSummary.realtimeNodeName
              ? `${voiceSummary.realtimeNodeName} (${REALTIME_ENGINE_LABEL})`
              : voiceSummary.cascadeNodesCount > 0
                ? `Cascade Voice (${voiceSummary.cascadeNodesCount} nodes)`
                : `Global Default ${REALTIME_ENGINE_LABEL}`}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Saving or clearing Task AI here never alters SIP trunks or Gemini Live voice settings.
          </div>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setMode('global_default')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
            mode === 'global_default'
              ? 'bg-violet-700 text-white border-violet-700'
              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
          }`}
        >
          Use Global Default
        </button>
        <button
          type="button"
          onClick={() => setMode(selectedCatalogOrPreset.startsWith('preset:') ? 'preset' : 'global_node')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
            mode === 'global_node' || mode === 'preset'
              ? 'bg-violet-700 text-white border-violet-700'
              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Choose Super Admin Node / Preset
        </button>
        <button
          type="button"
          onClick={() => setMode('custom')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
            mode === 'custom'
              ? 'bg-violet-700 text-white border-violet-700'
              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Custom Client API Key / Endpoint
        </button>
      </div>

      {(mode === 'global_node' || mode === 'preset') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-violet-50/40 p-4 rounded-xl border border-violet-200/70">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Select Task AI Provider (Saved Global Node or Preset)
            </label>
            <select
              value={selectedCatalogOrPreset}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedCatalogOrPreset(val);
                setMode(val.startsWith('preset:') ? 'preset' : 'global_node');
              }}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              {globalTaskAiNodes.length > 0 && (
                <optgroup label="Saved Global Task AI Nodes">
                  {globalTaskAiNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.providerName} ({n.modelId}){n.isDefault ? ' ★ Default' : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {unusedTaskPresets.length > 0 && (
                <optgroup label="Quick Task AI Presets (Auto-Create Global Node)">
                  {unusedTaskPresets.map((p) => (
                    <option key={p.key} value={`preset:${p.key}`}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Client-Specific API Key Override (Optional)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={catalogApiKeyOverride}
              onChange={(e) => setCatalogApiKeyOverride(e.target.value)}
              placeholder={
                savedNode?.hasApiKey
                  ? 'Leave blank to keep saved / global key'
                  : 'Paste client API key (or leave blank to use global key)'
              }
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>
        </div>
      )}

      {mode === 'custom' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-violet-50/40 p-4 rounded-xl border border-violet-200/70">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Display Name</label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={`e.g. ${organizationName} FreeAI / Claude`}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">API Protocol</label>
            <select
              value={customProtocol}
              onChange={(e) => setCustomProtocol(e.target.value as TaskAiProtocol)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              <option value="OPENAI_COMPATIBLE">OpenAI-Compatible (FreeAI / GPT / Grok / Groq / DeepSeek / Ollama)</option>
              <option value="ANTHROPIC">Anthropic Claude (/v1/messages)</option>
              <option value="GEMINI">Google Gemini REST (:generateContent)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Base URL</label>
            <input
              type="url"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="https://www.freeai.com/api/v1"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Model ID</label>
            <input
              type="text"
              value={customModelId}
              onChange={(e) => setCustomModelId(e.target.value)}
              placeholder="e.g. auto/chat:free, gpt-4o-mini, claude-3-5-sonnet-latest"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Client API Key (Encrypted in DB)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={customApiKey}
              onChange={(e) => setCustomApiKey(e.target.value)}
              placeholder={
                savedNode?.hasApiKey
                  ? 'Leave blank to keep existing saved API key'
                  : 'Paste API key for this organization'
              }
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            statusMessage.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {testResult && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            testResult.ok
              ? 'bg-violet-50 border-violet-200 text-violet-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          Test Result: {testResult.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-600 text-white text-xs font-bold disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving Task AI...' : 'Save Task AI for Organization'}
        </button>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-bold disabled:opacity-50 transition-colors"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          {testing ? 'Testing Task AI...' : 'Test Task AI Connection'}
        </button>

        {savedNode && mode !== 'global_default' && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setMode('global_default');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Switch to Global Default
          </button>
        )}
      </div>
    </div>
  );
}

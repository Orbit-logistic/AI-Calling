'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cpu, Plus, TerminalSquare, Server, Link2, X, CheckCircle2, Trash2, Pencil
} from 'lucide-react';
import { Button } from '@/components/Button';
import { useRouter } from 'next/navigation';
import TestVoiceAgentModal from './components/TestVoiceAgentModal';
import {
  AI_ENGINE_PRESETS,
  getPresetByKey,
  resolveSelectValueForAssignedNode,
  type TaskAiProtocol,
} from '@/lib/ai/presets';
import {
  DEFAULT_REALTIME_VOICE,
  REALTIME_CATEGORY,
  REALTIME_ENGINE_LABEL,
  REALTIME_NODE_BASE_URL,
  REALTIME_VOICES,
  TASK_AI_CATEGORY,
  TASK_AI_LABEL,
  getEngineCategoryLabel,
  isRealtimeCategory,
  isTaskAiCategory,
} from '@/lib/ai/voice-engine';

const EMPTY_PIPELINE = { realtime: '', llm: '', stt: '', tts: '', taskAi: '' };

const EMPTY_TASK_AI_CUSTOM = {
  enabled: false,
  name: '',
  baseUrl: '',
  modelId: '',
  apiKey: '',
  protocol: 'OPENAI_COMPATIBLE' as TaskAiProtocol,
  hasSavedKey: false,
};

interface GlobalNode {
  id: string;
  category: string;
  providerName: string;
  baseUrl: string;
  modelId: string;
  voiceId?: string | null;
  authType?: string | null;
  authHeaderName?: string | null;
  customHeadersJson?: string | null;
  status?: string;
  isDefault?: boolean;
  hasReadableKey?: boolean;
}

interface Organization {
  id: string;
  name: string;
}

export function AIEnginesClient({
  initialGlobalNodes,
  organizations,
}: {
  initialGlobalNodes: GlobalNode[];
  organizations: Organization[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'global-catalog' | 'org-mapping'>('global-catalog');
  const [catalogFilter, setCatalogFilter] = useState<'ALL' | 'TASK_AI' | 'REALTIME' | 'CASCADE'>('ALL');

  const [showNodeModal, setShowNodeModal] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const [savingNode, setSavingNode] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);

  const [nodeForm, setNodeForm] = useState({
    name: '',
    type: 'LLM',
    endpoint: '',
    authKey: '',
    modelId: '',
    voiceId: '',
    authType: 'BEARER_TOKEN',
    authHeaderName: '',
    protocol: 'OPENAI_COMPATIBLE' as TaskAiProtocol,
    customHeadersJson: '',
  });
  const [testingNodeId, setTestingNodeId] = useState<string | null>(null);
  const [nodeTestResults, setNodeTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const isRealtime = isRealtimeCategory(nodeForm.type);
  const isTaskAi = isTaskAiCategory(nodeForm.type);

  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [orgPipeline, setOrgPipeline] = useState(EMPTY_PIPELINE);
  const [taskAiCustom, setTaskAiCustom] = useState(EMPTY_TASK_AI_CUSTOM);
  const [boundNodes, setBoundNodes] = useState<
    Array<{
      id: string;
      nodeType: string;
      nodeName: string;
      baseUrl: string;
      modelId?: string | null;
      hasApiKey?: boolean;
      headersJson?: Record<string, string> | null;
    }>
  >([]);
  const [isEditingPipeline, setIsEditingPipeline] = useState(false);
  const [savingPipeline, setSavingPipeline] = useState(false);
  const [loadingOrgPipeline, setLoadingOrgPipeline] = useState(false);

  const llmNodes = initialGlobalNodes.filter((n) => n.category === 'LLM');
  const sttNodes = initialGlobalNodes.filter((n) => n.category === 'STT');
  const ttsNodes = initialGlobalNodes.filter((n) => n.category === 'TTS');
  const taskAiNodes = initialGlobalNodes
    .filter((n) => isTaskAiCategory(n.category) && n.status !== 'INACTIVE')
    .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  // Default node first, so it is the one picked automatically for a new client.
  const realtimeNodes = initialGlobalNodes
    .filter((n) => isRealtimeCategory(n.category) && n.status !== 'INACTIVE')
    .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  const [showFallbackEngines, setShowFallbackEngines] = useState(false);
  /** A client with nothing assigned starts on the Nexus engine when one exists: no LLM / STT / TTS to pick. */
  const defaultPipelineForNewClient = () => ({ ...EMPTY_PIPELINE, realtime: realtimeNodes[0]?.id ?? '' });

  const isTaskAiCustomNode = (taskNode: (typeof boundNodes)[number] | undefined) => {
    if (!taskNode) return false;
    const matched = resolveSelectValueForAssignedNode(taskNode, initialGlobalNodes);
    if (!matched) return true;
    if (matched.startsWith('preset:')) {
      const preset = getPresetByKey(matched.replace('preset:', ''));
      return Boolean(
        preset &&
          (taskNode.nodeName !== preset.name ||
            (taskNode.modelId || preset.modelId) !== preset.modelId)
      );
    }
    const globalNode = initialGlobalNodes.find((n) => n.id === matched);
    return Boolean(globalNode && taskNode.nodeName !== globalNode.providerName);
  };

  const pipelineFromAssigned = (assigned: typeof boundNodes) => {
    const taskNode = assigned.find((a) => a.nodeType === TASK_AI_CATEGORY);
    return {
      realtime: resolveSelectValueForAssignedNode(
        assigned.find((a) => a.nodeType === REALTIME_CATEGORY),
        initialGlobalNodes
      ),
      llm: resolveSelectValueForAssignedNode(assigned.find((a) => a.nodeType === 'LLM'), initialGlobalNodes),
      stt: resolveSelectValueForAssignedNode(assigned.find((a) => a.nodeType === 'STT'), initialGlobalNodes),
      tts: resolveSelectValueForAssignedNode(assigned.find((a) => a.nodeType === 'TTS'), initialGlobalNodes),
      taskAi: isTaskAiCustomNode(taskNode)
        ? ''
        : resolveSelectValueForAssignedNode(taskNode, initialGlobalNodes),
    };
  };

  const taskAiCustomFromAssigned = (assigned: typeof boundNodes) => {
    const taskNode = assigned.find((a) => a.nodeType === TASK_AI_CATEGORY);
    if (!taskNode) return EMPTY_TASK_AI_CUSTOM;
    const protocolHint = taskNode.headersJson?.['x-nexus-protocol'] as TaskAiProtocol | undefined;
    if (isTaskAiCustomNode(taskNode)) {
      return {
        enabled: true,
        name: taskNode.nodeName,
        baseUrl: taskNode.baseUrl,
        modelId: taskNode.modelId || '',
        apiKey: '',
        protocol: protocolHint || 'OPENAI_COMPATIBLE',
        hasSavedKey: Boolean(taskNode.hasApiKey),
      };
    }
    return EMPTY_TASK_AI_CUSTOM;
  };

  const unusedPresets = (category: 'LLM' | 'STT' | 'TTS' | 'TASK_AI', saved: GlobalNode[]) =>
    AI_ENGINE_PRESETS.filter(
      (p) =>
        p.category === category &&
        !saved.some((n) => n.providerName === p.name || n.baseUrl === p.endpoint)
    );

  const handleSelectTargetOrg = async (orgId: string) => {
    setSelectedOrgId(orgId);
    setIsEditingPipeline(false);
    setShowFallbackEngines(false);
    setBoundNodes([]);
    if (!orgId) {
      setOrgPipeline(EMPTY_PIPELINE);
      return;
    }
    setLoadingOrgPipeline(true);
    try {
      const res = await fetch(`/api/admin/organizations/${orgId}/ai-nodes`);
      if (res.ok) {
        const assigned = (await res.json()) as Array<{
          id: string;
          nodeType: string;
          nodeName: string;
          baseUrl: string;
          modelId?: string | null;
          hasApiKey?: boolean;
          headersJson?: Record<string, string> | null;
        }>;
        setBoundNodes(assigned);
        setIsEditingPipeline(assigned.length === 0);
        setOrgPipeline(assigned.length === 0 ? defaultPipelineForNewClient() : pipelineFromAssigned(assigned));
        setTaskAiCustom(taskAiCustomFromAssigned(assigned));
      }
    } catch {
      setBoundNodes([]);
      setIsEditingPipeline(true);
      setOrgPipeline(defaultPipelineForNewClient());
      setTaskAiCustom(EMPTY_TASK_AI_CUSTOM);
    } finally {
      setLoadingOrgPipeline(false);
    }
  };

  const resetNodeForm = (type = 'LLM') =>
    setNodeForm({
      name: '',
      type,
      endpoint: '',
      authKey: '',
      modelId: '',
      voiceId: '',
      authType: 'BEARER_TOKEN',
      authHeaderName: '',
      protocol: 'OPENAI_COMPATIBLE',
      customHeadersJson: '',
    });

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNode(true);
    try {
      const payload: Record<string, string> = {
        providerName: nodeForm.name.trim(),
        category: nodeForm.type,
        baseUrl: isRealtime ? REALTIME_NODE_BASE_URL : nodeForm.endpoint.trim(),
        modelId: nodeForm.modelId.trim() || 'default',
      };
      if (isRealtime) payload.voiceId = nodeForm.voiceId || DEFAULT_REALTIME_VOICE;
      if (isTaskAi) {
        payload.authType = nodeForm.authType || (nodeForm.authKey.trim() ? 'BEARER_TOKEN' : 'NONE');
        payload.authHeaderName = nodeForm.authHeaderName.trim();
        let headersObj: Record<string, string> = {};
        if (nodeForm.customHeadersJson.trim()) {
          try {
            headersObj = JSON.parse(nodeForm.customHeadersJson.trim()) as Record<string, string>;
          } catch {
            alert('Custom Headers JSON is invalid JSON.');
            setSavingNode(false);
            return;
          }
        }
        headersObj['x-nexus-protocol'] = nodeForm.protocol || 'OPENAI_COMPATIBLE';
        payload.customHeadersJson = JSON.stringify(headersObj);
      }
      if (nodeForm.authKey.trim()) {
        payload.apiKey = nodeForm.authKey.trim();
        if (!payload.authType) payload.authType = 'BEARER_TOKEN';
      }

      const res = await fetch(
        editingNodeId ? `/api/admin/ai-engines/${editingNodeId}` : '/api/admin/ai-engines',
        {
          method: editingNodeId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            editingNodeId
              ? payload
              : {
                  ...payload,
                  providerType: 'CUSTOM_OPENSOURCE',
                  authType: payload.authType || (nodeForm.authKey.trim() ? 'BEARER_TOKEN' : 'NONE'),
                  status: 'ACTIVE',
                }
          ),
        }
      );
      if (res.ok) {
        setShowNodeModal(false);
        setEditingNodeId(null);
        resetNodeForm('LLM');
        router.refresh();
      } else {
        const errBody = await res.json().catch(() => null);
        alert(errBody?.error ? `Failed to save node: ${errBody.error}` : 'Failed to save node');
      }
    } catch {
      alert('Error saving');
    } finally {
      setSavingNode(false);
    }
  };

  const handleTestTaskAiNode = async (node: GlobalNode) => {
    setTestingNodeId(node.id);
    try {
      const res = await fetch('/api/admin/ai-engines/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: node.id, category: TASK_AI_CATEGORY }),
      });
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string }
        | null;
      setNodeTestResults((prev) => ({
        ...prev,
        [node.id]: {
          ok: Boolean(res.ok && body?.success),
          message: body?.message || (res.ok ? 'Test finished.' : 'Test failed.'),
        },
      }));
    } catch {
      setNodeTestResults((prev) => ({ ...prev, [node.id]: { ok: false, message: 'Network error while testing.' } }));
    } finally {
      setTestingNodeId(null);
    }
  };

  const handleTestRealtimeNode = async (node: GlobalNode) => {
    setTestingNodeId(node.id);
    try {
      const res = await fetch(`/api/admin/ai-engines/${node.id}/test-realtime`, { method: 'POST' });
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; message?: string; audioWavBase64?: string }
        | null;
      if (res.ok && body?.ok && body.audioWavBase64) {
        // Play the engine's own spoken test sentence so the admin hears the real voice.
        new Audio(`data:audio/wav;base64,${body.audioWavBase64}`).play().catch(() => {});
      }
      setNodeTestResults((prev) => ({
        ...prev,
        [node.id]: {
          ok: Boolean(res.ok && body?.ok),
          message: body?.message || (res.ok ? 'Test finished.' : 'Test failed. Check that you are signed in as Super Admin.'),
        },
      }));
    } catch {
      setNodeTestResults((prev) => ({ ...prev, [node.id]: { ok: false, message: 'Network error while testing.' } }));
    } finally {
      setTestingNodeId(null);
    }
  };

  const handleEditNode = (node: GlobalNode) => {
    setEditingNodeId(node.id);
    let protocol: TaskAiProtocol = 'OPENAI_COMPATIBLE';
    let cleanedHeaders = node.customHeadersJson || '';
    if (node.customHeadersJson) {
      try {
        const parsed = JSON.parse(node.customHeadersJson) as Record<string, string>;
        if (parsed['x-nexus-protocol']) {
          protocol = parsed['x-nexus-protocol'] as TaskAiProtocol;
          delete parsed['x-nexus-protocol'];
        }
        cleanedHeaders = Object.keys(parsed).length > 0 ? JSON.stringify(parsed, null, 2) : '';
      } catch {
        // leave as-is
      }
    } else if (node.baseUrl.includes('api.anthropic.com')) {
      protocol = 'ANTHROPIC';
    } else if (node.baseUrl.includes('generativelanguage.googleapis.com')) {
      protocol = 'GEMINI';
    }
    setNodeForm({
      name: node.providerName,
      type: node.category,
      endpoint: node.baseUrl,
      authKey: '',
      modelId: node.modelId,
      voiceId: node.voiceId || '',
      authType: node.authType || 'BEARER_TOKEN',
      authHeaderName: node.authHeaderName || '',
      protocol,
      customHeadersJson: cleanedHeaders,
    });
    setShowNodeModal(true);
  };

  const handleDeleteNode = async (node: GlobalNode) => {
    if (
      !confirm(
        `Delete "${node.providerName}"? Any organization AI pipeline or SIP trunk using this source will be unassigned.`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/admin/ai-engines/${node.id}`, { method: 'DELETE' });
      const result = (await response.json()) as { error?: string; removedAssignments?: number };
      if (!response.ok) {
        alert(result.error || 'Failed to delete AI engine source.');
        return;
      }
      alert(
        result.removedAssignments
          ? `AI engine deleted and ${result.removedAssignments} assignment(s) removed.`
          : 'AI engine deleted.'
      );
      router.refresh();
    } catch {
      alert('Failed to delete AI engine source.');
    }
  };

  const handleSavePipeline = async () => {
    if (!selectedOrgId) return alert('Select org first');

    const toBinding = (val: string, category: 'LLM' | 'STT' | 'TTS' | 'REALTIME' | 'TASK_AI') => {
      if (!val) return null;
      const existingBound = boundNodes.find((b) => b.nodeType === category);
      if (val.startsWith('preset:')) {
        const presetKey = val.replace('preset:', '');
        const preset = getPresetByKey(presetKey);
        const keepExistingKey = Boolean(
          existingBound?.hasApiKey &&
            preset &&
            (existingBound.nodeName === preset.name || existingBound.baseUrl === preset.endpoint)
        );
        return { nodeType: category, presetKey, ...(keepExistingKey ? { keepExistingKey: true } : {}) };
      }
      const node = initialGlobalNodes.find((n) => n.id === val);
      if (!node) return null;
      const keepExistingKey = Boolean(
        existingBound?.hasApiKey &&
          (existingBound.nodeName === node.providerName || existingBound.baseUrl === node.baseUrl)
      );
      return {
        nodeType: category,
        globalNodeId: node.id,
        nodeName: node.providerName,
        baseUrl: node.baseUrl,
        modelId: node.modelId,
        ...(keepExistingKey ? { keepExistingKey: true } : {}),
      };
    };

    const taskAiBinding = taskAiCustom.enabled && taskAiCustom.baseUrl.trim()
      ? {
          nodeType: TASK_AI_CATEGORY,
          nodeName: taskAiCustom.name.trim() || 'Custom Task AI',
          baseUrl: taskAiCustom.baseUrl.trim(),
          modelId: taskAiCustom.modelId.trim() || 'default',
          ...(taskAiCustom.apiKey.trim()
            ? { apiKey: taskAiCustom.apiKey.trim() }
            : { keepExistingKey: taskAiCustom.hasSavedKey }),
          headersJson: { 'x-nexus-protocol': taskAiCustom.protocol || 'OPENAI_COMPATIBLE' },
        }
      : toBinding(orgPipeline.taskAi, TASK_AI_CATEGORY);

    const nodesToBind = [
      toBinding(orgPipeline.realtime, REALTIME_CATEGORY),
      toBinding(orgPipeline.llm, 'LLM'),
      toBinding(orgPipeline.stt, 'STT'),
      toBinding(orgPipeline.tts, 'TTS'),
      taskAiBinding,
    ].filter(Boolean);

    if (nodesToBind.length === 0) return alert('Select at least one engine');

    setSavingPipeline(true);
    try {
      const res = await fetch(`/api/admin/organizations/${selectedOrgId}/ai-nodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nodesToBind),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.nodes)) {
          setBoundNodes(data.nodes);
        }
        setIsEditingPipeline(false);
        router.refresh();
      } else {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        alert(body.error || 'Failed to bind pipeline.');
      }
    } catch {
      alert('Failed to bind pipeline.');
    } finally {
      setSavingPipeline(false);
    }
  };

  const handleUnbindPipeline = async () => {
    if (!selectedOrgId) return;
    if (!confirm('Are you sure you want to unbind and delete this organization’s active AI pipeline?')) return;
    setSavingPipeline(true);
    try {
      const res = await fetch(`/api/admin/organizations/${selectedOrgId}/ai-nodes`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setBoundNodes([]);
        setOrgPipeline(defaultPipelineForNewClient());
        setTaskAiCustom(EMPTY_TASK_AI_CUSTOM);
        setIsEditingPipeline(true);
        router.refresh();
      } else {
        alert('Failed to unbind pipeline.');
      }
    } catch {
      alert('Failed to unbind pipeline.');
    } finally {
      setSavingPipeline(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex gap-4 border-b border-slate-200 dark:border-white/10 pb-4 mb-6">
        <button
          onClick={() => setActiveTab('global-catalog')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition-colors ${
            activeTab === 'global-catalog'
              ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-300'
          }`}
        >
          <Server className="w-4 h-4" /> Global Node Catalog
        </button>
        <button
          onClick={() => setActiveTab('org-mapping')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition-colors ${
            activeTab === 'org-mapping'
              ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-400'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-300'
          }`}
        >
          <Link2 className="w-4 h-4" /> Client Assignments
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'global-catalog' && (
          <motion.div
            key="catalog"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Master AI Catalog</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Configure Nexus engine (Voice) and Task AI (CRM, orders, complaints, documents) nodes once, then reuse them across clients.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  onClick={() => setShowTestModal(true)}
                  className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold rounded-xl py-2 px-4 flex items-center gap-2 transition-all"
                >
                  <span className="text-lg leading-none">🧪</span> Test Voice Pipeline
                </Button>
                <Button
                  onClick={() => {
                    setEditingNodeId(null);
                    resetNodeForm(TASK_AI_CATEGORY);
                    setShowNodeModal(true);
                  }}
                  className="bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl py-2 px-4 flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Add Task AI (Non-Voice)
                </Button>
                <Button
                  onClick={() => {
                    setEditingNodeId(null);
                    resetNodeForm(REALTIME_CATEGORY);
                    setShowNodeModal(true);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl py-2 px-4 flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Create Global Node
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'ALL', label: `All Nodes (${initialGlobalNodes.length})` },
                { id: 'TASK_AI', label: `Task AI — Non-Voice (${taskAiNodes.length})` },
                { id: 'REALTIME', label: `Nexus Engine — Voice (${realtimeNodes.length})` },
                { id: 'CASCADE', label: `LLM / STT / TTS (${llmNodes.length + sttNodes.length + ttsNodes.length})` },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCatalogFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    catalogFilter === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {taskAiNodes.length === 0 && (
              <div className="rounded-xl border border-violet-300/60 bg-violet-50/80 dark:bg-violet-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-violet-900 dark:text-violet-200">
                  <b>No Global Task AI node configured yet (0 Task AI).</b> Add a Task AI node (FreeAI, OpenAI GPT, Claude, Grok, Groq, Gemini REST, or DeepSeek) for orders, complaint desk routing, student documents &amp; CRM — your Voice ({REALTIME_ENGINE_LABEL}) remains untouched.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingNodeId(null);
                    resetNodeForm(TASK_AI_CATEGORY);
                    setShowNodeModal(true);
                  }}
                  className="shrink-0 px-3.5 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-bold"
                >
                  + Setup Global Task AI
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              {initialGlobalNodes
                .filter((node) => {
                  if (catalogFilter === 'TASK_AI') return isTaskAiCategory(node.category);
                  if (catalogFilter === 'REALTIME') return isRealtimeCategory(node.category);
                  if (catalogFilter === 'CASCADE') {
                    return !isTaskAiCategory(node.category) && !isRealtimeCategory(node.category);
                  }
                  return true;
                })
                .map((node) => (
                <div
                  key={node.id}
                  className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl p-5 hover:border-indigo-500/30 transition-all group"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-500/20 rounded-lg flex items-center justify-center">
                        <TerminalSquare className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{node.providerName}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono uppercase bg-gray-100 dark:bg-slate-950 px-2 py-0.5 rounded mt-1 inline-block">
                          {getEngineCategoryLabel(node.category)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditNode(node)}
                          aria-label={`Edit ${node.providerName}`}
                          title="Edit source"
                          className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNode(node)}
                          aria-label={`Delete ${node.providerName}`}
                          title="Delete source"
                          className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2 text-sm text-slate-500 dark:text-slate-400 font-mono">
                    {isRealtimeCategory(node.category) ? (
                      <>
                        <div className="flex gap-2 truncate">
                          <span className="text-slate-500">Voice:</span> {node.voiceId || DEFAULT_REALTIME_VOICE}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleTestRealtimeNode(node)}
                          disabled={testingNodeId === node.id}
                          className="mt-1 rounded-lg border border-emerald-500/30 bg-emerald-600/10 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-600/20 disabled:opacity-60 dark:text-emerald-400 font-sans"
                        >
                          {testingNodeId === node.id ? 'Testing…' : 'Test engine'}
                        </button>
                        {nodeTestResults[node.id] && (
                          <p
                            role="status"
                            className={`text-xs font-sans ${nodeTestResults[node.id].ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                          >
                            {nodeTestResults[node.id].message}
                          </p>
                        )}
                      </>
                    ) : isTaskAiCategory(node.category) ? (
                      <>
                        <div className="flex gap-2 truncate">
                          <span className="text-slate-500">URL:</span> {node.baseUrl}
                        </div>
                        <div className="flex gap-2 truncate">
                          <span className="text-slate-500">Model:</span> {node.modelId}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleTestTaskAiNode(node)}
                          disabled={testingNodeId === node.id}
                          className="mt-1 rounded-lg border border-violet-500/30 bg-violet-600/10 px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-600/20 disabled:opacity-60 dark:text-violet-400 font-sans"
                        >
                          {testingNodeId === node.id ? 'Testing…' : 'Test Task AI'}
                        </button>
                        {nodeTestResults[node.id] && (
                          <p
                            role="status"
                            className={`text-xs font-sans ${nodeTestResults[node.id].ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                          >
                            {nodeTestResults[node.id].message}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="flex gap-2 truncate">
                        <span className="text-slate-500">URL:</span> {node.baseUrl}
                      </div>
                    )}
                    {node.hasReadableKey === false && (
                      <div
                        role="alert"
                        className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 font-sans"
                      >
                        API Key unreadable — Click Edit to re-enter &amp; Save
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {initialGlobalNodes.length === 0 && <p className="text-slate-500">No global nodes found.</p>}
            </div>
          </motion.div>
        )}

        {activeTab === 'org-mapping' && (
          <motion.div
            key="mapping"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl p-6">
              <div className="flex items-center justify-between max-w-md mb-2">
                <label className="block text-xs font-bold text-slate-500 tracking-wider uppercase">
                  Select Target Client
                </label>
                {selectedOrgId && !loadingOrgPipeline && boundNodes.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Bound &amp; Active
                  </span>
                )}
              </div>
              <select
                value={selectedOrgId}
                onChange={(e) => handleSelectTargetOrg(e.target.value)}
                className="w-full max-w-md bg-gray-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-bold"
              >
                <option value="">-- Choose Organization --</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedOrgId && (
              <div className="max-w-md">
                {!loadingOrgPipeline && boundNodes.length > 0 && !isEditingPipeline ? (
                  <div className="space-y-3">
                  <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl p-4 text-sm space-y-1">
                    {boundNodes.some((a) => a.nodeType === REALTIME_CATEGORY) && (
                      <p className="text-slate-900 dark:text-white">
                        <span className="font-bold">{REALTIME_ENGINE_LABEL}:</span>{' '}
                        {boundNodes.find((a) => a.nodeType === REALTIME_CATEGORY)?.nodeName}{' '}
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">(used for this client&apos;s calls)</span>
                      </p>
                    )}
                    {boundNodes.some((a) => a.nodeType === TASK_AI_CATEGORY) && (
                      <p className="text-slate-900 dark:text-white">
                        <span className="font-bold">{TASK_AI_LABEL}:</span>{' '}
                        {boundNodes.find((a) => a.nodeType === TASK_AI_CATEGORY)?.nodeName}{' '}
                        <span className="text-violet-600 dark:text-violet-400 font-semibold">
                          ({boundNodes.find((a) => a.nodeType === TASK_AI_CATEGORY)?.modelId || 'default'})
                        </span>
                      </p>
                    )}
                    {(['LLM', 'STT', 'TTS'] as const).map((t) => {
                      const n = boundNodes.find((a) => a.nodeType === t);
                      return n ? (
                        <p key={t} className="text-slate-600 dark:text-slate-300">
                          <span className="font-bold">{t}:</span> {n.nodeName}
                        </p>
                      ) : null;
                    })}
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      setOrgPipeline(pipelineFromAssigned(boundNodes));
                      setTaskAiCustom(taskAiCustomFromAssigned(boundNodes));
                      setIsEditingPipeline(true);
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-4 rounded-lg shadow-sm"
                  >
                    Edit AI Pipeline
                  </Button>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Cpu className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        Assign AI Pipeline
                      </h3>
                      <div className="flex items-center gap-3">
                        {loadingOrgPipeline && (
                          <span className="text-xs text-indigo-400">Loading assigned nodes...</span>
                        )}
                        {boundNodes.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={handleUnbindPipeline}
                              disabled={savingPipeline}
                              className="text-xs font-semibold text-red-500 hover:text-red-400 flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Unbind
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsEditingPipeline(false)}
                              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div className="rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/5 p-3">
                        <label className="block text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                          Assigned {REALTIME_ENGINE_LABEL} (realtime voice, best quality)
                        </label>
                        <select
                          value={orgPipeline.realtime}
                          onChange={(e) => setOrgPipeline({ ...orgPipeline, realtime: e.target.value })}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2 text-slate-900 dark:text-white"
                        >
                          <option value="">-- None (use the LLM / STT / TTS pipeline) --</option>
                          {realtimeNodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.providerName}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {realtimeNodes.length === 0
                            ? `No ${REALTIME_ENGINE_LABEL} node yet. Create one first in Global Node Catalog, Create Global Node, Engine Type "${REALTIME_ENGINE_LABEL}".`
                            : orgPipeline.realtime
                              ? 'This client\'s calls run on it, start to finish. No LLM / STT / TTS needed: if it is ever unreachable, calls fall back to the default engines automatically.'
                              : 'Choose a Nexus engine for the best voice, or pick the LLM / STT / TTS engines below.'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-violet-200 dark:border-violet-500/30 bg-violet-50/60 dark:bg-violet-500/5 p-3 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <label className="block text-xs font-bold text-violet-700 dark:text-violet-300">
                            Assigned {TASK_AI_LABEL} (orders, complaints, docs, CRM)
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={taskAiCustom.enabled}
                              onChange={(e) => setTaskAiCustom({ ...taskAiCustom, enabled: e.target.checked })}
                              className="rounded border-violet-400 text-violet-600 focus:ring-violet-500"
                            />
                            Custom API for this org
                          </label>
                        </div>

                        {!taskAiCustom.enabled ? (
                          <select
                            value={orgPipeline.taskAi}
                            onChange={(e) => setOrgPipeline({ ...orgPipeline, taskAi: e.target.value })}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2 text-slate-900 dark:text-white"
                          >
                            <option value="">-- None (use Global Default Task AI) --</option>
                            {taskAiNodes.length > 0 && (
                              <optgroup label="Saved Task AI Nodes">
                                {taskAiNodes.map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {n.providerName} ({n.modelId})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {unusedPresets('TASK_AI', taskAiNodes).length > 0 && (
                              <optgroup label="Available Presets (Auto-Create)">
                                {unusedPresets('TASK_AI', taskAiNodes).map((p) => (
                                  <option key={p.key} value={`preset:${p.key}`}>
                                    {p.label}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        ) : (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={taskAiCustom.name}
                              onChange={(e) => setTaskAiCustom({ ...taskAiCustom, name: e.target.value })}
                              placeholder="Display name (e.g. Client FreeAI / Claude)"
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                            />
                            <input
                              type="url"
                              value={taskAiCustom.baseUrl}
                              onChange={(e) => setTaskAiCustom({ ...taskAiCustom, baseUrl: e.target.value })}
                              placeholder="Base URL (e.g. https://www.freeai.com/api/v1)"
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                            />
                            <input
                              type="text"
                              value={taskAiCustom.modelId}
                              onChange={(e) => setTaskAiCustom({ ...taskAiCustom, modelId: e.target.value })}
                              placeholder="Model ID (e.g. auto/chat:free, gpt-4o-mini)"
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                            />
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={taskAiCustom.apiKey}
                              onChange={(e) => setTaskAiCustom({ ...taskAiCustom, apiKey: e.target.value })}
                              placeholder={
                                taskAiCustom.hasSavedKey
                                  ? 'Leave blank to keep saved API key'
                                  : 'Client API Key (encrypted in DB)'
                              }
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                            />
                            <select
                              value={taskAiCustom.protocol}
                              onChange={(e) =>
                                setTaskAiCustom({ ...taskAiCustom, protocol: e.target.value as TaskAiProtocol })
                              }
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                            >
                              <option value="OPENAI_COMPATIBLE">OpenAI-Compatible (FreeAI / GPT / Grok / Groq / DeepSeek)</option>
                              <option value="ANTHROPIC">Anthropic Claude (/v1/messages)</option>
                              <option value="GEMINI">Google Gemini REST (:generateContent)</option>
                            </select>
                          </div>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Completely separate from Voice ({REALTIME_ENGINE_LABEL}). Never touches live phone calls.
                        </p>
                      </div>

                      {orgPipeline.realtime && (
                        <button
                          type="button"
                          onClick={() => setShowFallbackEngines((v) => !v)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          {showFallbackEngines ? 'Hide' : 'Optional:'} client-specific fallback engines
                          {!showFallbackEngines && [orgPipeline.llm, orgPipeline.stt, orgPipeline.tts].filter(Boolean).length > 0
                            ? ` (${[orgPipeline.llm, orgPipeline.stt, orgPipeline.tts].filter(Boolean).length} kept)`
                            : ''}
                        </button>
                      )}
                      {(!orgPipeline.realtime || showFallbackEngines) && (
                      <>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                          Assigned LLM Engine
                        </label>
                        <select
                          value={orgPipeline.llm}
                          onChange={(e) => setOrgPipeline({ ...orgPipeline, llm: e.target.value })}
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2 text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select LLM --</option>
                          {llmNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {llmNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {unusedPresets('LLM', llmNodes).length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {unusedPresets('LLM', llmNodes).map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                          Assigned STT Engine
                        </label>
                        <select
                          value={orgPipeline.stt}
                          onChange={(e) => setOrgPipeline({ ...orgPipeline, stt: e.target.value })}
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2 text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select STT --</option>
                          {sttNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {sttNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {unusedPresets('STT', sttNodes).length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {unusedPresets('STT', sttNodes).map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                          Assigned TTS Engine
                        </label>
                        <select
                          value={orgPipeline.tts}
                          onChange={(e) => setOrgPipeline({ ...orgPipeline, tts: e.target.value })}
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2 text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select TTS --</option>
                          {ttsNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {ttsNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {unusedPresets('TTS', ttsNodes).length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {unusedPresets('TTS', ttsNodes).map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      </>
                      )}
                      <Button
                        onClick={handleSavePipeline}
                        disabled={savingPipeline}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-lg mt-4"
                      >
                        {savingPipeline
                          ? 'Binding...'
                          : orgPipeline.realtime
                            ? `Bind ${REALTIME_ENGINE_LABEL} to Organization`
                            : 'Bind AI Pipeline to Organization'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {showNodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveNode}
            autoComplete="off"
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-white/10 w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]"
          >
            <div className="flex justify-between items-center p-6 border-b border-slate-200 dark:border-white/10 shrink-0">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TerminalSquare className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                {editingNodeId ? 'Edit Global AI Node' : 'Create Global AI Node'}
              </h3>
              <button
                type="button"
                onClick={() => setShowNodeModal(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Preset Provider
                </label>
                <select
                  onChange={(e) => {
                    const preset = getPresetByKey(e.target.value);
                    if (preset) {
                      setNodeForm({
                        ...nodeForm,
                        type: preset.category,
                        endpoint: preset.endpoint,
                        modelId: preset.modelId,
                        name: preset.name,
                        voiceId: preset.category === REALTIME_CATEGORY ? DEFAULT_REALTIME_VOICE : '',
                        protocol: preset.protocol || 'OPENAI_COMPATIBLE',
                        authType: preset.authType || 'BEARER_TOKEN',
                        authHeaderName: preset.authHeaderName || '',
                      });
                    }
                  }}
                  className="w-full bg-white dark:bg-slate-900 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 rounded-lg px-4 py-2 text-sm focus:outline-none mb-4"
                >
                  <option value="">-- Choose a Quick Preset --</option>
                  {AI_ENGINE_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Node Name
                </label>
                <input
                  required
                  autoComplete="off"
                  value={nodeForm.name}
                  onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })}
                  type="text"
                  placeholder="e.g. Groq LLM"
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Engine Type
                </label>
                <select
                  required
                  value={nodeForm.type}
                  onChange={(e) => setNodeForm({ ...nodeForm, type: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value={TASK_AI_CATEGORY}>{TASK_AI_LABEL} (orders, complaints, docs, CRM — non-voice)</option>
                  <option value="LLM">LLM (Language Model)</option>
                  <option value="STT">STT (Speech to Text)</option>
                  <option value="TTS">TTS (Text to Speech)</option>
                  <option value={REALTIME_CATEGORY}>{REALTIME_ENGINE_LABEL} (realtime voice, best quality)</option>
                </select>
              </div>
              {isRealtime ? (
                <div data-testid="nexus-engine-fields" className="space-y-4">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-lg p-3">
                    {REALTIME_ENGINE_LABEL} runs the whole call as one live voice session. No endpoint is needed: add
                    the API key, pick a voice, save, then use <b>Test engine</b> on the node card to hear it work.
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                      Voice
                    </label>
                    <select
                      value={nodeForm.voiceId || DEFAULT_REALTIME_VOICE}
                      onChange={(e) => setNodeForm({ ...nodeForm, voiceId: e.target.value })}
                      className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {REALTIME_VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Base URL / Endpoint
                </label>
                <input
                  required
                  autoComplete="off"
                  value={nodeForm.endpoint}
                  onChange={(e) => setNodeForm({ ...nodeForm, endpoint: e.target.value })}
                  type="url"
                  placeholder="https://api..."
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Model ID (Optional)
                </label>
                <input
                  autoComplete="new-password"
                  value={nodeForm.modelId}
                  onChange={(e) => setNodeForm({ ...nodeForm, modelId: e.target.value })}
                  type="text"
                  placeholder="e.g. llama3:8b"
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
                </>
              )}
              {isTaskAi && (
                <div className="space-y-3 rounded-lg border border-violet-200 dark:border-violet-500/30 bg-violet-50/60 dark:bg-violet-500/5 p-3">
                  <p className="text-xs text-violet-700 dark:text-violet-300">
                    Used strictly for <b>non-voice tasks</b> (orders, complaint routing, student docs, CRM, RAG).
                    Voice calls on <b>{REALTIME_ENGINE_LABEL}</b> are untouched.
                  </p>
                  <details className="text-xs">
                    <summary className="cursor-pointer font-bold text-violet-700 dark:text-violet-300">
                      Advanced Protocol / Auth / Custom Headers
                    </summary>
                    <div className="mt-3 space-y-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Protocol</label>
                        <select
                          value={nodeForm.protocol}
                          onChange={(e) => setNodeForm({ ...nodeForm, protocol: e.target.value as TaskAiProtocol })}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-slate-900 dark:text-white"
                        >
                          <option value="OPENAI_COMPATIBLE">OpenAI-Compatible (FreeAI / GPT / Grok / Groq / DeepSeek / Ollama)</option>
                          <option value="ANTHROPIC">Anthropic Claude (/v1/messages)</option>
                          <option value="GEMINI">Google Gemini REST (:generateContent)</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Auth Type</label>
                          <select
                            value={nodeForm.authType}
                            onChange={(e) => setNodeForm({ ...nodeForm, authType: e.target.value })}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-slate-900 dark:text-white"
                          >
                            <option value="BEARER_TOKEN">Bearer Token</option>
                            <option value="API_KEY_HEADER">Custom Header</option>
                            <option value="NONE">None (Local)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Header Name</label>
                          <input
                            type="text"
                            value={nodeForm.authHeaderName}
                            onChange={(e) => setNodeForm({ ...nodeForm, authHeaderName: e.target.value })}
                            placeholder="x-api-key"
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">
                          Custom Headers JSON (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={nodeForm.customHeadersJson}
                          onChange={(e) => setNodeForm({ ...nodeForm, customHeadersJson: e.target.value })}
                          placeholder='{"HTTP-Referer":"https://nexusaicall.com"}'
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </details>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  API Key / Auth Token
                  {!editingNodeId &&
                  (isRealtime ||
                    (nodeForm.type === 'TTS' && nodeForm.name.toLowerCase().includes('elevenlabs')))
                    ? ' (Required)'
                    : ' (Optional)'}
                </label>
                <input
                  autoComplete="new-password"
                  value={nodeForm.authKey}
                  onChange={(e) => setNodeForm({ ...nodeForm, authKey: e.target.value })}
                  type="password"
                  required={
                    !editingNodeId &&
                    (isRealtime || (nodeForm.type === 'TTS' && nodeForm.name.toLowerCase().includes('elevenlabs')))
                  }
                  placeholder={
                    editingNodeId
                      ? 'Leave blank to keep saved key'
                      : nodeForm.name.toLowerCase().includes('elevenlabs')
                        ? 'ElevenLabs API key'
                        : 'API key'
                  }
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-4 py-3 text-slate-900 dark:text-white font-mono focus:border-indigo-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  {isRealtime
                    ? 'This key will be encrypted in the database and is never shown again.'
                    : 'This key will be encrypted in the database. For ElevenLabs, create a TTS node with the ElevenLabs preset and paste your API key here.'}
                </p>
              </div>
            </div>

            <div className="flex gap-3 p-6 border-t border-slate-200 dark:border-white/10 shrink-0">
              <Button
                type="button"
                onClick={() => setShowNodeModal(false)}
                className="flex-1 bg-transparent border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingNode} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold">
                {savingNode ? 'Saving...' : editingNodeId ? 'Save Changes' : 'Save AI Node'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {showTestModal && (
        <TestVoiceAgentModal onClose={() => setShowTestModal(false)} organizations={organizations} />
      )}
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, Plus, X, Mail, User, Lock, Phone, Bot, FlaskConical, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/Button';
import { useRouter } from 'next/navigation';
import { AI_ENGINE_PRESETS, getPresetByKey, type TaskAiProtocol } from '@/lib/ai/presets';
import { REALTIME_ENGINE_LABEL, TASK_AI_CATEGORY, TASK_AI_LABEL } from '@/lib/ai/voice-engine';
import type { TaskAiAssignmentMode } from '@/lib/ai/task-ai-assignment';

export interface CreateOrgGlobalTaskAiNode {
  id: string;
  providerName: string;
  baseUrl: string;
  modelId: string;
  isDefault: boolean;
}

export default function CreateOrgModal({
  taskAiGlobalNodes = [],
}: {
  taskAiGlobalNodes?: CreateOrgGlobalTaskAiNode[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testingTaskAi, setTestingTaskAi] = useState(false);
  const [taskAiTestMsg, setTaskAiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  const taskAiPresets = useMemo(
    () => AI_ENGINE_PRESETS.filter((p) => p.category === TASK_AI_CATEGORY),
    []
  );
  const unusedPresets = useMemo(
    () =>
      taskAiPresets.filter(
        (p) => !taskAiGlobalNodes.some((g) => g.providerName === p.name || g.baseUrl === p.endpoint)
      ),
    [taskAiPresets, taskAiGlobalNodes]
  );

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    adminEmail: '',
    adminName: '',
    adminPassword: '',
    adminPhone: '',
    isOmnichannelActive: true,
    isCommerceActive: true,
    initialMinutes: '500',
  });

  const [taskAiMode, setTaskAiMode] = useState<TaskAiAssignmentMode>('global_default');
  const [taskAiSelection, setTaskAiSelection] = useState<string>(
    taskAiGlobalNodes[0]
      ? taskAiGlobalNodes[0].id
      : `preset:${taskAiPresets[0]?.key || 'task_freeai'}`
  );
  const [taskAiCatalogKey, setTaskAiCatalogKey] = useState('');
  const [taskAiCustom, setTaskAiCustom] = useState({
    nodeName: '',
    baseUrl: '',
    modelId: '',
    apiKey: '',
    protocol: 'OPENAI_COMPATIBLE' as TaskAiProtocol,
  });

  const resetAll = () => {
    setFormData({
      name: '',
      adminEmail: '',
      adminName: '',
      adminPassword: '',
      adminPhone: '',
      isOmnichannelActive: true,
      isCommerceActive: true,
      initialMinutes: '500',
    });
    setTaskAiMode('global_default');
    setTaskAiSelection(
      taskAiGlobalNodes[0]
        ? taskAiGlobalNodes[0].id
        : `preset:${taskAiPresets[0]?.key || 'task_freeai'}`
    );
    setTaskAiCatalogKey('');
    setTaskAiCustom({
      nodeName: '',
      baseUrl: '',
      modelId: '',
      apiKey: '',
      protocol: 'OPENAI_COMPATIBLE',
    });
    setTaskAiTestMsg(null);
  };

  const buildTaskAiPayload = () => {
    if (taskAiMode === 'global_default') return { mode: 'global_default' as const };
    if (taskAiMode === 'custom') {
      return {
        mode: 'custom' as const,
        nodeName: taskAiCustom.nodeName.trim() || `${formData.name.trim() || 'Client'} Task AI`,
        baseUrl: taskAiCustom.baseUrl.trim(),
        modelId: taskAiCustom.modelId.trim() || 'default',
        apiKey: taskAiCustom.apiKey.trim(),
        protocol: taskAiCustom.protocol,
      };
    }
    if (taskAiSelection.startsWith('preset:')) {
      return {
        mode: 'preset' as const,
        presetKey: taskAiSelection.replace('preset:', ''),
        ...(taskAiCatalogKey.trim() ? { apiKey: taskAiCatalogKey.trim() } : {}),
      };
    }
    return {
      mode: 'global_node' as const,
      globalNodeId: taskAiSelection,
      ...(taskAiCatalogKey.trim() ? { apiKey: taskAiCatalogKey.trim() } : {}),
    };
  };

  const handleTestTaskAi = async () => {
    setTestingTaskAi(true);
    setTaskAiTestMsg(null);
    try {
      let body: Record<string, unknown> = { category: TASK_AI_CATEGORY };
      if (taskAiMode === 'custom') {
        if (!taskAiCustom.baseUrl.trim()) {
          setTaskAiTestMsg({ ok: false, text: 'Enter a Base URL before testing.' });
          setTestingTaskAi(false);
          return;
        }
        body = {
          ...body,
          baseUrl: taskAiCustom.baseUrl.trim(),
          modelId: taskAiCustom.modelId.trim() || 'default',
          apiKey: taskAiCustom.apiKey.trim(),
          protocol: taskAiCustom.protocol,
        };
      } else if (taskAiSelection.startsWith('preset:')) {
        const preset = getPresetByKey(taskAiSelection.replace('preset:', ''));
        if (!preset) {
          setTaskAiTestMsg({ ok: false, text: 'Select a valid preset.' });
          setTestingTaskAi(false);
          return;
        }
        body = {
          ...body,
          baseUrl: preset.endpoint,
          modelId: preset.modelId,
          protocol: preset.protocol,
          authType: preset.authType,
          authHeaderName: preset.authHeaderName,
          apiKey: taskAiCatalogKey.trim(),
        };
      } else {
        body = {
          ...body,
          nodeId: taskAiSelection,
          ...(taskAiCatalogKey.trim() ? { apiKey: taskAiCatalogKey.trim() } : {}),
        };
      }

      const res = await fetch('/api/admin/ai-engines/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null;
      setTaskAiTestMsg({
        ok: Boolean(res.ok && json?.success),
        text: json?.message || (res.ok ? 'Test completed.' : 'Test failed.'),
      });
    } catch {
      setTaskAiTestMsg({ ok: false, text: 'Network error testing Task AI.' });
    } finally {
      setTestingTaskAi(false);
    }
  };

  const handleCreate = async () => {
    if (!formData.name || !formData.adminEmail || !formData.adminPassword) {
      alert('Name, Email, and Password are required.');
      return;
    }
    if (taskAiMode === 'custom' && !taskAiCustom.baseUrl.trim()) {
      alert('Enter a Base URL for Custom Task AI, or switch Task AI back to Global Default.');
      return;
    }
    setLoading(true);

    try {
      const res = await fetch('/api/admin/organizations/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          initialMinutes: parseInt(formData.initialMinutes) || 0,
          taskAi: buildTaskAiPayload(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create organization');
      }

      alert('New organization added successfully! The admin can now log in.');
      setIsOpen(false);
      resetAll();
      router.refresh();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button onClick={() => setIsOpen(true)} className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl py-3 px-6 flex items-center gap-2 relative z-10 shadow-[0_0_15px_rgba(79,70,229,0.3)]">
        <Plus className="w-5 h-5" /> Add Organization
      </Button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-2xl w-full max-w-2xl my-4 max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="p-6 border-b border-gray-200 dark:border-white/10 flex justify-between items-center bg-gray-50 dark:bg-slate-800/50 shrink-0">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400"/> Provision New Tenant Organization
                </h3>
                <button type="button" onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-gray-900 dark:text-white transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto">
                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-white/10 pb-2">1. Organization Details</h4>
                  
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Organization Name <span className="text-red-500">*</span></label>
                      <input 
                        type="text" 
                        value={formData.name}
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        placeholder="e.g. Acme Corp" 
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-white/10 pb-2">2. Organization Admin Account</h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Admin Full Name</label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                        <input 
                          type="text" 
                          value={formData.adminName}
                          onChange={e => setFormData({...formData, adminName: e.target.value})}
                          placeholder="e.g. John Doe" 
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl pl-10 px-4 py-3 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Admin Email <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                        <input 
                          type="email" 
                          value={formData.adminEmail}
                          onChange={e => setFormData({...formData, adminEmail: e.target.value})}
                          placeholder="admin@acme.com" 
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl pl-10 px-4 py-3 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Temporary Password <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                        <input 
                          type="text" 
                          value={formData.adminPassword}
                          onChange={e => setFormData({...formData, adminPassword: e.target.value})}
                          placeholder="Temporary password" 
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl pl-10 px-4 py-3 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-2">Admin Phone</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                        <input 
                          type="text" 
                          value={formData.adminPhone}
                          onChange={e => setFormData({...formData, adminPhone: e.target.value})}
                          placeholder="+977..." 
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl pl-10 px-4 py-3 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4 border-b border-gray-200 dark:border-white/10 pb-2">3. Initial Setup & Modules</h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950/50 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={formData.isOmnichannelActive}
                        onChange={e => setFormData({...formData, isOmnichannelActive: e.target.checked})}
                        className="mt-1 h-4 w-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="text-sm font-bold text-gray-900 dark:text-white">Omnichannel</div>
                        <div className="text-xs text-gray-500">Enable Inbox</div>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950/50 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={formData.isCommerceActive}
                        onChange={e => setFormData({...formData, isCommerceActive: e.target.checked})}
                        className="mt-1 h-4 w-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="text-sm font-bold text-gray-900 dark:text-white">Commerce</div>
                        <div className="text-xs text-gray-500">Social commerce tools</div>
                      </div>
                    </label>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1">Starting Voice Minutes</label>
                      <input 
                        type="number" 
                        value={formData.initialMinutes}
                        onChange={e => setFormData({...formData, initialMinutes: e.target.value})}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-2 text-gray-900 dark:text-white font-bold focus:outline-none focus:border-indigo-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-2 border-b border-gray-200 dark:border-white/10 pb-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                      4. {TASK_AI_LABEL} Setup (Non-Voice: Orders, Complaints, Docs, CRM)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      <ShieldCheck className="w-3 h-3" /> Voice / {REALTIME_ENGINE_LABEL} Untouched
                    </span>
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mb-3">
                    Optional: set a dedicated Task AI provider &amp; API key for this client&apos;s non-voice tasks. Live Gemini Voice calls are completely separate.
                  </p>

                  <div className="flex flex-wrap gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setTaskAiMode('global_default');
                        setTaskAiTestMsg(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        taskAiMode === 'global_default'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-gray-50 dark:bg-slate-950 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-white/10'
                      }`}
                    >
                      Use Global Default
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTaskAiMode(taskAiSelection.startsWith('preset:') ? 'preset' : 'global_node');
                        setTaskAiTestMsg(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        taskAiMode === 'global_node' || taskAiMode === 'preset'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-gray-50 dark:bg-slate-950 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-white/10'
                      }`}
                    >
                      Saved Node / Quick Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTaskAiMode('custom');
                        setTaskAiTestMsg(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        taskAiMode === 'custom'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-gray-50 dark:bg-slate-950 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-white/10'
                      }`}
                    >
                      Custom Client API
                    </button>
                  </div>

                  {(taskAiMode === 'global_node' || taskAiMode === 'preset') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50/50 dark:bg-violet-500/5">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Provider / Preset
                        </label>
                        <select
                          value={taskAiSelection}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTaskAiSelection(val);
                            setTaskAiMode(val.startsWith('preset:') ? 'preset' : 'global_node');
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                        >
                          {taskAiGlobalNodes.length > 0 && (
                            <optgroup label="Saved Global Task AI Nodes">
                              {taskAiGlobalNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName} ({n.modelId}){n.isDefault ? ' ★ Default' : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {unusedPresets.length > 0 && (
                            <optgroup label="Quick Task AI Presets">
                              {unusedPresets.map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Client API Key Override (Optional)
                        </label>
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={taskAiCatalogKey}
                          onChange={(e) => setTaskAiCatalogKey(e.target.value)}
                          placeholder="Leave blank to use global key"
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-gray-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}

                  {taskAiMode === 'custom' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50/50 dark:bg-violet-500/5">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          value={taskAiCustom.nodeName}
                          onChange={(e) => setTaskAiCustom({ ...taskAiCustom, nodeName: e.target.value })}
                          placeholder="e.g. Client FreeAI / Claude"
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Protocol
                        </label>
                        <select
                          value={taskAiCustom.protocol}
                          onChange={(e) =>
                            setTaskAiCustom({ ...taskAiCustom, protocol: e.target.value as TaskAiProtocol })
                          }
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                        >
                          <option value="OPENAI_COMPATIBLE">OpenAI-Compatible (FreeAI / GPT / Grok / Groq)</option>
                          <option value="ANTHROPIC">Anthropic Claude (/v1/messages)</option>
                          <option value="GEMINI">Google Gemini REST (:generateContent)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Base URL
                        </label>
                        <input
                          type="url"
                          value={taskAiCustom.baseUrl}
                          onChange={(e) => setTaskAiCustom({ ...taskAiCustom, baseUrl: e.target.value })}
                          placeholder="https://www.freeai.com/api/v1"
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-gray-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Model ID
                        </label>
                        <input
                          type="text"
                          value={taskAiCustom.modelId}
                          onChange={(e) => setTaskAiCustom({ ...taskAiCustom, modelId: e.target.value })}
                          placeholder="auto/chat:free or gpt-4o-mini"
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-gray-900 dark:text-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-gray-600 dark:text-slate-300 mb-1">
                          Client API Key (Encrypted in DB)
                        </label>
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={taskAiCustom.apiKey}
                          onChange={(e) => setTaskAiCustom({ ...taskAiCustom, apiKey: e.target.value })}
                          placeholder="Paste client Task AI key"
                          className="w-full bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-gray-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}

                  {taskAiMode !== 'global_default' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTestTaskAi()}
                        disabled={testingTaskAi}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-300 bg-violet-50 text-violet-700 dark:text-violet-300 dark:bg-violet-500/10 text-xs font-bold hover:bg-violet-100 disabled:opacity-50"
                      >
                        <FlaskConical className="w-3.5 h-3.5" />
                        {testingTaskAi ? 'Testing...' : 'Test Task AI'}
                      </button>
                      {taskAiTestMsg && (
                        <span
                          role="status"
                          className={`text-xs font-semibold ${
                            taskAiTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {taskAiTestMsg.text}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex gap-3 pt-4 border-t border-gray-200 dark:border-white/10">
                  <Button onClick={() => setIsOpen(false)} className="flex-1 bg-transparent hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-600 dark:text-slate-400 font-bold border border-gray-200 dark:border-white/10">Cancel</Button>
                  <Button onClick={handleCreate} disabled={loading} className="flex-[2] bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-[0_0_15px_rgba(79,70,229,0.3)] transition-all">
                    {loading ? 'Provisioning Tenant & User...' : 'Provision Tenant'}
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

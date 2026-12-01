'use client';

import React, { useState } from 'react';
import {
  X,
  Bot,
  FileText,
  Plus,
  Edit3,
  Save,
  Trash2,
  ShieldCheck,
  Activity,
  Phone,
  Clock,
} from 'lucide-react';
import type {
  CallResultsSummary,
  KnowledgeItem,
  VoiceServiceSummary,
} from './SidebarRight';

export interface AgentScriptItem {
  id: string;
  name: string;
  greeting: string | null;
  systemPrompt: string | null;
  language: string | null;
  knowledgeBaseId: string | null;
}

interface ResourceModalsProps {
  activeResource: string | null;
  onClose: () => void;
  agents: AgentScriptItem[];
  knowledgeBases: KnowledgeItem[];
  voiceService: VoiceServiceSummary;
  results: CallResultsSummary;
  onSaveAgent: (payload: {
    id?: string;
    name: string;
    greeting: string;
    systemPrompt: string;
    language: string;
  }) => Promise<void>;
  onDeleteAgent: (id: string) => Promise<void>;
  onSaveKnowledge: (payload: { name: string; content: string }) => Promise<void>;
  onDeleteKnowledge: (id: string) => Promise<void>;
}

export function ResourceModals({
  activeResource,
  onClose,
  agents,
  knowledgeBases,
  voiceService,
  results,
  onSaveAgent,
  onDeleteAgent,
  onSaveKnowledge,
  onDeleteKnowledge,
}: ResourceModalsProps) {
  const [editingAgentId, setEditingAgentId] = useState<string | 'new' | null>(null);
  const [agentForm, setAgentForm] = useState({
    name: '',
    greeting: '',
    systemPrompt: '',
    language: 'ne-NP',
  });
  const [saving, setSaving] = useState(false);

  const [kbName, setKbName] = useState('');
  const [kbContent, setKbContent] = useState('');

  if (!activeResource) return null;

  const startEditAgent = (agent?: AgentScriptItem) => {
    if (agent) {
      setEditingAgentId(agent.id);
      setAgentForm({
        name: agent.name,
        greeting: agent.greeting || '',
        systemPrompt: agent.systemPrompt || '',
        language: agent.language || 'ne-NP',
      });
    } else {
      setEditingAgentId('new');
      setAgentForm({
        name: 'Primary Voice Assistant',
        greeting: 'नमस्ते, म तपाईंलाई कसरी सहयोग गर्न सक्छु?',
        systemPrompt: '',
        language: 'ne-NP',
      });
    }
  };

  const handleAgentSubmit = async () => {
    if (!agentForm.name.trim()) return;
    setSaving(true);
    try {
      await onSaveAgent({
        id: editingAgentId && editingAgentId !== 'new' ? editingAgentId : undefined,
        name: agentForm.name.trim(),
        greeting: agentForm.greeting,
        systemPrompt: agentForm.systemPrompt,
        language: agentForm.language,
      });
      setEditingAgentId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleKbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbName.trim() || !kbContent.trim()) return;
    setSaving(true);
    try {
      await onSaveKnowledge({ name: kbName.trim(), content: kbContent.trim() });
      setKbName('');
      setKbContent('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-6">
      <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-white/5">
          <div className="flex items-center gap-3">
            {activeResource === 'prompts' && <Bot className="text-indigo-400 w-6 h-6" />}
            {activeResource === 'knowledge' && <FileText className="text-orange-400 w-6 h-6" />}
            {activeResource === 'service' && <ShieldCheck className="text-emerald-400 w-6 h-6" />}
            {activeResource === 'results' && <Activity className="text-sky-400 w-6 h-6" />}
            <h2 className="text-xl font-bold text-white">
              {activeResource === 'prompts' && 'AI Scripts & Greetings'}
              {activeResource === 'knowledge' && 'Organization Knowledge Base'}
              {activeResource === 'service' && 'Voice Line & AI Service Status'}
              {activeResource === 'results' && 'Recent Call Results & Outcomes'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/50 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeResource === 'prompts' && (
            <div className="space-y-5">
              {!editingAgentId ? (
                <>
                  <div className="flex justify-between items-center">
                    <p className="text-sm text-white/60">
                      Configure what your AI voice assistant says on calls. Underlying voice engines are managed by your administrator.
                    </p>
                    <button
                      onClick={() => startEditAgent()}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2 shrink-0"
                    >
                      <Plus className="w-4 h-4" /> New Script
                    </button>
                  </div>

                  {agents.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white/5 border border-white/10 text-center text-white/60 text-sm">
                      No custom scripts created yet. Click &quot;New Script&quot; to customize your AI greeting.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {agents.map((agent) => (
                        <div
                          key={agent.id}
                          className="p-5 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors relative group"
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h4 className="font-bold text-white">{agent.name}</h4>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => startEditAgent(agent)}
                                className="p-1.5 bg-indigo-500/20 text-indigo-300 rounded-lg hover:bg-indigo-500/40"
                                title="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteAgent(agent.id)}
                                className="p-1.5 bg-rose-500/20 text-rose-300 rounded-lg hover:bg-rose-500/40"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-emerald-300/90 mb-1.5 line-clamp-2">
                            Greeting: {agent.greeting || 'Default organization greeting'}
                          </p>
                          <p className="text-xs text-white/50 line-clamp-2">
                            {agent.systemPrompt || 'Standard helpful assistant instructions'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-medium text-white">
                      {editingAgentId === 'new' ? 'Create Call Script' : 'Edit Call Script'}
                    </h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setEditingAgentId(null)}
                        className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-sm font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleAgentSubmit}
                        disabled={saving}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold flex items-center gap-2"
                      >
                        <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Script'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-white/60 mb-1">Script Name</label>
                      <input
                        type="text"
                        value={agentForm.name}
                        onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/60 mb-1">Language</label>
                      <select
                        value={agentForm.language}
                        onChange={(e) => setAgentForm({ ...agentForm, language: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none"
                      >
                        <option value="ne-NP">Nepali (नेपाली)</option>
                        <option value="en-US">English</option>
                        <option value="hi-IN">Hindi (हिन्दी)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Opening Greeting</label>
                    <textarea
                      value={agentForm.greeting}
                      onChange={(e) => setAgentForm({ ...agentForm, greeting: e.target.value })}
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-sm text-white outline-none focus:border-indigo-500 min-h-[80px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-white/60 mb-1">Behavior Instructions</label>
                    <textarea
                      value={agentForm.systemPrompt}
                      onChange={(e) => setAgentForm({ ...agentForm, systemPrompt: e.target.value })}
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-sm text-white outline-none focus:border-indigo-500 min-h-[120px]"
                      placeholder="Describe how the assistant should handle questions and transfers..."
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeResource === 'knowledge' && (
            <div className="space-y-6">
              <form onSubmit={handleKbSubmit} className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-white">Add Knowledge Entry</h3>
                <input
                  type="text"
                  value={kbName}
                  onChange={(e) => setKbName(e.target.value)}
                  placeholder="Title (e.g., Ward Services & Documents Required)"
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
                <textarea
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="Paste policies, contact details, fees, or FAQs..."
                  className="w-full bg-black/30 border border-white/10 rounded-xl p-3 text-sm text-white outline-none focus:border-orange-500 min-h-[100px]"
                />
                <button
                  type="submit"
                  disabled={saving || !kbName.trim() || !kbContent.trim()}
                  className="bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors"
                >
                  {saving ? 'Saving...' : 'Save Knowledge Entry'}
                </button>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white/70 uppercase tracking-wider">
                  Active Knowledge Base ({knowledgeBases.length})
                </h3>
                {knowledgeBases.length === 0 ? (
                  <p className="text-sm text-white/50">No knowledge base entries found yet.</p>
                ) : (
                  knowledgeBases.map((kb) => (
                    <div
                      key={kb.id}
                      className="p-4 bg-white/5 border border-white/10 rounded-2xl flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <h4 className="font-bold text-white text-sm">{kb.name}</h4>
                        <p className="text-xs text-white/60 mt-1 whitespace-pre-wrap line-clamp-3">
                          {kb.content}
                        </p>
                      </div>
                      <button
                        onClick={() => onDeleteKnowledge(kb.id)}
                        className="p-2 text-rose-400 hover:bg-rose-500/15 rounded-lg shrink-0"
                        title="Delete entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeResource === 'service' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-2">
                  <div className="text-xs uppercase font-bold text-white/50">Voice Line Status</div>
                  <div className="text-2xl font-black text-white">
                    {voiceService.isLineActive ? 'Online & Ready' : 'Awaiting Provisioning'}
                  </div>
                  <p className="text-xs text-white/55">
                    Concurrent capacity: {voiceService.channelCapacity} simultaneous channels
                  </p>
                </div>

                <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-2">
                  <div className="text-xs uppercase font-bold text-white/50">Managed AI Voice Engine</div>
                  <div className="text-2xl font-black text-emerald-400">
                    {voiceService.isAiReady ? 'Active' : 'Setup Pending'}
                  </div>
                  <p className="text-xs text-white/55">
                    Remaining balance: {results.remainingMinutes} voice minutes
                  </p>
                </div>
              </div>

              <div className="p-5 bg-white/5 border border-white/10 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Phone className="w-4 h-4 text-sky-400" /> Assigned Public Phone Numbers
                </div>
                {voiceService.assignedNumbers.length === 0 ? (
                  <p className="text-xs text-white/55">
                    No public DID numbers assigned yet. Contact your platform administrator to assign a number.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {voiceService.assignedNumbers.map((num) => (
                      <span
                        key={num}
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-white/10 font-mono text-sm text-white"
                      >
                        {num}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 leading-relaxed">
                Your platform administrator centrally manages speech recognition, language models, and carrier routing so your team only focuses on customer call flows and outcomes.
              </div>
            </div>
          )}

          {activeResource === 'results' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-xs text-white/50">Total Calls</div>
                  <div className="text-2xl font-black text-white">{results.totalCalls}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-xs text-white/50">Completed / Answered</div>
                  <div className="text-2xl font-black text-emerald-400">{results.completedCalls}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-xs text-white/50">Missed / Failed</div>
                  <div className="text-2xl font-black text-amber-400">{results.missedCalls}</div>
                </div>
              </div>

              {results.recentCalls.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white/5 border border-white/10 text-center text-sm text-white/50">
                  No call records yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {results.recentCalls.map((call) => (
                    <div
                      key={call.id}
                      className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-white/10 text-white">
                            {call.direction}
                          </span>
                          <span className="text-sm font-semibold text-white">
                            {call.direction === 'INBOUND'
                              ? call.fromNumber || 'Caller'
                              : call.toNumber || 'Recipient'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-white/50 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {call.durationSeconds}s
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              call.status === 'COMPLETED' || call.status === 'ANSWERED'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {call.status}
                          </span>
                        </div>
                      </div>
                      {call.summaryText && (
                        <p className="text-xs text-white/75">{call.summaryText}</p>
                      )}
                      {call.transcriptText && (
                        <pre className="text-[11px] text-white/55 bg-black/25 p-3 rounded-xl whitespace-pre-wrap font-sans max-h-32 overflow-y-auto">
                          {call.transcriptText}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

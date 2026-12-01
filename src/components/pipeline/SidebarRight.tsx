'use client';

import React, { useState } from 'react';
import {
  Settings,
  Phone,
  MessageCircle,
  Clock,
  Zap,
  Mail,
  Save,
  Bot,
  Activity,
  CheckCircle2,
  PhoneForwarded,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/Button';
import type { Node } from '@xyflow/react';

export interface KnowledgeItem {
  id: string;
  name: string;
  content: string;
  updatedAt?: string;
}

export interface VoiceServiceSummary {
  isLineActive: boolean;
  isAiReady: boolean;
  isPartiallyProvisioned: boolean;
  assignedNumbers: string[];
  channelCapacity: number;
}

export interface CallResultsSummary {
  remainingMinutes: number;
  totalCalls: number;
  completedCalls: number;
  missedCalls: number;
  recentCalls: Array<{
    id: string;
    direction: string;
    status: string;
    durationSeconds: number;
    fromNumber: string | null;
    toNumber: string | null;
    summaryText: string | null;
    transcriptText: string | null;
    createdAt: string;
  }>;
}

interface SidebarRightProps {
  selectedNode: Node | null;
  onUpdateNode: (nodeId: string, dataPatch: Record<string, unknown>) => void;
  onDeleteNode: (nodeId: string) => void;
  onCallClick: () => void;
  activeResource?: string | null;
  knowledgeBases: KnowledgeItem[];
  voiceService: VoiceServiceSummary;
  results: CallResultsSummary;
  onQuickSaveKnowledge: (name: string, content: string) => Promise<void>;
}

export function SidebarRight({
  selectedNode,
  onUpdateNode,
  onDeleteNode,
  onCallClick,
  activeResource,
  knowledgeBases,
  voiceService,
  results,
  onQuickSaveKnowledge,
}: SidebarRightProps) {
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeText, setKnowledgeText] = useState('');
  const [savingKb, setSavingKb] = useState(false);

  if (activeResource === 'knowledge') {
    const handleSaveKb = async () => {
      if (!knowledgeTitle.trim() || !knowledgeText.trim()) return;
      setSavingKb(true);
      try {
        await onQuickSaveKnowledge(knowledgeTitle.trim(), knowledgeText.trim());
        setKnowledgeTitle('');
        setKnowledgeText('');
      } finally {
        setSavingKb(false);
      }
    };

    return (
      <div className="w-80 bg-slate-900/60 backdrop-blur-xl border-l border-white/10 p-6 flex flex-col z-10 overflow-y-auto">
        <h2 className="text-lg font-bold text-white mb-1">Quick Knowledge Entry</h2>
        <p className="text-xs text-white/50 mb-4">
          Saved directly to your organization&apos;s call context.
        </p>

        <div className="flex-1 flex flex-col space-y-3">
          <input
            type="text"
            value={knowledgeTitle}
            onChange={(e) => setKnowledgeTitle(e.target.value)}
            placeholder="Topic (e.g., Office Hours & Services)"
            className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-orange-500/50"
          />

          <textarea
            value={knowledgeText}
            onChange={(e) => setKnowledgeText(e.target.value)}
            className="flex-1 w-full bg-slate-950/70 border border-white/10 rounded-2xl p-4 text-sm text-white placeholder-white/30 resize-none outline-none focus:border-orange-500/50 min-h-[220px]"
            placeholder="Type FAQs, policies, ward services, or instructions for the AI caller..."
          />

          <Button
            type="button"
            onClick={handleSaveKb}
            disabled={savingKb || !knowledgeTitle.trim() || !knowledgeText.trim()}
            className="w-full bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl py-2.5 flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            {savingKb ? 'Saving...' : 'Save to Knowledge Base'}
          </Button>
        </div>
      </div>
    );
  }

  if (!selectedNode) {
    return (
      <div className="w-80 bg-slate-900/60 backdrop-blur-xl border-l border-white/10 p-6 flex flex-col z-10 overflow-y-auto gap-5">
        <div>
          <h2 className="text-lg font-bold text-white">Call Results &amp; Status</h2>
          <p className="text-xs text-slate-400 mt-1">
            Select any block on the canvas to edit its behavior or view live outcomes below.
          </p>
        </div>

        {/* White-labeled Readiness Summary */}
        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Voice Line</span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                voiceService.isLineActive
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {voiceService.isLineActive ? 'Online' : 'Provisioning'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">AI Voice Service</span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                voiceService.isAiReady
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {voiceService.isAiReady ? 'Active' : 'Setup Pending'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Channel Capacity</span>
            <span className="text-xs font-bold text-white">{voiceService.channelCapacity} Channels</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Balance</span>
            <span className="text-xs font-bold text-indigo-300">{results.remainingMinutes} mins</span>
          </div>
          {voiceService.assignedNumbers.length > 0 && (
            <div className="pt-2 border-t border-white/10">
              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Public Number(s)</div>
              <div className="flex flex-wrap gap-1.5">
                {voiceService.assignedNumbers.map((num) => (
                  <span
                    key={num}
                    className="text-xs font-mono px-2 py-0.5 rounded bg-slate-950/70 text-white border border-white/10"
                  >
                    {num}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Outcome Counters */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[11px] text-slate-400">Completed Calls</div>
            <div className="text-2xl font-black text-emerald-400 mt-0.5">{results.completedCalls}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[11px] text-slate-400">Missed / Failed</div>
            <div className="text-2xl font-black text-amber-400 mt-0.5">{results.missedCalls}</div>
          </div>
        </div>

        {/* Recent Call Results */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Activity className="w-3.5 h-3.5 text-sky-400" />
            Recent Call Outcomes
          </div>
          {results.recentCalls.length === 0 ? (
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-400 text-center">
              No calls recorded yet. Use the Call Tester or receive a call on your assigned number.
            </div>
          ) : (
            <div className="space-y-2">
              {results.recentCalls.slice(0, 4).map((call) => (
                <div
                  key={call.id}
                  className="p-3 rounded-xl bg-slate-950/60 border border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      {call.direction === 'INBOUND' ? call.fromNumber || 'Caller' : call.toNumber || 'Outbound'}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        call.status === 'COMPLETED' || call.status === 'ANSWERED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {call.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">
                    {call.summaryText || `${call.direction} call • ${call.durationSeconds}s`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  interface NodeFormData {
    label?: string;
    sublabel?: string;
    type?: string;
    roleType?: string;
    greeting?: string;
    systemPrompt?: string;
    language?: string;
    knowledgeBaseId?: string;
    toggleEnabled?: boolean;
    script?: string;
    conditionRule?: string;
    targetExtension?: string;
    templateName?: string;
    duration?: number;
    unit?: string;
    outcomeTag?: string;
  }

  const data = (selectedNode.data || {}) as NodeFormData;
  const roleType = data.roleType || '';

  return (
    <div className="w-80 bg-slate-900/60 backdrop-blur-xl border-l border-white/10 p-6 flex flex-col z-10 overflow-y-auto">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-slate-800 rounded-lg text-slate-300 shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">{data.label || 'Call Step'}</h2>
            <p className="text-xs text-slate-400">Step Properties</p>
          </div>
        </div>
        {data.type !== 'trigger' && (
          <button
            type="button"
            onClick={() => onDeleteNode(selectedNode.id)}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="Remove step from flow"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Step Name</label>
          <input
            type="text"
            value={data.label || ''}
            onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
            className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Summary / Label</label>
          <textarea
            value={data.sublabel || ''}
            onChange={(e) => onUpdateNode(selectedNode.id, { sublabel: e.target.value })}
            className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none min-h-[68px]"
          />
        </div>

        {/* Inbound / Outbound Trigger Info (Strictly White-Labeled) */}
        {roleType === 'inbound_trigger' && (
          <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-blue-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Managed Voice Line
            </h3>
            <div className="text-xs text-slate-300 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Line Status:</span>
                <span className="font-semibold text-emerald-300">
                  {voiceService.isLineActive ? 'Online & Answering' : 'Awaiting Line Setup'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Capacity:</span>
                <span className="font-semibold text-white">{voiceService.channelCapacity} Concurrent</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Assigned Public Numbers</div>
              {voiceService.assignedNumbers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {voiceService.assignedNumbers.map((did) => (
                    <span key={did} className="text-xs font-mono px-2 py-0.5 rounded bg-slate-900 text-white">
                      {did}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No public number assigned yet.</p>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Voice routing and underlying infrastructure are managed centrally by your platform provider.
            </p>
          </div>
        )}

        {/* AI Voice Agent Config (No internal LLM/STT/TTS model names shown!) */}
        {roleType === 'ai_agent' && (
          <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
                <Bot className="w-4 h-4" /> AI Assistant Script
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                {voiceService.isAiReady ? 'Engine Active' : 'Managed'}
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Primary Language</label>
              <select
                value={data.language || 'ne-NP'}
                onChange={(e) => onUpdateNode(selectedNode.id, { language: e.target.value })}
                className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
              >
                <option value="ne-NP">Nepali (नेपाली)</option>
                <option value="en-US">English</option>
                <option value="hi-IN">Hindi (हिन्दी)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Welcome Greeting</label>
              <textarea
                value={data.greeting || ''}
                onChange={(e) => onUpdateNode(selectedNode.id, { greeting: e.target.value })}
                placeholder="नमस्ते, म तपाईंलाई कसरी सहयोग गर्न सक्छु?"
                className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none min-h-[68px]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Conversation Behavior / Rules</label>
              <textarea
                value={data.systemPrompt || ''}
                onChange={(e) => onUpdateNode(selectedNode.id, { systemPrompt: e.target.value })}
                placeholder="Explain how the AI should greet callers, answer FAQs, and when to transfer..."
                className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none min-h-[82px]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400">Reference Knowledge Base</label>
              <select
                value={data.knowledgeBaseId || ''}
                onChange={(e) => onUpdateNode(selectedNode.id, { knowledgeBaseId: e.target.value })}
                className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
              >
                <option value="">Use All Organization Knowledge ({knowledgeBases.length})</option>
                {knowledgeBases.map((kb) => (
                  <option key={kb.id} value={kb.id}>
                    {kb.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between text-xs text-slate-300 pt-1 cursor-pointer">
              <span>Use Knowledge Base on calls</span>
              <input
                type="checkbox"
                checked={data.toggleEnabled !== false}
                onChange={(e) => onUpdateNode(selectedNode.id, { toggleEnabled: e.target.checked })}
                className="rounded border-white/20 bg-slate-900 text-indigo-500"
              />
            </label>

            <Button
              type="button"
              onClick={onCallClick}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center justify-center gap-2 py-2 text-xs font-bold"
            >
              <Phone className="w-4 h-4" /> Test Call with Script
            </Button>
          </div>
        )}

        {(roleType === 'outbound_call' || roleType === 'outbound_trigger') && (
          <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-blue-300 flex items-center gap-2">
              <Phone className="w-4 h-4" /> Outbound Call Script
            </h3>
            <p className="text-xs text-slate-300">
              Places automated voice calls using your organization&apos;s provisioned voice service.
            </p>
            <textarea
              value={data.script || ''}
              onChange={(e) => onUpdateNode(selectedNode.id, { script: e.target.value })}
              placeholder="नमस्ते, म तपाईंलाई महत्वपूर्ण जानकारी दिन फोन गरेको हुँ..."
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none min-h-[82px]"
            />
            <Button
              type="button"
              onClick={onCallClick}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center justify-center gap-2 py-2 text-xs font-bold"
            >
              <Phone className="w-4 h-4" /> Open Voice Call Tester
            </Button>
          </div>
        )}

        {roleType === 'condition' && (
          <div className="p-4 bg-white/5 border border-white/10 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-indigo-400" /> Branching Rule
            </h3>
            <input
              type="text"
              value={data.conditionRule || ''}
              onChange={(e) => onUpdateNode(selectedNode.id, { conditionRule: e.target.value })}
              placeholder="e.g., Caller requests human agent"
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none"
            />
            <p className="text-[11px] text-slate-400">
              <span className="text-emerald-400 font-semibold">Yes</span> follows the left connector;{' '}
              <span className="text-amber-400 font-semibold">No</span> follows the right connector.
            </p>
          </div>
        )}

        {roleType === 'transfer' && (
          <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
              <PhoneForwarded className="w-4 h-4" /> Staff Handoff Extension
            </h3>
            <input
              type="text"
              value={data.targetExtension || '100'}
              onChange={(e) => onUpdateNode(selectedNode.id, { targetExtension: e.target.value })}
              placeholder="Extension number (e.g., 100)"
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
            />
          </div>
        )}

        {roleType === 'whatsapp' && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
              <MessageCircle className="w-4 h-4" /> WhatsApp Summary
            </h3>
            <select
              value={data.templateName || 'Call Summary Follow-up'}
              onChange={(e) => onUpdateNode(selectedNode.id, { templateName: e.target.value })}
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
            >
              <option>Call Summary Follow-up</option>
              <option>Appointment Confirmation</option>
              <option>Callback Scheduled</option>
            </select>
          </div>
        )}

        {roleType === 'delay' && (
          <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-orange-300 flex items-center gap-2">
              <Clock className="w-4 h-4" /> Hold / Delay
            </h3>
            <div className="flex gap-2">
              <input
                type="number"
                value={data.duration ?? 3}
                onChange={(e) => onUpdateNode(selectedNode.id, { duration: Number(e.target.value) })}
                className="w-1/2 bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
              />
              <select
                value={data.unit || 'Seconds'}
                onChange={(e) => onUpdateNode(selectedNode.id, { unit: e.target.value })}
                className="w-1/2 bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none"
              >
                <option>Seconds</option>
                <option>Minutes</option>
              </select>
            </div>
          </div>
        )}

        {(roleType === 'email' || roleType === 'crm_log') && (
          <div className="p-4 bg-white/5 border border-white/10 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              {roleType === 'email' ? (
                <Mail className="w-4 h-4 text-sky-400" />
              ) : (
                <Zap className="w-4 h-4 text-indigo-400" />
              )}
              Result Logging
            </h3>
            <input
              type="text"
              value={data.outcomeTag || 'Resolved by AI'}
              onChange={(e) => onUpdateNode(selectedNode.id, { outcomeTag: e.target.value })}
              placeholder="Outcome label (e.g., Resolved by AI)"
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}

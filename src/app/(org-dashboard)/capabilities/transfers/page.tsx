'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Network,
  Pencil,
  PhoneForwarded,
  PhoneIncoming,
  Plus,
  Save,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';

export default function CallRoutingPage() {
  const [nodes, setNodes] = useState<string[]>(['trigger', 'business_hours', 'ai', 'transfer']);
  const [isEditingPipeline, setIsEditingPipeline] = useState(false);
  const [editingNode, setEditingNode] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // State synced with PostgreSQL
  const [hasActiveTrunk, setHasActiveTrunk] = useState(false);
  const [extensions, setExtensions] = useState<
    Array<{ id: string; extensionNumber: string; label: string; assignedName?: string | null }>
  >([]);
  const [businessHours, setBusinessHours] = useState({ start: '09:00', end: '17:00' });
  const [afterHoursTarget, setAfterHoursTarget] = useState('Voicemail');
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.8);
  const [fallbackTarget, setFallbackTarget] = useState('Voicemail');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/org/routing/get', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          org?: {
            id?: string;
            businessHours?: { start?: string; end?: string } | null;
            afterHoursTarget?: string | null;
          } | null;
          agents?: Array<{
            confidenceThreshold?: number | null;
            fallbackTarget?: string | null;
          }>;
          extensions?: Array<{
            id: string;
            extensionNumber: string;
            label: string;
            assignedName?: string | null;
          }>;
          hasActiveTrunk?: boolean;
        };

        setHasActiveTrunk(Boolean(data.hasActiveTrunk));
        if (Array.isArray(data.extensions)) {
          setExtensions(data.extensions);
        }

        if (data.org) {
          if (data.org.businessHours && data.org.businessHours.start && data.org.businessHours.end) {
            setBusinessHours({
              start: data.org.businessHours.start,
              end: data.org.businessHours.end,
            });
            setNodes(['trigger', 'business_hours', 'ai', 'transfer']);
          } else {
            setNodes(['trigger', 'ai', 'transfer']);
          }
          if (data.org.afterHoursTarget) {
            setAfterHoursTarget(data.org.afterHoursTarget);
          }
        }
        if (data.agents && data.agents.length > 0) {
          setConfidenceThreshold(data.agents[0].confidenceThreshold ?? 0.8);
          setFallbackTarget(data.agents[0].fallbackTarget ?? 'Voicemail');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editingNode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingNode(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingNode]);

  const handleAddNode = () => {
    if (!nodes.includes('business_hours')) {
      setNodes(['trigger', 'business_hours', 'ai', 'transfer']);
      setIsEditingPipeline(true);
    }
  };

  const handleRemoveBusinessHours = () => {
    setNodes((prev) => prev.filter((n) => n !== 'business_hours'));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch('/api/org/routing/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessHours: nodes.includes('business_hours') ? businessHours : null,
          afterHoursTarget,
          fallbackTarget,
          confidenceThreshold,
        }),
      });
      const out = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !out.success) {
        setSaveFeedback(out.error || 'Failed to save routing pipeline.');
        return;
      }

      // Exit edit mode cleanly so red remove controls disappear and saved badge shows
      setIsEditingPipeline(false);
      setEditingNode(null);
      setSaveFeedback('Pipeline saved & activated successfully!');
    } catch {
      setSaveFeedback('Network error while saving pipeline.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-bold text-purple-900">
        Loading Routing Pipeline...
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 h-full overflow-y-auto w-full relative space-y-6 text-[#1e1b4b]">
      {/* Header Bar */}
      <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
            Call Routing &amp; Transfers
          </h1>
          <p className="text-purple-950/75 font-medium text-xs sm:text-sm mt-1">
            Configure step-by-step call arrival, Business Hours rules, AI Receptionist confidence threshold, and human fallback routing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="px-3.5 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showGuide ? 'Hide User Manual' : 'User Manual'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEditingPipeline((v) => !v)}
            className={`px-3.5 py-2.5 rounded-2xl border text-xs font-black inline-flex items-center gap-1.5 transition-all ${
              isEditingPipeline
                ? 'bg-amber-100 border-amber-300 text-amber-900'
                : 'bg-white/85 border-purple-200 text-purple-900 hover:bg-purple-50'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isEditingPipeline ? 'Editing Mode' : 'Edit Flow'}</span>
          </button>

          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black rounded-2xl px-5 py-2.5 shadow-lg inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Pipeline'}</span>
          </Button>
        </div>
      </div>

      {/* Save Status Toast */}
      {saveFeedback && (
        <div className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold text-emerald-800 bg-emerald-50/90 border border-emerald-300 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {saveFeedback}
          </span>
          <button type="button" onClick={() => setSaveFeedback(null)}>
            <X className="w-4 h-4 text-emerald-700" />
          </button>
        </div>
      )}

      {/* Optional User Manual Card */}
      {showGuide && (
        <div className="crystal-glass-box rounded-3xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs border border-purple-300">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Incoming Call Trigger</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Every inbound call arriving on your organization&apos;s main SIP Trunk or DID number enters the routing pipeline here first.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Business Hours Check</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Evaluates live office hours (e.g. 09:00–17:00). Calls arriving outside working hours are automatically routed to Voicemail or your After-Hours Desk.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. AI Receptionist &amp; Intent</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              During office hours, the AI greets callers and answers from your Knowledge Base &amp; Urgent Notice Board. If AI confidence falls below the threshold, it hands off to staff.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Fallback Transfer Rules</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Automatically dispatches a SIP REFER transfer to your chosen Office Extension (e.g. Ext 101/102) or captures a Voicemail when human assistance is required.
            </p>
          </div>
        </div>
      )}

      {/* Pipeline Canvas with Left "+" Action Rail Always Visible */}
      <div className="max-w-3xl">
        <div className="flex items-start gap-4">
          {/* Left Sticky "+" Rail */}
          <div className="flex flex-col items-center pt-16 gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddNode}
              disabled={nodes.includes('business_hours')}
              title={
                nodes.includes('business_hours')
                  ? 'Business Hours Check is already active in flow'
                  : 'Add Business Hours Check node'
              }
              className={`w-10 h-10 rounded-full flex items-center justify-center border shadow-sm transition-all ${
                nodes.includes('business_hours')
                  ? 'bg-white/60 border-purple-200 text-purple-400 cursor-default'
                  : 'bg-white border-purple-400 text-purple-700 hover:bg-purple-700 hover:text-white cursor-pointer hover:scale-105'
              }`}
            >
              <Plus className="w-5 h-5" />
            </button>
            <span className="text-[10px] font-black text-purple-900/65 text-center leading-tight max-w-[60px]">
              {nodes.includes('business_hours') ? 'Rule Active' : 'Add Rule'}
            </span>
          </div>

          {/* Pipeline Nodes Stack */}
          <div className="flex-1 space-y-6 pb-20">
            {nodes.map((node, index) => (
              <React.Fragment key={node}>
                {node === 'trigger' && (
                  <div className="w-full crystal-glass-box rounded-2xl p-4 sm:p-5 flex items-center justify-between border border-emerald-300/70">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center shrink-0">
                        <PhoneIncoming className="w-5 h-5 text-emerald-700" />
                      </div>
                      <div>
                        <div className="text-[11px] font-black text-emerald-800 uppercase">
                          Incoming Call
                        </div>
                        <div className="font-black text-[#1e1b4b]">Main Company Number</div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      Entry Point
                    </span>
                  </div>
                )}

                {node === 'business_hours' && (
                  <div className="w-full crystal-glass-box border-2 border-amber-300 rounded-2xl p-4 sm:p-5 flex items-center justify-between relative">
                    {isEditingPipeline && (
                      <button
                        type="button"
                        onClick={handleRemoveBusinessHours}
                        title="Remove Business Hours Check"
                        className="absolute -top-3 -right-3 w-6 h-6 bg-rose-500 text-white rounded-full flex items-center justify-center hover:scale-110 transition-transform shadow-md"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5 text-amber-700" />
                      </div>
                      <div>
                        <div className="text-[11px] font-black text-amber-700 uppercase">
                          Condition Node
                        </div>
                        <div className="font-black text-[#1e1b4b]">Business Hours Check</div>
                        <div className="text-xs font-semibold text-purple-950/70">
                          Open {businessHours.start} - {businessHours.end} • Off-hours:{' '}
                          {afterHoursTarget}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPipeline(true);
                        setEditingNode('business_hours');
                      }}
                      className="text-xs bg-white hover:bg-purple-50 border border-purple-200 px-3.5 py-1.5 rounded-xl font-black text-purple-900 transition-colors shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                )}

                {node === 'ai' && (
                  <div className="w-full crystal-glass-box border-2 border-purple-400/60 rounded-2xl p-4 sm:p-5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center shrink-0">
                        <Network className="w-5 h-5 text-purple-700" />
                      </div>
                      <div>
                        <div className="text-[11px] font-black text-purple-800 uppercase">
                          AI Receptionist
                        </div>
                        <div className="font-black text-[#1e1b4b]">
                          Greeting &amp; Intent Recognition
                        </div>
                        <div className="text-xs font-semibold text-purple-950/70">
                          Handoff below {Math.round(confidenceThreshold * 100)}% confidence
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPipeline(true);
                        setEditingNode('ai');
                      }}
                      className="text-xs bg-white hover:bg-purple-50 border border-purple-200 px-3.5 py-1.5 rounded-xl font-black text-purple-900 transition-colors shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                )}

                {node === 'transfer' && (
                  <div className="w-full crystal-glass-box border border-purple-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center shrink-0">
                        <PhoneForwarded className="w-5 h-5 text-indigo-700" />
                      </div>
                      <div>
                        <div className="text-[11px] font-black text-indigo-800 uppercase">
                          Fallback Transfer Rules
                        </div>
                        <div className="font-black text-[#1e1b4b]">
                          Destination: {fallbackTarget}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPipeline(true);
                        setEditingNode('transfer');
                      }}
                      className="text-xs bg-white hover:bg-purple-50 border border-purple-200 px-3.5 py-1.5 rounded-xl font-black text-purple-900 transition-colors shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                )}

                {index < nodes.length - 1 && (
                  <div className="flex items-center gap-2 pl-5">
                    <div className="w-0.5 h-6 bg-purple-300" />
                    <span className="text-[10px] bg-white border border-purple-200 px-2.5 py-0.5 rounded-full text-purple-800 font-black uppercase">
                      Then
                    </span>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Node Editor Modal */}
      {editingNode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#140e36]/55 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingNode(null);
          }}
        >
          <div className="crystal-glass-box bg-white border border-purple-200 rounded-3xl w-full max-w-md shadow-2xl p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-purple-900/10 pb-3">
              <h2 className="text-lg font-black text-[#1e1b4b] capitalize">
                Edit {editingNode.replace('_', ' ')}
              </h2>
              <button
                type="button"
                aria-label="Close node editor"
                onClick={() => setEditingNode(null)}
                className="p-2 hover:bg-purple-100 rounded-full transition-colors text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingNode === 'business_hours' && (
              <div className="space-y-4 text-sm">
                <p className="text-xs font-medium text-purple-950/75">
                  Configure open office hours. Outside these hours, calls automatically route to your off-hours action.
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-[#1e1b4b] uppercase font-black mb-1.5 block">
                      Open Time
                    </label>
                    <input
                      type="time"
                      value={businessHours.start}
                      onChange={(e) =>
                        setBusinessHours({ ...businessHours, start: e.target.value })
                      }
                      className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-[#1e1b4b] font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#1e1b4b] uppercase font-black mb-1.5 block">
                      Close Time
                    </label>
                    <input
                      type="time"
                      value={businessHours.end}
                      onChange={(e) =>
                        setBusinessHours({ ...businessHours, end: e.target.value })
                      }
                      className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-[#1e1b4b] font-bold outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-[#1e1b4b] uppercase font-black mb-1.5 block">
                    After Hours Action
                  </label>
                  <select
                    value={afterHoursTarget}
                    onChange={(e) => setAfterHoursTarget(e.target.value)}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-[#1e1b4b] font-bold outline-none"
                  >
                    <option value="Voicemail">Voicemail (Record &amp; Log CRM Ticket)</option>
                    {extensions.map((ext) => (
                      <option
                        key={ext.id}
                        value={`Ext ${ext.extensionNumber} (${ext.label})`}
                      >
                        Ext {ext.extensionNumber} ({ext.label})
                        {ext.assignedName ? ` — ${ext.assignedName}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2.5 pt-2">
                  <Button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="flex-1 bg-white border border-purple-200 text-purple-900 font-black rounded-xl"
                  >
                    Apply
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleSave()}
                    className="flex-1 bg-gradient-to-r from-purple-700 to-violet-700 text-white font-black rounded-xl"
                  >
                    Save Now
                  </Button>
                </div>
              </div>
            )}

            {editingNode === 'ai' && (
              <div className="space-y-4 text-sm">
                <div>
                  <label className="text-xs text-[#1e1b4b] uppercase font-black mb-1.5 block">
                    AI Confidence Threshold ({Math.round(confidenceThreshold * 100)}%)
                  </label>
                  <p className="mb-3 text-xs font-medium text-purple-950/75">
                    If the AI confidence drops below this threshold, the caller is immediately handed off to a human agent.
                  </p>
                  <input
                    type="range"
                    min="0.5"
                    max="1.0"
                    step="0.05"
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                    className="w-full accent-purple-700"
                  />
                </div>
                <div className="flex gap-2.5 pt-2">
                  <Button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="flex-1 bg-white border border-purple-200 text-purple-900 font-black rounded-xl"
                  >
                    Apply
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleSave()}
                    className="flex-1 bg-gradient-to-r from-purple-700 to-violet-700 text-white font-black rounded-xl"
                  >
                    Save Now
                  </Button>
                </div>
              </div>
            )}

            {editingNode === 'transfer' && (
              <div className="space-y-4 text-sm">
                <div>
                  <label className="text-xs text-[#1e1b4b] uppercase font-black mb-1.5 block">
                    Human Fallback Target
                  </label>
                  <select
                    value={fallbackTarget}
                    onChange={(e) => setFallbackTarget(e.target.value)}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-[#1e1b4b] font-bold outline-none"
                  >
                    <option value="Voicemail">Voicemail</option>
                    {extensions.map((ext) => (
                      <option
                        key={ext.id}
                        value={`Ext ${ext.extensionNumber} (${ext.label})`}
                      >
                        Ext {ext.extensionNumber} ({ext.label})
                        {ext.assignedName ? ` — ${ext.assignedName}` : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] font-semibold text-purple-950/65 mt-1.5">
                    {hasActiveTrunk
                      ? `SIP Trunk Connected • ${extensions.length} Office Extension(s) synced for live SIP REFER transfer.`
                      : 'Configure your SIP Trunk & Office Extensions for live PABX call transfers.'}
                  </p>
                </div>
                <div className="flex gap-2.5 pt-2">
                  <Button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="flex-1 bg-white border border-purple-200 text-purple-900 font-black rounded-xl"
                  >
                    Apply
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleSave()}
                    className="flex-1 bg-gradient-to-r from-purple-700 to-violet-700 text-white font-black rounded-xl"
                  >
                    Save Now
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

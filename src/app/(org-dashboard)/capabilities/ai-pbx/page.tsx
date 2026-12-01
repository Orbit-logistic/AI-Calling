'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Headphones,
  MessageSquare,
  Mic,
  PhoneCall,
  PhoneForwarded,
  PhoneOutgoing,
  Plus,
  Radio,
  Save,
  Sparkles,
  Trash2,
  Users,
  Workflow,
  XCircle,
} from 'lucide-react';

interface IntentRule {
  id: string;
  intent: string;
  extensionNumber: string;
  department: string;
}

interface ExtensionSummary {
  id: string;
  extensionNumber: string;
  name: string;
  department: string | null;
  isOnline: boolean;
  forwardToPhone: string | null;
}

interface AiPbxPayload {
  org?: { name: string; isActive: boolean };
  readiness?: {
    hasActiveLine: boolean;
    activeLinesCount: number;
    publicNumbers: string[];
    totalChannelCapacity: number;
    isVoiceAiReady: boolean;
    hasSavedFlow: boolean;
    activeFlowName: string | null;
  };
  connectedEcosystem?: {
    extensionsCount: number;
    onlineExtensionsCount: number;
    crmContactsCount: number;
    campaignsCount: number;
  };
  extensions?: ExtensionSummary[];
  config?: {
    conversationalRoutingEnabled: boolean;
    afterHoursToReceptionist: boolean;
    recordCallsToCrm: boolean;
    intentRules: IntentRule[];
  };
  error?: string;
}

export default function AiPbxCommandCenterPage() {
  const [data, setData] = useState<AiPbxPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);

  const [conversationalRoutingEnabled, setConversationalRoutingEnabled] = useState(true);
  const [afterHoursToReceptionist, setAfterHoursToReceptionist] = useState(true);
  const [recordCallsToCrm, setRecordCallsToCrm] = useState(true);
  const [intentRules, setIntentRules] = useState<IntentRule[]>([]);

  const [newIntent, setNewIntent] = useState('');
  const [newExt, setNewExt] = useState('');
  const [newDept, setNewDept] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/org/ai-pbx')
      .then((res) => res.json())
      .then((payload: AiPbxPayload) => {
        if (!active) return;
        setData(payload);
        if (payload.config) {
          setConversationalRoutingEnabled(payload.config.conversationalRoutingEnabled);
          setAfterHoursToReceptionist(payload.config.afterHoursToReceptionist);
          setRecordCallsToCrm(payload.config.recordCallsToCrm);
          setIntentRules(payload.config.intentRules || []);
        }
        if (payload.extensions && payload.extensions.length > 0) {
          const firstExt = payload.extensions[0].extensionNumber;
          setNewExt((prev) => prev || firstExt);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (
    nextRules = intentRules,
    nextRouting = conversationalRoutingEnabled,
    nextAfterHours = afterHoursToReceptionist,
    nextRecordCrm = recordCallsToCrm
  ) => {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/ai-pbx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationalRoutingEnabled: nextRouting,
          afterHoursToReceptionist: nextAfterHours,
          recordCallsToCrm: nextRecordCrm,
          intentRules: nextRules,
        }),
      });
      const out = await res.json();
      if (out.success) {
        setToast('AI PBX conversational routing saved.');
      } else {
        setToast(out.error || 'Could not save configuration.');
      }
    } catch {
      setToast('Network error saving configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIntent.trim() || !newExt.trim()) return;
    const rule: IntentRule = {
      id: `rule-${intentRules.length + 1}-${newExt.trim()}`,
      intent: newIntent.trim(),
      extensionNumber: newExt.trim(),
      department: newDept.trim() || 'Desk Team',
    };
    const nextRules = [...intentRules, rule];
    setIntentRules(nextRules);
    setNewIntent('');
    setNewDept('');
    await handleSave(nextRules);
  };

  const handleDeleteRule = async (id: string) => {
    const nextRules = intentRules.filter((r) => r.id !== id);
    setIntentRules(nextRules);
    await handleSave(nextRules);
  };

  if (loading) {
    return (
      <div className="p-6 lg:p-10 space-y-6 animate-pulse">
        <div className="h-12 w-72 rounded-2xl bg-white/50" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-40 rounded-3xl bg-white/45" />
          ))}
        </div>
        <div className="h-72 rounded-3xl bg-white/45" />
      </div>
    );
  }

  const orgName = data?.org?.name || 'Your Organization';
  const readiness = data?.readiness;
  const ecosystem = data?.connectedEcosystem;
  const extensions = data?.extensions || [];

  return (
    <ClientModuleGate moduleSlug="ai_pbx" moduleTitle="Nexus AI PBX System">
    <div className="p-4 sm:p-6 lg:p-10 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-purple-700/12 border border-purple-700/20 text-purple-900 dark:text-purple-200 mb-2">
            <Bot className="w-3.5 h-3.5" />
            Intelligent Voice Switching
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] dark:text-white tracking-tight">
            Nexus AI PBX Command Center
          </h1>
          <p className="text-sm font-medium text-purple-950/70 dark:text-purple-200/75 mt-1">
            Replace rigid &ldquo;Press 1, Press 2&rdquo; keypad trees for {orgName} with instant natural-language routing across office extensions, AI Receptionist, and CRM 360°.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl crystal-glass-box text-sm font-bold text-purple-900 dark:text-white hover:bg-white/90 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-purple-700 dark:text-purple-300" />
            {showManual ? 'Hide User Manual' : 'User Manual'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white text-sm font-black shadow-[0_10px_24px_-6px_rgba(109,40,217,0.5)] transition-transform hover:scale-[1.02] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save PBX Routing'}
          </button>

          <Link
            href="/capabilities/extensions"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl crystal-glass-box text-sm font-bold text-purple-900 dark:text-white"
          >
            <Headphones className="w-4 h-4 text-purple-700 dark:text-purple-300" />
            Manage Extensions
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {showManual && (
        <div className="crystal-glass-box rounded-3xl p-5 sm:p-6 border border-purple-300 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-[#1e1b4b] dark:text-slate-200">
          <div className="space-y-1">
            <div className="font-black">1. Connect SIP Trunk &amp; Extensions</div>
            <p className="text-purple-950/75 dark:text-slate-300 font-medium leading-relaxed">
              Ensure your company SIP Trunk is connected to UDP 5060 and create department extensions (e.g., Ext 101 Sales, Ext 102 Support) in Manage Extensions.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">2. Define Spoken Intent Rules</div>
            <p className="text-purple-950/75 dark:text-slate-300 font-medium leading-relaxed">
              Add natural-language intent keywords (like &ldquo;Billing&rdquo; or &ldquo;License renewal&rdquo;) mapped to each department extension and click Save PBX Routing.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">3. Link AI Receptionist &amp; Routing</div>
            <p className="text-purple-950/75 dark:text-slate-300 font-medium leading-relaxed">
              When callers speak instead of pressing keypad numbers, AI PBX transfers via SIP REFER during office hours or hands off to AI Receptionist / Voicemail after hours.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black">4. Live Supervision &amp; CRM Sync</div>
            <p className="text-purple-950/75 dark:text-slate-300 font-medium leading-relaxed">
              Monitor live PBX calls in 3-Way Calling (Listen/Whisper/Barge/Drop) while call transcripts, summaries, and urgent tickets automatically sync into Customer 360° CRM.
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold text-purple-900 dark:text-purple-100 flex items-center gap-2 border border-purple-500/30">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 3 Glossy Crystal Readiness Cards (White-Labeled) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="crystal-glass-box rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Voice Lines &amp; Channels
            </span>
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <Radio className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-[#1e1b4b] dark:text-white">
              {readiness?.hasActiveLine ? 'Online' : 'Standby'}
            </span>
            <span className="text-xs font-extrabold text-purple-700 dark:text-purple-300">
              {readiness?.activeLinesCount || 0} Line(s)
            </span>
          </div>
          <p className="text-xs font-semibold text-purple-950/65 dark:text-purple-200/75">
            {readiness?.totalChannelCapacity || 0} concurrent PBX voice channels provisioned
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(readiness?.publicNumbers || []).length > 0 ? (
              readiness!.publicNumbers.map((num) => (
                <span
                  key={num}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/75 border border-purple-300/60 text-purple-900"
                >
                  {num}
                </span>
              ))
            ) : (
              <span className="text-[11px] font-semibold text-purple-950/60">
                Assign public DID via Platform Super Admin
              </span>
            )}
          </div>
        </div>

        <div className="crystal-glass-box rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Conversational Voice AI
            </span>
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <Mic className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-[#1e1b4b] dark:text-white">
              {readiness?.isVoiceAiReady ? 'Ready' : 'Pending'}
            </span>
            <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              {readiness?.hasSavedFlow ? 'Flow Active' : 'Default AI Routing'}
            </span>
          </div>
          <p className="text-xs font-semibold text-purple-950/65 dark:text-purple-200/75">
            Understands Nepali &amp; English voice intent cleanly without numeric IVR menus.
          </p>
          <Link
            href="/capabilities/pipeline"
            className="inline-flex items-center gap-1 text-xs font-black text-purple-800 hover:underline pt-1"
          >
            Edit Visual Call Flow Studio <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="crystal-glass-box rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-purple-950/65 dark:text-purple-200/75">
              Connected Office Desks
            </span>
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-700/20 flex items-center justify-center text-purple-800 dark:text-purple-200">
              <PhoneForwarded className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-[#1e1b4b] dark:text-white">
              {ecosystem?.extensionsCount || 0}
            </span>
            <span className="text-xs font-extrabold text-purple-700 dark:text-purple-300">
              {ecosystem?.onlineExtensionsCount || 0} Online Now
            </span>
          </div>
          <p className="text-xs font-semibold text-purple-950/65 dark:text-purple-200/75">
            Synced with {ecosystem?.crmContactsCount || 0} CRM contacts &amp;{' '}
            {ecosystem?.campaignsCount || 0} outbound campaigns
          </p>
          <Link
            href="/capabilities/customer-crm"
            className="inline-flex items-center gap-1 text-xs font-black text-purple-800 hover:underline pt-1"
          >
            Open Customer 360° CRM <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* The Old Keypad vs Smart Voice Way Comparison Strip */}
      <div className="crystal-glass-box rounded-3xl p-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-rose-500/8 border border-rose-300/45 p-5 space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
            <XCircle className="w-3 h-3" /> Traditional Keypad IVR
          </span>
          <h3 className="text-base font-black text-[#1e1b4b] dark:text-white">
            &ldquo;Press 1 for Sales, Press 2 for Support...&rdquo;
          </h3>
          <p className="text-xs font-medium text-purple-950/75 dark:text-purple-200/75">
            Long hold queues, rigid dial trees, siloed desk phones, and lost caller context.
          </p>
        </div>

        <div className="rounded-2xl bg-purple-700/10 border border-purple-500/35 p-5 space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-[10px] font-black uppercase tracking-wider">
            <Sparkles className="w-3 h-3" /> Nexus AI PBX Smart Routing
          </span>
          <h3 className="text-base font-black text-[#1e1b4b] dark:text-white">
            &ldquo;I need to speak with the billing desk or confirm my booking.&rdquo;
          </h3>
          <p className="text-xs font-medium text-purple-950/75 dark:text-purple-200/75">
            Instant spoken understanding transfers straight to online extensions or falls back to AI Receptionist + CRM tickets.
          </p>
        </div>
      </div>

      {/* Main Split: Intent Routing Rules & Live Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 crystal-glass-box rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-700" />
              Spoken Intent → Office Extension Rules
            </h2>
            <p className="text-xs font-medium text-purple-950/70 dark:text-purple-200/75 mt-1">
              When callers state what they need in Nepali or English, Nexus AI PBX transfers directly to these desks.
            </p>
          </div>

          <div className="space-y-3">
            {intentRules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-2xl bg-white/75 dark:bg-white/10 border border-white/90 dark:border-white/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-black text-[#1e1b4b] dark:text-white">
                    &ldquo;{rule.intent}&rdquo;
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-purple-800 dark:text-purple-200">
                    <span className="px-2 py-0.5 rounded-full bg-purple-700/12 border border-purple-700/20">
                      Ext {rule.extensionNumber}
                    </span>
                    <span>{rule.department}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(rule.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 text-xs font-extrabold self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddRule}
            className="rounded-2xl bg-purple-700/8 border border-purple-500/20 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <input
              type="text"
              value={newIntent}
              onChange={(e) => setNewIntent(e.target.value)}
              placeholder='Caller says e.g. "License renewal help"'
              className="sm:col-span-5 px-3.5 py-2.5 rounded-xl bg-white/85 border border-purple-300/60 text-xs font-semibold text-[#1e1b4b] outline-none focus:border-purple-600"
            />
            <input
              type="text"
              value={newExt}
              onChange={(e) => setNewExt(e.target.value)}
              placeholder="Ext e.g. 101"
              className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-white/85 border border-purple-300/60 text-xs font-semibold text-[#1e1b4b] outline-none focus:border-purple-600"
            />
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder="Department name"
              className="sm:col-span-3 px-3 py-2.5 rounded-xl bg-white/85 border border-purple-300/60 text-xs font-semibold text-[#1e1b4b] outline-none focus:border-purple-600"
            />
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-black"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        </div>

        {/* Right Column: PBX Toggles + Connected Desk Extensions + Module Mesh */}
        <div className="lg:col-span-5 space-y-6">
          <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-black text-[#1e1b4b] dark:text-white">
              Automation &amp; Cross-Feature Sync
            </h2>

            {[
              {
                label: 'Conversational Voice Routing',
                desc: 'Answer callers with AI intent detection instead of numeric menus.',
                value: conversationalRoutingEnabled,
                onChange: (val: boolean) => setConversationalRoutingEnabled(val),
              },
              {
                label: 'After-Hours → AI Business Receptionist',
                desc: 'Automatically answer 24/7 and book callbacks when staff extensions are offline.',
                value: afterHoursToReceptionist,
                onChange: (val: boolean) => setAfterHoursToReceptionist(val),
              },
              {
                label: 'Sync PBX Transfers & Transcripts to CRM 360°',
                desc: 'Log every transferred call and customer outcome directly into Activity Timeline.',
                value: recordCallsToCrm,
                onChange: (val: boolean) => setRecordCallsToCrm(val),
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-start justify-between gap-3 rounded-2xl bg-white/70 dark:bg-white/10 border border-white/85 p-3.5 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black text-[#1e1b4b] dark:text-white">
                    {item.label}
                  </div>
                  <div className="text-[11px] font-medium text-purple-950/70 dark:text-purple-200/75 mt-0.5">
                    {item.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={item.value}
                  onChange={(e) => item.onChange(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-purple-700"
                />
              </label>
            ))}
          </div>

          <div className="crystal-glass-box rounded-3xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-[#1e1b4b] dark:text-white uppercase tracking-wider">
                Office Extension Status ({extensions.length})
              </h2>
              <Link
                href="/capabilities/extensions"
                className="text-xs font-black text-purple-800 hover:underline"
              >
                Configure →
              </Link>
            </div>

            {extensions.length === 0 ? (
              <p className="text-xs font-medium text-purple-950/65">
                No office extensions added yet. Create Ext 101–105 to enable instant AI-to-human transfers.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {extensions.map((ext) => (
                  <div
                    key={ext.id}
                    className="rounded-xl bg-white/75 border border-white/90 px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-black text-purple-800 mr-2">Ext {ext.extensionNumber}</span>
                      <span className="font-bold text-[#1e1b4b]">{ext.name}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        ext.isOnline
                          ? 'bg-emerald-500/15 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {ext.isOnline ? 'Online' : ext.forwardToPhone ? 'Mobile Fallback' : 'Offline'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Connected Workspace Ecosystem Row */}
      <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
        <h2 className="text-sm font-black text-[#1e1b4b] dark:text-white uppercase tracking-wider">
          Connected Nexus Workspace Capabilities
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'AI Cold Calling', href: '/capabilities/ai-cold-calling', icon: PhoneOutgoing },
            { label: 'Customer 360° CRM', href: '/capabilities/customer-crm', icon: Users },
            { label: 'Office Extensions', href: '/capabilities/extensions', icon: Headphones },
            { label: 'Call Flow Studio', href: '/capabilities/pipeline', icon: Workflow },
            { label: 'AI Receptionist', href: '/capabilities/ai-receptionist', icon: PhoneCall },
            { label: 'Website Voice AI', href: '/capabilities/website-chatbot', icon: MessageSquare },
          ].map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="crystal-glass-box rounded-2xl p-3.5 flex items-center gap-2.5 text-xs font-extrabold text-[#1e1b4b] dark:text-white"
              >
                <span className="w-8 h-8 rounded-xl bg-purple-700/12 text-purple-800 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
    </ClientModuleGate>
  );
}

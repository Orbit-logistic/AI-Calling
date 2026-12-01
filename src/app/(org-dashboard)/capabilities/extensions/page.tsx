'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone,
  Plus,
  User,
  Hash,
  Lock,
  Search,
  Edit2,
  Trash2,
  PhoneCall,
  Bot,
  PhoneForwarded,
  Radio,
  CheckCircle2,
  AlertCircle,
  X,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ExtensionRecord {
  id: string;
  extensionNumber: string;
  label: string;
  department: string | null;
  assignedUserId: string | null;
  assignedName: string | null;
  status: 'ONLINE' | 'BUSY' | 'OFFLINE' | string;
  ringStrategy: 'SIP_PHONE' | 'FORWARD_MOBILE' | 'AI_FALLBACK' | string;
  forwardToNumber: string | null;
  allowAiTransfer: boolean;
  voicemailEnabled: boolean;
  hasSipSecret: boolean;
}

interface OrgMember {
  id: string;
  name: string | null;
  email: string;
  role: string;
}

interface RecentCall {
  id: string;
  direction: string;
  fromNumber: string | null;
  toNumber: string | null;
  status: string;
  durationSeconds: number;
  summaryText: string | null;
  createdAt: string;
}

export default function ExtensionsPage() {
  const [extensions, setExtensions] = useState<ExtensionRecord[]>([]);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [pbxStatus, setPbxStatus] = useState({ isConnected: false, activeLines: 0, channelCapacity: 0 });
  const [recentCalls, setRecentCalls] = useState<RecentCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialFeedback, setDialFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const [form, setForm] = useState({
    extensionNumber: '',
    label: '',
    department: '',
    assignedUserId: '',
    assignedName: '',
    status: 'ONLINE',
    ringStrategy: 'SIP_PHONE',
    forwardToNumber: '',
    allowAiTransfer: true,
    voicemailEnabled: false,
    sipSecret: '',
  });

  const loadExtensions = useCallback(async () => {
    try {
      const res = await fetch('/api/org/extensions');
      if (!res.ok) return;
      const data = await res.json();
      setExtensions(data.extensions || []);
      setMembers(data.members || []);
      if (data.pbxStatus) setPbxStatus(data.pbxStatus);
      setRecentCalls(data.recentCalls || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExtensions();
  }, [loadExtensions]);

  const openCreateModal = () => {
    setEditingId(null);
    const nextNum =
      extensions.length > 0
        ? String(
            Math.max(
              100,
              ...extensions.map((e) => parseInt(e.extensionNumber, 10) || 100)
            ) + 1
          )
        : '101';
    setForm({
      extensionNumber: nextNum,
      label: '',
      department: '',
      assignedUserId: '',
      assignedName: '',
      status: 'ONLINE',
      ringStrategy: 'SIP_PHONE',
      forwardToNumber: '',
      allowAiTransfer: true,
      voicemailEnabled: false,
      sipSecret: '',
    });
    setShowModal(true);
  };

  const openEditModal = (ext: ExtensionRecord) => {
    setEditingId(ext.id);
    setForm({
      extensionNumber: ext.extensionNumber,
      label: ext.label,
      department: ext.department || '',
      assignedUserId: ext.assignedUserId || '',
      assignedName: ext.assignedName || '',
      status: ext.status,
      ringStrategy: ext.ringStrategy,
      forwardToNumber: ext.forwardToNumber || '',
      allowAiTransfer: ext.allowAiTransfer,
      voicemailEnabled: ext.voicemailEnabled,
      sipSecret: '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const method = editingId ? 'PATCH' : 'POST';
      const payload = editingId ? { id: editingId, ...form } : form;
      const res = await fetch('/api/org/extensions', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Could not save extension.');
        return;
      }
      setShowModal(false);
      await loadExtensions();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ext: ExtensionRecord) => {
    if (!confirm(`Delete extension ${ext.extensionNumber} (${ext.label})?`)) return;
    const res = await fetch(`/api/org/extensions?id=${encodeURIComponent(ext.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadExtensions();
  };

  const handleToggleStatus = async (ext: ExtensionRecord) => {
    const nextStatus = ext.status === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    const res = await fetch('/api/org/extensions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: ext.id, status: nextStatus }),
    });
    if (res.ok) await loadExtensions();
  };

  const handleDialExtension = async (ext: ExtensionRecord) => {
    setDialFeedback(null);
    try {
      const res = await fetch('/api/org/extensions/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ extensionId: ext.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDialFeedback({ ok: false, text: data.error || 'Failed to ring extension.' });
      } else {
        setDialFeedback({
          ok: true,
          text:
            data.routedVia === 'FORWARD_MOBILE'
              ? `Extension ${ext.extensionNumber} forwarded call to mobile ${data.target}.`
              : `Ringing internal IP extension ${data.target} (${ext.label}).`,
        });
        await loadExtensions();
      }
    } catch {
      setDialFeedback({ ok: false, text: 'Network error dialing internal extension.' });
    }
  };

  const filteredExtensions = extensions.filter((ext) => {
    const matchesText = `${ext.extensionNumber} ${ext.label} ${ext.assignedName || ''} ${ext.department || ''}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'ONLINE'
          ? ext.status === 'ONLINE'
          : ext.status !== 'ONLINE';
    return matchesText && matchesStatus;
  });

  const onlineCount = extensions.filter((e) => e.status === 'ONLINE').length;
  const aiTransferCount = extensions.filter((e) => e.allowAiTransfer).length;

  return (
    <div className="h-full flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="crystal-glass-box rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold uppercase tracking-wider text-purple-900 mb-2">
            Internal IP-PBX &amp; AI Handoff
          </span>
          <h1 className="text-3xl font-black text-[#1e1b4b] flex items-center gap-2.5 tracking-tight">
            <Hash className="w-7 h-7 text-purple-700" /> Office Internal Extensions
          </h1>
          <p className="text-sm font-medium text-purple-950/70 mt-1">
            Assign staff extensions, mobile fallbacks, and live AI-to-human SIP REFER transfers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showGuide ? 'Hide User Manual' : 'User Manual'}</span>
          </button>
          <Button onClick={openCreateModal} className="rounded-2xl py-3 px-6 flex items-center gap-2 shrink-0">
            <Plus className="w-5 h-5" /> Add Extension
          </Button>
        </div>
      </div>

      {/* User Manual */}
      {showGuide && (
        <div className="crystal-glass-box rounded-3xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs border border-purple-300">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Add Extension</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Click &quot;+ Add Extension&quot; to create a new office desk extension. Assign an extension number (e.g. 101), a label, department, and choose the ring strategy.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Ring Strategy</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Choose SIP Phone (IP desk phone), Forward Mobile (redirect to a mobile number), or AI Fallback (let the AI agent handle if the extension is busy/offline).
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. AI Handoff</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Enable &quot;Allow AI Transfer&quot; so the AI Receptionist can route live calls to this extension via SIP REFER when a caller requests a specific department or person.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Status &amp; Monitoring</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Monitor online/offline status of each extension in real time. Toggle status, test-dial any extension, and view recent call logs directly from this dashboard.
            </p>
          </div>
        </div>
      )}

      {dialFeedback && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            dialFeedback.ok
              ? 'crystal-glass-box border-purple-400/40 text-purple-950'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {dialFeedback.ok ? (
              <CheckCircle2 className="w-5 h-5 text-purple-700 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{dialFeedback.text}</span>
          </div>
          <button onClick={() => setDialFeedback(null)} className="p-1 hover:bg-white/40 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider">
            Total Extensions
          </div>
          <div className="text-3xl font-black text-[#1e1b4b] mt-2">{extensions.length}</div>
          <p className="text-xs font-semibold text-purple-950/60 mt-1">Configured office desks</p>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider">
            Online &amp; Ready
          </div>
          <div className="text-3xl font-black text-purple-800 mt-2">
            {onlineCount}{' '}
            <span className="text-sm font-bold text-purple-950/60">
              / {extensions.length || 0}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-purple-950/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-700 to-violet-500"
              style={{ width: `${extensions.length ? (onlineCount / extensions.length) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-purple-700" /> AI Handoff Enabled
          </div>
          <div className="text-3xl font-black text-[#1e1b4b] mt-2">{aiTransferCount}</div>
          <p className="text-xs font-semibold text-purple-950/60 mt-1">
            AI Voice Agent can SIP REFER here
          </p>
        </div>

        <div className="crystal-glass-box rounded-3xl p-5">
          <div className="text-xs font-extrabold uppercase text-purple-950/65 tracking-wider flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-purple-700" /> IP-PBX Line Status
          </div>
          <div
            className={`text-2xl font-black mt-2 ${
              pbxStatus.isConnected ? 'text-purple-800' : 'text-rose-700'
            }`}
          >
            {pbxStatus.isConnected ? 'Connected' : 'Pending Setup'}
          </div>
          <p className="text-xs font-semibold text-purple-950/60 mt-1">
            {pbxStatus.channelCapacity} simultaneous channels
          </p>
        </div>
      </div>

      {/* Main Directory Table */}
      <div className="crystal-glass-box rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-purple-950/10 flex flex-wrap justify-between items-center gap-3 bg-white/35">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-900/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search extension, staff, or department..."
              className="w-full bg-white/80 border border-white/90 rounded-xl pl-10 pr-4 py-2 text-sm text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-500/35"
            />
          </div>

          <div className="flex items-center gap-2">
            {(['ALL', 'ONLINE', 'OFFLINE'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  statusFilter === tab
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'bg-white/60 text-purple-950/75 hover:bg-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/40 text-purple-950/65 uppercase font-bold text-[11px] border-b border-purple-950/10">
              <tr>
                <th className="px-6 py-4">Extension</th>
                <th className="px-6 py-4">Department / Desk</th>
                <th className="px-6 py-4">Assigned Staff</th>
                <th className="px-6 py-4">Routing &amp; Fallback</th>
                <th className="px-6 py-4">AI Handoff</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-950/10">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-purple-950/60 font-medium">
                    Loading office extensions...
                  </td>
                </tr>
              ) : filteredExtensions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-purple-950/65 font-medium">
                    No internal extensions match your filter. Click &quot;Add Extension&quot; to create one.
                  </td>
                </tr>
              ) : (
                filteredExtensions.map((ext) => (
                  <tr key={ext.id} className="hover:bg-white/45 transition-colors">
                    <td className="px-6 py-4 font-black text-purple-800 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <Phone className="w-4 h-4 text-purple-700" /> {ext.extensionNumber}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-[#1e1b4b]">{ext.label}</div>
                      {ext.department && ext.department !== ext.label && (
                        <div className="text-xs text-purple-950/60">{ext.department}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e1b4b] bg-white/70 px-3 py-1 rounded-full border border-white/90">
                        <User className="w-3.5 h-3.5 text-purple-700" />
                        {ext.assignedName || 'Unassigned'}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold text-purple-950/75">
                      <div className="flex items-center gap-1.5">
                        <PhoneForwarded className="w-3.5 h-3.5 text-purple-700" />
                        {ext.ringStrategy === 'FORWARD_MOBILE'
                          ? `Mobile (${ext.forwardToNumber || 'Not set'})`
                          : ext.ringStrategy === 'AI_FALLBACK'
                            ? 'SIP Phone -> AI Fallback'
                            : 'SIP Desk / Softphone'}
                      </div>
                      {ext.forwardToNumber && ext.ringStrategy !== 'FORWARD_MOBILE' && (
                        <div className="text-[11px] text-purple-950/55 mt-0.5">
                          Fallback: {ext.forwardToNumber}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          ext.allowAiTransfer
                            ? 'bg-purple-700/12 text-purple-900 border border-purple-700/20'
                            : 'bg-white/60 text-purple-950/55'
                        }`}
                      >
                        {ext.allowAiTransfer ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(ext)}
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border transition-colors ${
                          ext.status === 'ONLINE'
                            ? 'bg-purple-700/12 text-purple-900 border-purple-400/40'
                            : 'bg-gradient-to-r from-orange-500/15 to-rose-500/20 text-rose-800 border-rose-400/40'
                        }`}
                        title="Click to toggle Online / Offline"
                      >
                        {ext.status}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDialExtension(ext)}
                          className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm"
                          title="Ring this internal extension"
                        >
                          <PhoneCall className="w-3.5 h-3.5" /> Dial
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ext)}
                          className="p-2 hover:bg-white rounded-xl transition-colors text-purple-900/70 hover:text-purple-950"
                          title="Edit extension"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(ext)}
                          className="p-2 hover:bg-rose-500/15 rounded-xl transition-colors text-rose-600"
                          title="Delete extension"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Internal / Office Call Activity */}
      {recentCalls.length > 0 && (
        <div className="crystal-glass-box rounded-3xl p-6">
          <h3 className="text-base font-black text-[#1e1b4b] mb-3">Recent Extension &amp; Call Routing Activity</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentCalls.slice(0, 4).map((call) => (
              <div
                key={call.id}
                className="p-3.5 rounded-2xl bg-white/65 border border-white/85 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1e1b4b] truncate">
                    {call.fromNumber || 'Caller'} &rarr; {call.toNumber || 'Office'}
                  </div>
                  <div className="text-[11px] text-purple-950/65 truncate mt-0.5">
                    {call.summaryText || `${call.direction} • ${call.durationSeconds}s`}
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-700/12 text-purple-900 shrink-0">
                  {call.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="crystal-glass-box rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl"
            >
              <div className="p-6 border-b border-purple-950/10 flex justify-between items-center bg-white/40">
                <h3 className="text-lg font-black text-[#1e1b4b]">
                  {editingId ? 'Edit Office Extension' : 'Create Office Extension'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1.5 rounded-lg text-purple-900/60 hover:text-purple-950"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Extension # *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.extensionNumber}
                      onChange={(e) => setForm({ ...form, extensionNumber: e.target.value })}
                      placeholder="e.g. 101"
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-4 py-2.5 text-[#1e1b4b] font-mono font-bold outline-none focus:ring-2 focus:ring-purple-500/35"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Desk / Label *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.label}
                      onChange={(e) => setForm({ ...form, label: e.target.value })}
                      placeholder="e.g. Support Desk"
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-4 py-2.5 text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Link Team Member
                    </label>
                    <select
                      value={form.assignedUserId}
                      onChange={(e) => {
                        const selected = members.find((m) => m.id === e.target.value);
                        setForm({
                          ...form,
                          assignedUserId: e.target.value,
                          assignedName: selected ? selected.name || selected.email : form.assignedName,
                        });
                      }}
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none"
                    >
                      <option value="">-- Custom / Unlinked --</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name || m.email} ({m.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Staff Display Name
                    </label>
                    <input
                      type="text"
                      value={form.assignedName}
                      onChange={(e) => setForm({ ...form, assignedName: e.target.value })}
                      placeholder="e.g. Sita Sharma"
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-4 py-2.5 text-sm text-[#1e1b4b] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Ring Strategy
                    </label>
                    <select
                      value={form.ringStrategy}
                      onChange={(e) => setForm({ ...form, ringStrategy: e.target.value })}
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none"
                    >
                      <option value="SIP_PHONE">IP Desk / Softphone</option>
                      <option value="FORWARD_MOBILE">Forward to Mobile</option>
                      <option value="AI_FALLBACK">Ring Ext -&gt; AI Fallback</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                      Mobile / Fallback Number
                    </label>
                    <input
                      type="text"
                      value={form.forwardToNumber}
                      onChange={(e) => setForm({ ...form, forwardToNumber: e.target.value })}
                      placeholder="98XXXXXXXX"
                      className="w-full bg-white/85 border border-white/95 rounded-xl px-4 py-2.5 text-sm text-[#1e1b4b] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-purple-950/75 uppercase mb-1">
                    Extension SIP Password {editingId ? '(Leave blank to keep existing)' : ''}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-800/60" />
                    <input
                      type="password"
                      value={form.sipSecret}
                      onChange={(e) => setForm({ ...form, sipSecret: e.target.value })}
                      placeholder="Strong SIP secret for desk phone"
                      className="w-full bg-white/85 border border-white/95 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#1e1b4b] font-mono outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-sm font-semibold text-[#1e1b4b] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={form.allowAiTransfer}
                    onChange={(e) => setForm({ ...form, allowAiTransfer: e.target.checked })}
                    className="rounded border-purple-300 text-purple-700"
                  />
                  Allow AI Voice Agent to live-transfer callers to this extension
                </label>

                <div className="pt-3 flex gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowModal(false)}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving} className="flex-1">
                    {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Extension'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

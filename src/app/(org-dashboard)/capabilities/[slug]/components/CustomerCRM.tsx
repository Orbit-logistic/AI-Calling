'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Calendar,
  Phone,
  Send,
  Clock,
  User,
  FileText,
  CheckCircle2,
  Trash2,
  PhoneCall,
  X,
  Ticket,
  Wallet,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { CrmAnalyticsDashboard } from '@/components/crm/CrmAnalyticsDashboard';
import { CrmReportsHub } from '@/components/crm/CrmReportsHub';

interface ContactItem {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  _count?: {
    notes: number;
    tickets: number;
    reminders: number;
    transactions: number;
  };
}

interface NoteItem {
  id: string;
  content: string;
  createdAt: string;
  author?: { name: string | null; email: string | null } | null;
  contact?: { id: string; name: string; phone: string | null } | null;
}

interface MemberItem {
  id: string;
  name: string | null;
  email: string;
  role: string;
  phone: string | null;
}

interface TicketItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority?: string;
  createdAt: string;
  contact?: { id: string; name: string; phone: string | null } | null;
}

interface TransactionItem {
  id: string;
  amount: number;
  currency: string;
  description: string | null;
  status: string;
  createdAt: string;
  contact?: { id: string; name: string; phone: string | null } | null;
}

interface ReminderItem {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  status: string;
  contact?: { id: string; name: string; phone: string | null } | null;
}

interface Customer360Payload {
  contact: ContactItem | null;
  calls: Array<{
    id: string;
    direction: string;
    fromNumber: string | null;
    toNumber: string | null;
    status: string;
    durationSeconds: number;
    summaryText: string | null;
    transcriptText: string | null;
    createdAt: string;
  }>;
  notes: NoteItem[];
  tickets: TicketItem[];
  reminders: ReminderItem[];
  transactions: TransactionItem[];
}

export default function CustomerCRM() {
  const searchParams = useSearchParams();
  const view = searchParams.get('view') || 'activity';

  const [activeTab, setActiveTab] = useState<'notes' | 'members' | 'contacts'>('notes');
  const [searchQuery, setSearchQuery] = useState('');
  const [remainingMinutes, setRemainingMinutes] = useState<number>(0);

  const [noteText, setNoteText] = useState('');
  const [noteContactId, setNoteContactId] = useState('');
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [stayInTouch, setStayInTouch] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [callBanner, setCallBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const [newContact, setNewContact] = useState({ name: '', email: '', phone: '', jobTitle: '' });
  const [newTicket, setNewTicket] = useState({ title: '', description: '', priority: 'MEDIUM', contactId: '' });
  const [newTransaction, setNewTransaction] = useState({ amount: '', description: '', contactId: '' });
  const [newReminder, setNewReminder] = useState({ title: '', description: '', dueDate: '', contactId: '' });
  const [newStayInTouch, setNewStayInTouch] = useState({ title: '', description: '', dueDate: '', contactId: '' });

  // Customer 360 Drawer
  const [drawerData, setDrawerData] = useState<Customer360Payload | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const fetchEndpoint = useCallback(async (endpoint: string, type?: string) => {
    const url = type ? `/api/crm/${endpoint}?type=${type}` : `/api/crm/${endpoint}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return data[endpoint] || null;
  }, []);

  const refreshView = useCallback(async () => {
    try {
      const [contactsData, billingRes] = await Promise.all([
        fetchEndpoint('contacts'),
        fetch('/api/org/billing/plan-request').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (contactsData) setContacts(contactsData);
      if (billingRes && typeof billingRes.remainingMinutes === 'number') {
        setRemainingMinutes(billingRes.remainingMinutes);
      }

      if (view === 'activity') {
        if (activeTab === 'notes') {
          const d = await fetchEndpoint('notes');
          if (d) setNotes(d);
        } else if (activeTab === 'members') {
          const d = await fetchEndpoint('members');
          if (d) setMembers(d);
        }
      } else if (view === 'tickets') {
        const d = await fetchEndpoint('tickets');
        if (d) setTickets(d);
      } else if (view === 'transactions') {
        const d = await fetchEndpoint('transactions');
        if (d) setTransactions(d);
      } else if (view === 'reminder') {
        const d = await fetchEndpoint('reminders', 'REMINDER');
        if (d) setReminders(d);
      } else if (view === 'stay-in-touch') {
        const d = await fetchEndpoint('reminders', 'STAY_IN_TOUCH');
        if (d) setStayInTouch(d);
      }
    } finally {
      setLoading(false);
    }
  }, [view, activeTab, fetchEndpoint]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await refreshView();
    };
    void run();
    return () => {
      active = false;
    };
  }, [refreshView]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const openCustomer360 = async (contactId: string) => {
    setDrawerOpen(true);
    setDrawerLoading(true);
    try {
      const res = await fetch(`/api/crm/customer-360?contactId=${encodeURIComponent(contactId)}`);
      if (res.ok) {
        setDrawerData(await res.json());
      }
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleClickToCall = async (phone: string | null | undefined, label?: string) => {
    if (!phone) return;
    setCallBanner(null);
    try {
      const res = await fetch('/api/telephony/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: phone,
          script: label ? `नमस्ते ${label}, हाम्रो कार्यालयबाट फलोअप कल गरिएको हो।` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCallBanner({ ok: false, text: data.error || 'Could not initiate call.' });
      } else {
        setCallBanner({ ok: true, text: `Calling ${label || phone} (${data.formattedMobile || phone})...` });
      }
    } catch {
      setCallBanner({ ok: false, text: 'Network error starting outbound call.' });
    }
  };

  const handleSaveNote = async () => {
    if (!noteText.trim()) return;
    const res = await fetch('/api/crm/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: noteText, contactId: noteContactId || null }),
    });
    if (res.ok) {
      setNoteText('');
      setNoteContactId('');
      await refreshView();
    }
  };

  const handleDeleteNote = async (id: string) => {
    const res = await fetch(`/api/crm/notes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshView();
  };

  const handleSaveContact = async () => {
    if (!newContact.name.trim()) return;
    const res = await fetch('/api/crm/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newContact),
    });
    if (res.ok) {
      setNewContact({ name: '', email: '', phone: '', jobTitle: '' });
      await refreshView();
    }
  };

  const handleDeleteContact = async (id: string) => {
    if (!confirm('Delete this contact?')) return;
    const res = await fetch(`/api/crm/contacts?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshView();
  };

  const handleSaveTicket = async () => {
    if (!newTicket.title.trim()) return;
    const res = await fetch('/api/crm/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newTicket, contactId: newTicket.contactId || null }),
    });
    if (res.ok) {
      setNewTicket({ title: '', description: '', priority: 'MEDIUM', contactId: '' });
      await refreshView();
    }
  };

  const handleUpdateTicketStatus = async (id: string, status: string) => {
    const res = await fetch('/api/crm/tickets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await refreshView();
  };

  const handleDeleteTicket = async (id: string) => {
    const res = await fetch(`/api/crm/tickets?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshView();
  };

  const handleSaveTransaction = async () => {
    if (!newTransaction.amount) return;
    const res = await fetch('/api/crm/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: parseFloat(newTransaction.amount),
        currency: 'NPR',
        description: newTransaction.description,
        contactId: newTransaction.contactId || null,
      }),
    });
    if (res.ok) {
      setNewTransaction({ amount: '', description: '', contactId: '' });
      await refreshView();
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    const res = await fetch(`/api/crm/transactions?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshView();
  };

  const handleSaveReminder = async (type: 'REMINDER' | 'STAY_IN_TOUCH') => {
    const src = type === 'REMINDER' ? newReminder : newStayInTouch;
    if (!src.title.trim() || !src.dueDate) return;
    const res = await fetch('/api/crm/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...src, contactId: src.contactId || null, type }),
    });
    if (res.ok) {
      if (type === 'REMINDER') setNewReminder({ title: '', description: '', dueDate: '', contactId: '' });
      else setNewStayInTouch({ title: '', description: '', dueDate: '', contactId: '' });
      await refreshView();
    }
  };

  const markReminderComplete = async (id: string) => {
    const res = await fetch('/api/crm/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'COMPLETED' }),
    });
    if (res.ok) await refreshView();
  };

  const handleDeleteReminder = async (id: string) => {
    const res = await fetch(`/api/crm/reminders?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshView();
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredNotes = notes.filter(
    (n) =>
      !q ||
      n.content.toLowerCase().includes(q) ||
      (n.contact?.name || '').toLowerCase().includes(q) ||
      (n.author?.email || '').toLowerCase().includes(q)
  );
  const filteredContacts = contacts.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q)
  );
  const filteredTickets = tickets.filter(
    (t) =>
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.contact?.name || '').toLowerCase().includes(q)
  );
  const filteredTransactions = transactions.filter(
    (t) =>
      !q ||
      (t.description || '').toLowerCase().includes(q) ||
      String(t.amount).includes(q) ||
      (t.contact?.name || '').toLowerCase().includes(q)
  );

  const viewTitles: Record<string, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Customer CRM Dashboard',
      subtitle: 'Real-time pipeline analytics, priority client groups, and upcoming follow-ups.',
    },
    reports: {
      title: 'Reports & Operations Hub',
      subtitle: 'Admin Auto-Reply approvals, 3-color priority triage, urgent docs & OTP-protected callbacks.',
    },
    activity: {
      title: 'Customer 360° Activity',
      subtitle: 'AI call notes, verified customer directory, and team collaboration.',
    },
    reminder: {
      title: 'Follow-Up Reminders',
      subtitle: 'Callback schedules and urgent customer tasks synced across your team.',
    },
    'stay-in-touch': {
      title: 'Stay In-Touch Cadence',
      subtitle: 'Recurring outreach schedules to maintain customer relationships.',
    },
    tickets: {
      title: 'Support & Resolution Tickets',
      subtitle: 'Track AI-escalated issues and customer requests to full resolution.',
    },
    transactions: {
      title: 'Customer Transactions',
      subtitle: 'Record billing settlements and customer payment history in NPR.',
    },
  };
  const headerMeta = viewTitles[view] || viewTitles.activity;

  return (
    <div className="h-full flex flex-col gap-6 pb-10 relative">
      {/* Unified Frosted Glass Header */}
      <div className="glass-frosted-card rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold uppercase tracking-wider text-purple-900 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-purple-700" /> AI-Synced CRM
          </span>
          <h1 className="text-3xl font-black text-[#1e1b4b] tracking-tight">{headerMeta.title}</h1>
          <p className="text-sm font-medium text-purple-950/70 mt-1">{headerMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2.5 rounded-2xl bg-white/75 border border-white/90">
            <div className="text-[10px] font-bold uppercase text-purple-950/60">Voice Balance</div>
            <div className="text-lg font-black text-purple-900">
              {remainingMinutes.toLocaleString()} <span className="text-xs font-bold">min</span>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-white/75 border border-white/90">
            <div className="text-[10px] font-bold uppercase text-purple-950/60">Total Contacts</div>
            <div className="text-lg font-black text-[#1e1b4b]">{contacts.length}</div>
          </div>

          <Link
            href="/billing"
            className="px-4 py-3 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-xs shadow-sm transition-colors"
          >
            Manage Credits
          </Link>
        </div>
      </div>

      {callBanner && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between ${
            callBanner.ok
              ? 'glass-frosted-card border-purple-400/40 text-purple-950'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-900'
          }`}
        >
          <span>{callBanner.text}</span>
          <button onClick={() => setCallBanner(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-900/55" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search notes, contacts, tickets, or transactions..."
          className="w-full bg-white/80 border border-white/95 rounded-2xl pl-11 pr-4 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35 shadow-sm"
        />
      </div>

      {/* Unified Image-2 KPI Strip for CRM Sub-Pages */}
      {view !== 'dashboard' && view !== 'reports' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/capabilities/customer-crm?view=activity"
            className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5 hover:border-purple-400/50 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-purple-700 text-white flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-purple-950/65">Contacts</div>
              <div className="text-xl font-black text-[#1e1b4b]">{contacts.length}</div>
            </div>
          </Link>
          <Link
            href="/capabilities/customer-crm?view=reminder"
            className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5 hover:border-purple-400/50 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-purple-950/65">Pending Reminders</div>
              <div className="text-xl font-black text-amber-700">
                {reminders.filter((r) => r.status === 'PENDING').length}
              </div>
            </div>
          </Link>
          <Link
            href="/capabilities/customer-crm?view=tickets"
            className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5 hover:border-purple-400/50 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-purple-950/65">Open Tickets</div>
              <div className="text-xl font-black text-rose-700">
                {tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length}
              </div>
            </div>
          </Link>
          <Link
            href="/capabilities/customer-crm?view=reports"
            className="crystal-glass-box rounded-3xl p-4 flex items-center gap-3.5 hover:border-purple-400/50 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-purple-950/65">Reports &amp; Approvals</div>
              <div className="text-xs font-black text-emerald-700 mt-0.5">Open Hub &rarr;</div>
            </div>
          </Link>
        </div>
      )}

      {/* Dashboard View */}
      {view === 'dashboard' && (
        <CrmAnalyticsDashboard
          searchQuery={searchQuery}
          onOpenContact={openCustomer360}
          onCallPhone={handleClickToCall}
        />
      )}

      {/* Reports & Operations Hub View */}
      {view === 'reports' && (
        <CrmReportsHub
          onOpenContact={openCustomer360}
          onCallPhone={handleClickToCall}
        />
      )}

      {/* Activity View */}
      {view === 'activity' && (
        <div className="space-y-6">
          <div className="flex gap-2 glass-frosted-card p-1.5 rounded-2xl w-fit">
            {[
              { id: 'notes' as const, label: 'Notes', icon: FileText },
              { id: 'contacts' as const, label: `Contacts (${contacts.length})`, icon: Phone },
              { id: 'members' as const, label: 'Members', icon: User },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
                    activeTab === tab.id
                      ? 'bg-purple-700 text-white shadow-sm'
                      : 'text-purple-950/75 hover:bg-white/60'
                  }`}
                >
                  <Icon className="w-4 h-4" /> {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'notes' && (
            <div className="glass-frosted-card p-6 rounded-3xl space-y-6">
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="flex-1 w-full space-y-3">
                  <div className="flex flex-wrap gap-3 items-center">
                    <select
                      value={noteContactId}
                      onChange={(e) => setNoteContactId(e.target.value)}
                      className="bg-white/85 border border-white/95 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#1e1b4b] outline-none"
                    >
                      <option value="">General Organization Note (No Contact)</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          Link Contact: {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <textarea
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Write a note about a caller, inquiry, or follow-up..."
                      className="w-full bg-white/85 border border-white/95 rounded-2xl p-4 pr-14 text-sm text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-500/35 resize-none min-h-[96px]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveNote}
                      className="absolute bottom-3 right-3 p-2.5 bg-purple-700 hover:bg-purple-600 text-white rounded-xl shadow-sm transition-colors"
                      title="Save note"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {loading ? (
                  <div className="text-center text-purple-950/60 text-sm py-4">Loading notes...</div>
                ) : filteredNotes.length === 0 ? (
                  <div className="text-center text-purple-950/60 text-sm py-6">
                    No notes found yet. Completed AI calls will automatically log summaries here.
                  </div>
                ) : (
                  filteredNotes.map((note) => {
                    const authorLabel = note.author?.name || note.author?.email || 'Team Member';
                    return (
                      <div
                        key={note.id}
                        className="flex gap-4 p-4 rounded-2xl bg-white/65 border border-white/85 group"
                      >
                        <div className="w-10 h-10 bg-purple-700/15 text-purple-800 rounded-full flex items-center justify-center font-black shrink-0">
                          {authorLabel[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="font-bold text-[#1e1b4b] text-sm">{authorLabel}</span>
                            {note.contact && (
                              <button
                                type="button"
                                onClick={() => openCustomer360(note.contact!.id)}
                                className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-700/12 text-purple-900 hover:bg-purple-700/20"
                              >
                                {note.contact.name}
                              </button>
                            )}
                            <span className="text-xs text-purple-950/55 ml-auto flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {new Date(note.createdAt).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(note.id)}
                              className="p-1 text-rose-600 hover:bg-rose-500/15 rounded-lg"
                              title="Delete note"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-purple-950/80 text-sm leading-relaxed whitespace-pre-wrap">
                            {note.content}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'contacts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 glass-frosted-card p-6 rounded-3xl space-y-4 h-fit">
                <h3 className="font-black text-[#1e1b4b] text-base">Add New Contact</h3>
                <input
                  type="text"
                  placeholder="Full Name *"
                  value={newContact.name}
                  onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
                />
                <input
                  type="text"
                  placeholder="Phone (e.g., 98XXXXXXXX)"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={newContact.email}
                  onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
                />
                <input
                  type="text"
                  placeholder="Role / Department"
                  value={newContact.jobTitle}
                  onChange={(e) => setNewContact({ ...newContact, jobTitle: e.target.value })}
                  className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
                />
                <Button onClick={handleSaveContact} className="w-full py-2.5">
                  Add Contact
                </Button>
              </div>

              <div className="lg:col-span-8 glass-frosted-card p-6 rounded-3xl space-y-3">
                <h3 className="font-black text-[#1e1b4b] text-base mb-2">
                  Customer Directory (Click a customer for 360° Timeline)
                </h3>
                {filteredContacts.length === 0 ? (
                  <p className="text-sm text-purple-950/60 py-4">No contacts saved yet.</p>
                ) : (
                  filteredContacts.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-2xl bg-white/65 border border-white/85 flex flex-wrap items-center justify-between gap-3 hover:bg-white/85 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openCustomer360(c.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="font-bold text-[#1e1b4b] text-sm">{c.name}</div>
                        <div className="text-xs text-purple-950/65 mt-0.5">
                          {c.phone || 'No phone'} • {c.email || 'No email'}
                        </div>
                        {c._count && (
                          <div className="flex gap-2 mt-1.5 text-[10px] font-bold text-purple-800">
                            <span>{c._count.notes} Notes</span>
                            <span>• {c._count.tickets} Tickets</span>
                            <span>• {c._count.transactions} Payments</span>
                          </div>
                        )}
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCustomer360(c.id)}
                          className="px-3 py-1.5 rounded-xl bg-white/90 border border-purple-300/40 text-xs font-bold text-purple-900 hover:bg-purple-50"
                        >
                          360° View
                        </button>
                        {c.phone && (
                          <button
                            type="button"
                            onClick={() => handleClickToCall(c.phone, c.name)}
                            className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <PhoneCall className="w-3.5 h-3.5" /> Call
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(c.id)}
                          className="p-2 text-rose-600 hover:bg-rose-500/15 rounded-xl"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className="glass-frosted-card p-6 rounded-3xl space-y-3">
              <h3 className="font-black text-[#1e1b4b] text-base mb-2">Organization Team Members</h3>
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/65 border border-white/85"
                >
                  <div className="w-9 h-9 bg-purple-700/15 text-purple-800 rounded-full flex items-center justify-center font-black">
                    {(m.name || m.email)[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#1e1b4b] text-sm truncate">{m.name || m.email}</div>
                    <div className="text-xs text-purple-950/60 truncate">{m.email}</div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-700/12 text-purple-900">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tickets View */}
      {view === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 glass-frosted-card p-6 rounded-3xl space-y-3.5 h-fit">
            <h3 className="font-black text-[#1e1b4b] text-base flex items-center gap-2">
              <Ticket className="w-4 h-4 text-purple-700" /> Create New Ticket
            </h3>
            <input
              type="text"
              placeholder="Issue Title *"
              value={newTicket.title}
              onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            />
            <select
              value={newTicket.contactId}
              onChange={(e) => setNewTicket({ ...newTicket, contactId: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            >
              <option value="">Optional: Link Contact</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
            <select
              value={newTicket.priority}
              onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            >
              <option value="LOW">Priority: Low</option>
              <option value="MEDIUM">Priority: Medium</option>
              <option value="HIGH">Priority: Urgent / High</option>
            </select>
            <textarea
              placeholder="Description"
              value={newTicket.description}
              onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none min-h-[90px]"
            />
            <Button onClick={handleSaveTicket} className="w-full py-2.5">
              Create Ticket
            </Button>
          </div>

          <div className="lg:col-span-8 glass-frosted-card p-6 rounded-3xl space-y-3">
            <h3 className="font-black text-[#1e1b4b] text-base mb-2">Support Tickets</h3>
            {filteredTickets.length === 0 ? (
              <p className="text-sm text-purple-950/60 py-4">No support tickets found.</p>
            ) : (
              filteredTickets.map((t) => {
                const isOpen = t.status === 'OPEN' || t.status === 'IN_PROGRESS';
                return (
                  <div key={t.id} className="p-4 rounded-2xl bg-white/65 border border-white/85 space-y-2">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <div className="font-bold text-[#1e1b4b]">{t.title}</div>
                        {t.contact && (
                          <button
                            type="button"
                            onClick={() => openCustomer360(t.contact!.id)}
                            className="text-xs font-bold text-purple-800 hover:underline mt-0.5"
                          >
                            {t.contact.name} {t.contact.phone ? `• ${t.contact.phone}` : ''}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {t.priority === 'HIGH' && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-500/20 to-rose-500/25 text-rose-800 border border-rose-400/40">
                            URGENT
                          </span>
                        )}
                        <select
                          value={t.status}
                          onChange={(e) => handleUpdateTicketStatus(t.id, e.target.value)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-xl border outline-none ${
                            isOpen
                              ? 'bg-rose-500/15 text-rose-800 border-rose-400/35'
                              : 'bg-purple-700/12 text-purple-900 border-purple-400/35'
                          }`}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDeleteTicket(t.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-500/15 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {t.description && (
                      <p className="text-sm text-purple-950/75 whitespace-pre-wrap">{t.description}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Transactions View */}
      {view === 'transactions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 glass-frosted-card p-6 rounded-3xl space-y-3.5 h-fit">
            <h3 className="font-black text-[#1e1b4b] text-base flex items-center gap-2">
              <Wallet className="w-4 h-4 text-purple-700" /> New Transaction
            </h3>
            <input
              type="number"
              placeholder="Amount (NPR) *"
              value={newTransaction.amount}
              onChange={(e) => setNewTransaction({ ...newTransaction, amount: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            />
            <select
              value={newTransaction.contactId}
              onChange={(e) => setNewTransaction({ ...newTransaction, contactId: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            >
              <option value="">Optional: Link Contact</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Description"
              value={newTransaction.description}
              onChange={(e) => setNewTransaction({ ...newTransaction, description: e.target.value })}
              className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
            />
            <Button onClick={handleSaveTransaction} className="w-full py-2.5">
              Add Transaction
            </Button>
          </div>

          <div className="lg:col-span-8 glass-frosted-card p-6 rounded-3xl space-y-3">
            <h3 className="font-black text-[#1e1b4b] text-base mb-2">Transaction History</h3>
            {filteredTransactions.length === 0 ? (
              <p className="text-sm text-purple-950/60 py-4">No transactions recorded yet.</p>
            ) : (
              filteredTransactions.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-4 rounded-2xl bg-white/65 border border-white/85 gap-3"
                >
                  <div>
                    <div className="font-bold text-[#1e1b4b] text-sm">
                      {t.description || 'Customer Payment'}
                    </div>
                    <div className="text-xs text-purple-950/60 mt-0.5">
                      {t.contact ? `${t.contact.name} • ` : ''}
                      {new Date(t.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="font-black text-[#1e1b4b]">
                      {t.currency || 'NPR'} {t.amount.toLocaleString()}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTransaction(t.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-500/15 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Reminder & Stay in Touch Views */}
      {(view === 'reminder' || view === 'stay-in-touch') && (() => {
        const isReminder = view === 'reminder';
        const items = (isReminder ? reminders : stayInTouch).filter(
          (r) =>
            !q ||
            r.title.toLowerCase().includes(q) ||
            (r.description || '').toLowerCase().includes(q)
        );
        const formState = isReminder ? newReminder : newStayInTouch;
        const setFormState = isReminder ? setNewReminder : setNewStayInTouch;

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 glass-frosted-card p-6 rounded-3xl space-y-3.5 h-fit">
              <h3 className="font-black text-[#1e1b4b] text-base">
                {isReminder ? 'Set a Reminder' : 'Schedule Follow-Up'}
              </h3>
              <input
                type="text"
                placeholder={isReminder ? 'Reminder Title *' : 'Contact Name / Topic *'}
                value={formState.title}
                onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
              />
              <select
                value={formState.contactId}
                onChange={(e) => setFormState({ ...formState, contactId: e.target.value })}
                className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
              >
                <option value="">Optional: Link Contact</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <textarea
                placeholder={isReminder ? 'Description' : 'Reason for follow-up'}
                value={formState.description}
                onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none min-h-[84px]"
              />
              <input
                type="date"
                value={formState.dueDate}
                onChange={(e) => setFormState({ ...formState, dueDate: e.target.value })}
                className="w-full bg-white/85 border border-white/95 rounded-xl p-3 text-sm outline-none"
              />
              <Button
                onClick={() => handleSaveReminder(isReminder ? 'REMINDER' : 'STAY_IN_TOUCH')}
                className="w-full py-2.5"
              >
                {isReminder ? 'Save Reminder' : 'Schedule Follow-Up'}
              </Button>
            </div>

            <div className="lg:col-span-8 glass-frosted-card p-6 rounded-3xl space-y-3">
              <h3 className="font-black text-[#1e1b4b] text-base mb-2">
                {isReminder ? 'Upcoming Reminders' : 'Stay In-Touch Schedule'}
              </h3>
              {items.length === 0 ? (
                <p className="text-sm text-purple-950/60 py-4">No scheduled items yet.</p>
              ) : (
                items.map((r) => {
                  const isOverdue =
                    r.status !== 'COMPLETED' && new Date(r.dueDate).getTime() < Date.now();
                  return (
                    <div
                      key={r.id}
                      className="p-4 rounded-2xl bg-white/65 border border-white/85 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-bold text-sm ${
                              r.status === 'COMPLETED'
                                ? 'text-purple-950/50 line-through'
                                : 'text-[#1e1b4b]'
                            }`}
                          >
                            {r.title}
                          </span>
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-500/20 to-rose-500/25 text-rose-800 border border-rose-400/40">
                              <AlertTriangle className="w-3 h-3" /> OVERDUE
                            </span>
                          )}
                        </div>
                        {r.description && (
                          <p className="text-xs text-purple-950/75">{r.description}</p>
                        )}
                        <div className="text-[11px] font-semibold text-purple-900/65 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(r.dueDate).toLocaleDateString()}
                          {r.contact ? ` • ${r.contact.name}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {r.status !== 'COMPLETED' ? (
                          <button
                            type="button"
                            onClick={() => markReminderComplete(r.id)}
                            className="text-xs bg-purple-700/12 hover:bg-purple-700 hover:text-white text-purple-900 font-bold py-1.5 px-3 rounded-xl transition-colors flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Done
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-purple-700/12 text-purple-900">
                            COMPLETED
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(r.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-500/15 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Customer 360 Profile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[150] flex justify-end bg-purple-950/35 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Customer 360 Timeline"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl h-full glass-frosted-card rounded-l-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between border-b border-purple-950/10 p-6 pb-4 shrink-0 bg-white/80 backdrop-blur-md">
              <div className="min-w-0 pr-3">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-800">
                  Customer 360° Timeline
                </span>
                <h2 className="text-2xl font-black text-[#1e1b4b] truncate">
                  {drawerData?.contact?.name || 'Loading...'}
                </h2>
                <p className="text-xs font-medium text-purple-950/70 mt-0.5 truncate">
                  {drawerData?.contact?.phone || ''} {drawerData?.contact?.email ? `• ${drawerData.contact.email}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {drawerData?.contact?.phone && (
                  <Button
                    size="sm"
                    onClick={() => handleClickToCall(drawerData.contact?.phone, drawerData.contact?.name)}
                    className="flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Call Now
                  </Button>
                )}
                <button
                  type="button"
                  aria-label="Close customer profile drawer"
                  title="Close (Esc)"
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-xl bg-purple-100/80 hover:bg-purple-200 text-purple-950 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 pt-5">
            {drawerLoading || !drawerData ? (
              <div className="py-12 text-center text-sm text-purple-950/60">Loading customer history...</div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-purple-900 mb-2">
                    Phone Calls &amp; Transcripts ({drawerData.calls.length})
                  </h3>
                  {drawerData.calls.length === 0 ? (
                    <p className="text-xs text-purple-950/60">No matched voice calls yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {drawerData.calls.map((c) => (
                        <div key={c.id} className="p-3.5 rounded-2xl bg-white/75 border border-white/90 space-y-1.5">
                          <div className="flex justify-between text-xs font-bold text-[#1e1b4b]">
                            <span>
                              {c.direction} • {c.durationSeconds}s
                            </span>
                            <span className="text-purple-800">{c.status}</span>
                          </div>
                          {c.summaryText && <p className="text-xs text-purple-950/80">{c.summaryText}</p>}
                          {c.transcriptText && (
                            <pre className="text-[11px] text-purple-950/70 bg-purple-50/70 p-2.5 rounded-xl whitespace-pre-wrap font-sans max-h-28 overflow-y-auto">
                              {c.transcriptText}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-purple-900 mb-2">
                    Notes ({drawerData.notes.length})
                  </h3>
                  <div className="space-y-2">
                    {drawerData.notes.map((n) => (
                      <div key={n.id} className="p-3 rounded-xl bg-white/70 border border-white/90 text-xs text-[#1e1b4b]">
                        {n.content}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-purple-900 mb-2">
                    Tickets ({drawerData.tickets.length}) &amp; Transactions ({drawerData.transactions.length})
                  </h3>
                  <div className="space-y-2">
                    {drawerData.tickets.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl bg-white/70 border border-white/90 flex justify-between text-xs">
                        <span className="font-bold text-[#1e1b4b]">{t.title}</span>
                        <span className="font-bold text-rose-700">{t.status}</span>
                      </div>
                    ))}
                    {drawerData.transactions.map((tx) => (
                      <div key={tx.id} className="p-3 rounded-xl bg-white/70 border border-white/90 flex justify-between text-xs">
                        <span>{tx.description || 'Payment'}</span>
                        <span className="font-black text-[#1e1b4b]">
                          {tx.currency} {tx.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

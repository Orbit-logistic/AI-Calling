'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ModuleItem {
  slug: string;
  label: string;
}

interface TeamMember {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  role: string;
  jobTitle: string | null;
  department: string | null;
  allowedModules: string[];
  restrictModules: boolean;
  createdAt: string;
}

interface PendingInvite {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  jobTitle: string;
  department: string | null;
  assignedRole: string;
  allowedModules: string[];
  restrictModules: boolean;
  activationCodeExpiresAt: string | null;
  createdAt: string;
}

const INDUSTRY_PRESETS: Array<{
  id: string;
  label: string;
  department: string;
  designations: string[];
}> = [
  {
    id: 'business',
    label: 'Business / Company',
    department: 'Corporate Office',
    designations: ['Receptionist', 'Accountant', 'Sales Executive', 'Support Agent', 'Office Manager', 'HR Coordinator'],
  },
  {
    id: 'school',
    label: 'School / College',
    department: 'Education & Academics',
    designations: ['Teacher', 'Principal', 'Admission Officer', 'Accountant', 'Front Desk', 'Coordinator'],
  },
  {
    id: 'hotel',
    label: 'Hotel / Restaurant',
    department: 'Hospitality & Front Desk',
    designations: ['Receptionist', 'Reservation Desk', 'Restaurant Manager', 'Concierge', 'Accountant', 'Host / Waitstaff'],
  },
  {
    id: 'bank',
    label: 'Bank / Finance',
    department: 'Banking & Finance',
    designations: ['Customer Service', 'Teller', 'Loan Officer', 'Relationship Manager', 'Branch Accountant', 'Compliance Desk'],
  },
  {
    id: 'healthcare',
    label: 'Hospital / Clinic',
    department: 'Healthcare Desk',
    designations: ['Front Desk Receptionist', 'Doctor Coordinator', 'Billing Accountant', 'Appointment Desk', 'Lab Support'],
  },
];

const ROLE_OPTIONS = [
  { value: 'SUPERVISOR', label: 'Supervisor / Manager', desc: 'Can manage operations & handle escalations in allowed modules' },
  { value: 'AGENT', label: 'Staff / Agent', desc: 'Standard operational access for assigned office duties' },
  { value: 'VIEWER', label: 'Viewer (Read-Only)', desc: 'View reports, logs & dashboards without modifying settings' },
  { value: 'ORGANIZATION_ADMIN', label: 'Co-Admin (Full Access)', desc: 'Full organization admin privileges including colleague management' },
];

const DEFAULT_MODULES: ModuleItem[] = [
  { slug: 'ai_cold_calling', label: 'AI Cold Calling' },
  { slug: 'customer_crm', label: 'Customer 360° CRM' },
  { slug: 'office_extensions', label: 'Smart Office Extensions' },
  { slug: 'call_flow', label: 'Visual Call Flow Studio' },
  { slug: 'ai_receptionist', label: 'AI Business Receptionist' },
  { slug: 'website_chatbot', label: 'Website Voice AI Chatbot' },
  { slug: 'ai_pbx', label: 'Nexus AI PBX System' },
  { slug: 'omnichannel', label: 'Omnichannel Inbox' },
];

export default function OrganizationTeamPage() {
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState('');
  const [currentUserId, setCurrentUserId] = useState('');
  const [unlockedModules, setUnlockedModules] = useState<string[]>([]);
  const [strictLock, setStrictLock] = useState(false);
  const [modulesCatalog, setModulesCatalog] = useState<ModuleItem[]>(DEFAULT_MODULES);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);

  const [showGuide, setShowGuide] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Add colleague form state
  const [selectedIndustry, setSelectedIndustry] = useState('business');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('Receptionist');
  const [department, setDepartment] = useState('Corporate Office');
  const [role, setRole] = useState('AGENT');
  const [restrictModules, setRestrictModules] = useState(true);
  const [selectedModules, setSelectedModules] = useState<string[]>(['customer_crm', 'office_extensions']);
  const [submitting, setSubmitting] = useState(false);

  // Edit member form state
  const [editRole, setEditRole] = useState('AGENT');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRestrictModules, setEditRestrictModules] = useState(false);
  const [editAllowedModules, setEditAllowedModules] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/org/team', { cache: 'no-store' });
      const data = await res.json();
      if (res.status === 403) {
        setForbiddenMsg(data.error || 'Only Organization Admins can manage colleagues.');
        return;
      }
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to load team members.' });
        return;
      }
      setForbiddenMsg(null);
      setOrganizationName(data.organization?.name || 'Your Organization');
      setCurrentUserId(data.currentUserId || '');
      setUnlockedModules(Array.isArray(data.unlockedModules) ? data.unlockedModules : []);
      setStrictLock(Boolean(data.strictLock));
      if (Array.isArray(data.modulesCatalog) && data.modulesCatalog.length > 0) {
        setModulesCatalog(data.modulesCatalog);
      }
      setMembers(Array.isArray(data.members) ? data.members : []);
      setPendingInvites(Array.isArray(data.pendingInvites) ? data.pendingInvites : []);
    } catch {
      setFeedback({ type: 'error', text: 'Network error while loading colleagues.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const activeIndustry = INDUSTRY_PRESETS.find((p) => p.id === selectedIndustry) || INDUSTRY_PRESETS[0];

  const handleIndustryChange = (industryId: string) => {
    setSelectedIndustry(industryId);
    const preset = INDUSTRY_PRESETS.find((p) => p.id === industryId);
    if (preset) {
      setDepartment(preset.department);
      setJobTitle(preset.designations[0] || '');
    }
  };

  const toggleModuleSelection = (slug: string, list: string[], setter: (v: string[]) => void) => {
    setter(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          jobTitle,
          department,
          role,
          restrictModules: role === 'ORGANIZATION_ADMIN' ? false : restrictModules,
          allowedModules: role === 'ORGANIZATION_ADMIN' ? [] : selectedModules,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not invite colleague.');
      }
      setFeedback({
        type: data.emailSent ? 'success' : 'error',
        text: data.message,
      });
      setShowInviteModal(false);
      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not invite colleague.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async (inviteId: string) => {
    setResendingId(inviteId);
    setFeedback(null);
    try {
      const res = await fetch('/api/org/team/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inviteId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resend OTP.');
      setFeedback({ type: 'success', text: data.message || 'A fresh OTP was sent.' });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to resend OTP.',
      });
    } finally {
      setResendingId(null);
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    if (!confirm('Cancel this pending colleague invitation?')) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/org/team/${encodeURIComponent(inviteId)}?kind=invite`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel invitation.');
      setFeedback({ type: 'success', text: 'Invitation cancelled.' });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to cancel invitation.',
      });
    }
  };

  const openEditMember = (member: TeamMember) => {
    setEditingMember(member);
    setEditRole(member.role);
    setEditJobTitle(member.jobTitle || '');
    setEditDepartment(member.department || '');
    setEditRestrictModules(member.restrictModules);
    setEditAllowedModules(
      member.allowedModules.length > 0
        ? member.allowedModules
        : unlockedModules.length > 0
        ? unlockedModules
        : ['customer_crm'],
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/org/team/${encodeURIComponent(editingMember.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: editRole,
          jobTitle: editJobTitle,
          department: editDepartment,
          restrictModules: editRole === 'ORGANIZATION_ADMIN' ? false : editRestrictModules,
          allowedModules: editRole === 'ORGANIZATION_ADMIN' ? [] : editAllowedModules,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update colleague.');
      setEditingMember(null);
      setFeedback({ type: 'success', text: 'Colleague access updated successfully.' });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update colleague.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRemoveMember = async (member: TeamMember) => {
    if (!confirm(`Remove ${member.name || member.email} from ${organizationName}?`)) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/org/team/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove colleague.');
      setFeedback({ type: 'success', text: data.message || 'Colleague removed.' });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove colleague.',
      });
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="crystal-glass-box rounded-3xl p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black text-[#1e1b4b]">Organization Admin Only</h1>
          <p className="text-sm font-medium text-purple-950/70">{forbiddenMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="crystal-glass-box rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shadow-lg shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl md:text-3xl font-black text-[#1e1b4b] tracking-tight">
                Colleagues &amp; Office Users
              </h1>
              {organizationName && (
                <span className="px-3 py-1 rounded-full bg-purple-100/90 border border-purple-200 text-purple-900 text-xs font-black inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  {organizationName}
                </span>
              )}
            </div>
            <p className="text-purple-950/70 text-sm font-medium mt-1">
              Add staff members (Accountant, Receptionist, Teacher, Teller, Manager, etc.), assign module access, and send 6-digit OTP activation emails.
            </p>
          </div>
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

          <Button
            onClick={() => {
              setFeedback(null);
              setShowInviteModal(true);
            }}
            className="bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black rounded-2xl px-5 py-2.5 shadow-lg inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Colleague</span>
          </Button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'text-emerald-900 bg-emerald-50/90 border-emerald-300'
              : 'text-rose-900 bg-rose-50/90 border-rose-300'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Shield className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* User Manual */}
      {showGuide && (
        <div className="crystal-glass-box rounded-3xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs border border-purple-300">
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">1. Pick Office Preset</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Select your organization type (Business, School/College, Hotel/Restaurant, Bank, Hospital) to quick-fill common staff designations or type any custom title.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">2. Assign Role &amp; Modules</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Choose whether the colleague is a Supervisor, Staff/Agent, Viewer, or Co-Admin, and pick exact modules (e.g. CRM only or Extensions + AI Receptionist) they may open.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">3. Email OTP Activation</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              Nexus AI automatically emails a 6-digit OTP and activation link to the colleague&apos;s inbox. They enter the OTP, create their own password, and log in directly to your workspace.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[#1e1b4b]">4. Live Access Control</div>
            <p className="text-purple-950/75 font-medium leading-relaxed">
              You can edit a colleague&apos;s designation, role, or allowed modules at any time, resend expired OTPs, or remove staff access instantly.
            </p>
          </div>
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="crystal-glass-box rounded-2xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-black text-[#1e1b4b]">{members.length}</div>
            <div className="text-xs font-bold text-purple-950/65 uppercase tracking-wider">Active Colleagues</div>
          </div>
        </div>
        <div className="crystal-glass-box rounded-2xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-black text-[#1e1b4b]">{pendingInvites.length}</div>
            <div className="text-xs font-bold text-purple-950/65 uppercase tracking-wider">Pending OTP Invites</div>
          </div>
        </div>
        <div className="crystal-glass-box rounded-2xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-black text-[#1e1b4b]">
              {strictLock ? unlockedModules.length : modulesCatalog.length}
            </div>
            <div className="text-xs font-bold text-purple-950/65 uppercase tracking-wider">Org Modules Available</div>
          </div>
        </div>
      </div>

      {/* Pending OTP Invitations */}
      {pendingInvites.length > 0 && (
        <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-600" />
              Pending OTP Invitations ({pendingInvites.length})
            </h2>
            <span className="text-xs font-semibold text-purple-950/60">
              Colleagues must verify their 6-digit email OTP within 15 minutes
            </span>
          </div>

          <div className="grid gap-3">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="rounded-2xl bg-white/70 border border-purple-200/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-[#1e1b4b]">
                      {invite.firstName} {invite.lastName}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold">
                      {invite.jobTitle}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                      {invite.assignedRole}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-purple-950/75 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> {invite.email}
                    </span>
                    {invite.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> {invite.phone}
                      </span>
                    )}
                    {invite.department && <span>Dept: {invite.department}</span>}
                  </div>
                  <div className="text-[11px] font-semibold text-purple-900/70">
                    Access:{' '}
                    {invite.assignedRole === 'ORGANIZATION_ADMIN' || !invite.restrictModules
                      ? 'Full Organization Access'
                      : invite.allowedModules
                          .map((slug) => modulesCatalog.find((m) => m.slug === slug)?.label || slug)
                          .join(', ')}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    onClick={() => handleResendOtp(invite.id)}
                    disabled={resendingId === invite.id}
                    className="bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold px-4 py-2 rounded-xl inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendingId === invite.id ? 'animate-spin' : ''}`} />
                    {resendingId === invite.id ? 'Sending...' : 'Resend OTP'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleCancelInvite(invite.id)}
                    className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200"
                    title="Cancel invitation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Colleagues Table */}
      <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
        <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
          <Users className="w-5 h-5 text-purple-700" />
          Active Colleagues ({members.length})
        </h2>

        {loading ? (
          <div className="py-10 text-center text-sm font-semibold text-purple-900/60">
            Loading colleagues...
          </div>
        ) : members.length === 0 ? (
          <div className="py-10 text-center text-sm font-semibold text-purple-900/60">
            No active colleagues yet. Click &ldquo;Add Colleague&rdquo; to invite your team.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-purple-200/70 text-[11px] font-black uppercase tracking-wider text-purple-950/60">
                  <th className="py-3 px-3">Colleague</th>
                  <th className="py-3 px-3">Designation / Dept</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Module Access</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-200/50">
                {members.map((member) => {
                  const isSelf = member.id === currentUserId;
                  return (
                    <tr key={member.id} className="hover:bg-white/40 transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-[#1e1b4b]">
                          {member.name || 'Unnamed User'}{' '}
                          {isSelf && (
                            <span className="ml-1 text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-black">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-purple-950/70">{member.email}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-[#1e1b4b] text-xs">
                          {member.jobTitle || (member.role === 'ORGANIZATION_ADMIN' ? 'Organization Admin' : 'Team Staff')}
                        </div>
                        {member.department && (
                          <div className="text-[11px] text-purple-950/60">{member.department}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                            member.role === 'ORGANIZATION_ADMIN'
                              ? 'bg-purple-100 text-purple-800'
                              : member.role === 'SUPERVISOR'
                              ? 'bg-indigo-100 text-indigo-800'
                              : member.role === 'AGENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {member.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 max-w-xs">
                        {member.role === 'ORGANIZATION_ADMIN' || !member.restrictModules ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5" /> Full Org Access
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {member.allowedModules.map((slug) => (
                              <span
                                key={slug}
                                className="px-2 py-0.5 rounded-md bg-white/80 border border-purple-200 text-[10px] font-bold text-purple-900"
                              >
                                {modulesCatalog.find((m) => m.slug === slug)?.label || slug}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditMember(member)}
                            className="p-2 rounded-xl bg-white/80 hover:bg-purple-100 text-purple-800 border border-purple-200"
                            title="Edit role & module access"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member)}
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200"
                              title="Remove colleague"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Colleague Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm overflow-y-auto">
          <div className="crystal-glass-box bg-white/95 rounded-3xl p-6 md:p-7 w-full max-w-2xl shadow-2xl border border-purple-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xl font-black text-[#1e1b4b] flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-purple-700" />
                  Add Colleague &amp; Send Email OTP
                </h3>
                <p className="text-xs font-medium text-purple-950/65 mt-0.5">
                  Assign office designation, access role, and permitted modules. A 6-digit OTP will be emailed immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p-2 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              {/* Industry Preset Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-purple-950/75">
                  Organization Type (Quick Designation Presets)
                </label>
                <div className="flex flex-wrap gap-2">
                  {INDUSTRY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleIndustryChange(preset.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        selectedIndustry === preset.id
                          ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                          : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Sita"
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Sharma"
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">Colleague Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@company.com"
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">Phone (Optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+977 98..."
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                  />
                </div>
              </div>

              {/* Designation + Quick Chips */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-purple-950/80 mb-1">
                      Designation / Office Post *
                    </label>
                    <input
                      type="text"
                      required
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="Accountant, Receptionist, Teacher..."
                      className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-purple-950/80 mb-1">Department</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Accounts, Front Desk, Academics..."
                      className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeIndustry.designations.map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => setJobTitle(title)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        jobTitle === title
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Access Role */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-purple-950/80">Permission Level (Role)</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.desc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Module Access */}
              {role !== 'ORGANIZATION_ADMIN' && (
                <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#1e1b4b]">Module Access Control</span>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setRestrictModules(false)}
                        className={`px-3 py-1 rounded-lg ${
                          !restrictModules ? 'bg-purple-700 text-white' : 'bg-white text-purple-900 border border-purple-200'
                        }`}
                      >
                        Full Org Access
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestrictModules(true)}
                        className={`px-3 py-1 rounded-lg ${
                          restrictModules ? 'bg-purple-700 text-white' : 'bg-white text-purple-900 border border-purple-200'
                        }`}
                      >
                        Custom Modules
                      </button>
                    </div>
                  </div>

                  {restrictModules && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {modulesCatalog.map((mod) => {
                        const checked = selectedModules.includes(mod.slug);
                        const orgLocked = strictLock && !unlockedModules.includes(mod.slug);
                        return (
                          <label
                            key={mod.slug}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-bold ${
                              checked
                                ? 'bg-white border-purple-500 text-[#1e1b4b] shadow-sm'
                                : 'bg-white/60 border-purple-200/70 text-purple-950/75'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModuleSelection(mod.slug, selectedModules, setSelectedModules)}
                                className="accent-purple-700 w-4 h-4"
                              />
                              {mod.label}
                            </span>
                            {orgLocked && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                Org Locked
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold px-5 py-2.5 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black px-6 py-2.5 rounded-xl shadow-lg inline-flex items-center gap-2"
                >
                  <Mail className="w-4 h-4" />
                  <span>{submitting ? 'Sending OTP...' : 'Add & Send OTP Invite'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Colleague Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm overflow-y-auto">
          <div className="crystal-glass-box bg-white/95 rounded-3xl p-6 w-full max-w-xl shadow-2xl border border-purple-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-purple-700" />
                Edit Access: {editingMember.name || editingMember.email}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-2 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">Designation / Post</label>
                  <input
                    type="text"
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-purple-950/80 mb-1">Department</label>
                  <input
                    type="text"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-purple-950/80 mb-1">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {editRole !== 'ORGANIZATION_ADMIN' && (
                <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#1e1b4b]">Allowed Modules</span>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setEditRestrictModules(false)}
                        className={`px-3 py-1 rounded-lg ${
                          !editRestrictModules
                            ? 'bg-purple-700 text-white'
                            : 'bg-white text-purple-900 border border-purple-200'
                        }`}
                      >
                        Full Org Access
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditRestrictModules(true)}
                        className={`px-3 py-1 rounded-lg ${
                          editRestrictModules
                            ? 'bg-purple-700 text-white'
                            : 'bg-white text-purple-900 border border-purple-200'
                        }`}
                      >
                        Custom Modules
                      </button>
                    </div>
                  </div>

                  {editRestrictModules && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {modulesCatalog.map((mod) => {
                        const checked = editAllowedModules.includes(mod.slug);
                        return (
                          <label
                            key={mod.slug}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-bold ${
                              checked
                                ? 'bg-white border-purple-500 text-[#1e1b4b]'
                                : 'bg-white/60 border-purple-200/70 text-purple-950/75'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleModuleSelection(mod.slug, editAllowedModules, setEditAllowedModules)
                              }
                              className="accent-purple-700 w-4 h-4"
                            />
                            {mod.label}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold px-5 py-2.5 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingEdit}
                  className="bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black px-6 py-2.5 rounded-xl shadow-lg"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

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
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Tags,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/Button';
import {
  INDUSTRY_CONFIG,
  INDUSTRY_TYPES,
  type IndustryType,
} from '@/lib/crm/industryConfig';
import {
  CRM_PERMISSIONS,
  suggestPermissionsForRoleDept,
  type PermissionOption,
} from '@/lib/crm/permissions';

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
  allowedPermissions: string[];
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
  allowedPermissions: string[];
  restrictModules: boolean;
  activationCodeExpiresAt: string | null;
  createdAt: string;
}

interface RoutingRuleItem {
  id: string;
  departmentName: string;
  keywordsJson: string[] | unknown;
  wardOrBranch?: string | null;
  assigneeUserId?: string | null;
  priorityDefault: 'low' | 'medium' | 'high' | 'urgent';
  pbxExtension?: string | null;
  notifyEmail?: string | null;
  notifyWhatsapp?: string | null;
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
  const [orgIndustry, setOrgIndustry] = useState<IndustryType>('others');
  const [orgSlaHours, setOrgSlaHours] = useState<number>(24);
  const [departments, setDepartments] = useState<string[]>([]);
  const [routingRules, setRoutingRules] = useState<RoutingRuleItem[]>([]);

  const [showGuide, setShowGuide] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);

  // Add/Edit Department modal state
  const [deptNameInput, setDeptNameInput] = useState('');
  const [deptKeywordsInput, setDeptKeywordsInput] = useState('');
  const [deptPriorityInput, setDeptPriorityInput] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [deptExtInput, setDeptExtInput] = useState('');
  const [deptNotifyEmailInput, setDeptNotifyEmailInput] = useState('');
  const [deptNotifyWaInput, setDeptNotifyWaInput] = useState('');
  const [deptAssigneeInput, setDeptAssigneeInput] = useState('');
  const [savingDept, setSavingDept] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Add colleague form state
  const [selectedIndustry, setSelectedIndustry] = useState('business');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('Receptionist');
  const [department, setDepartment] = useState('General Desk');
  const [customDepartment, setCustomDepartment] = useState('');
  const [role, setRole] = useState('AGENT');
  const [restrictModules, setRestrictModules] = useState(true);
  const [selectedModules, setSelectedModules] = useState<string[]>(['customer_crm', 'office_extensions']);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(
    suggestPermissionsForRoleDept({ role: 'AGENT', department: 'Reception', industryType: 'others' })
  );
  const [submitting, setSubmitting] = useState(false);

  // Edit member form state
  const [editRole, setEditRole] = useState('AGENT');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRestrictModules, setEditRestrictModules] = useState(false);
  const [editAllowedModules, setEditAllowedModules] = useState<string[]>([]);
  const [editAllowedPermissions, setEditAllowedPermissions] = useState<string[]>([]);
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
      const effIndustry = (data.organization?.effectiveIndustry || 'others') as IndustryType;
      setOrgIndustry(effIndustry);
      setOrgSlaHours(Number(data.organization?.slaHours || 24));
      const deptList = Array.isArray(data.departments)
        ? data.departments
        : INDUSTRY_CONFIG[effIndustry]?.defaultDepartments || ['General Desk'];
      setDepartments(deptList);
      setRoutingRules(Array.isArray(data.routingRules) ? data.routingRules : []);
      if (deptList.length > 0 && (!department || department === 'General Desk')) {
        setDepartment(deptList[0]);
      }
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

  useEffect(() => {
    if (!showInviteModal && !editingMember && !showDeptModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowInviteModal(false);
        setEditingMember(null);
        setShowDeptModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showInviteModal, editingMember, showDeptModal]);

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
      const effectiveDept = department === '__CUSTOM__' ? customDepartment.trim() : department;
      const res = await fetch('/api/org/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          jobTitle,
          department: effectiveDept,
          role,
          restrictModules: role === 'ORGANIZATION_ADMIN' ? false : restrictModules,
          allowedModules: role === 'ORGANIZATION_ADMIN' ? [] : selectedModules,
          allowedPermissions: role === 'ORGANIZATION_ADMIN' ? [] : selectedPermissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not invite user.');
      }
      // Also ensure custom department exists in routing rules if newly typed
      if (department === '__CUSTOM__' && effectiveDept) {
        await fetch('/api/crm/routing-rules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            departmentName: effectiveDept,
            keywords: [effectiveDept.toLowerCase()],
            priorityDefault: 'medium',
          }),
        }).catch(() => {});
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
      setCustomDepartment('');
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
    setEditAllowedPermissions(
      Array.isArray(member.allowedPermissions) && member.allowedPermissions.length > 0
        ? member.allowedPermissions
        : suggestPermissionsForRoleDept({
            role: member.role,
            department: member.department || '',
            jobTitle: member.jobTitle || '',
            industryType: orgIndustry,
          })
    );
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptNameInput.trim()) return;
    setSavingDept(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/crm/routing-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          departmentName: deptNameInput.trim(),
          keywords: deptKeywordsInput,
          priorityDefault: deptPriorityInput,
          pbxExtension: deptExtInput.trim() || null,
          notifyEmail: deptNotifyEmailInput.trim() || null,
          notifyWhatsapp: deptNotifyWaInput.trim() || null,
          assigneeUserId: deptAssigneeInput || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save department.');
      setShowDeptModal(false);
      setDeptNameInput('');
      setDeptKeywordsInput('');
      setDeptExtInput('');
      setDeptNotifyEmailInput('');
      setDeptNotifyWaInput('');
      setDeptAssigneeInput('');
      setFeedback({ type: 'success', text: `Department "${deptNameInput.trim()}" saved.` });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save department.',
      });
    } finally {
      setSavingDept(false);
    }
  };

  const handleSeedSectorDepartments = async (nextIndustry?: IndustryType) => {
    setFeedback(null);
    try {
      const res = await fetch('/api/crm/routing-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'seed_sector_defaults',
          industryType: nextIndustry || orgIndustry,
          slaHours: orgSlaHours,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to seed sector departments.');
      setFeedback({
        type: 'success',
        text: `Sector departments synced (${json.seededCount ?? 0} newly added).`,
      });
      await loadTeam();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to sync sector departments.',
      });
    }
  };

  const handleDeleteRule = async (id: string, name: string) => {
    if (!confirm(`Delete routing rule for department "${name}"?`)) return;
    const res = await fetch(`/api/crm/routing-rules?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setFeedback({ type: 'success', text: `Removed department rule "${name}".` });
      await loadTeam();
    }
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
          allowedPermissions: editRole === 'ORGANIZATION_ADMIN' ? [] : editAllowedPermissions,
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
                Users &amp; Departments
              </h1>
              {organizationName && (
                <span className="px-3 py-1 rounded-full bg-purple-100/90 border border-purple-200 text-purple-900 text-xs font-black inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  {organizationName}
                </span>
              )}
              <span className="px-3 py-1 rounded-full bg-indigo-100/90 border border-indigo-200 text-indigo-900 text-xs font-bold">
                {INDUSTRY_CONFIG[orgIndustry]?.label || 'Others'}
              </span>
            </div>
            <p className="text-purple-950/70 text-sm font-medium mt-1">
              Create custom departments with AI keyword routing, add users with mobile &amp; email, and assign granular CRM report authorities.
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
              setShowDeptModal(true);
            }}
            className="bg-white hover:bg-purple-50 text-purple-900 border border-purple-300 text-xs font-black rounded-2xl px-4 py-2.5 shadow-sm inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Department</span>
          </Button>

          <Button
            onClick={() => {
              setFeedback(null);
              setShowInviteModal(true);
            }}
            className="bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black rounded-2xl px-5 py-2.5 shadow-lg inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add User</span>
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

      {/* Departments & Auto-Routing Rules Panel */}
      <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
              <Tags className="w-5 h-5 text-purple-700" />
              Organization Departments &amp; AI Call Routing ({departments.length})
            </h2>
            <p className="text-xs font-medium text-purple-950/65 mt-0.5">
              Define departments for your sector, set call routing keywords, PBX extensions &amp; default SLA hours.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Organization industry sector"
              value={orgIndustry}
              onChange={(e) => {
                const next = e.target.value as IndustryType;
                setOrgIndustry(next);
                void handleSeedSectorDepartments(next);
              }}
              className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-bold text-[#1e1b4b]"
            >
              {INDUSTRY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {INDUSTRY_CONFIG[t].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleSeedSectorDepartments(orgIndustry)}
              className="px-3 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-xs font-bold text-purple-900"
            >
              Load Sector Defaults
            </button>

            <button
              type="button"
              onClick={() => {
                setDeptNameInput('');
                setDeptKeywordsInput('');
                setDeptPriorityInput('medium');
                setDeptExtInput('');
                setDeptNotifyEmailInput('');
                setDeptNotifyWaInput('');
                setDeptAssigneeInput('');
                setShowDeptModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Department
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {departments.map((dept) => {
            const rule = routingRules.find(
              (r) => r.departmentName.toLowerCase() === dept.toLowerCase()
            );
            const keywords = Array.isArray(rule?.keywordsJson)
              ? (rule.keywordsJson as string[])
              : [];
            return (
              <div
                key={dept}
                className="rounded-2xl bg-white/75 border border-purple-200/80 p-3.5 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-sm text-[#1e1b4b] truncate">{dept}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        rule?.priorityDefault === 'urgent'
                          ? 'bg-rose-100 text-rose-800'
                          : rule?.priorityDefault === 'high'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {rule?.priorityDefault || 'default'}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-purple-950/70">
                    {keywords.length > 0 ? `Keywords: ${keywords.join(', ')}` : 'Sector default department (no keywords yet)'}
                  </div>
                  {(rule?.pbxExtension || rule?.notifyEmail) && (
                    <div className="text-[10px] font-mono text-purple-900/75">
                      {rule.pbxExtension ? `Ext: ${rule.pbxExtension} ` : ''}
                      {rule.notifyEmail ? `• ${rule.notifyEmail}` : ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDeptNameInput(dept);
                      setDeptKeywordsInput(keywords.join(', '));
                      setDeptPriorityInput(rule?.priorityDefault || 'medium');
                      setDeptExtInput(rule?.pbxExtension || '');
                      setDeptNotifyEmailInput(rule?.notifyEmail || '');
                      setDeptNotifyWaInput(rule?.notifyWhatsapp || '');
                      setDeptAssigneeInput(rule?.assigneeUserId || '');
                      setShowDeptModal(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-[11px] font-bold text-purple-900"
                  >
                    Configure
                  </button>
                  {rule && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRule(rule.id, rule.departmentName)}
                      aria-label={`Delete ${rule.departmentName}`}
                      className="p-1 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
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
                          <div className="space-y-1">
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
                            {Array.isArray(member.allowedPermissions) && member.allowedPermissions.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {member.allowedPermissions.map((perm) => (
                                  <span
                                    key={perm}
                                    className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-800"
                                  >
                                    {CRM_PERMISSIONS.find((p) => p.key === perm)?.label || perm}
                                  </span>
                                ))}
                              </div>
                            )}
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowInviteModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Colleague and Send Email OTP"
            className="crystal-glass-box bg-white/95 rounded-3xl w-full max-w-2xl shadow-2xl border border-purple-200 max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between p-6 md:px-7 pb-4 border-b border-purple-100 shrink-0">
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
                aria-label="Close add colleague dialog"
                onClick={() => setShowInviteModal(false)}
                className="p-2 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="flex-1 min-h-0 overflow-y-auto p-6 md:px-7 pt-4 space-y-4">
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
                      onChange={(e) => {
                        const val = e.target.value;
                        setJobTitle(val);
                        setSelectedPermissions(
                          suggestPermissionsForRoleDept({
                            role,
                            department: department === '__CUSTOM__' ? customDepartment : department,
                            jobTitle: val,
                            industryType: orgIndustry,
                          })
                        );
                      }}
                      placeholder="OPD Desk, Sales, Dispatch, Receptionist..."
                      className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-dept-select" className="block text-xs font-bold text-purple-950/80 mb-1">
                      Department / Section *
                    </label>
                    <select
                      id="invite-dept-select"
                      value={department}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDepartment(val);
                        if (val !== '__CUSTOM__') {
                          setSelectedPermissions(
                            suggestPermissionsForRoleDept({
                              role,
                              department: val,
                              jobTitle,
                              industryType: orgIndustry,
                            })
                          );
                        }
                      }}
                      className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none focus:ring-2 focus:ring-purple-500/35"
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Custom Department...</option>
                    </select>
                    {department === '__CUSTOM__' && (
                      <input
                        type="text"
                        required
                        value={customDepartment}
                        onChange={(e) => setCustomDepartment(e.target.value)}
                        placeholder="Enter new department name"
                        className="mt-2 w-full rounded-xl border border-purple-300 bg-white px-3 py-2 text-xs text-[#1e1b4b]"
                      />
                    )}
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
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setRole(nextRole);
                    setSelectedPermissions(
                      suggestPermissionsForRoleDept({
                        role: nextRole,
                        department: department === '__CUSTOM__' ? customDepartment : department,
                        jobTitle,
                        industryType: orgIndustry,
                      })
                    );
                  }}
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

                  {/* Granular CRM Report & Action Authority Checkboxes */}
                  <div className="pt-3 border-t border-purple-200/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#1e1b4b]">
                        Granular CRM Report &amp; Department Authorities
                      </span>
                      <span className="text-[10px] font-semibold text-purple-900/70">
                        Auto-suggested by Dept/Role — customize anytime
                      </span>
                    </div>
                    {(['scope', 'report', 'action'] as PermissionOption['category'][]).map((cat) => (
                      <div key={cat} className="space-y-1.5">
                        <div className="text-[10px] font-black uppercase tracking-wider text-purple-900/65">
                          {cat === 'scope'
                            ? 'Department Scope'
                            : cat === 'report'
                              ? 'CRM Reports & Queues Allowed'
                              : 'Allowed Actions'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {CRM_PERMISSIONS.filter((p) => p.category === cat).map((perm) => {
                            const checked = selectedPermissions.includes(perm.key);
                            return (
                              <label
                                key={perm.key}
                                title={perm.desc}
                                className={`flex items-start gap-2 p-2 rounded-xl border cursor-pointer text-[11px] font-bold ${
                                  checked
                                    ? 'bg-emerald-50/90 border-emerald-400 text-[#1e1b4b]'
                                    : 'bg-white/70 border-purple-200/70 text-purple-950/75'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleModuleSelection(perm.key, selectedPermissions, setSelectedPermissions)
                                  }
                                  className="accent-emerald-700 w-3.5 h-3.5 mt-0.5 shrink-0"
                                />
                                <span>
                                  <span className="block">{perm.label}</span>
                                  <span className="block text-[10px] font-normal text-purple-950/60">
                                    {perm.desc}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingMember(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit Access for ${editingMember.name || editingMember.email}`}
            className="crystal-glass-box bg-white/95 rounded-3xl w-full max-w-xl shadow-2xl border border-purple-200 max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between p-6 pb-4 border-b border-purple-100 shrink-0">
              <h3 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-purple-700" />
                Edit Access: {editingMember.name || editingMember.email}
              </h3>
              <button
                type="button"
                aria-label="Close edit colleague dialog"
                onClick={() => setEditingMember(null)}
                className="p-2 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 min-h-0 overflow-y-auto p-6 pt-4 space-y-4">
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
                  <label htmlFor="edit-dept-select" className="block text-xs font-bold text-purple-950/80 mb-1">
                    Department
                  </label>
                  <select
                    id="edit-dept-select"
                    value={departments.includes(editDepartment) ? editDepartment : '__OTHER__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__OTHER__') setEditDepartment(val);
                    }}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] outline-none"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                    {!departments.includes(editDepartment) && editDepartment && (
                      <option value="__OTHER__">{editDepartment}</option>
                    )}
                  </select>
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

                  {/* Edit Granular CRM Report & Action Authorities */}
                  <div className="pt-3 border-t border-purple-200/70 space-y-2">
                    <span className="block text-xs font-black text-[#1e1b4b]">
                      Granular CRM Report &amp; Department Authorities
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {CRM_PERMISSIONS.map((perm) => {
                        const checked = editAllowedPermissions.includes(perm.key);
                        return (
                          <label
                            key={perm.key}
                            title={perm.desc}
                            className={`flex items-start gap-2 p-2 rounded-xl border cursor-pointer text-[11px] font-bold ${
                              checked
                                ? 'bg-emerald-50/90 border-emerald-400 text-[#1e1b4b]'
                                : 'bg-white/70 border-purple-200/70 text-purple-950/75'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleModuleSelection(
                                  perm.key,
                                  editAllowedPermissions,
                                  setEditAllowedPermissions
                                )
                              }
                              className="accent-emerald-700 w-3.5 h-3.5 mt-0.5 shrink-0"
                            />
                            <span>{perm.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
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
      {/* Add / Configure Department Modal */}
      {showDeptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDeptModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add or Configure Department"
            className="crystal-glass-box bg-white/95 rounded-3xl w-full max-w-lg shadow-2xl border border-purple-200 max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between p-6 pb-4 border-b border-purple-100 shrink-0">
              <h3 className="text-lg font-black text-[#1e1b4b] flex items-center gap-2">
                <Tags className="w-5 h-5 text-purple-700" />
                Add / Configure Department
              </h3>
              <button
                type="button"
                aria-label="Close department dialog"
                onClick={() => setShowDeptModal(false)}
                className="p-2 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDepartment} className="flex-1 min-h-0 overflow-y-auto p-6 pt-4 space-y-3.5">
              <div>
                <label htmlFor="dept-name" className="block text-xs font-bold text-purple-950/80 mb-1">
                  Department / Section Name *
                </label>
                <input
                  id="dept-name"
                  type="text"
                  required
                  value={deptNameInput}
                  onChange={(e) => setDeptNameInput(e.target.value)}
                  placeholder="e.g. OPD/Appointments, Dispatch/Courier, राजस्व शाखा..."
                  className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b]"
                />
              </div>

              <div>
                <label htmlFor="dept-keywords" className="block text-xs font-bold text-purple-950/80 mb-1">
                  AI Call Routing Keywords (comma-separated)
                </label>
                <input
                  id="dept-keywords"
                  type="text"
                  value={deptKeywordsInput}
                  onChange={(e) => setDeptKeywordsInput(e.target.value)}
                  placeholder="e.g. tax, राजस्व, मालपोत, receipt"
                  className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-sm text-[#1e1b4b]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dept-priority" className="block text-xs font-bold text-purple-950/80 mb-1">
                    Default Priority
                  </label>
                  <select
                    id="dept-priority"
                    value={deptPriorityInput}
                    onChange={(e) =>
                      setDeptPriorityInput(e.target.value as 'low' | 'medium' | 'high' | 'urgent')
                    }
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm font-bold text-[#1e1b4b]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High (8h SLA)</option>
                    <option value="urgent">Urgent (4h SLA)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="dept-ext" className="block text-xs font-bold text-purple-950/80 mb-1">
                    PBX Extension (Optional)
                  </label>
                  <input
                    id="dept-ext"
                    type="text"
                    value={deptExtInput}
                    onChange={(e) => setDeptExtInput(e.target.value)}
                    placeholder="e.g. 102"
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-[#1e1b4b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dept-email" className="block text-xs font-bold text-purple-950/80 mb-1">
                    Notify Email (Alerts)
                  </label>
                  <input
                    id="dept-email"
                    type="email"
                    value={deptNotifyEmailInput}
                    onChange={(e) => setDeptNotifyEmailInput(e.target.value)}
                    placeholder="dept@organization.com"
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-[#1e1b4b]"
                  />
                </div>

                <div>
                  <label htmlFor="dept-wa" className="block text-xs font-bold text-purple-950/80 mb-1">
                    Notify WhatsApp
                  </label>
                  <input
                    id="dept-wa"
                    type="text"
                    value={deptNotifyWaInput}
                    onChange={(e) => setDeptNotifyWaInput(e.target.value)}
                    placeholder="+977 98..."
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-[#1e1b4b]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="dept-assignee" className="block text-xs font-bold text-purple-950/80 mb-1">
                  Default Staff Assignee
                </label>
                <select
                  id="dept-assignee"
                  value={deptAssigneeInput}
                  onChange={(e) => setDeptAssigneeInput(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-[#1e1b4b]"
                >
                  <option value="">Unassigned (Department Queue)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name || m.email} ({m.department || m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setShowDeptModal(false)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold px-4 py-2 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingDept}
                  className="bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black px-5 py-2 rounded-xl shadow"
                >
                  {savingDept ? 'Saving...' : 'Save Department'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

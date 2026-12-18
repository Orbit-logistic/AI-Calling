'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { Building, Globe, Mail, Phone, CheckCircle2, XCircle, Users, Edit, Trash2, X, Settings, Copy, Check } from 'lucide-react';
import ApproveUserModal, { type ApproveModalResult, type PendingUserItem } from './ApproveUserModal';

interface ActiveUserItem {
  id: string;
  name: string | null;
  email: string;
  role: string;
  organizationId: string | null;
  organization?: { name: string } | null;
  createdAt: string;
}

interface ApprovedUserItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  companyName: string;
}

export default function NewUsersPage() {
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'active'>('pending');
  const [pendingUsers, setPendingUsers] = useState<PendingUserItem[]>([]);
  const [approvedUsers, setApprovedUsers] = useState<ApprovedUserItem[]>([]);
  const [activeUsers, setActiveUsers] = useState<ActiveUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [smtpChecking, setSmtpChecking] = useState(false);
  const [smtpMessage, setSmtpMessage] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [manualFallback, setManualFallback] = useState<{
    email?: string;
    name?: string;
    code: string;
    activationUrl: string;
  } | null>(null);
  const [copiedFallback, setCopiedFallback] = useState(false);

  // Super Admin SMTP Settings Drawer/Panel (Option B)
  const [showSmtpPanel, setShowSmtpPanel] = useState(false);
  const [smtpSource, setSmtpSource] = useState<'database' | 'env' | 'unconfigured'>('env');
  const [smtpHasPassword, setSmtpHasPassword] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpForm, setSmtpForm] = useState({
    host: 'smtp.gmail.com',
    port: '587',
    user: 'nexusaicall@gmail.com',
    fromEmail: 'nexusaicall@gmail.com',
    password: '',
  });

  // Edit Modal State
  const [editingUser, setEditingUser] = useState<ActiveUserItem | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editOrgId, setEditOrgId] = useState('');

  const [approvingUser, setApprovingUser] = useState<PendingUserItem | null>(null);

  const loadUsers = useCallback(async () => {
    const [resPending, resActive] = await Promise.all([
      fetch('/api/admin/new-users'),
      fetch('/api/admin/users'),
    ]);
    if (resPending.ok) {
      const data = await resPending.json();
      setPendingUsers(data.users || []);
      setApprovedUsers(data.approvedUsers || []);
    }
    if (resActive.ok) {
      const data = await resActive.json();
      setActiveUsers(data.users || []);
    }
    setLoading(false);
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    await loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/admin/new-users'),
      fetch('/api/admin/users'),
      fetch('/api/admin/smtp-config'),
    ])
      .then(async ([resPending, resActive, resSmtp]) => {
        if (!active) return;
        if (resPending.ok) {
          const data = await resPending.json();
          if (active) {
            setPendingUsers(data.users || []);
            setApprovedUsers(data.approvedUsers || []);
          }
        }
        if (resActive.ok) {
          const data = await resActive.json();
          if (active) setActiveUsers(data.users || []);
        }
        if (resSmtp.ok) {
          const smtpData = await resSmtp.json();
          if (active && smtpData?.config) {
            setSmtpSource(smtpData.config.source || 'env');
            setSmtpHasPassword(Boolean(smtpData.config.hasPassword));
            setSmtpForm((prev) => ({
              ...prev,
              host: smtpData.config.host || prev.host,
              port: String(smtpData.config.port || 587),
              user: smtpData.config.user || prev.user,
              fromEmail: smtpData.config.fromEmail || smtpData.config.user || prev.fromEmail,
            }));
          }
        }
        if (active) setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editingUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingUser]);

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const res = await fetch(`/api/admin/users/${editingUser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: editRole, organizationId: editOrgId || null })
    });
    if (res.ok) {
      setEditingUser(null);
      setActionNotice({ type: 'ok', text: 'User role updated successfully.' });
      fetchUsers();
    } else {
      setActionNotice({ type: 'err', text: 'Error updating user.' });
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm("Are you sure you want to delete this user? This cannot be undone.")) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setActionNotice({ type: 'ok', text: 'User deleted.' });
      fetchUsers();
    }
  };

  const handleRejectPending = async (id: string) => {
    const res = await fetch(`/api/admin/new-users?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
      setActionNotice({ type: 'ok', text: 'Pending registration rejected.' });
    } else {
      setActionNotice({ type: 'err', text: 'Failed to reject request.' });
    }
  };

  const handleClearTestProbes = async () => {
    if (!confirm('Remove all @example.com / probe test requests?')) return;
    const res = await fetch('/api/admin/new-users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bulkRejectTestProbes: true }),
    });
    if (res.ok) {
      void loadUsers();
    }
  };

  const handleResendActivationCode = async (user: ApprovedUserItem) => {
    setResendingId(user.id);
    setActionNotice(null);
    setManualFallback(null);
    try {
      const response = await fetch('/api/admin/new-users/resend-activation-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.manualFallback) {
          setManualFallback({
            email: user.email,
            name: `${user.firstName} ${user.lastName}`.trim(),
            code: result.manualFallback.code,
            activationUrl: result.manualFallback.activationUrl,
          });
        }
        throw new Error(result.error || 'Could not send activation code.');
      }
      setActionNotice({ type: 'ok', text: result.message || 'A new activation code was sent.' });
    } catch (error) {
      setActionNotice({
        type: 'warn',
        text: error instanceof Error ? error.message : 'Could not send activation code.',
      });
    } finally {
      setResendingId(null);
    }
  };

  const handleSaveSmtpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpSaving(true);
    setSmtpMessage('');
    try {
      const res = await fetch('/api/admin/smtp-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: smtpForm.host,
          port: Number(smtpForm.port) || 587,
          user: smtpForm.user,
          fromEmail: smtpForm.fromEmail,
          password: smtpForm.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save SMTP settings.');
      }
      setSmtpSource('database');
      setSmtpHasPassword(true);
      setSmtpForm((prev) => ({ ...prev, password: '' }));
      setSmtpMessage(data.message || 'SMTP settings saved.');
    } catch (err) {
      setSmtpMessage(err instanceof Error ? err.message : 'Could not save SMTP settings.');
    } finally {
      setSmtpSaving(false);
    }
  };

  const handleResetSmtpConfig = async () => {
    setSmtpSaving(true);
    setSmtpMessage('');
    try {
      const res = await fetch('/api/admin/smtp-config', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reset SMTP settings.');
      const refresh = await fetch('/api/admin/smtp-config').then((r) => (r.ok ? r.json() : null));
      if (refresh?.config) {
        setSmtpSource(refresh.config.source || 'env');
        setSmtpHasPassword(Boolean(refresh.config.hasPassword));
        setSmtpForm({
          host: refresh.config.host || 'smtp.gmail.com',
          port: String(refresh.config.port || 587),
          user: refresh.config.user || '',
          fromEmail: refresh.config.fromEmail || '',
          password: '',
        });
      }
      setSmtpMessage(data.message || 'Reverted to .env SMTP configuration.');
    } catch (err) {
      setSmtpMessage(err instanceof Error ? err.message : 'Could not reset SMTP settings.');
    } finally {
      setSmtpSaving(false);
    }
  };

  const handleCopyFallback = async () => {
    if (!manualFallback) return;
    const text = `Nexus AI Activation\nLink: ${manualFallback.activationUrl}\nOTP Code: ${manualFallback.code}`;
    await navigator.clipboard.writeText(text);
    setCopiedFallback(true);
    setTimeout(() => setCopiedFallback(false), 2500);
  };

  const handleTestSmtp = async () => {
    setSmtpChecking(true);
    setSmtpMessage('');
    try {
      const response = await fetch('/api/admin/test-smtp');
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        const code = typeof result.code === 'string' ? ` (${result.code})` : '';
        throw new Error(`${result.error || 'Gmail SMTP check failed.'}${code}`);
      }
      setSmtpMessage('Gmail SMTP login verified. Use the test email form to send a message.');
    } catch (error) {
      setSmtpMessage(error instanceof Error ? error.message : 'Gmail SMTP check failed.');
    } finally {
      setSmtpChecking(false);
    }
  };

  const handleSendTestEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTestEmailSending(true);
    setSmtpMessage('');
    try {
      const response = await fetch('/api/admin/test-smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail }),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        const code = typeof result.code === 'string' ? ` (${result.code})` : '';
        throw new Error(`${result.error || 'Could not send the test email.'}${code}`);
      }
      setSmtpMessage(result.message || 'Test email sent.');
    } catch (error) {
      setSmtpMessage(error instanceof Error ? error.message : 'Could not send the test email.');
    } finally {
      setTestEmailSending(false);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 h-full overflow-y-auto">
      <ApproveUserModal 
        key={approvingUser?.id || 'closed'}
        user={approvingUser} 
        isOpen={!!approvingUser} 
        onClose={() => setApprovingUser(null)}
        onApproved={(res?: ApproveModalResult) => {
          if (res) {
            setActionNotice({
              type: res.emailSent ? 'ok' : 'warn',
              text: res.message,
            });
            if (res.manualFallback) {
              setManualFallback({
                email: res.recipientEmail,
                name: res.recipientName,
                code: res.manualFallback.code,
                activationUrl: res.manualFallback.activationUrl,
              });
            } else {
              setManualFallback(null);
            }
          }
          void fetchUsers();
        }}
      />
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <span className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-xl text-indigo-600 dark:text-indigo-400">
              <Users className="w-8 h-8" />
            </span>
            Users &amp; Approvals
          </h1>
          <p className="text-gray-500 mt-2">Manage pending registrations, SMTP email server, and active admin users.</p>
        </div>
        <div className="flex w-full max-w-md flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              onClick={() => setShowSmtpPanel((v) => !v)}
              aria-expanded={showSmtpPanel}
              className="bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:bg-slate-900 dark:border-white/15 dark:text-indigo-300"
            >
              <Settings className="w-4 h-4 mr-1.5" />
              {showSmtpPanel ? 'Hide SMTP Settings' : 'Configure SMTP'}
            </Button>
            <Button onClick={handleTestSmtp} disabled={smtpChecking || testEmailSending}>
              {smtpChecking ? 'Checking SMTP...' : 'Check Gmail SMTP'}
            </Button>
          </div>
          <form onSubmit={handleSendTestEmail} className="flex w-full gap-2">
            <input
              type="email"
              required
              list="database-test-email-addresses"
              value={testEmail}
              onChange={(event) => setTestEmail(event.target.value)}
              placeholder="Email saved in the database"
              aria-label="Test email recipient"
              className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
            <datalist id="database-test-email-addresses">
              {[...new Set([...activeUsers.map((user) => user.email), ...approvedUsers.map((user) => user.email)])].map(
                (email) => <option key={email} value={email} />,
              )}
            </datalist>
            <Button type="submit" disabled={testEmailSending || smtpChecking}>
              {testEmailSending ? 'Sending...' : 'Send test email'}
            </Button>
          </form>
          {smtpMessage && (
            <p
              role="status"
              aria-live="polite"
              className={`max-w-md text-right text-sm ${
                smtpMessage.includes('verified') || smtpMessage.startsWith('Test email sent') || smtpMessage.includes('successfully!')
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {smtpMessage}
            </p>
          )}
        </div>
      </div>

      {/* Super Admin SMTP Configuration Panel (Option B) */}
      {showSmtpPanel && (
        <section
          aria-label="SMTP Email Server Settings"
          className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 dark:border-white/10 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-600" />
                SMTP Server Settings (Database Override)
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Active source:{' '}
                <strong className="text-indigo-700 dark:text-indigo-300">
                  {smtpSource === 'database'
                    ? 'Database (Encrypted)'
                    : smtpSource === 'env'
                      ? 'Server .env'
                      : 'Not configured'}
                </strong>
                . Passwords are AES-256-GCM encrypted before saving.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  setSmtpForm((p) => ({ ...p, host: 'smtp.gmail.com', port: '587' }))
                }
                className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
              >
                Preset: Gmail (587)
              </button>
              <button
                type="button"
                onClick={() =>
                  setSmtpForm((p) => ({ ...p, host: 'smtp-relay.brevo.com', port: '587' }))
                }
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200"
              >
                Preset: Brevo
              </button>
              <button
                type="button"
                onClick={() =>
                  setSmtpForm((p) => ({ ...p, host: 'smtp.resend.com', port: '465' }))
                }
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200"
              >
                Preset: Resend
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveSmtpConfig} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label htmlFor="smtp-host" className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1">
                SMTP Host *
              </label>
              <input
                id="smtp-host"
                type="text"
                required
                value={smtpForm.host}
                onChange={(e) => setSmtpForm((p) => ({ ...p, host: e.target.value }))}
                placeholder="smtp.gmail.com"
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="smtp-port" className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1">
                Port *
              </label>
              <input
                id="smtp-port"
                type="number"
                required
                min={1}
                max={65535}
                value={smtpForm.port}
                onChange={(e) => setSmtpForm((p) => ({ ...p, port: e.target.value }))}
                placeholder="587"
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="smtp-user" className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1">
                SMTP Email / User *
              </label>
              <input
                id="smtp-user"
                type="text"
                required
                value={smtpForm.user}
                onChange={(e) => setSmtpForm((p) => ({ ...p, user: e.target.value }))}
                placeholder="nexusaicall@gmail.com"
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="smtp-from" className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1">
                From Email
              </label>
              <input
                id="smtp-from"
                type="email"
                value={smtpForm.fromEmail}
                onChange={(e) => setSmtpForm((p) => ({ ...p, fromEmail: e.target.value }))}
                placeholder="nexusaicall@gmail.com"
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="smtp-pass" className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1">
                App Password {smtpSource === 'database' && smtpHasPassword ? '(Saved)' : '*'}
              </label>
              <input
                id="smtp-pass"
                type="password"
                value={smtpForm.password}
                onChange={(e) => setSmtpForm((p) => ({ ...p, password: e.target.value }))}
                placeholder={smtpSource === 'database' && smtpHasPassword ? 'Leave blank to keep' : '16-char App Password'}
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-950 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-end gap-2 pt-1">
              {smtpSource === 'database' && (
                <Button
                  type="button"
                  onClick={handleResetSmtpConfig}
                  disabled={smtpSaving}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 dark:bg-slate-800 dark:text-gray-300"
                >
                  Revert to .env
                </Button>
              )}
              <Button type="submit" disabled={smtpSaving} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                {smtpSaving ? 'Saving & Verifying...' : 'Save & Verify SMTP'}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Accessible Action Status + Manual Fallback Card */}
      {actionNotice && (
        <div
          role={actionNotice.type === 'err' ? 'alert' : 'status'}
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex flex-col gap-2 ${
            actionNotice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : actionNotice.type === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span>{actionNotice.text}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setActionNotice(null)}
              className="p-1 rounded hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {manualFallback && (
            <div className="rounded-lg bg-white/90 border border-amber-200 p-3 text-xs text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="font-bold text-slate-900">
                  Manual Activation Fallback {manualFallback.email ? `(${manualFallback.email})` : ''}
                </div>
                <div>
                  OTP Code: <span className="font-mono font-black text-indigo-700 text-sm">{manualFallback.code}</span>
                </div>
                <div className="truncate font-mono text-[11px] text-slate-600">{manualFallback.activationUrl}</div>
              </div>
              <Button
                type="button"
                onClick={handleCopyFallback}
                className="shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {copiedFallback ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                {copiedFallback ? 'Copied!' : 'Copy Link & Code'}
              </Button>
            </div>
          )}
        </div>
      )}

      <div role="tablist" aria-label="Registration approval sections" className="flex border-b border-gray-200 dark:border-gray-800">
        <button 
          type="button"
          role="tab"
          aria-selected={activeTab === 'pending'}
          onClick={() => setActiveTab('pending')}
          className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === 'pending' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        >
          Pending Registrations ({pendingUsers.length})
        </button>
        <button 
          type="button"
          role="tab"
          aria-selected={activeTab === 'approved'}
          onClick={() => setActiveTab('approved')}
          className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === 'approved' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        >
          Approved - Activation ({approvedUsers.length})
        </button>
        <button 
          type="button"
          role="tab"
          aria-selected={activeTab === 'active'}
          onClick={() => setActiveTab('active')}
          className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === 'active' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        >
          Active Users ({activeUsers.length})
        </button>
      </div>

      {loading ? (
        <div className="text-gray-500">Loading data...</div>
      ) : activeTab === 'pending' ? (
        pendingUsers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 text-center rounded-xl border border-gray-200 dark:border-white/10 shadow-sm">
            <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-800 dark:text-white">All Caught Up</h3>
            <p className="text-gray-500 mt-2">There are no pending user registrations right now.</p>
          </div>
        ) : (
          <div className="grid gap-6">
            {pendingUsers.map(user => (
              <div key={user.id} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
                <div className="space-y-4 flex-1">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center font-bold text-xl">
                      {user.firstName.charAt(0)}{user.lastName.charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">{user.firstName} {user.lastName} <span className="text-sm font-normal text-gray-500">({user.jobTitle})</span></h3>
                      <p className="text-sm text-gray-500 flex items-center gap-1 mt-1">
                        <Building className="h-4 w-4" /> {user.companyName}
                      </p>
                    </div>
                  </div>
                  
                  <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div className="space-y-1">
                      <p className="text-xs text-gray-500 uppercase font-semibold tracking-wider">Contact</p>
                      <p className="text-sm font-medium flex items-center gap-2 dark:text-gray-300"><Mail className="h-4 w-4 text-gray-400" /> {user.email}</p>
                      <p className="text-sm font-medium flex items-center gap-2 dark:text-gray-300"><Phone className="h-4 w-4 text-gray-400" /> {user.phone}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-gray-500 uppercase font-semibold tracking-wider">Website / PAN</p>
                      <p className="text-sm font-medium text-blue-700 dark:text-blue-400 flex items-center gap-2 break-all">
                        <Globe className="h-4 w-4 shrink-0" /> {user.website}
                      </p>
                      {user.country && (
                        <p className="text-xs text-gray-500">Address: {user.country}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-gray-500 uppercase font-semibold tracking-wider">Selected Plan &amp; Setup</p>
                      <span className="inline-flex px-2.5 py-1 bg-purple-100 dark:bg-purple-900/40 border border-purple-200 dark:border-purple-700 text-purple-900 dark:text-purple-200 text-xs font-bold rounded-md">
                        {user.pbxProfile.replaceAll('_', ' ')}
                      </span>
                    </div>
                  </div>
                </div>

                  <div className="flex gap-4">
                    <Button onClick={() => void handleRejectPending(user.id)} className="bg-red-50 hover:bg-red-100 text-red-600 font-medium border border-red-200 px-6 py-2">
                      <XCircle className="h-4 w-4 mr-2" /> Reject
                    </Button>
                    <Button onClick={() => setApprovingUser(user)} className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-6 py-2 shadow">
                      <CheckCircle2 className="h-4 w-4 mr-2" /> Approve & Configure
                    </Button>
                  </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'approved' ? (
        approvedUsers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 text-center rounded-xl border border-gray-200 dark:border-white/10 shadow-sm">
            <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-800 dark:text-white">No Activations Waiting</h3>
            <p className="text-gray-500 mt-2">Approved registrations that have not activated will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {approvedUsers.map(user => (
              <div key={user.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm flex flex-col sm:flex-row gap-4 justify-between sm:items-center">
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white">{user.firstName} {user.lastName}</h3>
                  <p className="text-sm text-gray-500">{user.companyName}</p>
                  <p className="text-sm text-gray-500 mt-1">{user.email}</p>
                </div>
                <Button
                  onClick={() => handleResendActivationCode(user)}
                  disabled={resendingId === user.id}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-5 py-2 shadow disabled:opacity-60"
                >
                  <Mail className="h-4 w-4 mr-2" />
                  {resendingId === user.id ? 'Sending code...' : 'Resend activation code'}
                </Button>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 dark:bg-slate-950 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">User</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Role</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Organization</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Joined</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/5">
              {activeUsers.map(user => (
                <tr key={user.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center font-bold">
                        {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white">{user.name || 'No Name'}</p>
                        <p className="text-sm text-gray-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      user.role === 'SUPER_ADMIN' ? 'bg-purple-100 text-purple-700' :
                      user.role === 'ORGANIZATION_ADMIN' ? 'bg-blue-100 text-blue-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                    {user.organization?.name || '—'}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Edit role for ${user.email}`}
                        onClick={() => {
                        setEditingUser(user);
                        setEditRole(user.role);
                        setEditOrgId(user.organizationId || '');
                      }} className="p-2 text-gray-400 hover:text-indigo-600 bg-gray-100 dark:bg-gray-800 rounded-lg">
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete user ${user.email}`}
                        onClick={() => handleDeleteUser(user.id)}
                        className="p-2 text-gray-400 hover:text-red-600 bg-gray-100 dark:bg-gray-800 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
        >
           <form onSubmit={handleUpdateUser} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-gray-200 dark:border-white/10 w-full max-w-md shadow-2xl">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-gray-900 dark:text-white">Edit User Role</h3>
                <button
                  type="button"
                  aria-label="Close edit user dialog"
                  onClick={() => setEditingUser(null)}
                  className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                  <input type="text" disabled value={editingUser.email} className="w-full bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-gray-500 cursor-not-allowed" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Role</label>
                  <select value={editRole} onChange={e => setEditRole(e.target.value)} className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2 text-gray-900 dark:text-white outline-none">
                    <option value="SUPER_ADMIN">Super Admin</option>
                    <option value="ORGANIZATION_ADMIN">Organization Admin</option>
                    <option value="SUPERVISOR">Supervisor</option>
                    <option value="AGENT">Agent</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Organization ID (Optional)</label>
                  <input type="text" value={editOrgId} onChange={e => setEditOrgId(e.target.value)} placeholder="UUID" className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2 text-gray-900 dark:text-white outline-none" />
                </div>
              </div>
              <div className="flex gap-3 mt-8">
                <Button type="button" onClick={() => setEditingUser(null)} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300">Cancel</Button>
                <Button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold">Save Changes</Button>
              </div>
           </form>
        </div>
      )}
    </div>
  );
}

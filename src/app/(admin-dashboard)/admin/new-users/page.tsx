'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { Building, Globe, Mail, Phone, CheckCircle2, XCircle, Users, Edit, Trash2, X } from 'lucide-react';
import ApproveUserModal, { type PendingUserItem } from './ApproveUserModal';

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
    Promise.all([fetch('/api/admin/new-users'), fetch('/api/admin/users')])
      .then(async ([resPending, resActive]) => {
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
      fetchUsers();
    } else {
      alert("Error updating user.");
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm("Are you sure you want to delete this user? This cannot be undone.")) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    if (res.ok) {
      fetchUsers();
    }
  };

  const handleRejectPending = async (id: string) => {
    const res = await fetch(`/api/admin/new-users?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
    } else {
      alert('Failed to reject request.');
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

  const handleResendActivationCode = async (id: string) => {
    setResendingId(id);
    try {
      const response = await fetch('/api/admin/new-users/resend-activation-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send activation code.');
      alert(result.message || 'A new activation code was sent.');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not send activation code.');
    } finally {
      setResendingId(null);
    }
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
        onApproved={fetchUsers}
      />
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <span className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-xl text-indigo-600 dark:text-indigo-400">
              <Users className="w-8 h-8" />
            </span>
            Users & Approvals
          </h1>
          <p className="text-gray-500 mt-2">Manage pending registrations and active admin users.</p>
        </div>
        <div className="flex w-full max-w-sm flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={handleTestSmtp} disabled={smtpChecking || testEmailSending}>
              {smtpChecking ? 'Checking Gmail SMTP...' : 'Check Gmail SMTP'}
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
              aria-live="polite"
              className={`max-w-sm text-right text-sm ${
                smtpMessage.startsWith('Gmail SMTP login verified') || smtpMessage.startsWith('Test email sent')
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {smtpMessage}
            </p>
          )}
        </div>
      </div>

      <div className="flex border-b border-gray-200 dark:border-gray-800">
        <button 
          onClick={() => setActiveTab('pending')}
          className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === 'pending' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        >
          Pending Registrations ({pendingUsers.length})
        </button>
        <button 
          onClick={() => setActiveTab('approved')}
          className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${activeTab === 'approved' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
        >
          Approved - Activation ({approvedUsers.length})
        </button>
        <button 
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
                  onClick={() => handleResendActivationCode(user.id)}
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
                      <button onClick={() => {
                        setEditingUser(user);
                        setEditRole(user.role);
                        setEditOrgId(user.organizationId || '');
                      }} className="p-2 text-gray-400 hover:text-indigo-600 bg-gray-100 dark:bg-gray-800 rounded-lg">
                        <Edit className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDeleteUser(user.id)} className="p-2 text-gray-400 hover:text-red-600 bg-gray-100 dark:bg-gray-800 rounded-lg">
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

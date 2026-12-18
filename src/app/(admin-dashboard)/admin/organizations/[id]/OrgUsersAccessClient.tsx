'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ShieldCheck, Users, X } from 'lucide-react';

export interface OrgUserSummary {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  role: string;
  jobTitle: string | null;
  department: string | null;
  restrictModules: boolean;
  allowedModules: string[];
  createdAt: string;
}

export interface ModuleCatalogItem {
  slug: string;
  name: string;
}

export default function OrgUsersAccessClient({
  initialUsers,
  modulesCatalog,
  orgEntitlements,
}: {
  initialUsers: OrgUserSummary[];
  modulesCatalog: ModuleCatalogItem[];
  orgEntitlements?: { strictLock: boolean; unlockedModules: string[] };
}) {
  const router = useRouter();
  const [users, setUsers] = useState<OrgUserSummary[]>(initialUsers);
  const [editingUser, setEditingUser] = useState<OrgUserSummary | null>(null);
  const [restrictModules, setRestrictModules] = useState(false);
  const [allowedModules, setAllowedModules] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!editingUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setEditingUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingUser, saving]);

  const isOrgModuleUnlocked = (slug: string) =>
    !orgEntitlements?.strictLock || orgEntitlements.unlockedModules.includes(slug);

  const openManageModal = (user: OrgUserSummary) => {
    setEditingUser(user);
    setRestrictModules(user.restrictModules);
    setAllowedModules(user.allowedModules || []);
    setErrorMsg('');
  };

  const toggleModule = (slug: string) => {
    setAllowedModules((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleSave = async () => {
    if (!editingUser) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restrictModules,
          allowedModules: restrictModules ? allowedModules : [],
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update user access');
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, restrictModules, allowedModules: restrictModules ? allowedModules : [] }
            : u
        )
      );
      setEditingUser(null);
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update user access');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded shadow border">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Users className="h-5 w-5 text-indigo-600" />
          Organization Users &amp; Team Members ({users.length})
        </h2>
      </div>

      {users.length === 0 ? (
        <p className="text-gray-500 text-sm">No users assigned to this organization yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Title / Dept</th>
                <th className="py-2.5 px-3">Access</th>
                <th className="py-2.5 px-3">Joined</th>
                <th className="py-2.5 px-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50/70">
                  <td className="py-2.5 px-3 font-medium text-gray-900">{u.name || '—'}</td>
                  <td className="py-2.5 px-3 text-gray-700">{u.email}</td>
                  <td className="py-2.5 px-3 text-gray-700">{u.phone || '—'}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-gray-600">
                    {[u.jobTitle, u.department].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-xs">
                    {u.role === 'ORGANIZATION_ADMIN' ? (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-medium">
                        Org Admin ({orgEntitlements?.strictLock ? `${orgEntitlements.unlockedModules.length}/${modulesCatalog.length} Org Unlocked` : 'All Open'})
                      </span>
                    ) : u.restrictModules ? (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                        Restricted ({u.allowedModules.length} modules)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                        Full Org Access
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-gray-500">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => openManageModal(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Manage Access
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setEditingUser(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Manage User Module Access for ${editingUser.name || editingUser.email}`}
            className="w-full max-w-lg rounded-2xl bg-white border border-gray-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  Manage User Module Access
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {editingUser.name || editingUser.email} ({editingUser.role})
                </p>
              </div>
              <button
                type="button"
                aria-label="Close access dialog"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingUser.role === 'ORGANIZATION_ADMIN' && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 space-y-1">
                <div className="font-bold">Organization Admin Access Rule</div>
                <p>
                  Organization Admins inherit whatever modules Super Admin unlocks in{' '}
                  <strong>Super Admin Feature Unlock Controls</strong> below ({orgEntitlements?.strictLock ? `${orgEntitlements.unlockedModules.length} of ${modulesCatalog.length} unlocked` : 'All Open'}).
                </p>
                {restrictModules && (
                  <button
                    type="button"
                    onClick={() => {
                      setRestrictModules(false);
                      setAllowedModules([]);
                    }}
                    className="mt-1 inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-700 text-white font-bold text-[11px] hover:bg-indigo-600"
                  >
                    Turn OFF User Restriction (Match Org Unlocked Modules)
                  </button>
                )}
              </div>
            )}

            <label className="flex items-center justify-between p-3 rounded-xl border bg-gray-50 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-gray-900">
                  Restrict User to Specific Modules Only
                </div>
                <div className="text-xs text-gray-500">
                  Turn OFF for Full Access to all unlocked organization modules.
                </div>
              </div>
              <input
                type="checkbox"
                checked={restrictModules}
                onChange={(e) => setRestrictModules(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-indigo-600"
              />
            </label>

            {restrictModules && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {modulesCatalog.map((mod) => {
                  const checked = allowedModules.includes(mod.slug);
                  const orgOpen = isOrgModuleUnlocked(mod.slug);
                  return (
                    <label
                      key={mod.slug}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        checked
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                          : 'border-gray-200 bg-white text-gray-600'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.slug)}
                          className="rounded border-gray-300 text-indigo-600 shrink-0"
                        />
                        <span className="truncate">{mod.name}</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          orgOpen
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {orgOpen ? 'Org Open' : 'Org Locked'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {errorMsg && <p className="text-xs text-rose-600 font-semibold">{errorMsg}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-lg border text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Access Rules'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

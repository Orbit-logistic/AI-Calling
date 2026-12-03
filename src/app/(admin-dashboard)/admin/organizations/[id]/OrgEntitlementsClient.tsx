'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ShieldCheck, Unlock } from 'lucide-react';
import type { NexusModuleDef, NexusModuleSlug } from '@/lib/billing/entitlements';

export default function OrgEntitlementsClient({
  organizationId,
  initialEntitlements,
  modulesCatalog,
}: {
  organizationId: string;
  initialEntitlements: {
    strictLock: boolean;
    unlockedModules: NexusModuleSlug[];
  };
  modulesCatalog: NexusModuleDef[];
}) {
  const router = useRouter();
  const [entitlements, setEntitlements] = useState(initialEntitlements);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const handleToggleStrict = async () => {
    setBusyKey('strict');
    try {
      const res = await fetch('/api/admin/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SET_STRICT_LOCK',
          organizationId,
          strictLock: !entitlements.strictLock,
        }),
      });
      const data = await res.json();
      if (res.ok && data.entitlements) {
        setEntitlements(data.entitlements);
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleModule = async (slug: NexusModuleSlug, currentlyOpen: boolean) => {
    setBusyKey(slug);
    try {
      const res = await fetch('/api/admin/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TOGGLE_MODULE',
          organizationId,
          moduleSlug: slug,
          unlock: !currentlyOpen,
        }),
      });
      const data = await res.json();
      if (res.ok && data.entitlements) {
        setEntitlements(data.entitlements);
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 text-[#1e1b4b]">
            <ShieldCheck className="h-5 w-5 text-purple-700" />
            Super Admin Feature Unlock Controls
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Only Super Admin controls which capabilities are unlocked or locked for this organization.
          </p>
        </div>

        <button
          type="button"
          disabled={busyKey === 'strict'}
          onClick={handleToggleStrict}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
            entitlements.strictLock
              ? 'bg-purple-700 text-white border-purple-700'
              : 'bg-white text-purple-900 border-purple-300'
          }`}
        >
          {entitlements.strictLock ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          {entitlements.strictLock ? 'Strict Lock: ON' : 'Strict Lock: OFF (All Open)'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {modulesCatalog.map((mod) => {
          const isOpen = !entitlements.strictLock || entitlements.unlockedModules.includes(mod.slug);
          return (
            <button
              key={mod.slug}
              type="button"
              disabled={busyKey === mod.slug}
              onClick={() => handleToggleModule(mod.slug, isOpen)}
              className={`px-3.5 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                isOpen
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="text-xs font-bold truncate">{mod.label}</span>
              <span className="text-[10px] font-black shrink-0">
                {busyKey === mod.slug ? '...' : isOpen ? 'OPEN' : 'LOCKED'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

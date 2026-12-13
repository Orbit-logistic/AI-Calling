'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { NexusModuleSlug } from '@/lib/billing/entitlements';
import { InDashboardPackageUpgrade } from '@/components/billing/InDashboardPackageUpgrade';
import { fetchOrgPlanRequestCached } from '@/lib/client/planRequestCache';

export function ClientModuleGate({
  moduleSlug,
  moduleTitle,
  children,
}: {
  moduleSlug: NexusModuleSlug;
  moduleTitle: string;
  children: React.ReactNode;
}) {
  const [checked, setChecked] = useState(false);
  const [unlocked, setUnlocked] = useState(true);
  const [userAllowed, setUserAllowed] = useState(true);

  useEffect(() => {
    let active = true;
    fetchOrgPlanRequestCached()
      .then((data) => {
        if (!active || !data) return;
        const ent = data?.entitlements as
          | { strictLock?: boolean; unlockedModules?: NexusModuleSlug[] }
          | undefined;
        const userAccess = data?.userAccess as
          | { role?: string; restrictModules?: boolean; allowedModules?: string[] }
          | undefined;

        if (ent?.strictLock) {
          setUnlocked(Boolean(ent.unlockedModules?.includes(moduleSlug)));
        } else {
          setUnlocked(true);
        }

        if (
          userAccess?.restrictModules &&
          userAccess.role !== 'SUPER_ADMIN'
        ) {
          setUserAllowed(Boolean(userAccess.allowedModules?.includes(moduleSlug)));
        } else {
          setUserAllowed(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => {
      active = false;
    };
  }, [moduleSlug]);

  if (checked && !unlocked) {
    return <InDashboardPackageUpgrade moduleSlug={moduleSlug} moduleTitle={moduleTitle} />;
  }

  if (checked && !userAllowed) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <div className="crystal-glass-box rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-black text-[#1e1b4b]">Access Restricted</h1>
          <p className="text-sm font-medium text-purple-950/75">
            Your Organization Admin has not assigned <strong>{moduleTitle}</strong> to your account.
          </p>
          <Link
            href="/capabilities/dashboard"
            className="inline-block px-5 py-2.5 rounded-xl bg-purple-700 text-white text-xs font-black"
          >
            Back to Workspace Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default ClientModuleGate;

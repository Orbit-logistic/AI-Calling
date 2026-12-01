'use client';

import React, { useEffect, useState } from 'react';
import type { NexusModuleSlug } from '@/lib/billing/entitlements';
import { InDashboardPackageUpgrade } from '@/components/billing/InDashboardPackageUpgrade';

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

  useEffect(() => {
    let active = true;
    fetch('/api/org/billing/plan-request')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const ent = data?.entitlements as
          | { strictLock?: boolean; unlockedModules?: NexusModuleSlug[] }
          | undefined;
        if (ent?.strictLock) {
          setUnlocked(Boolean(ent.unlockedModules?.includes(moduleSlug)));
        } else {
          setUnlocked(true);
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

  return <>{children}</>;
}

export default ClientModuleGate;

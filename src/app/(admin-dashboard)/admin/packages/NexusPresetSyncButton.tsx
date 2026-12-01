'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';

const NEXUS_PRESET_PACKAGES = [
  { name: 'Core Starter (500 min)', minutes: 500, ratePerMinute: 4.9 },
  { name: 'Growth Team (1,500 min)', minutes: 1500, ratePerMinute: 2.53 },
  { name: 'Professional Desk (3,500 min)', minutes: 3500, ratePerMinute: 1.5 },
  { name: 'AI Business Receptionist (1,800 min)', minutes: 1800, ratePerMinute: 3.33 },
  { name: 'Outbound AI Caller Growth (5,000 min)', minutes: 5000, ratePerMinute: 13.5 },
];

export default function NexusPresetSyncButton({ existingNames }: { existingNames: string[] }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const missingPresets = NEXUS_PRESET_PACKAGES.filter((p) => !existingNames.includes(p.name));

  const handleSeedPresets = async () => {
    if (missingPresets.length === 0) return;
    setLoading(true);
    setStatus(null);
    let created = 0;
    for (const pkg of missingPresets) {
      const res = await fetch('/api/admin/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pkg),
      });
      if (res.ok) created++;
    }
    setLoading(false);
    setStatus(`Synced ${created} Nexus preset package(s).`);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={loading || missingPresets.length === 0}
        onClick={handleSeedPresets}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold disabled:opacity-50"
      >
        <Sparkles className="w-3.5 h-3.5" />
        {loading
          ? 'Syncing...'
          : missingPresets.length === 0
            ? 'All Nexus Presets Synced ✓'
            : `Sync ${missingPresets.length} Nexus Pricing Presets`}
      </button>
      {status && <span className="text-xs font-bold text-emerald-700">{status}</span>}
    </div>
  );
}

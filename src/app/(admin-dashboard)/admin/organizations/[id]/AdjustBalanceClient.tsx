'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AdjustBalanceClient({
  orgId,
  initialRate = 8,
}: {
  orgId: string;
  initialRate?: number;
}) {
  const router = useRouter();
  const [adjustment, setAdjustment] = useState(0);
  const [ratePerMinute, setRatePerMinute] = useState(initialRate);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdjust = async () => {
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch(`/api/admin/organizations/${orgId}/adjust-balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adjustment, reason, ratePerMinute }),
      });
      if (!res.ok) throw new Error(await res.text());
      setMsg('Adjusted successfully!');
      setAdjustment(0);
      setReason('');
      router.refresh();
    } catch (e: unknown) {
      if (e instanceof Error) setMsg('Error: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Add / Remove Minutes
          </label>
          <input
            type="number"
            value={adjustment}
            onChange={(e) => setAdjustment(Number(e.target.value))}
            className="w-full border p-2 rounded text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Call Rate (Rs / min)
          </label>
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={ratePerMinute}
            onChange={(e) => setRatePerMinute(Number(e.target.value))}
            className="w-full border p-2 rounded text-sm"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1">Reason</label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Monthly top-up or custom Rs 5/min rate"
          className="w-full border p-2 rounded text-sm"
        />
      </div>
      {msg && <div className="text-xs font-semibold text-indigo-700">{msg}</div>}
      <button
        type="button"
        disabled={saving}
        onClick={handleAdjust}
        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-2 rounded text-sm disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Confirm Adjustment & Rate'}
      </button>
    </div>
  );
}

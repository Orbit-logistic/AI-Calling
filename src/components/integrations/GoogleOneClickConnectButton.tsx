'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Unlink } from 'lucide-react';

export function GoogleOneClickConnectButton({
  returnTo = '/capabilities/email-otp',
  connected = false,
  connectedEmail,
  onDisconnected,
}: {
  returnTo?: string;
  connected?: boolean;
  connectedEmail?: string | null;
  onDisconnected?: () => void;
}) {
  const router = useRouter();
  const [disconnecting, setDisconnecting] = useState(false);
  const href = `/api/auth/google/connect?returnTo=${encodeURIComponent(returnTo)}`;

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch('/api/auth/google/disconnect', { method: 'POST' });
      if (res.ok) {
        onDisconnected?.();
        router.refresh();
      }
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        href={href}
        aria-label="Connect Gmail and Google Calendar with Google in one click"
        className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-[#1f1f1f] border border-[#747775]/40 shadow-sm text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 min-h-[44px]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>
          {connected ? 'Reconnect Gmail & Calendar' : 'Connect Gmail & Calendar with Google'}
        </span>
      </a>

      {connected && (
        <>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {connectedEmail ? `Connected: ${connectedEmail}` : 'Google Connected (24/7)'}
          </span>
          <button
            type="button"
            disabled={disconnecting}
            onClick={() => void handleDisconnect()}
            aria-label="Disconnect Gmail and Google Calendar"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition-colors disabled:opacity-60 min-h-[44px]"
          >
            <Unlink className="w-3.5 h-3.5" />
            <span>{disconnecting ? 'Disconnecting...' : 'Disconnect Google'}</span>
          </button>
        </>
      )}
    </div>
  );
}

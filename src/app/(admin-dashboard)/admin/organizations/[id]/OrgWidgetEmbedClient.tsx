'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Globe } from 'lucide-react';

export default function OrgWidgetEmbedClient({
  orgId,
  orgName,
  origin,
}: {
  orgId: string;
  orgName: string;
  origin: string;
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const orgSlug = orgName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const widgetUrl = `${origin}/embed/widget/${orgSlug || orgId}`;
  const embedCode = `<!-- ${orgName} Nexus AI Voice & Chat Widget -->
<iframe
  src="${widgetUrl}"
  title="${orgName} AI Assistant"
  allow="microphone; autoplay"
  style="position:fixed;bottom:0;right:0;width:420px;height:620px;max-width:100vw;max-height:100vh;border:none;background:transparent;z-index:999999;"
></iframe>`;

  const handleCopy = async (text: string, type: 'code' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      }
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="bg-white p-6 rounded shadow border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 text-gray-900">
            <Globe className="h-5 w-5 text-indigo-600" />
            Website AI Voice &amp; Chat Widget (Auto-Generated)
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Automatically provisioned for {orgName}. Uses Nexus Engine + Nepali AI avatar, deducts credits from this
            organization&apos;s balance, and syncs all interactions to Customer 360&deg; CRM.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={widgetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Live Widget
          </a>
          <button
            type="button"
            onClick={() => handleCopy(embedCode, 'code')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedCode ? 'Copied Code!' : 'Copy Embed Code'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 bg-gray-50 border rounded-lg px-3 py-2 text-xs">
        <span className="font-semibold text-gray-600">Widget URL:</span>
        <code className="font-mono text-indigo-700 break-all flex-1">{widgetUrl}</code>
        <button
          type="button"
          onClick={() => handleCopy(widgetUrl, 'url')}
          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold"
        >
          {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedUrl ? 'Copied' : 'Copy URL'}
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase mb-1.5">
          Paste before &lt;/body&gt; on {orgName}&apos;s website
        </label>
        <pre className="bg-slate-950 text-emerald-300 rounded-lg p-3 text-xs font-mono overflow-x-auto select-all">
          {embedCode}
        </pre>
      </div>
    </div>
  );
}

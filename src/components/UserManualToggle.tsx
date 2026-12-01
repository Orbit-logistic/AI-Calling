'use client';

import { useState } from 'react';
import { BookOpen } from 'lucide-react';

/**
 * Re‑usable User Manual toggle component.
 *
 * Props:
 *  - `sections`: array of { id: string; title: string; href?: string }
 *    Each entry represents a shortcut to backend documentation.
 */
export default function UserManualToggle({
  sections,
}: {
  sections: { id: string; title: string; href?: string }[];
}) {
  const [show, setShow] = useState(false);

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setShow((prev) => !prev)}
        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/85 border border-purple-200 hover:bg-purple-50 text-xs font-black text-purple-900 transition-colors"
      >
        <BookOpen className="w-4 h-4" />
        <span>{show ? 'Hide User Manual' : 'User Manual'}</span>
      </button>

      {show && (
        <details open className="p-4 bg-white/70 rounded-2xl border border-purple-100 backdrop-blur-sm">
          <summary className="font-bold text-purple-800 mb-2">Feature shortcuts</summary>
          <ul className="list-disc list-inside space-y-1 text-sm text-purple-700">
            {sections.map((s) => (
              <li key={s.id}>
                {s.href ? (
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className="underline hover:text-purple-900">{s.title}</a>
                ) : (
                  s.title
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

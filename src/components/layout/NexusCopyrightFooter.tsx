import React from 'react';
import Link from 'next/link';

export function NexusCopyrightFooter({
  variant = 'public',
}: {
  variant?: 'public' | 'dashboard';
}) {
  const containerClass =
    variant === 'dashboard'
      ? 'mt-10 pt-5 pb-4 border-t border-purple-900/10 dark:border-white/10 text-xs font-semibold text-purple-950/70 dark:text-purple-200/75'
      : 'border-t border-purple-900/10 bg-white/45 backdrop-blur-md py-4 text-xs font-semibold text-purple-950/75';

  return (
    <footer className={containerClass}>
      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${
          variant === 'public' ? 'lg:pr-60' : ''
        } flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left`}
      >
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
          <span>Copyright © 2026 NEXUS. All rights reserved.</span>
          <span className="text-purple-400" aria-hidden="true">
            /
          </span>
          <Link
            href="/privacy-policy"
            className="text-purple-800 dark:text-purple-300 hover:text-purple-950 dark:hover:text-white underline-offset-4 hover:underline transition-colors"
          >
            Privacy Policy
          </Link>
          <span className="text-purple-400" aria-hidden="true">
            /
          </span>
          <Link
            href="/terms-and-conditions"
            className="text-purple-800 dark:text-purple-300 hover:text-purple-950 dark:hover:text-white underline-offset-4 hover:underline transition-colors"
          >
            T &amp; Conditions
          </Link>
          {variant === 'public' && (
            <>
              <span className="text-purple-400" aria-hidden="true">
                /
              </span>
              <Link
                href="/help"
                className="text-purple-800 dark:text-purple-300 hover:text-purple-950 dark:hover:text-white underline-offset-4 hover:underline transition-colors"
              >
                Help &amp; Guides
              </Link>
            </>
          )}
        </div>

        <div className="text-purple-950/75 dark:text-purple-200/80">
          Powered by - <span className="font-bold text-[#1e1b4b] dark:text-white">Smart soft &amp; Trade link Pvt.Ltd</span>
        </div>
      </div>
    </footer>
  );
}

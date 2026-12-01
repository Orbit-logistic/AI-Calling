import React from 'react';

export function SocialChannelIconsRow({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const boxClass = size === 'md' ? 'w-6 h-6 rounded-lg' : 'w-5 h-5 rounded-md';
  const iconClass = size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <div
      className={`flex flex-wrap items-center ${size === 'md' ? 'gap-1' : 'gap-1.5'} pt-1`}
      aria-label="Supported Omnichannel & Social Channels"
    >
      {/* Gmail / Email */}
      <span
        title="Email / Gmail"
        className={`${boxClass} bg-white border border-slate-200 flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} aria-hidden="true">
          <path fill="#EA4335" d="M2 6l10 7 10-7v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6z" />
          <path fill="#4285F4" d="M2 6l4 3v11H4a2 2 0 0 1-2-2V6z" />
          <path fill="#34A853" d="M22 6l-4 3v11h2a2 2 0 0 0 2-2V6z" />
          <path fill="#FBBC05" d="M2 6l10 7 10-7-2-2H4L2 6z" />
        </svg>
      </span>

      {/* SMS / Text Messaging */}
      <span
        title="SMS & Text"
        className={`${boxClass} bg-[#7cb342] text-white flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true">
          <path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-3 9H7V9h10v2zm-4 4H7v-2h6v2z" />
        </svg>
      </span>

      {/* WhatsApp */}
      <span
        title="WhatsApp Business"
        className={`${boxClass} bg-[#25D366] text-white flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true">
          <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.52A9.94 9.94 0 1 0 12.04 2zm5.77 14.08c-.24.68-1.4 1.3-1.94 1.38-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.02-1.3-4.99-4.36-5.14-4.56-.15-.2-1.22-1.63-1.22-3.11 0-1.48.77-2.2 1.05-2.5.28-.3.61-.37.81-.37h.59c.19 0 .44-.07.69.52.26.62.88 2.13.95 2.29.08.16.13.34.03.55-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.02 2.12 1.34 2.42 1.49.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.28.1 1.75.82 2.05.97.3.15.5.22.58.35.08.12.08.73-.16 1.41z" />
        </svg>
      </span>

      {/* Telegram */}
      <span
        title="Telegram"
        className={`${boxClass} bg-[#229ED9] text-white flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true">
          <path d="M21.9 4.6L18.6 20c-.2 1.1-.9 1.4-1.8.9l-5-3.7-2.4 2.3c-.3.3-.5.5-1.1.5l.4-5.1L18 6.5c.4-.4-.1-.6-.6-.2L6 13.5l-4.9-1.5c-1.1-.3-1.1-1.1.2-1.6L19.9 3.2c.9-.3 1.7.2 2 1.4z" />
        </svg>
      </span>

      {/* Facebook Messenger */}
      <span
        title="Facebook Messenger"
        className={`${boxClass} bg-gradient-to-tr from-[#006AFF] via-[#8E2DE2] to-[#FF4B91] text-white flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.14 2 11.26c0 2.9 1.45 5.5 3.72 7.2V22l3.42-1.88c.91.25 1.87.39 2.86.39 5.52 0 10-4.14 10-9.25C22 6.14 17.52 2 12 2zm1 12.45l-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8z" />
        </svg>
      </span>

      {/* Instagram Direct */}
      <span
        title="Instagram Direct"
        className={`${boxClass} bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white flex items-center justify-center shadow-xs`}
      >
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </span>
    </div>
  );
}

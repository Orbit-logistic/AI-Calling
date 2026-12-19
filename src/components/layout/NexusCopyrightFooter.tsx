'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, Mail, MapPin, MessageCircle, Phone, Send, X } from 'lucide-react';

const WHATSAPP_NUMBER = '9779840077623';

export function NexusCopyrightFooter({
  variant = 'public',
}: {
  variant?: 'public' | 'dashboard';
}) {
  const [showContactModal, setShowContactModal] = useState(false);
  const [showWhatsappModal, setShowWhatsappModal] = useState(false);

  const [waName, setWaName] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waCompany, setWaCompany] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!showContactModal && !showWhatsappModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowContactModal(false);
        setShowWhatsappModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showContactModal, showWhatsappModal]);

  const handleWhatsappSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waName.trim() || !waPhone.trim()) return;
    setSubmitting(true);
    try {
      await fetch('/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorName: waName.trim(),
          visitorContact: waPhone.trim(),
          message: `[WhatsApp Form] Company: ${waCompany.trim() || 'N/A'} | Inquiry: ${waMessage.trim() || 'General inquiry'}`,
        }),
      }).catch(() => {});
    } finally {
      setSubmitting(false);
    }

    const formattedText = [
      `Namaste Nexus AI Team,`,
      `Name: ${waName.trim()}`,
      `Phone: ${waPhone.trim()}`,
      waCompany.trim() ? `Organization: ${waCompany.trim()}` : '',
      waMessage.trim() ? `Message: ${waMessage.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(formattedText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setShowWhatsappModal(false);
    setWaName('');
    setWaPhone('');
    setWaCompany('');
    setWaMessage('');
  };

  const containerClass =
    variant === 'dashboard'
      ? 'mt-10 pt-5 pb-4 border-t border-purple-900/10 dark:border-white/10 text-xs font-semibold text-purple-950/70 dark:text-purple-200/75'
      : 'border-t border-purple-900/10 bg-white/45 backdrop-blur-md py-4 text-xs font-semibold text-purple-950/75';

  return (
    <>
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
            <span className="text-purple-400" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="text-purple-800 dark:text-purple-300 hover:text-purple-950 dark:hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
            >
              Contact
            </button>
            <span className="text-purple-400" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => setShowWhatsappModal(true)}
              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 font-bold underline-offset-4 hover:underline transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>
          </div>

          <div className="text-purple-950/75 dark:text-purple-200/80">
            Powered by -{' '}
            <span className="font-bold text-[#1e1b4b] dark:text-white">
              Smart Soft International Trade Link Pvt. Ltd.
            </span>
          </div>
        </div>
      </footer>

      {/* Contact Details Modal */}
      {showContactModal && (
        <div
          className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowContactModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-contact-title"
            className="w-full max-w-md rounded-3xl bg-white border border-purple-200 shadow-2xl p-6 space-y-4 text-[#1e1b4b]"
          >
            <div className="flex items-center justify-between">
              <h3 id="footer-contact-title" className="text-lg font-black">
                Contact Nexus AI Calling System
              </h3>
              <button
                type="button"
                aria-label="Close contact dialog"
                onClick={() => setShowContactModal(false)}
                className="p-1.5 rounded-xl hover:bg-purple-100 text-purple-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs font-semibold text-purple-950/85">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-purple-50/75 border border-purple-100">
                <Phone className="w-4 h-4 text-purple-700 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase font-bold text-purple-700">Phone / WhatsApp</div>
                  <a href="tel:+9779840077623" className="text-sm font-black text-[#1e1b4b] hover:underline">
                    +977 9840077623
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-purple-50/75 border border-purple-100">
                <Mail className="w-4 h-4 text-purple-700 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase font-bold text-purple-700">Email</div>
                  <a href="mailto:nexusaicall@gmail.com" className="text-sm font-black text-[#1e1b4b] hover:underline">
                    nexusaicall@gmail.com
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-purple-50/75 border border-purple-100">
                <MapPin className="w-4 h-4 text-purple-700 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase font-bold text-purple-700">Office Address</div>
                  <div className="text-sm font-bold text-[#1e1b4b]">Srijana Nagar, Sallaghari, Bhaktapur</div>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-purple-50/75 border border-purple-100">
                <Clock className="w-4 h-4 text-purple-700 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase font-bold text-purple-700">Office Hours</div>
                  <div className="text-sm font-bold text-[#1e1b4b]">09:00 AM – 06:00 PM</div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowContactModal(false);
                  setShowWhatsappModal(true);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Message on WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="py-2.5 px-4 rounded-xl border border-purple-200 text-xs font-bold text-purple-900 hover:bg-purple-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Details Form Modal */}
      {showWhatsappModal && (
        <div
          className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-purple-950/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setShowWhatsappModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-whatsapp-title"
            className="w-full max-w-md rounded-3xl bg-white border border-emerald-200 shadow-2xl p-6 space-y-4 text-[#1e1b4b] max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" />
                </span>
                <div>
                  <h3 id="footer-whatsapp-title" className="text-base font-black">
                    WhatsApp Quick Inquiry
                  </h3>
                  <p className="text-[11px] font-medium text-slate-600">
                    Fill your details to chat directly on WhatsApp (+977 9840077623).
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close WhatsApp form"
                onClick={() => setShowWhatsappModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleWhatsappSubmit} className="space-y-3">
              <div>
                <label htmlFor="wa-form-name" className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="wa-form-name"
                  type="text"
                  required
                  value={waName}
                  onChange={(e) => setWaName(e.target.value)}
                  placeholder="e.g. Hari Sharma"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#1e1b4b] outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="wa-form-phone" className="block text-xs font-bold text-slate-700 mb-1">
                  Mobile / WhatsApp Number *
                </label>
                <input
                  id="wa-form-phone"
                  type="tel"
                  required
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="e.g. 98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#1e1b4b] outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="wa-form-company" className="block text-xs font-bold text-slate-700 mb-1">
                  Organization / Company
                </label>
                <input
                  id="wa-form-company"
                  type="text"
                  value={waCompany}
                  onChange={(e) => setWaCompany(e.target.value)}
                  placeholder="e.g. Hospital, Municipality, Hotel, Business"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#1e1b4b] outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="wa-form-msg" className="block text-xs font-bold text-slate-700 mb-1">
                  Your Inquiry / Message
                </label>
                <textarea
                  id="wa-form-msg"
                  rows={3}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  placeholder="What service are you looking for? (AI Receptionist, Cold Calling, PBX...)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#1e1b4b] outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Opening WhatsApp...' : 'Continue to WhatsApp'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

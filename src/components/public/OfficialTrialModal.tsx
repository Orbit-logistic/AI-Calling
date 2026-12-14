'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ArrowRight,
  UserCheck,
  X,
  ShieldCheck,
} from 'lucide-react';

import { SIGNUP_INDUSTRY_OPTIONS } from '@/lib/crm/industryProfiles';

interface OfficialTrialFormProps {
  mode?: 'FREE_TRIAL' | 'DEMO';
  onClose?: () => void;
  onOpenSignIn?: () => void;
  embedded?: boolean;
  selectedPlanSummary?: string;
}

const INDUSTRIES = SIGNUP_INDUSTRY_OPTIONS;

const TEAM_SIZES = [
  '1–5 Channels / Extensions',
  '5–15 Channels / Extensions',
  '15–50 Channels / Enterprise',
  '50+ Multi-Department Scale',
];

export function OfficialTrialFormContent({
  mode = 'FREE_TRIAL',
  onClose,
  onOpenSignIn,
  embedded = false,
  selectedPlanSummary,
}: OfficialTrialFormProps) {
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [liveErrorAnnouncement, setLiveErrorAnnouncement] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [selectedIndustry, setSelectedIndustry] = useState('');
  const [customIndustry, setCustomIndustry] = useState('');
  const [submittedOrg, setSubmittedOrg] = useState<string | null>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const controls = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input, select, textarea'
    );
    controls.forEach((el) => {
      if (!el.hasAttribute('aria-invalid')) {
        el.setAttribute('aria-invalid', 'false');
      }
    });

    const syncAria = (target: EventTarget | null, shouldAnnounce = false) => {
      if (
        !(
          target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement
        )
      ) {
        return;
      }

      const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
      const invalid = supportsUserInvalid
        ? target.matches(':user-invalid')
        : !target.validity.valid;

      if (!supportsUserInvalid) {
        target.classList.toggle('user-invalid-fallback', invalid);
      }

      target.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      const errorId = target.dataset.error;
      if (errorId) {
        const ids = (target.getAttribute('aria-describedby') || '')
          .split(/\s+/)
          .filter((id) => id && id !== errorId);
        if (invalid) ids.push(errorId);
        if (ids.length) target.setAttribute('aria-describedby', ids.join(' '));
        else target.removeAttribute('aria-describedby');

        if (invalid && shouldAnnounce) {
          const msgEl = document.getElementById(errorId);
          if (msgEl) {
            setLiveErrorAnnouncement(msgEl.textContent || 'Required field missing.');
          }
        }
      }
    };

    const handleBlur = (e: FocusEvent) => syncAria(e.target, true);
    const handleInput = (e: Event) => {
      if ((e.target as HTMLElement)?.getAttribute('aria-invalid') === 'true') {
        syncAria(e.target, false);
      }
    };
    const handleChange = (e: Event) => syncAria(e.target, true);
    const handleInvalid = (e: Event) => {
      syncAria(e.target, false);
    };

    form.addEventListener('blur', handleBlur, true);
    form.addEventListener('input', handleInput, true);
    form.addEventListener('change', handleChange, true);
    form.addEventListener('invalid', handleInvalid, true);

    return () => {
      form.removeEventListener('blur', handleBlur, true);
      form.removeEventListener('input', handleInput, true);
      form.removeEventListener('change', handleChange, true);
      form.removeEventListener('invalid', handleInvalid, true);
    };
  }, [submittedOrg]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);

    const form = e.currentTarget;
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector<HTMLElement>(':invalid');
      firstInvalid?.focus();
      form.reportValidity();
      return;
    }

    setIsSubmitting(true);
    const fd = new FormData(form);
    const payload = {
      requestType: mode,
      fullName: String(fd.get('fullName') || ''),
      designation: String(fd.get('designation') || ''),
      workEmail: String(fd.get('workEmail') || ''),
      mobilePhone: String(fd.get('mobilePhone') || ''),
      organizationName: String(fd.get('organizationName') || ''),
      industry:
        selectedIndustry === 'Others'
          ? customIndustry.trim()
          : String(fd.get('industry') || ''),
      officeLandline: String(fd.get('officeLandline') || ''),
      officialAddress: String(fd.get('officialAddress') || ''),
      teamSize: String(fd.get('teamSize') || ''),
      websiteOrPan: String(fd.get('websiteOrPan') || ''),
      authorizedConsent: fd.get('authorizedConsent') === 'on',
      selectedPlanSummary: selectedPlanSummary || undefined,
      companyFaxTrap: String(fd.get('companyFaxTrap') || ''),
    };

    try {
      const res = await fetch('/api/free-trial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || 'Submission failed. Please verify all mandatory fields.');
      } else {
        setSubmittedOrg(json.organizationName || payload.organizationName);
      }
    } catch {
      setServerError('Network error while submitting organization request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedOrg) {
    return (
      <div className="p-8 sm:p-10 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-purple-700/12 border border-purple-500/25 flex items-center justify-center mx-auto text-purple-700">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h2 id={titleId} className="text-2xl sm:text-3xl font-black text-[#1e1b4b]">
          Official Trial Request Received
        </h2>
        <p className="text-sm sm:text-base text-purple-950/75 max-w-lg mx-auto font-medium leading-relaxed">
          Thank you. Your official onboarding request for{' '}
          <span className="font-black text-[#1e1b4b]">{submittedOrg}</span> has been queued for B2B
          verification and workspace provisioning.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-sm font-bold shadow-md hover:opacity-95"
            >
              Return to Nexus
            </button>
          ) : (
            <Link
              href="/"
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-sm font-bold shadow-md"
            >
              Back to Home
            </Link>
          )}
          <Link
            href="/login"
            className="px-6 py-3 rounded-xl bg-white/75 border border-purple-300/60 text-sm font-bold text-[#1e1b4b] hover:bg-white"
          >
            Existing User Sign In →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={embedded ? 'p-6 sm:p-8' : 'p-6 sm:p-8 relative'}>
      <div className="visually-hidden" aria-live="polite">
        {liveErrorAnnouncement}
      </div>

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-[11px] font-extrabold uppercase tracking-wider text-purple-900">
          <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
          Official B2B &amp; Institutional Access Only
        </span>

        <div className="flex items-center gap-3">
          {onOpenSignIn ? (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="text-xs sm:text-sm font-bold text-purple-800 hover:text-purple-950 hover:underline"
            >
              Already registered? Sign In →
            </button>
          ) : (
            <Link
              href="/login"
              className="text-xs sm:text-sm font-bold text-purple-800 hover:text-purple-950 hover:underline"
            >
              Already registered? Sign In →
            </Link>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-white/75 hover:bg-white border border-purple-200 flex items-center justify-center text-purple-950 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="text-center mb-6">
        {selectedPlanSummary && (
          <div className="mb-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-700/12 border border-purple-500/30 text-xs font-black text-purple-900">
            Selected Plan: {selectedPlanSummary}
          </div>
        )}
        <h1 id={titleId} className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
          {mode === 'DEMO'
            ? "Book Your Organization's Live Demo"
            : "Start Your Organization's Free Trial"}
        </h1>
        <p className="text-xs sm:text-sm text-purple-950/70 font-medium mt-1.5 max-w-xl mx-auto">
          Nexus serves verified businesses, municipalities, hospitals, and institutions — not
          personal accounts. Please complete all mandatory (<span className="text-rose-600 font-bold">*</span>) personal and official details.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-5 p-3.5 rounded-2xl bg-gradient-to-r from-orange-500/15 to-rose-500/20 border border-rose-400/40 text-rose-800 text-xs sm:text-sm font-bold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="sr-only" aria-hidden="true">
          <label htmlFor={`${titleId}-fax-trap`}>Company Fax</label>
          <input
            id={`${titleId}-fax-trap`}
            name="companyFaxTrap"
            type="text"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
        {/* Section A: Personal Contact Details */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 border-b border-purple-900/10 pb-2">
            <UserCheck className="w-4 h-4 text-purple-700" />
            <h2 className="text-sm font-black text-[#1e1b4b]">
              Personal Contact Details <span className="text-rose-600">*</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${titleId}-fullName`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-fullName`}
                name="fullName"
                type="text"
                autoComplete="name"
                required
                autoFocus={!embedded}
                data-error={`${titleId}-fullName-err`}
                placeholder="e.g. Ramesh Adhikari"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-fullName-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Full name is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-designation`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Official Designation / Role <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-designation`}
                name="designation"
                type="text"
                autoComplete="organization-title"
                required
                data-error={`${titleId}-designation-err`}
                placeholder="e.g. IT Officer / Operations Head"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-designation-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Official designation is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-workEmail`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Work Email <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-workEmail`}
                name="workEmail"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                data-error={`${titleId}-workEmail-err`}
                placeholder="e.g. ramesh@organization.gov.np"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-workEmail-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Valid official work email is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-mobilePhone`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Direct Mobile Number <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-mobilePhone`}
                name="mobilePhone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                required
                data-error={`${titleId}-mobilePhone-err`}
                placeholder="e.g. +977 98XXXXXXXX"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-mobilePhone-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Direct mobile number is required.
              </p>
            </div>
          </div>
        </div>

        {/* Section B: Official Organization Details */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 border-b border-purple-900/10 pb-2">
            <Building2 className="w-4 h-4 text-purple-700" />
            <h2 className="text-sm font-black text-[#1e1b4b]">
              Official Organization Details <span className="text-rose-600">*</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${titleId}-orgName`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Your Company Name <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-orgName`}
                name="organizationName"
                type="text"
                autoComplete="organization"
                required
                data-error={`${titleId}-orgName-err`}
                placeholder="e.g. Changunarayan Municipality / Apex Pvt. Ltd."
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-orgName-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Your company name is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-industry`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Industry / Sector <span className="text-rose-600">*</span>
              </label>
              <select
                id={`${titleId}-industry`}
                name="industry"
                value={selectedIndustry}
                onChange={(e) => setSelectedIndustry(e.target.value)}
                required
                data-error={`${titleId}-industry-err`}
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-600"
              >
                <option value="" disabled>
                  Select industry / sector
                </option>
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
              {selectedIndustry === 'Others' && (
                <div className="mt-2">
                  <label htmlFor={`${titleId}-custom-industry`} className="sr-only">
                    Specify your industry or sector
                  </label>
                  <input
                    id={`${titleId}-custom-industry`}
                    name="customIndustry"
                    type="text"
                    required
                    value={customIndustry}
                    onChange={(e) => setCustomIndustry(e.target.value)}
                    placeholder="Enter your custom industry / sector"
                    className="nexus-trial-field w-full px-3.5 py-2 rounded-xl bg-white/90 border border-purple-300 text-sm text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              )}
              <p id={`${titleId}-industry-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Please select your sector.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-landline`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Office Landline / Official Phone <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-landline`}
                name="officeLandline"
                type="tel"
                inputMode="tel"
                required
                data-error={`${titleId}-landline-err`}
                placeholder="e.g. 01-XXXXXXX"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-landline-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Official landline / phone is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-address`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Your Official Address <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-address`}
                name="officialAddress"
                type="text"
                autoComplete="street-address"
                required
                data-error={`${titleId}-address-err`}
                placeholder="e.g. Bhaktapur, Bagmati"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-address-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Your official address is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-teamSize`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Estimated Team Extensions / Channels <span className="text-rose-600">*</span>
              </label>
              <select
                id={`${titleId}-teamSize`}
                name="teamSize"
                defaultValue=""
                required
                data-error={`${titleId}-teamSize-err`}
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] focus:outline-none focus:ring-2 focus:ring-purple-600"
              >
                <option value="" disabled>
                  Choose team / channel size
                </option>
                {TEAM_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p id={`${titleId}-teamSize-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Estimated team size is required.
              </p>
            </div>

            <div>
              <label htmlFor={`${titleId}-websiteOrPan`} className="block text-xs font-bold text-[#1e1b4b] mb-1">
                Official Website / Registration / PAN No. <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${titleId}-websiteOrPan`}
                name="websiteOrPan"
                type="text"
                autoComplete="url"
                required
                data-error={`${titleId}-websiteOrPan-err`}
                placeholder="e.g. organization.com.np / PAN"
                className="nexus-trial-field w-full px-3.5 py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-sm text-[#1e1b4b] placeholder:text-purple-950/40 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <p id={`${titleId}-websiteOrPan-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold mt-1">
                <span role="img" aria-label="Error">!</span> Website or registration/PAN number is required.
              </p>
            </div>
          </div>
        </div>

        {/* Consent & Submit Row */}
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-purple-900/10">
          <div className="space-y-1">
            <label className="flex items-start gap-2.5 text-xs font-semibold text-purple-950/80 cursor-pointer">
              <input
                id={`${titleId}-consent`}
                name="authorizedConsent"
                type="checkbox"
                required
                data-error={`${titleId}-consent-err`}
                className="nexus-trial-field mt-0.5 rounded border-purple-400 text-purple-700 focus:ring-purple-600"
              />
              <span>
                I confirm I am an authorized representative of this organization.{' '}
                <span className="text-rose-600">*</span>
              </span>
            </label>
            <p id={`${titleId}-consent-err`} className="nexus-field-error items-center gap-1 text-[11px] text-rose-600 font-semibold">
              <span role="img" aria-label="Error">!</span> Representative confirmation is required.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 disabled:opacity-60 text-white text-sm font-black shadow-[0_10px_25px_-6px_rgba(109,40,217,0.5)] inline-flex items-center gap-2 transition-all"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Official Trial Request'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="hidden xl:block text-[11px] font-semibold text-purple-950/60 max-w-[130px] leading-tight">
              Instant workspace review &amp; sandbox activation
            </span>
          </div>
        </div>
      </form>
    </div>
  );
}

export function OfficialTrialDialog({
  open,
  mode,
  onClose,
  onOpenSignIn,
  selectedPlanSummary,
}: {
  open: boolean;
  mode: 'FREE_TRIAL' | 'DEMO';
  onClose: () => void;
  onOpenSignIn?: () => void;
  selectedPlanSummary?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Light dismiss fallback using pointer coordinates when dialog[closedby="any"] is absent
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-3xl p-0 bg-transparent border-0 shadow-2xl overflow-visible backdrop:bg-[#1e1b4b]/35"
    >
      <div className="glass-frosted-card rounded-3xl max-h-[90vh] overflow-y-auto border border-white/85 shadow-[0_28px_60px_-15px_rgba(76,29,149,0.35)]">
        {open && (
          <OfficialTrialFormContent
            mode={mode}
            selectedPlanSummary={selectedPlanSummary}
            onClose={() => dialogRef.current?.close()}
            onOpenSignIn={
              onOpenSignIn
                ? () => {
                    dialogRef.current?.close();
                    onOpenSignIn();
                  }
                : undefined
            }
          />
        )}
      </div>
    </dialog>
  );
}

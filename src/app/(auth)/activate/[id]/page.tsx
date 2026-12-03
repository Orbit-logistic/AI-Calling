'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/Button';
import { Lock, CheckCircle, Eye, EyeOff, Building2, KeyRound, ArrowRight, Bot } from 'lucide-react';

interface ActivationDetails {
  firstName: string;
  lastName: string;
  email: string;
  companyName: string;
  jobTitle: string;
  department?: string | null;
  assignedRole: string;
  isColleagueInvite: boolean;
  otpVerified?: boolean;
}

export default function ActivatePage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = React.use(params);

  const [step, setStep] = useState<'otp' | 'password' | 'success' | 'invalid'>('otp');
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [details, setDetails] = useState<ActivationDetails | null>(null);
  const [invalidReason, setInvalidReason] = useState('');

  const [activationCode, setActivationCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/auth/activate/details?id=${encodeURIComponent(id)}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data?.pending) {
          setInvalidReason(data?.error || 'Invalid or expired activation link.');
          setStep('invalid');
          return;
        }
        setDetails(data.pending);
        if (data.pending.otpVerified) {
          setStep('password');
        }
      } catch {
        if (active) {
          setInvalidReason('Could not verify your activation link. Please try again.');
          setStep('invalid');
        }
      } finally {
        if (active) setLoadingDetails(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanCode = activationCode.trim();
    if (!/^[0-9]{6}$/.test(cleanCode)) {
      setErrorMsg('Please enter the 6-digit OTP code from your email.');
      return;
    }

    setSubmitting(true);
    try {
      const verifyResponse = await fetch('/api/auth/activate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingId: id, code: cleanCode }),
      });
      const verifyData = await verifyResponse.json();
      if (!verifyResponse.ok) {
        throw new Error(verifyData.error || 'Invalid or expired OTP code.');
      }

      setStep('password');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (!details?.email) {
      setErrorMsg('Missing account details. Please reload the link from your email.');
      return;
    }

    setSubmitting(true);
    try {
      const finalizeRes = await fetch('/api/auth/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pendingId: id,
          email: details.email,
          password,
        }),
      });
      const finalizeData = await finalizeRes.json();
      if (!finalizeRes.ok) {
        throw new Error(finalizeData.error || 'Failed to save password and activate account.');
      }

      setStep('success');
      setTimeout(() => {
        router.push('/login');
      }, 2500);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDetails) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-frosted-card p-8 rounded-3xl text-center max-w-md w-full text-sm font-bold text-purple-900">
          Loading verification page...
        </div>
      </div>
    );
  }

  if (step === 'invalid') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-frosted-card p-8 rounded-3xl text-center max-w-md w-full space-y-4">
          <h2 className="text-2xl font-black text-[#1e1b4b]">Activation Link Unavailable</h2>
          <p className="text-sm font-medium text-rose-700">{invalidReason}</p>
          <Link
            href="/login"
            className="inline-block px-6 py-3 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-sm font-bold"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  if (step === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-frosted-card p-8 rounded-3xl text-center max-w-md w-full">
          <CheckCircle className="h-16 w-16 text-emerald-600 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-[#1e1b4b] mb-2">Account Activated!</h2>
          <p className="text-purple-950/70 font-medium text-sm mb-4">
            Your password has been saved. You can now log in with <strong>{details?.email}</strong>. Redirecting...
          </p>
          <Link href="/login" className="text-sm font-bold text-purple-800 hover:underline">
            Go to Login now
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="w-full max-w-md relative z-10">
        <div className="glass-frosted-card rounded-3xl p-8">
          <div className="flex justify-center mb-5">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="bg-gradient-to-br from-purple-700 to-violet-700 p-2 rounded-2xl shadow-lg">
                <Bot className="h-6 w-6 text-white" />
              </div>
              <span className="font-black text-2xl tracking-tight text-[#1e1b4b]">Nexus</span>
            </Link>
          </div>

          {step === 'otp' ? (
            <>
              <h2 className="text-2xl font-black text-center text-[#1e1b4b] mb-2">
                Verify Your Email OTP
              </h2>
              <p className="text-center text-purple-950/65 mb-6 text-sm font-medium">
                Enter the 6-digit OTP sent to your email to continue setting your password.
              </p>

              {details && (
                <div className="mb-5 rounded-2xl bg-purple-50/90 border border-purple-200 p-3.5 text-xs text-[#1e1b4b] space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-purple-900">
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>{details.companyName}</span>
                  </div>
                  <div className="text-purple-950/80 font-medium">
                    {details.firstName} {details.lastName} • {details.email}
                  </div>
                  {details.isColleagueInvite && (
                    <div className="text-purple-800 font-bold">
                      Assigned Role: {details.jobTitle} ({details.assignedRole})
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                  {errorMsg}
                </p>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-purple-700" />
                    <span>6-Digit Verification OTP</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={activationCode}
                    onChange={(e) => setActivationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full bg-white/85 border border-white/95 text-[#1e1b4b] rounded-xl px-4 py-3.5 text-center text-2xl font-black tracking-[0.5em] focus:ring-2 focus:ring-purple-500/35 outline-none"
                    placeholder="000000"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 font-bold rounded-xl flex items-center justify-center gap-2"
                >
                  <span>{submitting ? 'Verifying OTP...' : 'Submit OTP & Continue'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </form>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-black text-center text-[#1e1b4b] mb-2">
                Create Your Password
              </h2>
              <p className="text-center text-purple-950/65 mb-6 text-sm font-medium">
                OTP verified! Set a password for <strong>{details?.email}</strong> to sign in anytime.
              </p>

              {errorMsg && (
                <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                  {errorMsg}
                </p>
              )}

              <form onSubmit={handleSetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                    New Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock className="h-4 w-4 text-purple-700/60" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoFocus
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-white/85 border border-white/95 text-[#1e1b4b] rounded-xl pl-10 pr-12 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-purple-800/60 hover:text-purple-950"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock className="h-4 w-4 text-purple-700/60" />
                    </div>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-white/85 border border-white/95 text-[#1e1b4b] rounded-xl pl-10 pr-12 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-purple-800/60 hover:text-purple-950"
                    >
                      {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" disabled={submitting} className="w-full h-12 mt-2 font-bold rounded-xl">
                  {submitting ? 'Saving Password & Activating...' : 'Save Password & Activate Account'}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

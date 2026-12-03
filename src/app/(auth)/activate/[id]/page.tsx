'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/Button';
import { Lock, CheckCircle, Eye, EyeOff, Building2 } from 'lucide-react';

interface ActivationDetails {
  firstName: string;
  lastName: string;
  email: string;
  companyName: string;
  jobTitle: string;
  department?: string | null;
  assignedRole: string;
  isColleagueInvite: boolean;
}

export default function ActivatePage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activationCode, setActivationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [details, setDetails] = useState<ActivationDetails | null>(null);

  const { id } = React.use(params);
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    fetch(`/api/auth/activate/details?id=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.pending) {
          setDetails(data.pending);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/auth/activate/details?id=${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error('Invalid or expired activation link.');
      const { pending } = await res.json();

      const verifyResponse = await fetch('/api/auth/activate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingId: id, code: activationCode.trim() }),
      });
      if (!verifyResponse.ok) {
        const verificationError = await verifyResponse.json();
        throw new Error(verificationError.error || 'Could not verify the activation code.');
      }

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: pending.email,
        password,
      });

      if (authError) throw new Error(authError.message);
      if (!authData.user) throw new Error('Failed to create user in Supabase.');

      const finalizeRes = await fetch('/api/auth/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pendingId: id,
          userId: authData.user.id,
          email: pending.email,
        }),
      });

      if (!finalizeRes.ok) {
        const errorData = await finalizeRes.json();
        throw new Error(errorData.error || 'Failed to finalize account.');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push('/login');
      }, 2500);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Activation failed');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-frosted-card p-8 rounded-3xl text-center max-w-md w-full">
          <CheckCircle className="h-16 w-16 text-purple-700 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-[#1e1b4b] mb-2">Account Activated!</h2>
          <p className="text-purple-950/70 font-medium text-sm mb-4">
            You can now sign in with your email and new password. Redirecting to login page...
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
          <h2 className="text-2xl font-black text-center text-[#1e1b4b] mb-2">Activate Your Account</h2>
          <p className="text-center text-purple-950/65 mb-6 text-sm font-medium">
            Enter the 6-digit OTP sent to your email, then create your password.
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

          <form onSubmit={handleActivate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                Email verification code (OTP)
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 text-center text-xl font-bold tracking-[0.5em] focus:ring-2 focus:ring-purple-500/35 outline-none"
                placeholder="000000"
              />
            </div>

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
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl pl-10 pr-12 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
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
                  className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl pl-10 pr-12 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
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

            <Button type="submit" disabled={loading} className="w-full h-12 mt-2 font-bold rounded-xl">
              {loading ? 'Verifying & Activating...' : 'Verify OTP & Activate'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

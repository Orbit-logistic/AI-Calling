'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Bot, Lock, Mail, ArrowRight, Eye, EyeOff, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/Button';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialId = searchParams.get('id') || '';
  const initialEmail = searchParams.get('email') || '';

  const [resetId, setResetId] = useState(initialId);
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [success, setSuccess] = useState(false);

  const handleResendOtp = async () => {
    if (!email.trim()) {
      setErrorMsg('Enter your registered email address first.');
      return;
    }
    setResending(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not resend OTP.');
      }
      if (typeof result.resetId === 'string') {
        setResetId(result.resetId);
      }
      setInfoMsg('A fresh 6-digit OTP has been sent to your email.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend OTP.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (!/^[0-9]{6}$/.test(code.trim())) {
      setErrorMsg('Please enter the 6-digit OTP from your email.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetId: resetId || undefined,
          email: email.trim(),
          code: code.trim(),
          password,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not reset password.');
      }
      setSuccess(true);
      setTimeout(() => {
        router.push('/login');
      }, 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden p-4">
      <div className="w-full max-w-md relative z-10">
        <div className="glass-frosted-card rounded-3xl p-8">
          <div className="flex justify-center mb-6">
            <Link href="/" className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-purple-700 to-violet-700 p-2.5 rounded-2xl shadow-lg">
                <Bot className="h-7 w-7 text-white" />
              </div>
              <span className="font-black text-3xl tracking-tight text-[#1e1b4b]">Nexus</span>
            </Link>
          </div>

          {success ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
              <h1 className="text-2xl font-black text-[#1e1b4b]">Password Updated!</h1>
              <p className="text-sm font-medium text-purple-950/70">
                Your password has been changed successfully. Redirecting to login...
              </p>
              <Link href="/login" className="inline-block text-sm font-bold text-purple-800 hover:underline">
                Go to Login now
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-3xl font-black text-center text-[#1e1b4b] tracking-tight">
                Change Password
              </h1>
              <p className="text-purple-950/65 text-center text-sm font-medium mt-2 mb-6">
                Verify your 6-digit email OTP and enter a new password for Nexus AI Call
              </p>

              {errorMsg && (
                <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                  {errorMsg}
                </p>
              )}
              {infoMsg && (
                <p className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
                  {infoMsg}
                </p>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                    Email Address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Mail className="h-4 w-4 text-purple-700/60" />
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                      placeholder="email@example.com"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                      6-Digit Email OTP
                    </label>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={resending}
                      className="text-xs font-bold text-purple-800 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {resending ? 'Sending...' : 'Resend OTP'}
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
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
                      className="w-full pl-10 pr-12 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                      placeholder="••••••••••••"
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
                      className="w-full pl-10 pr-12 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                      placeholder="••••••••••••"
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

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 mt-2 font-bold rounded-xl flex items-center justify-center gap-2"
                >
                  {loading ? 'Updating Password...' : 'Verify OTP & Change Password'}
                  <ArrowRight className="h-5 w-5" />
                </Button>

                <div className="text-center pt-2">
                  <Link href="/login" className="text-sm font-bold text-purple-800 hover:underline">
                    Back to Login
                  </Link>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-purple-900">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}

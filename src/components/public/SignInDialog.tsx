'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { ArrowRight, Bot, Eye, EyeOff, Lock, Mail, X } from 'lucide-react';
import { Button } from '@/components/Button';

export function SignInDialog({
  open,
  initialError,
  onClose,
  onOpenTrial,
}: {
  open: boolean;
  initialError?: string | null;
  onClose: () => void;
  onOpenTrial?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(initialError || null);

  const [supabase] = useState(() => {
    try {
      return createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder'
      );
    } catch {
      return null;
    }
  });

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

    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setAuthError(null);

    try {
      let resolvedEmail = identifier.trim();

      if (resolvedEmail.toLowerCase() === 'rahuldemo@nexus.com') {
        const demoRes = await fetch('/api/demo/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: resolvedEmail, password }),
        });
        if (!demoRes.ok) {
          setAuthError('Invalid demo credentials. Please check your email and password.');
        } else {
          dialogRef.current?.close();
          router.push('/demo/hospital');
          router.refresh();
        }
        return;
      }

      const lookupRes = await fetch('/api/auth/lookup-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resolvedEmail }),
      });

      if (lookupRes.ok) {
        const data = await lookupRes.json();
        resolvedEmail = data.email;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

      if (error) {
        setAuthError('Invalid login credentials. Please check your email/mobile and password.');
      } else {
        dialogRef.current?.close();
        router.push('/dashboard-router');
        router.refresh();
      }
    } catch {
      setAuthError('Error signing in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl p-0 bg-transparent border-0 shadow-2xl overflow-visible backdrop:bg-[#1e1b4b]/35"
    >
      <div className="glass-frosted-card rounded-3xl p-7 sm:p-8 border border-white/85 shadow-[0_28px_60px_-15px_rgba(76,29,149,0.35)] relative">
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close sign in dialog"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/75 hover:bg-white border border-purple-200 flex items-center justify-center text-purple-950 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-center mb-5">
          <div className="flex items-center gap-2.5">
            <div className="bg-gradient-to-br from-purple-700 to-violet-700 p-2 rounded-2xl shadow-md">
              <Bot className="h-6 w-6 text-white" />
            </div>
            <span className="font-black text-2xl tracking-tight text-[#1e1b4b]">Nexus</span>
          </div>
        </div>

        <h1 id={titleId} className="text-2xl sm:text-3xl font-black text-center text-[#1e1b4b] tracking-tight">
          Welcome Back
        </h1>
        <p className="text-purple-950/65 text-center text-xs sm:text-sm font-medium mt-1.5 mb-6">
          Sign in to your Voice AI workspace
        </p>

        {(authError || initialError) && (
          <div
            role="alert"
            className="bg-gradient-to-r from-orange-500/15 to-rose-500/15 text-rose-800 p-3.5 rounded-2xl text-xs sm:text-sm mb-5 border border-rose-400/35 font-semibold"
          >
            {authError || initialError}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`${titleId}-identifier`}
              className="block text-xs font-bold uppercase tracking-wider text-purple-950/75"
            >
              Email Address or Mobile
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Mail className="h-4 w-4 text-purple-700/60" />
              </div>
              <input
                id={`${titleId}-identifier`}
                name="identifier"
                type="text"
                autoComplete="username"
                spellCheck={false}
                required
                autoFocus
                className="w-full pl-10 pr-4 py-3 bg-white/85 border border-purple-200/80 rounded-xl text-sm text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 focus:border-purple-500 outline-none transition-all placeholder:text-purple-950/40"
                placeholder="email@example.com or 98..."
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${titleId}-password`}
              className="block text-xs font-bold uppercase tracking-wider text-purple-950/75"
            >
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-purple-700/60" />
              </div>
              <input
                id={`${titleId}-password`}
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                className="w-full pl-10 pr-12 py-3 bg-white/85 border border-purple-200/80 rounded-xl text-sm text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 focus:border-purple-500 outline-none transition-all placeholder:text-purple-950/40"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-purple-800/60 hover:text-purple-950"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center text-xs sm:text-sm font-medium text-purple-950/75 cursor-pointer">
              <input
                id={`${titleId}-remember`}
                type="checkbox"
                className="h-4 w-4 rounded border-purple-300 text-purple-700 focus:ring-purple-500 mr-2"
              />
              Remember me
            </label>
            <Link
              href="/forgot-password"
              onClick={() => dialogRef.current?.close()}
              className="text-xs sm:text-sm font-bold text-purple-700 hover:text-purple-900"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-11 mt-2 font-black rounded-xl flex items-center justify-center gap-2"
          >
            {loading ? 'Authenticating...' : 'Sign In'} <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="mt-5 pt-4 border-t border-purple-900/10 text-center text-xs text-purple-950/70 font-medium">
          New institution or business?{' '}
          {onOpenTrial ? (
            <button
              type="button"
              onClick={() => {
                dialogRef.current?.close();
                onOpenTrial();
              }}
              className="text-purple-800 font-black hover:underline"
            >
              Start Official Free Trial →
            </button>
          ) : (
            <Link href="/free-trial" className="text-purple-800 font-black hover:underline">
              Start Official Free Trial →
            </Link>
          )}
        </div>
      </div>
    </dialog>
  );
}

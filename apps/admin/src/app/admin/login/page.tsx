'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { resolveSafePostLoginPath } from '@convoza/shared-types';
import {
  ShieldAlert,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import {
  getAdminApiBaseUrl,
  persistAdminSessionUiState,
  resolveAdminBotShield,
} from '../../../lib/api';
import { ThemeToggle } from '../../../components/ThemeToggle';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const botPayload = await resolveAdminBotShield(email);
      const res = await fetch(`${getAdminApiBaseUrl()}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-auth-surface': 'admin',
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          ...botPayload,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Invalid root administrator credentials');
      }

      if (json.data?.mfaRequired) {
        setMfaChallengeToken(json.data.mfaChallengeToken);
        setMfaCode('');
        return;
      }

      if (!json.data?.user?.isSuperAdmin) {
        throw new Error(
          'Access Denied: Root Super Administrator privileges are required for this console.'
        );
      }

      persistAdminSessionUiState(json.data.user, json.data.csrfToken);
      const rawNext =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      router.push(resolveSafePostLoginPath(rawNext, 'admin'));
    } catch (err: any) {
      setError(err.message || 'Unable to verify Super Admin credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken || !mfaCode.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${getAdminApiBaseUrl()}/auth/2fa/verify-login`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-auth-surface': 'admin',
        },
        body: JSON.stringify({
          mfaChallengeToken,
          code: mfaCode.trim(),
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Invalid verification code');
      }

      if (!json.data?.user?.isSuperAdmin) {
        throw new Error('Access Denied: Root Super Administrator privileges are required.');
      }

      persistAdminSessionUiState(json.data.user, json.data.csrfToken);
      const rawNext =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      router.push(resolveSafePostLoginPath(rawNext, 'admin'));
    } catch (err: any) {
      setError(err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#f4fbf6] dark:bg-[#04190e] text-[#062415] dark:text-[#eef8f1] relative overflow-x-hidden">
      <div className="wa-auth-grid-bg pointer-events-none" aria-hidden="true" />
      <div className="wa-auth-ambient pointer-events-none" aria-hidden="true" />

      {/* WA IGNITE Frosted Header */}
      <header className="sticky top-0 z-30 bg-[#f4faf6]/95 dark:bg-[#062415]/95 backdrop-blur-md border-b border-[#d5e5db] dark:border-[#bfe8cb]/15">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="bg-white rounded-xl px-2.5 py-1 shadow-xs border border-[#d5e5db] dark:border-transparent">
              <img
                src="/wa-ignite/images/wa-ignite-logo.png"
                width={500}
                height={400}
                alt="WA IGNITE"
                className="h-9 sm:h-10 w-auto object-contain block"
              />
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35">
              Root Admin
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Centered Editorial Root Control Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full mx-auto">
          <div className="bg-white dark:bg-[#062415] rounded-[28px] border border-[#bfe8cb] dark:border-[#bfe8cb]/20 p-7 sm:p-9 shadow-[0_24px_70px_rgba(4,25,14,0.12)]">
            <div className="text-center mb-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-[10.5px] font-bold uppercase tracking-[0.12em]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Restricted Control Plane</span>
              </div>
              <h1 className="mt-4 text-2xl sm:text-[1.85rem] font-bold text-[#062415] dark:text-white tracking-[-0.025em]">
                {mfaChallengeToken ? (
                  'Two-Step Verification'
                ) : (
                  <>
                    <span className="text-[#138a24] dark:text-[#6ce000]">WA IGNITE</span> Super Admin
                  </>
                )}
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-[#4f6b5b] dark:text-[#b7cebf]">
                {mfaChallengeToken
                  ? 'Enter your 6-digit authenticator code or single-use recovery code'
                  : 'Authorized operators only. Every sign-in event is recorded.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-500/40 rounded-2xl flex items-center gap-2.5 text-rose-800 dark:text-rose-200 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="font-semibold">{error}</span>
              </div>
            )}

            {mfaChallengeToken ? (
              <form onSubmit={handleVerifyMfa} className="space-y-4">
                <div>
                  <label
                    htmlFor="adminMfaCode"
                    className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider mb-1.5"
                  >
                    Authenticator or Recovery Code
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      id="adminMfaCode"
                      type="text"
                      required
                      autoFocus
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456 or ABCD-EFGH"
                      className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] text-[#062415] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-bold tracking-widest"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="wa-primary-pill-btn w-full py-3.5 px-4 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify Root Session</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="adminEmail"
                    className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider mb-1.5"
                  >
                    Root Admin Email
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      id="adminEmail"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@emperorsmartsolutions.com"
                      className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] text-[#062415] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="adminPassword"
                    className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider mb-1.5"
                  >
                    Master Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="adminPassword"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter master password"
                      className="w-full pl-11 pr-12 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] text-[#062415] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-[#7c9686] hover:text-[#062415] dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="wa-primary-pill-btn w-full py-3.5 px-4 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Root Access...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In to Control Plane</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#4f6b5b] dark:text-[#8fb09c]">
            <ShieldCheck className="w-4 h-4 text-[#138a24] dark:text-[#6ce000] shrink-0" />
            <span>Emperor Smart Solutions · Protected Operator Access</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-[#4f6b5b] dark:text-[#7c9686]">
        WA IGNITE Platform Control Plane · © 2026 Emperor Smart Solutions
      </footer>
    </div>
  );
}

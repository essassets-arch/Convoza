'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { WaIgniteAuthShell } from '../../components/WaIgniteAuthShell';
import {
  getApiBaseUrl,
  buildDashboardRedirectUrl,
  persistWorkspaceSessionUiState,
  resolveBotShieldPayload,
} from '../../lib/api';
import {
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  MessageSquare,
  PhoneCall,
  Users,
} from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2-Step Authenticator Verification State
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  // Forgot Password Modal State
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);

  // Optional Cloudflare Turnstile Widget (when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set)
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');

  useEffect(() => {
    if (!siteKey || !turnstileRef.current) return;
    const w = window as any;
    if (w.turnstile && widgetIdRef.current === null) {
      widgetIdRef.current = w.turnstile.render(turnstileRef.current, {
        sitekey: siteKey,
        action: 'login',
        callback: (token: string) => setTurnstileToken(token),
      });
    }
  }, [siteKey]);

  const resetTurnstile = () => {
    const w = window as any;
    if (siteKey && w.turnstile && widgetIdRef.current !== null) {
      w.turnstile.reset(widgetIdRef.current);
      setTurnstileToken('');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const botPayload = await resolveBotShieldPayload('login', email, turnstileToken);
      const res = await fetch(`${getApiBaseUrl()}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          ...botPayload,
        }),
      });

      const json = await res.json().catch(() => ({}));
      resetTurnstile();

      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Sign in failed. Please check your email and password.');
      }

      if (json.data?.mfaRequired) {
        setMfaChallengeToken(json.data.mfaChallengeToken);
        setMfaCode('');
        return;
      }

      const primaryOrg = json.data.organizations?.[0];
      persistWorkspaceSessionUiState({
        user: json.data.user,
        orgId: primaryOrg?.id,
        orgName: primaryOrg?.name,
        csrfToken: json.data.csrfToken,
      });

      const rawNext =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      window.location.href = buildDashboardRedirectUrl({
        orgId: primaryOrg?.id,
        orgName: primaryOrg?.name,
        nextPath: rawNext,
      });
    } catch (err: any) {
      setError(err.message || 'Unable to reach sign-in service');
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
      const res = await fetch(`${getApiBaseUrl()}/auth/2fa/verify-login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mfaChallengeToken,
          code: mfaCode.trim(),
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Verification code is invalid.');
      }

      const primaryOrg = json.data.organizations?.[0];
      persistWorkspaceSessionUiState({
        user: json.data.user,
        orgId: primaryOrg?.id,
        orgName: primaryOrg?.name,
        csrfToken: json.data.csrfToken,
      });

      const rawNext =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      window.location.href = buildDashboardRedirectUrl({
        orgId: primaryOrg?.id,
        orgName: primaryOrg?.name,
        nextPath: rawNext,
      });
    } catch (err: any) {
      setError(err.message || 'Could not verify code');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotSending(true);
    setForgotMessage(null);
    try {
      const botPayload = await resolveBotShieldPayload('forgot_password', forgotEmail);
      const res = await fetch(`${getApiBaseUrl()}/auth/forgot-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim().toLowerCase(),
          ...botPayload,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.error?.message || 'Unable to send reset instructions right now.');
      }
      setForgotMessage(
        json.data?.message ||
          'If an account exists for that email address, reset instructions have been sent.'
      );
    } catch (err: any) {
      setForgotMessage(err.message || 'Please try again in a few minutes.');
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <WaIgniteAuthShell mode="login">
      {siteKey && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
        />
      )}

      <div className="max-w-[1120px] w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Column: Crisp White WA IGNITE Sign-In Card (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="bg-white rounded-[28px] border border-[#bfe8cb] p-6 sm:p-10 shadow-[0_24px_70px_rgba(4,25,14,0.09)]">
              {/* Eyebrow Dot */}
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#f4fbf6] border border-[#bfe8cb] mb-5">
                <span className="wa-eyebrow-dot" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0b4f24]">
                  {mfaChallengeToken ? 'Two-Step Verification' : 'Workspace Sign In'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-[2rem] font-bold text-[#062415] tracking-[-0.025em] leading-[1.15]">
                {mfaChallengeToken ? (
                  'Verify your identity'
                ) : (
                  <>
                    Welcome back to <span className="text-[#138a24]">WA IGNITE</span>
                  </>
                )}
              </h1>
              <p className="mt-2 text-sm text-[#4f6b5b] leading-relaxed">
                {mfaChallengeToken
                  ? 'Enter the 6-digit code from your authenticator app or one of your backup codes.'
                  : 'Sign in to access your shared inbox, multilingual AI chatbot, bulk broadcasts, and voice calls.'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-2.5 text-rose-800 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-semibold">{error}</span>
                </div>
              )}

              {mfaChallengeToken ? (
                <form onSubmit={handleVerifyMfa} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="loginMfaCode"
                      className="block text-xs font-bold uppercase text-[#395244] tracking-wider mb-2"
                    >
                      Verification or Backup Code
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        id="loginMfaCode"
                        type="text"
                        required
                        autoFocus
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="123456 or ABCD-EFGH"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-bold tracking-widest text-[#062415] transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="wa-primary-pill-btn w-full py-3.5 px-5 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-70 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify &amp; Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallengeToken(null);
                      setMfaCode('');
                      setError(null);
                    }}
                    className="w-full text-center text-xs font-semibold text-[#4f6b5b] hover:text-[#062415] pt-1 cursor-pointer"
                  >
                    ← Use a different account
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="loginEmail"
                      className="block text-xs font-bold uppercase text-[#395244] tracking-wider mb-2"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="loginEmail"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="loginPassword"
                        className="block text-xs font-bold uppercase text-[#395244] tracking-wider"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(email);
                          setForgotMessage(null);
                          setShowForgot(true);
                        }}
                        className="text-xs font-semibold text-[#138a24] hover:text-[#0b4f24] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="loginPassword"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-11 pr-12 py-3.5 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center text-[#7c9686] hover:text-[#062415] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {siteKey && <div ref={turnstileRef} className="pt-1" />}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="wa-primary-pill-btn w-full py-3.5 px-5 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-70 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                          <span>Sign In to Workspace</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-7 pt-5 border-t border-[#e4f0e8] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4f6b5b]">
                <span>Don&apos;t have a workspace yet?</span>
                <Link
                  href="/register"
                  className="font-bold text-[#138a24] hover:text-[#0b4f24] hover:underline inline-flex items-center gap-1"
                >
                  <span>Start 14-day free trial</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#4f6b5b]">
              <ShieldCheck className="w-4 h-4 text-[#138a24] shrink-0" />
              <span>Protected with smart login verification &amp; two-step security</span>
            </div>
          </div>

          {/* Right Column: Deep Forest Editorial WA IGNITE Brand Panel (5 cols) */}
          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-[28px] bg-gradient-to-br from-[#04190e] via-[#062415] to-[#0b4f24] border border-[#6ce000]/20 p-7 sm:p-9 text-white shadow-[0_28px_80px_rgba(4,25,14,0.22)] flex flex-col justify-between relative overflow-hidden">
              <div
                className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#6ce000]/15 blur-3xl pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-[#00a87e]/15 blur-3xl pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative z-10">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#b7f578]/25 text-[#b7f578] text-[11px] font-bold uppercase tracking-[0.12em]">
                  <span className="w-2 h-2 rounded-full bg-[#6ce000] animate-pulse" aria-hidden="true" />
                  <span>One Centralized Workspace</span>
                </div>

                <h2 className="mt-5 text-2xl sm:text-[1.9rem] font-bold tracking-[-0.025em] leading-[1.15]">
                  Ignite Conversations.
                  <br />
                  <span className="text-white/75">Automate</span>{' '}
                  <span className="text-[#6ce000]">Growth.</span>
                </h2>

                <p className="mt-3 text-sm text-[#d5e5db]/85 leading-relaxed">
                  Everything your team needs to reply faster, qualify leads automatically, and close more sales on WhatsApp.
                </p>

                <div className="mt-7 space-y-3.5">
                  <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#138a24]/30 border border-[#6ce000]/30 text-[#b7f578] flex items-center justify-center shrink-0">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">Multilingual 24/7 AI Chatbot</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5 leading-relaxed">
                        Answers product, pricing &amp; order questions in Hindi, Hinglish, Gujarati &amp; English.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#00a87e]/25 border border-[#00a87e]/40 text-[#b7f578] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">Shared Team Inbox &amp; CRM</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5 leading-relaxed">
                        Smart agent routing, private team notes, drip sequences &amp; UPI payment links.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#138a24]/30 border border-[#6ce000]/30 text-[#b7f578] flex items-center justify-center shrink-0">
                      <PhoneCall className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">WhatsApp AI Voice Calling</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5 leading-relaxed">
                        Natural voice follow-ups with automatic call summaries and instant lead updates.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="bg-white rounded-xl px-2.5 py-1.5 shadow-sm">
                    <img
                      src="/wa-ignite/images/wa-ignite-logo.png"
                      width={500}
                      height={400}
                      alt="WA IGNITE"
                      className="h-7 w-auto object-contain block"
                    />
                  </div>
                  <span className="text-xs text-[#d5e5db]/85 font-medium">By Emperor Smart Solutions</span>
                </div>
                <span className="text-[11px] font-semibold text-[#b7f578]">4 Languages</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reset Password Modal (WA IGNITE Styled) */}
      {showForgot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="waForgotTitle"
          className="fixed inset-0 z-50 bg-[#04190e]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[28px] border border-[#bfe8cb] max-w-md w-full p-6 sm:p-7 shadow-[0_28px_80px_rgba(4,25,14,0.28)] space-y-4">
            <h2 id="waForgotTitle" className="text-xl font-bold text-[#062415] tracking-tight">
              Reset Your Password
            </h2>
            <p className="text-xs text-[#4f6b5b] leading-relaxed">
              Enter your work email and we&apos;ll send a one-time link valid for 20 minutes to reset your password.
            </p>
            {forgotMessage && (
              <div className="p-3.5 rounded-2xl bg-[#ebf8ef] border border-[#bfe8cb] text-[#0b4f24] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#138a24]" />
                <span className="font-medium">{forgotMessage}</span>
              </div>
            )}
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-4 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] focus:bg-white text-sm text-[#062415] focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24]"
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2.5 rounded-full text-xs font-semibold text-[#4f6b5b] hover:bg-[#f4fbf6] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={forgotSending}
                  className="wa-primary-pill-btn px-5 py-2.5 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {forgotSending ? 'Sending...' : 'Send Reset Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WaIgniteAuthShell>
  );
}

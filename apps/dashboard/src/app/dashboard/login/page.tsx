'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { resolveSafePostLoginPath } from '@convoza/shared-types';
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Eye,
  EyeOff,
  KeyRound,
  MessageSquare,
  Users,
  PhoneCall,
} from 'lucide-react';
import {
  getApiBaseUrl,
  getWebsiteUrl,
  persistWorkspaceSessionUiState,
  resolveBotShieldPayload,
} from '../../../lib/api';
import { ThemeToggle } from '../../../components/ThemeToggle';

export default function DashboardLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registerHref, setRegisterHref] = useState('/register');
  const [websiteHref, setWebsiteHref] = useState('/');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const base = getWebsiteUrl();
    setRegisterHref(base ? `${base}/register` : '/register');
    setWebsiteHref(base || '/');
  }, []);
  const [error, setError] = useState<string | null>(null);

  // Two-Step Authenticator Verification
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  // Forgot Password Modal
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const botPayload = await resolveBotShieldPayload('login', email);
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
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Invalid email or password');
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
      router.push(resolveSafePostLoginPath(rawNext, 'dashboard'));
    } catch (err: any) {
      setError(err.message || 'Unable to connect to workspace service');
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
        throw new Error(json.error?.message || 'Invalid verification code');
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
      router.push(resolveSafePostLoginPath(rawNext, 'dashboard'));
    } catch (err: any) {
      setError(err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotSending(true);
    setForgotMsg(null);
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
        throw new Error(json.error?.message || 'Unable to process request right now.');
      }
      setForgotMsg(
        json.data?.message ||
          'If an account exists for that email address, reset instructions have been sent.'
      );
    } catch (err: any) {
      setForgotMsg(err.message || 'Please try again shortly.');
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#f4fbf6] dark:bg-[#04190e] text-[#062415] dark:text-[#eef8f1] relative overflow-x-hidden">
      <div className="wa-auth-grid-bg pointer-events-none" aria-hidden="true" />
      <div className="wa-auth-ambient pointer-events-none" aria-hidden="true" />

      {/* WA IGNITE Frosted Header */}
      <header className="sticky top-0 z-30 bg-[#f4faf6]/95 dark:bg-[#062415]/95 backdrop-blur-md border-b border-[#d5e5db] dark:border-[#bfe8cb]/15">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <a href={websiteHref} className="inline-flex items-center gap-2.5 group">
            <div className="bg-white rounded-xl px-2.5 py-1 shadow-xs border border-[#d5e5db] dark:border-transparent">
              <img
                src="/wa-ignite/images/wa-ignite-logo.png"
                width={500}
                height={400}
                alt="WA IGNITE"
                className="h-9 sm:h-10 w-auto object-contain block"
              />
            </div>
          </a>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <a
              href={registerHref}
              className="wa-primary-pill-btn hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white"
            >
              <span>Create Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Split Editorial Login Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1080px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left: Crisp Sign-In Card (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="bg-white dark:bg-[#062415] rounded-[28px] border border-[#bfe8cb] dark:border-[#bfe8cb]/20 p-6 sm:p-10 shadow-[0_24px_70px_rgba(4,25,14,0.09)]">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#ebf8ef] dark:bg-[#138a24]/20 border border-[#bfe8cb] dark:border-[#6ce000]/30 mb-5">
                <span className="wa-eyebrow-dot" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0b4f24] dark:text-[#b7f578]">
                  {mfaChallengeToken ? 'Two-Step Verification' : 'Customer Workspace'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-[2rem] font-bold text-[#062415] dark:text-white tracking-[-0.025em] leading-[1.15]">
                {mfaChallengeToken ? (
                  'Verify your identity'
                ) : (
                  <>
                    Sign in to <span className="text-[#138a24] dark:text-[#6ce000]">WA IGNITE</span>
                  </>
                )}
              </h1>
              <p className="mt-2 text-sm text-[#4f6b5b] dark:text-[#b7cebf] leading-relaxed">
                {mfaChallengeToken
                  ? 'Enter your 6-digit authenticator code or a single-use backup code.'
                  : 'Access your WhatsApp Business numbers, AI chatbot, campaigns & shared inbox.'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-700/60 rounded-2xl flex items-center gap-2.5 text-rose-800 dark:text-rose-200 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span className="font-semibold">{error}</span>
                </div>
              )}

              {mfaChallengeToken ? (
                <form onSubmit={handleVerifyMfa} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="dashMfaCode"
                      className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider mb-2"
                    >
                      Authenticator or Backup Code
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        id="dashMfaCode"
                        type="text"
                        required
                        autoFocus
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="123456 or ABCD-EFGH"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] focus:bg-white dark:focus:bg-[#062415] focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-bold tracking-widest text-[#062415] dark:text-white"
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
                        <span>Verify &amp; Open Workspace</span>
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
                    className="w-full text-center text-xs font-semibold text-[#4f6b5b] dark:text-[#b7cebf] hover:text-[#062415] dark:hover:text-white pt-1 cursor-pointer"
                  >
                    ← Back to password sign in
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="dashEmail"
                      className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider mb-2"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="dashEmail"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] hover:bg-white dark:hover:bg-[#062415] focus:bg-white dark:focus:bg-[#062415] focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="dashPassword"
                        className="block text-xs font-bold uppercase text-[#395244] dark:text-[#b7cebf] tracking-wider"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(email);
                          setForgotMsg(null);
                          setShowForgot(true);
                        }}
                        className="text-xs font-semibold text-[#138a24] dark:text-[#6ce000] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#7c9686]">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="dashPassword"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-11 pr-12 py-3.5 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] hover:bg-white dark:hover:bg-[#062415] focus:bg-white dark:focus:bg-[#062415] focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] dark:text-white"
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

              <div className="mt-7 pt-5 border-t border-[#e4f0e8] dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4f6b5b] dark:text-[#b7cebf]">
                <span>Need a new workspace?</span>
                <a
                  href={registerHref}
                  className="font-bold text-[#138a24] dark:text-[#6ce000] hover:underline inline-flex items-center gap-1"
                >
                  <span>Create account →</span>
                </a>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#4f6b5b] dark:text-[#8fb09c]">
              <ShieldCheck className="w-4 h-4 text-[#138a24] dark:text-[#6ce000] shrink-0" />
              <span>Keep you signed in securely across protected sessions</span>
            </div>
          </div>

          {/* Right: Deep Forest Obsidian Showcase Panel (5 cols) */}
          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-[28px] bg-gradient-to-br from-[#04190e] via-[#062415] to-[#0b4f24] border border-[#6ce000]/20 p-7 sm:p-9 text-white shadow-[0_28px_80px_rgba(4,25,14,0.22)] flex flex-col justify-between relative overflow-hidden">
              <div
                className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#6ce000]/15 blur-3xl pointer-events-none"
                aria-hidden="true"
              />
              <div className="relative z-10">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#b7f578]/25 text-[#b7f578] text-[11px] font-bold uppercase tracking-[0.12em]">
                  <span className="w-2 h-2 rounded-full bg-[#6ce000] animate-pulse" aria-hidden="true" />
                  <span>WA IGNITE Workspace</span>
                </div>

                <h2 className="mt-5 text-2xl sm:text-[1.85rem] font-bold tracking-[-0.025em] leading-[1.15]">
                  Ignite Conversations.
                  <br />
                  <span className="text-white/75">Automate</span>{' '}
                  <span className="text-[#6ce000]">Growth.</span>
                </h2>

                <div className="mt-6 space-y-3">
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#138a24]/30 border border-[#6ce000]/30 text-[#b7f578] flex items-center justify-center shrink-0">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">Multilingual AI Chatbot</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5">
                        24/7 customer support in Hindi, Hinglish, Gujarati &amp; English.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#00a87e]/25 border border-[#00a87e]/40 text-[#b7f578] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">Shared Team Inbox &amp; CRM</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5">
                        Multi-agent routing, campaigns, drip follow-ups &amp; UPI links.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                    <div className="w-9 h-9 rounded-xl bg-[#138a24]/30 border border-[#6ce000]/30 text-[#b7f578] flex items-center justify-center shrink-0">
                      <PhoneCall className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">WhatsApp AI Voice Calling</div>
                      <p className="text-xs text-[#d5e5db]/80 mt-0.5">
                        Automated calling with full call transcripts &amp; lead capture.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-7 pt-4 border-t border-white/15 flex items-center justify-between text-xs text-[#d5e5db]/85">
                <span>By Emperor Smart Solutions</span>
                <span className="font-semibold text-[#b7f578]">4 Languages</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {showForgot && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#04190e]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#062415] rounded-[28px] border border-[#bfe8cb] dark:border-[#bfe8cb]/20 max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-bold text-[#062415] dark:text-white">Reset Your Password</h2>
            <p className="text-xs text-[#4f6b5b] dark:text-[#b7cebf]">
              Enter your work email and we&apos;ll send a one-time reset link valid for 20 minutes.
            </p>
            {forgotMsg && (
              <div className="p-3 rounded-2xl bg-[#ebf8ef] dark:bg-[#138a24]/20 border border-[#bfe8cb] dark:border-[#6ce000]/30 text-[#0b4f24] dark:text-[#b7f578] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#138a24] dark:text-[#6ce000]" />
                <span>{forgotMsg}</span>
              </div>
            )}
            <form onSubmit={handleForgotSubmit} className="space-y-3">
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-4 py-3 rounded-2xl border border-[#d5e5db] dark:border-[#bfe8cb]/20 bg-[#f6fbf8] dark:bg-[#04190e] dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24]"
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2.5 rounded-full text-xs font-semibold text-[#4f6b5b] dark:text-[#b7cebf] hover:bg-[#ebf8ef] dark:hover:bg-[#0b331d] cursor-pointer"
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
    </div>
  );
}

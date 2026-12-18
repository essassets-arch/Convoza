'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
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
  Loader2,
  User,
  Building2,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Zap,
  Check,
  Layers,
  Send,
} from 'lucide-react';

const PLAN_LABELS: Record<string, string> = {
  starter: 'Starter Plan (₹2,499/mo) · 14-Day Free Trial',
  growth: 'Growth Plan (₹5,999/mo) · 14-Day Free Trial',
  enterprise: 'Enterprise Plan (₹14,999/mo) · 14-Day Free Trial',
};

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string | null>(null);

  useEffect(() => {
    try {
      const plan = new URLSearchParams(window.location.search).get('plan')?.toLowerCase();
      if (plan && PLAN_LABELS[plan]) {
        setSelectedPlanLabel(PLAN_LABELS[plan]);
      }
    } catch {}
  }, []);

  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: '', text: '' };
    let score = 0;
    if (pass.length >= 8) score++;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
    if (/[0-9]/.test(pass) || /[^A-Za-z0-9]/.test(pass)) score++;
    if (score === 1) return { score: 1, label: 'Weak', color: 'bg-rose-500', text: 'text-rose-600' };
    if (score === 2) return { score: 2, label: 'Good', color: 'bg-amber-500', text: 'text-amber-600' };
    return { score: 3, label: 'Strong', color: 'bg-[#138a24]', text: 'text-[#138a24]' };
  };

  const strength = getPasswordStrength(password);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedToTerms) {
      setError('Please accept the Terms of Service to continue.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const botPayload = await resolveBotShieldPayload('register', email);
      const res = await fetch(`${getApiBaseUrl()}/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          organizationName: organizationName.trim(),
          email: email.toLowerCase().trim(),
          phone: phone ? phone.trim() : undefined,
          password,
          ...botPayload,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Registration failed. Please verify your details.');
      }

      persistWorkspaceSessionUiState({
        user: json.data.user,
        orgId: json.data.organization?.id,
        orgName: json.data.organization?.name,
        csrfToken: json.data.csrfToken,
      });

      window.location.href = buildDashboardRedirectUrl({
        orgId: json.data.organization?.id,
        orgName: json.data.organization?.name,
      });
    } catch (err: any) {
      setError(err.message || 'Unable to connect right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <WaIgniteAuthShell mode="register">
      <div className="max-w-[1220px] w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: WA IGNITE Editorial Value Proposition (5 Cols) */}
          <div className="lg:col-span-5 space-y-6 order-2 lg:order-1">
            <div>
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#f4fbf6] border border-[#bfe8cb] mb-4">
                <span className="wa-eyebrow-dot" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0b4f24]">
                  14-Day Free Trial · Instant Setup
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold text-[#062415] tracking-[-0.03em] leading-[1.12]">
                Turn Every WhatsApp Chat Into a{' '}
                <span className="text-[#138a24]">Customer.</span>
              </h1>

              <p className="mt-3.5 text-sm sm:text-[15px] text-[#4f6b5b] leading-relaxed">
                Unify AI chatbots, bulk WhatsApp campaigns, shared team inbox, CRM leads, and AI voice calling in one intelligent workspace.
              </p>
            </div>

            {/* 3 WA IGNITE Highlights */}
            <div className="space-y-3">
              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/90 border border-[#d5e5db] shadow-[0_6px_20px_rgba(4,25,14,0.04)]">
                <div className="w-9 h-9 rounded-xl bg-[#ebf8ef] border border-[#bfe8cb] text-[#138a24] flex items-center justify-center shrink-0 mt-0.5">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-bold text-[#062415] uppercase tracking-wider">
                    Connect WhatsApp in 2 Minutes
                  </h2>
                  <p className="text-xs text-[#4f6b5b] mt-1 leading-relaxed">
                    Onboard your WhatsApp Business number cleanly and keep using your mobile app where supported.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/90 border border-[#d5e5db] shadow-[0_6px_20px_rgba(4,25,14,0.04)]">
                <div className="w-9 h-9 rounded-xl bg-[#ebf8ef] border border-[#bfe8cb] text-[#138a24] flex items-center justify-center shrink-0 mt-0.5">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-bold text-[#062415] uppercase tracking-wider">
                    Shared Team Inbox &amp; 4-Language AI
                  </h2>
                  <p className="text-xs text-[#4f6b5b] mt-1 leading-relaxed">
                    Support customers 24/7 in Hindi, Hinglish, Gujarati, and English with instant human handoff.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/90 border border-[#d5e5db] shadow-[0_6px_20px_rgba(4,25,14,0.04)]">
                <div className="w-9 h-9 rounded-xl bg-[#ebf8ef] border border-[#bfe8cb] text-[#138a24] flex items-center justify-center shrink-0 mt-0.5">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-bold text-[#062415] uppercase tracking-wider">
                    Broadcasts, Drip Follow-Ups &amp; UPI Links
                  </h2>
                  <p className="text-xs text-[#4f6b5b] mt-1 leading-relaxed">
                    Send targeted campaigns, recover carts, and collect payments directly inside WhatsApp.
                  </p>
                </div>
              </div>
            </div>

            {/* Deep Forest Brand Statement Card (Matches WA IGNITE Mission Manifesto) */}
            <div className="p-5 rounded-3xl bg-gradient-to-br from-[#04190e] via-[#062415] to-[#0b4f24] border border-[#6ce000]/20 text-white shadow-[0_18px_50px_rgba(4,25,14,0.18)]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#b7f578]">
                <span>Brand Promise · WA IGNITE</span>
                <span>4 Languages</span>
              </div>
              <p className="mt-2.5 text-sm font-medium text-white/95 leading-relaxed">
                &ldquo;Turn every WhatsApp conversation into a customer — with AI speed and human warmth.&rdquo;
              </p>
              <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#d5e5db]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#6ce000] stroke-[3]" /> No credit card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#6ce000] stroke-[3]" /> Guided onboarding
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#6ce000] stroke-[3]" /> Cancel anytime
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: WA IGNITE Registration Form Card (7 Cols) */}
          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="bg-white rounded-[28px] border border-[#bfe8cb] shadow-[0_24px_70px_rgba(4,25,14,0.09)] p-6 sm:p-9 lg:p-10">
              {/* Card Header */}
              <div className="mb-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] px-3 py-1 rounded-full bg-[#ebf8ef] text-[#0b4f24] border border-[#bfe8cb]">
                    <span className="w-2 h-2 rounded-full bg-[#138a24]" aria-hidden="true" />
                    {selectedPlanLabel || '14-Day Free Access'}
                  </span>
                </div>

                <h2 className="text-2xl sm:text-[1.85rem] font-bold text-[#062415] tracking-[-0.025em]">
                  Create your workspace
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#4f6b5b]">
                  Start automating customer conversations in minutes. No credit card required.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-2.5 text-rose-800 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-semibold">{error}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Your Full Name */}
                  <div>
                    <label
                      htmlFor="regName"
                      className="block text-[11px] font-bold uppercase text-[#395244] tracking-wider mb-1.5"
                    >
                      Your Full Name <span className="text-[#138a24]">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7c9686]">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        id="regName"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Patel"
                        className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                    </div>
                  </div>

                  {/* Company / Organization Name */}
                  <div>
                    <label
                      htmlFor="regOrg"
                      className="block text-[11px] font-bold uppercase text-[#395244] tracking-wider mb-1.5"
                    >
                      Business Name <span className="text-[#138a24]">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7c9686]">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <input
                        id="regOrg"
                        type="text"
                        required
                        autoComplete="organization"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        placeholder="Emperor Smart Solutions"
                        className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Work Email Address */}
                  <div>
                    <label
                      htmlFor="regEmail"
                      className="block text-[11px] font-bold uppercase text-[#395244] tracking-wider mb-1.5"
                    >
                      Work Email Address <span className="text-[#138a24]">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7c9686]">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="regEmail"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                    </div>
                  </div>

                  {/* WhatsApp Number (Optional) */}
                  <div>
                    <label
                      htmlFor="regPhone"
                      className="block text-[11px] font-bold uppercase text-[#395244] tracking-wider mb-1.5"
                    >
                      WhatsApp Number <span className="text-[#7c9686] font-normal normal-case">(Optional)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7c9686]">
                        <Phone className="w-4 h-4" />
                      </div>
                      <input
                        id="regPhone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Password Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="regPassword"
                      className="block text-[11px] font-bold uppercase text-[#395244] tracking-wider"
                    >
                      Password <span className="text-[#138a24]">*</span>
                    </label>
                    {password && (
                      <span className={`text-[11px] font-bold uppercase tracking-wider ${strength.text}`}>
                        Strength: {strength.label}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7c9686]">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="regPassword"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full pl-10 pr-12 py-3 rounded-2xl border border-[#d5e5db] bg-[#f6fbf8] hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#138a24]/30 focus:border-[#138a24] text-sm font-medium text-[#062415] placeholder:text-[#7c9686] transition-colors"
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

                  {password && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <div className={`h-1.5 flex-1 rounded-full transition-all ${strength.score >= 1 ? strength.color : 'bg-[#e4f0e8]'}`} />
                      <div className={`h-1.5 flex-1 rounded-full transition-all ${strength.score >= 2 ? strength.color : 'bg-[#e4f0e8]'}`} />
                      <div className={`h-1.5 flex-1 rounded-full transition-all ${strength.score >= 3 ? strength.color : 'bg-[#e4f0e8]'}`} />
                    </div>
                  )}
                </div>

                {/* Terms and Privacy Checkbox */}
                <div className="pt-1">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded text-[#138a24] focus:ring-[#138a24] border-[#bfe8cb] cursor-pointer accent-[#138a24] shrink-0"
                    />
                    <span className="text-xs text-[#4f6b5b] leading-snug">
                      I agree to the{' '}
                      <Link href="/terms" className="font-bold text-[#138a24] hover:underline">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href="/privacy" className="font-bold text-[#138a24] hover:underline">
                        Privacy Policy
                      </Link>
                      . WhatsApp Business messaging follows official Meta commerce &amp; messaging policies.
                    </span>
                  </label>
                </div>

                {/* Submit CTA */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="wa-primary-pill-btn w-full py-3.5 px-5 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:pointer-events-none"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating Workspace...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Workspace &amp; Start Trial</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              <div className="mt-6 pt-5 border-t border-[#e4f0e8] text-center text-xs text-[#4f6b5b]">
                Already have a workspace?{' '}
                <Link href="/login" className="font-bold text-[#138a24] hover:text-[#0b4f24] hover:underline">
                  Sign in to your account →
                </Link>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#4f6b5b] text-center">
              <ShieldCheck className="w-4 h-4 text-[#138a24] shrink-0" />
              <span>Official WhatsApp Business Platform · Built by Emperor Smart Solutions</span>
            </div>
          </div>
        </div>
      </div>
    </WaIgniteAuthShell>
  );
}

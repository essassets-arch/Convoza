'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';

const CONSENT_STORAGE_KEY = 'convoza_cookie_consent_v1';
const WA_IGNITE_CONSENT_STORAGE_KEY = 'wa_ignite_cookie_consent_v1';

interface ConsentPreferences {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export const CookieConsentBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    try {
      const stored =
        localStorage.getItem(CONSENT_STORAGE_KEY) ||
        localStorage.getItem(WA_IGNITE_CONSENT_STORAGE_KEY);
      if (!stored) {
        setVisible(true);
      }
    } catch {}
  }, []);

  const savePreferences = (prefs: { analytics: boolean; marketing: boolean }) => {
    const payload: ConsentPreferences = {
      essential: true,
      analytics: prefs.analytics,
      marketing: prefs.marketing,
      updatedAt: new Date().toISOString(),
    };
    try {
      const serialized = JSON.stringify(payload);
      localStorage.setItem(CONSENT_STORAGE_KEY, serialized);
      localStorage.setItem(WA_IGNITE_CONSENT_STORAGE_KEY, serialized);
    } catch {}
    setVisible(false);
    setShowManage(false);
  };

  if (!visible) return null;

  return (
    <aside
      role="region"
      aria-label="Cookie and privacy preferences"
      className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:max-w-lg z-50 bg-white border border-slate-200 rounded-3xl shadow-2xl p-5 text-slate-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-black text-slate-900">Your Privacy Choices</h2>
        </div>
        {showManage && (
          <button
            type="button"
            onClick={() => setShowManage(false)}
            aria-label="Close preference controls"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-600 leading-relaxed">
        We use essential cookies to keep you signed in securely, plus optional performance and campaign cookies only if you allow them. Read our{' '}
        <Link href="/privacy" className="font-bold text-emerald-700 hover:underline">
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link href="/terms" className="font-bold text-emerald-700 hover:underline">
          Terms of Service
        </Link>
        .
      </p>

      {showManage && (
        <div className="mt-3.5 space-y-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-900">Essential Sign-In &amp; Security</div>
              <div className="text-[11px] text-slate-500">Required to keep your account safe</div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Always On
            </span>
          </div>

          <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-200/70">
            <div>
              <div className="font-bold text-slate-900">Analytics &amp; Performance</div>
              <div className="text-[11px] text-slate-500">Helps us improve page speed and tools</div>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 rounded"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-200/70">
            <div>
              <div className="font-bold text-slate-900">Offers &amp; Updates</div>
              <div className="text-[11px] text-slate-500">Relevant product updates and offers</div>
            </div>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 rounded"
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => savePreferences({ analytics: true, marketing: true })}
          className="flex-1 min-w-[110px] py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          Accept All
        </button>
        <button
          type="button"
          onClick={() => savePreferences({ analytics: false, marketing: false })}
          className="flex-1 min-w-[110px] py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
        >
          Essential Only
        </button>
        {showManage ? (
          <button
            type="button"
            onClick={() => savePreferences({ analytics, marketing })}
            className="w-full sm:w-auto py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Save Choices
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowManage(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Manage Preferences</span>
          </button>
        )}
      </div>
    </aside>
  );
};

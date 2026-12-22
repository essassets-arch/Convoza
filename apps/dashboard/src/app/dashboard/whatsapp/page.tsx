'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Smartphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ExternalLink,
  Loader2,
  KeyRound,
  Check,
  Copy,
  Radio,
  Sparkles,
  Building2,
  QrCode,
  X,
  Code2,
  Sliders,
  Info,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  HelpCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { WhatsAppIcon } from '@convoza/ui';
import { apiFetch, getApiOrigin } from '../../../lib/api';
import {
  formatConnectionStatus,
  formatQualityLabel,
  formatTierLabel,
  notifyWhatsAppAccountsChanged,
} from '../../../lib/active-phone';

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

const META_VERTICALS = [
  'OTHER',
  'AUTO',
  'BEAUTY',
  'APPAREL',
  'EDU',
  'ENTERTAIN',
  'EVENT_PLAN',
  'FINANCE',
  'GROCERY',
  'GOVT',
  'HOTEL',
  'HEALTH',
  'NONPROFIT',
  'PROF_SERVICES',
  'RETAIL',
  'TRAVEL',
  'RESTAURANT',
];

export default function WhatsAppAccountsPage() {
  const [activeTab, setActiveTab] = useState<'connected' | 'connect'>('connected');
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);
  const [showWebhookDetails, setShowWebhookDetails] = useState(false);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const [showAccessToken, setShowAccessToken] = useState(false);

  // Advanced / Agency Manual Form State
  const [name, setName] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [isCoexistenceManual, setIsCoexistenceManual] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedVerifyToken, setCopiedVerifyToken] = useState(false);
  const [loadingAccounts, setLoadingAccounts] = useState(true);

  // Meta Onboarding + Coexistence State (default: Keep Mobile WhatsApp Business App)
  const [isCoexistence, setIsCoexistence] = useState(true);
  const [esLaunching, setEsLaunching] = useState(false);
  const [esSession, setEsSession] = useState<{
    appId: string;
    version: string;
    configId: string;
    hostedEmbeddedSignupUrl?: string;
  } | null>(null);

  const [accounts, setAccounts] = useState<any[]>([]);

  // Slide-Over Drawer 1: Official WhatsApp Business Profile Editor
  const [profileDrawerPhone, setProfileDrawerPhone] = useState<any | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [bpAbout, setBpAbout] = useState('');
  const [bpDescription, setBpDescription] = useState('');
  const [bpAddress, setBpAddress] = useState('');
  const [bpEmail, setBpEmail] = useState('');
  const [bpWebsite1, setBpWebsite1] = useState('');
  const [bpWebsite2, setBpWebsite2] = useState('');
  const [bpVertical, setBpVertical] = useState('PROF_SERVICES');

  // Slide-Over Drawer 2: QR Codes & Website Floating Widget Generator
  const [qrDrawerPhone, setQrDrawerPhone] = useState<any | null>(null);
  const [qrLinks, setQrLinks] = useState<any[]>([]);
  const [loadingQr, setLoadingQr] = useState(false);
  const [creatingQr, setCreatingQr] = useState(false);
  const [qrPrefilledMsg, setQrPrefilledMsg] = useState('Hi! I scanned your QR code and want to connect.');
  const [widgetCta, setWidgetCta] = useState('Chat on WhatsApp');
  const [widgetBrandColor, setWidgetBrandColor] = useState('#10B981');
  const [copiedWidgetSnippet, setCopiedWidgetSnippet] = useState(false);

  const webhookUrl = `${getApiOrigin()}/api/v1/webhooks/meta/whatsapp`;
  const verifyToken = 'convoza_meta_verify_token_secure_2026';

  const loadAccounts = useCallback(async () => {
    setLoadingAccounts(true);
    try {
      const data = await apiFetch<any[]>('/whatsapp/accounts');
      if (Array.isArray(data)) {
        setAccounts(data);
        notifyWhatsAppAccountsChanged(data);
      }
    } catch {
      // Unauthenticated or initial fallback
    } finally {
      setLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
    apiFetch('/whatsapp/embedded-signup/session', { method: 'POST', body: '{}' })
      .then((sess) => setEsSession(sess))
      .catch(() => {});
  }, [loadAccounts]);

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  const handleCopyVerifyToken = () => {
    navigator.clipboard.writeText(verifyToken);
    setCopiedVerifyToken(true);
    setTimeout(() => setCopiedVerifyToken(false), 2000);
  };

  const handleValidateManual = async () => {
    setIsValidating(true);
    setValidationResult(null);
    setMessage(null);
    setErrorMsg(null);

    try {
      const data = await apiFetch('/whatsapp/manual/validate', {
        method: 'POST',
        body: JSON.stringify({
          phoneNumberId: phoneNumberId.trim(),
          accessToken: accessToken.trim(),
        }),
      });

      if (data?.isValid) {
        setValidationResult({
          success: true,
          details: data.data,
        });
      } else {
        setValidationResult({
          success: false,
          error: data?.error || 'Could not verify these credentials with Meta. Please double-check your IDs and access key.',
        });
      }
    } catch (err: any) {
      setValidationResult({ success: false, error: err.message || 'Unable to verify credentials right now' });
    } finally {
      setIsValidating(false);
    }
  };

  const handleConnectManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage(null);
    setErrorMsg(null);

    try {
      await apiFetch('/whatsapp/manual/connect', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          wabaId: wabaId.trim(),
          phoneNumberId: phoneNumberId.trim(),
          accessToken: accessToken.trim(),
          isCoexistence: isCoexistenceManual,
        }),
      });

      setMessage(
        'WhatsApp Business Account connected, verified with Meta, and saved securely in your workspace!'
      );
      setAccessToken('');
      setValidationResult(null);
      setShowAdvancedDrawer(false);
      await loadAccounts();
      setActiveTab('connected');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to connect WhatsApp account');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSyncAccount = async (accId: string) => {
    setSyncingId(accId);
    setMessage(null);
    setErrorMsg(null);
    try {
      await apiFetch(`/whatsapp/accounts/${accId}/sync`, { method: 'POST', body: '{}' });
      await loadAccounts();
      setMessage(
        'Account quality rating, verified business name, and daily messaging limit refreshed from Meta!'
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Refresh failed');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDisconnectAccount = async (accId: string, accName: string) => {
    if (!window.confirm(`Disconnect "${accName}" from this workspace?`)) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/whatsapp/accounts/${accId}`, { method: 'DELETE' });
      await loadAccounts();
      setMessage(`Disconnected "${accName}" cleanly.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to disconnect account');
    }
  };

  const openProfileDrawer = async (pn: any) => {
    setProfileDrawerPhone(pn);
    setLoadingProfile(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<any>(`/whatsapp/phones/${encodeURIComponent(pn.id)}/profile`);
      const p = data?.profile || data || pn.businessProfile || {};
      setBpAbout(p.about || 'Official Business Account powered by WA IGNITE');
      setBpDescription(p.description || '');
      setBpAddress(p.address || '');
      setBpEmail(p.email || '');
      const sites = Array.isArray(p.websites) ? p.websites : [];
      setBpWebsite1(sites[0] || '');
      setBpWebsite2(sites[1] || '');
      setBpVertical(p.vertical || 'PROF_SERVICES');
    } catch {
      const p = pn.businessProfile || {};
      setBpAbout(p.about || '');
      setBpDescription(p.description || '');
      setBpAddress(p.address || '');
      setBpEmail(p.email || '');
      setBpWebsite1(p.websites?.[0] || '');
      setBpWebsite2(p.websites?.[1] || '');
      setBpVertical(p.vertical || 'PROF_SERVICES');
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSaveBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileDrawerPhone) return;
    setSavingProfile(true);
    setErrorMsg(null);
    try {
      const websites = [bpWebsite1.trim(), bpWebsite2.trim()].filter(Boolean);
      await apiFetch(`/whatsapp/phones/${encodeURIComponent(profileDrawerPhone.id)}/profile`, {
        method: 'PUT',
        body: JSON.stringify({
          about: bpAbout.trim() || undefined,
          description: bpDescription.trim() || undefined,
          address: bpAddress.trim() || undefined,
          email: bpEmail.trim() || undefined,
          websites: websites.length > 0 ? websites : undefined,
          vertical: bpVertical,
        }),
      });
      setMessage(
        `Updated WhatsApp Business Profile for ${profileDrawerPhone.displayPhoneNumber}!`
      );
      setProfileDrawerPhone(null);
      await loadAccounts();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update WhatsApp Business Profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const openQrDrawer = async (pn: any) => {
    setQrDrawerPhone(pn);
    setLoadingQr(true);
    setErrorMsg(null);
    try {
      const list = await apiFetch<any[]>(
        `/whatsapp/phones/${encodeURIComponent(pn.id)}/qr-codes`
      );
      setQrLinks(Array.isArray(list) ? list : []);
    } catch {
      setQrLinks([]);
    } finally {
      setLoadingQr(false);
    }
  };

  const handleCreateQrCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrDrawerPhone || !qrPrefilledMsg.trim()) return;
    setCreatingQr(true);
    try {
      await apiFetch(`/whatsapp/phones/${encodeURIComponent(qrDrawerPhone.id)}/qr-codes`, {
        method: 'POST',
        body: JSON.stringify({ prefilledMessage: qrPrefilledMsg.trim() }),
      });
      const list = await apiFetch<any[]>(
        `/whatsapp/phones/${encodeURIComponent(qrDrawerPhone.id)}/qr-codes`
      );
      setQrLinks(Array.isArray(list) ? list : []);
      setMessage('Generated trackable WhatsApp QR deep link!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create QR link');
    } finally {
      setCreatingQr(false);
    }
  };

  const handleDeleteQrCode = async (qrId: string) => {
    if (!qrDrawerPhone) return;
    try {
      await apiFetch(
        `/whatsapp/phones/${encodeURIComponent(qrDrawerPhone.id)}/qr-codes/${encodeURIComponent(qrId)}`,
        { method: 'DELETE' }
      );
      setQrLinks((prev) => prev.filter((q) => q.id !== qrId));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete QR code');
    }
  };

  const loadFacebookSdk = (appId: string, version: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (window.FB) {
        window.FB.init({ appId, autoLogAppEvents: true, xfbml: true, version });
        resolve();
        return;
      }

      window.fbAsyncInit = function () {
        window.FB.init({
          appId,
          autoLogAppEvents: true,
          xfbml: true,
          version,
        });
        resolve();
      };

      const existing = document.getElementById('facebook-jssdk');
      if (existing) {
        setTimeout(
          () => (window.FB ? resolve() : reject(new Error('Facebook SDK failed to initialize'))),
          1000
        );
        return;
      }

      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.defer = true;
      script.onerror = () =>
        reject(new Error('Unable to load Facebook Login SDK. Check browser ad-blocker settings.'));
      document.body.appendChild(script);
    });
  };

  const handleLaunchEmbeddedSignup = async () => {
    setEsLaunching(true);
    setErrorMsg(null);
    setMessage(null);

    try {
      const session = await apiFetch('/whatsapp/embedded-signup/session', {
        method: 'POST',
        body: JSON.stringify({ isCoexistence }),
      });
      setEsSession(session);

      if (session?.hostedEmbeddedSignupUrl && !isCoexistence) {
        window.open(session.hostedEmbeddedSignupUrl, '_blank', 'noopener,noreferrer');
        setMessage(
          'Opened the official Meta setup window. Once finished, click Refresh Status to view your connected number.'
        );
        setEsLaunching(false);
        return;
      }

      const appId = session?.appId || '4558736907726599';
      const version = session?.version || 'v20.0';
      await loadFacebookSdk(appId, version);

      let capturedWabaId: string | undefined;
      let capturedPhoneId: string | undefined;

      const messageListener = (event: MessageEvent) => {
        if (!event.origin.endsWith('facebook.com')) return;
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data?.type === 'WA_EMBEDDED_SIGNUP' && data?.data) {
            capturedWabaId = data.data.waba_id;
            capturedPhoneId = data.data.phone_number_id;
          }
        } catch {}
      };
      window.addEventListener('message', messageListener);

      const loginOptions: Record<string, any> = {
        extras: {
          feature: 'whatsapp_embedded_signup',
          sessionInfoVersion: 3,
          ...(isCoexistence ? { featureType: 'whatsapp_business_app_onboarding' } : {}),
        },
      };

      if (session?.configId) {
        loginOptions.config_id = session.configId;
        loginOptions.response_type = 'code';
        loginOptions.override_default_response_type = true;
      } else {
        loginOptions.scope = 'whatsapp_business_management,whatsapp_business_messaging';
      }

      window.FB.login((response: any) => {
        window.removeEventListener('message', messageListener);
        const code = response?.authResponse?.code;
        if (code) {
          apiFetch('/whatsapp/embedded-signup/callback', {
            method: 'POST',
            body: JSON.stringify({
              code,
              wabaId: capturedWabaId,
              phoneNumberId: capturedPhoneId,
              isCoexistence,
            }),
          })
            .then(async () => {
              await loadAccounts();
              setMessage(
                isCoexistence
                  ? 'WhatsApp Business number connected! Your mobile WhatsApp Business app stays active and synced with WA IGNITE.'
                  : 'WhatsApp Business number connected and ready to send and receive messages!'
              );
              setActiveTab('connected');
            })
            .catch((err: any) => {
              setErrorMsg(err.message || 'Could not complete Meta connection. Please try again.');
            })
            .finally(() => setEsLaunching(false));
        } else {
          setEsLaunching(false);
          setErrorMsg('Meta setup window was closed before completing authorization.');
        }
      }, loginOptions);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not launch Meta setup');
      setEsLaunching(false);
    }
  };

  const totalPhones = accounts.reduce((acc, a) => acc + (a.phoneNumbers?.length || 0), 0);
  const firstPhone = accounts.flatMap((a) => a.phoneNumbers || [])[0] || null;

  const cleanWidgetPhone = qrDrawerPhone
    ? String(qrDrawerPhone.displayPhoneNumber || '').replace(/[^\d]/g, '')
    : '919000000000';
  const widgetOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://waignite.com';
  const widgetScriptSnippet = `<script src="${widgetOrigin}/widget/convoza-whatsapp.js" data-phone="${cleanWidgetPhone}" data-brand="${qrDrawerPhone?.verifiedName || 'Support'}" data-cta="${widgetCta}" data-color="${widgetBrandColor}" data-message="${qrPrefilledMsg.replace(/"/g, '&quot;')}" async></script>`;

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              WhatsApp Phone Numbers
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30">
              Official Meta Partner
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Connect your WhatsApp Business numbers, customize your public profile, and create scan-to-chat QR codes.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('connect')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Connect WhatsApp Number
          </button>
          <button
            type="button"
            onClick={() => setShowAdvancedDrawer(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" /> Advanced Setup
          </button>
        </div>
      </div>

      {message && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-3 text-emerald-800 dark:text-emerald-200 text-xs font-semibold shadow-xs">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl flex items-center gap-3 text-rose-800 dark:text-rose-200 text-xs font-semibold shadow-xs">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top Asset Health Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider">
            Registered Numbers
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {totalPhones} Active
          </div>
          <div
            className={`text-[11px] font-semibold mt-1 flex items-center gap-1 ${
              accounts.length > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                accounts.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />{' '}
            {accounts.length} Connected Business Account(s)
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider">
            Quality Rating
          </div>
          <div className="mt-2 text-2xl font-black flex items-center gap-2 flex-wrap">
            {accounts.length > 0 && firstPhone ? (() => {
              const q = formatQualityLabel(firstPhone.qualityRating);
              const toneClass =
                q.tone === 'rose'
                  ? 'text-rose-600 dark:text-rose-400'
                  : q.tone === 'amber'
                  ? 'text-amber-600 dark:text-amber-400'
                  : q.tone === 'sky'
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-emerald-600 dark:text-emerald-400';
              return (
                <>
                  <span className={toneClass}>{q.label}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold">
                    LIVE
                  </span>
                </>
              );
            })() : (
              <span className="text-slate-400">—</span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
            {accounts.length > 0 && firstPhone
              ? formatQualityLabel(firstPhone.qualityRating).helper
              : 'Official Meta WhatsApp Business'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider">
            Daily Messaging Limit
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {accounts.length > 0 && firstPhone ? formatTierLabel(firstPhone.messagingLimitTier) : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
            Unique customers per 24 hours
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider">
            Account Security
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" /> Protected
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
            Protected in Your Workspace
          </div>
        </div>
      </div>

      {/* Primary Customer Tabs (2 Clean Tabs) */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6 text-xs font-bold overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('connected')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'connected'
              ? 'border-b-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 font-black'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Smartphone className="w-4 h-4" /> Connected Numbers ({totalPhones})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('connect')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'connect'
              ? 'border-b-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 font-black'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4 text-emerald-500" /> Connect a Number
        </button>
      </div>

      {/* Tab 1: Connected Numbers List */}
      {activeTab === 'connected' && (
        <div className="space-y-6">
          {loadingAccounts ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Loading your connected WhatsApp Business accounts...</span>
            </div>
          ) : accounts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Smartphone className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  No WhatsApp Number Connected Yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                  Connect your existing WhatsApp Business mobile app (without losing your phone chats) or set up a new dedicated business number in about 2 minutes.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveTab('connect')}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 cursor-pointer"
                >
                  Connect WhatsApp Number
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdvancedDrawer(true)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Advanced / Agency Setup
                </button>
              </div>
            </div>
          ) : (
            accounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 dark:border-slate-800 gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-500/20 shrink-0">
                      <WhatsAppIcon className="w-6 h-6 fill-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                          {acc.name}
                        </h3>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {acc.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Business Account ID:{' '}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {acc.wabaId}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSyncAccount(acc.id)}
                      disabled={syncingId === acc.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncingId === acc.id ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh Status</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnectAccount(acc.id, acc.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      title="Disconnect Business Account"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Phone Numbers Cards */}
                <div className="mt-6 space-y-4">
                  {(acc.phoneNumbers || []).map((pn: any) => (
                    <div
                      key={pn.id}
                      className="p-5 rounded-2xl bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-800/60 border border-slate-200/90 dark:border-slate-800 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-bold shrink-0">
                            <Smartphone className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-base font-black text-slate-900 dark:text-white">
                                {pn.displayPhoneNumber}
                              </span>
                              {pn.isDefault && (
                                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold border border-emerald-200 dark:border-emerald-500/30">
                                  Primary Sender
                                </span>
                              )}
                              {pn.isCoexistence && (
                                <span className="text-[10px] bg-purple-100 dark:bg-purple-500/15 text-purple-800 dark:text-purple-300 px-2 py-0.5 rounded-full font-bold border border-purple-200 dark:border-purple-500/30">
                                  Mobile App + WA IGNITE Synced
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              Verified Business Name:{' '}
                              <span className="font-bold text-slate-900 dark:text-white">
                                {pn.verifiedName}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-200 dark:border-slate-800">
                          {(() => {
                            const q = formatQualityLabel(pn.qualityRating);
                            const st = formatConnectionStatus(pn.codeVerificationStatus, pn.isCoexistence);
                            const qColor =
                              q.tone === 'rose'
                                ? 'text-rose-600 dark:text-rose-400'
                                : q.tone === 'amber'
                                ? 'text-amber-600 dark:text-amber-400'
                                : q.tone === 'sky'
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-emerald-600 dark:text-emerald-400';
                            const stColor =
                              st.tone === 'amber'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400';
                            return (
                              <>
                                <div
                                  className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                                  title={q.helper}
                                >
                                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                                    Quality Rating
                                  </span>
                                  <span className={`font-bold block mt-0.5 ${qColor}`}>
                                    {q.label}
                                  </span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                                    Daily Limit
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-white block mt-0.5">
                                    {formatTierLabel(pn.messagingLimitTier)}
                                  </span>
                                </div>
                                <div
                                  className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                                  title={st.helper}
                                >
                                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                                    Status
                                  </span>
                                  <span className={`font-bold flex items-center gap-1 mt-0.5 ${stColor}`}>
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />{' '}
                                    <span>{st.label}</span>
                                  </span>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {String(pn.messagingLimitTier || '').toUpperCase() === 'TIER_250' && (
                        <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                          <div className="flex items-start gap-2.5">
                            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <p className="leading-relaxed">
                              <strong>Starter Limit (250/day):</strong> Verify your business inside Meta Business Settings (Security Center) with your GST or business registration document to unlock <strong>1,000+ daily conversations</strong> and smooth outbound calling.
                            </p>
                          </div>
                          <a
                            href="https://business.facebook.com/settings/security"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 transition-colors"
                          >
                            <span>Verify in Meta</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}

                      {/* Action Row: Business Profile & QR Codes / Website Widget */}
                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => openProfileDrawer(pn)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-500/40 text-slate-700 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-300 text-xs font-bold transition-all cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Edit Business Profile</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openQrDrawer(pn)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-500/40 text-slate-700 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-300 text-xs font-bold transition-all cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>QR Codes &amp; Website Widget</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Guided 2-Mode Connect a Number Experience */}
      {activeTab === 'connect' && (
        <div className="max-w-3xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
                <WhatsAppIcon className="w-6 h-6 fill-white" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Connect Your WhatsApp Number
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Official Meta onboarding • Takes about 2 minutes
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-500/30">
              <ShieldCheck className="w-3.5 h-3.5" /> Official Meta Verified Flow
            </span>
          </div>

          {/* Step 1: Choose How You Want to Connect (2 Visual Mode Cards) */}
          <div className="space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Choose your setup mode
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mode Card 1: Keep WhatsApp Business App (Default / Recommended) */}
              <button
                type="button"
                onClick={() => setIsCoexistence(true)}
                className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isCoexistence
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10 shadow-sm shadow-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isCoexistence
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                      Recommended
                    </span>
                  </div>
                  <div className="text-sm font-black text-slate-900 dark:text-white pt-1">
                    Keep Your WhatsApp Business App
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Already using the WhatsApp Business app on your phone? Keep replying on your phone while syncing chats, team inbox, and broadcasts inside WA IGNITE.
                  </p>
                </div>
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scan QR in mobile app • No chats lost</span>
                </div>
              </button>

              {/* Mode Card 2: Connect a New Dedicated Number */}
              <button
                type="button"
                onClick={() => setIsCoexistence(false)}
                className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  !isCoexistence
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10 shadow-sm shadow-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        !isCoexistence
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      Team-Only
                    </span>
                  </div>
                  <div className="text-sm font-black text-slate-900 dark:text-white pt-1">
                    Connect a New Dedicated Number
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Best for a fresh business number managed completely inside WA IGNITE for high-volume bulk broadcasts, chatbots, and multi-agent support.
                  </p>
                </div>
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Quick 6-digit SMS or voice call OTP</span>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Dynamic 3-Step Visual Guide */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 space-y-4">
            <div className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              What happens after you click below (3 quick steps)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                  1
                </div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  Sign in with Facebook
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Meta opens Facebook Login first to verify your business identity safely.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                  2
                </div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  Select Your Business
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Pick your existing Meta Business account or create a new one in seconds.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                  3
                </div>
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {isCoexistence ? 'Scan QR in WhatsApp App' : 'Confirm 6-Digit Code'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {isCoexistence
                    ? 'Meta shows a QR code inside that window — scan it from your WhatsApp Business mobile app to link both.'
                    : 'Enter your unused business phone number and confirm the 6-digit SMS or call code.'}
                </p>
              </div>
            </div>
          </div>

          {/* 2-Item Readiness Checklist */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Before you start — quick checklist
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isCoexistence
                    ? 'Your phone is running the latest WhatsApp Business mobile app with your business number active.'
                    : 'Your phone number is not currently registered on regular WhatsApp or WhatsApp Business and can receive an SMS or call.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  You have a Facebook account ready to sign in when Meta&apos;s popup opens.
                </span>
              </li>
            </ul>
          </div>

          {/* Plain-English "Why Facebook Login?" Reassurance */}
          <div className="p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 flex items-start gap-3 text-xs text-sky-900 dark:text-sky-200">
            <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Why does Facebook Login open first?</strong> WhatsApp is owned by Meta. Every official WhatsApp partner is required by Meta to verify your business via Facebook Login first — your{' '}
              {isCoexistence ? 'WhatsApp QR code appears right inside that same window' : 'phone verification step appears right inside that same window'}.
            </p>
          </div>

          {/* Primary CTA */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleLaunchEmbeddedSignup}
              disabled={esLaunching}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {esLaunching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening Official Meta Setup...</span>
                </>
              ) : (
                <>
                  <span>
                    {isCoexistence
                      ? 'Continue with Meta (Keep Mobile App)'
                      : 'Continue with Meta (New Number)'}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowAdvancedDrawer(true)}
                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
              >
                Already set up by an agency or developer? Open Advanced Setup →
              </button>
            </div>
          </div>

          {/* Collapsible Meta Onboarding Troubleshooting Guide */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowTroubleshooting((prev) => !prev)}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Having trouble connecting a number? Quick fixes for common Meta messages</span>
              </span>
              {showTroubleshooting ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showTroubleshooting && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-black text-slate-900 dark:text-white flex items-center justify-between gap-2">
                    <span>&ldquo;Number is already in a Business Portfolio you don&apos;t manage&rdquo;</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      #3441067
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong>How to fix:</strong> This number is still linked to another Meta Business Manager (often an older agency or Facebook account). Sign in with that owner&apos;s Facebook account, or ask the current admin to add you as an admin / delete the number from their WhatsApp Manager → Phone Numbers before retrying.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-black text-slate-900 dark:text-white flex items-center justify-between gap-2">
                    <span>&ldquo;Number is linked to automatic events / Turn off Auto Lists&rdquo;</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      #3441106
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong>How to fix:</strong> Open the <strong>WhatsApp Business app</strong> on your phone → go to <strong>Business Tools → Lists</strong> → turn <strong>OFF Auto Lists</strong>. Wait 2 minutes and click Continue with Meta again.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-black text-slate-900 dark:text-white">
                    &ldquo;Number is already registered on WhatsApp&rdquo;
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong>How to fix:</strong> To keep using your mobile app alongside WA IGNITE, select <strong>Keep Your WhatsApp Business App</strong> above and scan the QR code. To move a number into dedicated team-only mode, first back up chats and tap <strong>Settings → Account → Delete my account</strong> inside the phone app, then retry.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Drawer 1: WhatsApp Business Profile Editor */}
      {profileDrawerPhone && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    WhatsApp Business Profile
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {profileDrawerPhone.displayPhoneNumber} • {profileDrawerPhone.verifiedName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileDrawerPhone(null)}
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                aria-label="Close Business Profile drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingProfile ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  <span>Loading your WhatsApp Business Profile...</span>
                </div>
              ) : (
                <form onSubmit={handleSaveBusinessProfile} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                      About Status Line (max 139 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={139}
                      value={bpAbout}
                      onChange={(e) => setBpAbout(e.target.value)}
                      placeholder="Official Business Account • Fast Support"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                      Business Category
                    </label>
                    <select
                      value={bpVertical}
                      onChange={(e) => setBpVertical(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-semibold"
                    >
                      {META_VERTICALS.map((v) => (
                        <option key={v} value={v}>
                          {v.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                      Business Description (max 512 chars)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={512}
                      value={bpDescription}
                      onChange={(e) => setBpDescription(e.target.value)}
                      placeholder="Describe your products, support hours, and services..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                      Business Address
                    </label>
                    <input
                      type="text"
                      maxLength={256}
                      value={bpAddress}
                      onChange={(e) => setBpAddress(e.target.value)}
                      placeholder="Office address shown on WhatsApp profile"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                      Public Support Email
                    </label>
                    <input
                      type="email"
                      value={bpEmail}
                      onChange={(e) => setBpEmail(e.target.value)}
                      placeholder="support@company.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                        Website URL 1
                      </label>
                      <input
                        type="url"
                        value={bpWebsite1}
                        onChange={(e) => setBpWebsite1(e.target.value)}
                        placeholder="https://company.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1">
                        Website URL 2 (Optional)
                      </label>
                      <input
                        type="url"
                        value={bpWebsite2}
                        onChange={(e) => setBpWebsite2(e.target.value)}
                        placeholder="https://shop.company.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setProfileDrawerPhone(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save WhatsApp Profile</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer 2: QR Codes & Website Floating Widget */}
      {qrDrawerPhone && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    QR Codes &amp; Website Chat Widget
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {qrDrawerPhone.displayPhoneNumber} • {qrDrawerPhone.verifiedName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrDrawerPhone(null)}
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                aria-label="Close QR & Widget drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* Generate Trackable QR Deep Link */}
              <form
                onSubmit={handleCreateQrCode}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="font-black text-slate-900 dark:text-white text-sm">
                  Create Scan-to-Chat QR Link
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Pre-Filled Customer Message
                  </label>
                  <input
                    type="text"
                    required
                    value={qrPrefilledMsg}
                    onChange={(e) => setQrPrefilledMsg(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingQr}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {creatingQr ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Generate QR &amp; Chat Link</span>
                </button>
              </form>

              {/* Saved QR Links */}
              <div className="space-y-2.5">
                <div className="font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-[10px]">
                  Active QR Links ({qrLinks.length})
                </div>
                {loadingQr ? (
                  <div className="py-6 text-center text-slate-500 dark:text-slate-400">
                    Loading QR links...
                  </div>
                ) : qrLinks.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-center">
                    No QR links generated yet. Create one above for packaging, brochures, or retail counters.
                  </div>
                ) : (
                  qrLinks.map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          &ldquo;{q.prefilledMessage}&rdquo;
                        </div>
                        <a
                          href={q.deepLinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 hover:underline block truncate"
                        >
                          {q.deepLinkUrl}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteQrCode(q.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        title="Delete QR link"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Embeddable Website Chat Widget Snippet */}
              <div className="p-4 rounded-2xl bg-slate-900 dark:bg-slate-950 text-slate-200 border border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold">
                  <Code2 className="w-4 h-4 text-emerald-400" />
                  <span>Floating Website WhatsApp Chat Button</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                      Button Label
                    </label>
                    <input
                      type="text"
                      value={widgetCta}
                      onChange={(e) => setWidgetCta(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 dark:bg-slate-900 border border-slate-700 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-slate-400 font-bold mb-1">
                      Brand Color
                    </label>
                    <input
                      type="text"
                      value={widgetBrandColor}
                      onChange={(e) => setWidgetBrandColor(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 dark:bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                    />
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                  {widgetScriptSnippet}
                </pre>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(widgetScriptSnippet);
                    setCopiedWidgetSnippet(true);
                    setTimeout(() => setCopiedWidgetSnippet(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  {copiedWidgetSnippet ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedWidgetSnippet ? 'Copied Website Code!' : 'Copy Website Embed Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer 3: Advanced / Agency Setup (Manual Connection + Collapsible Developer Details) */}
      {showAdvancedDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Advanced / Agency Setup
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    For agencies or developers connecting pre-configured Meta accounts manually
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedDrawer(false)}
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                aria-label="Close Advanced Setup drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <form onSubmit={handleConnectManual} autoComplete="off" className="space-y-4">
                <div>
                  <label
                    htmlFor="manual-account-label"
                    className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    Account Label
                  </label>
                  <input
                    id="manual-account-label"
                    name="convoza_account_label"
                    type="text"
                    autoComplete="off"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Acme Support Official"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm shadow-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-waba-id"
                    className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    WhatsApp Business Account ID
                  </label>
                  <input
                    id="manual-waba-id"
                    name="convoza_waba_id"
                    type="text"
                    autoComplete="off"
                    required
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="e.g. 109823746591029"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-phone-id"
                    className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    Phone Number ID
                  </label>
                  <input
                    id="manual-phone-id"
                    name="convoza_phone_number_id"
                    type="text"
                    autoComplete="off"
                    required
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="e.g. 102938475610293"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-access-key"
                    className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    Permanent Access Key
                  </label>
                  <div className="relative">
                    <input
                      id="manual-access-key"
                      name="convoza_meta_access_key"
                      type={showAccessToken ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder="EAAG... (Protected inside your workspace)"
                      className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessToken((v) => !v)}
                      aria-label={showAccessToken ? 'Hide access key' : 'Show access key'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showAccessToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isCoexistenceManual}
                    onChange={(e) => setIsCoexistenceManual(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                  />
                  <span>Keep mobile WhatsApp Business app synced on this number</span>
                </label>

                {validationResult && (
                  <div
                    className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
                      validationResult.success
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {validationResult.success ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          Verified with Meta! Business Name:{' '}
                          <strong>{validationResult.details?.verified_name}</strong> (
                          {validationResult.details?.display_phone_number})
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>{validationResult.error}</span>
                      </>
                    )}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleValidateManual}
                    disabled={isValidating || !phoneNumberId || !accessToken}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    Verify with Meta
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting || !wabaId || !phoneNumberId || !accessToken}
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    Connect Account
                  </button>
                </div>
              </form>

              {/* Collapsible Developer Connection Details (Hidden by default) */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowWebhookDetails((prev) => !prev)}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-500" />
                    <span>Developer Callback &amp; Verification Details</span>
                  </span>
                  {showWebhookDetails ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showWebhookDetails && (
                  <div className="mt-3 p-4 rounded-2xl bg-slate-900 dark:bg-slate-950 text-slate-200 text-xs border border-slate-800 space-y-2.5">
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Only needed when connecting a manual Meta developer app. Subscribe to messages, calls, and template updates.
                    </p>
                    <div className="flex items-center gap-2 bg-slate-950 dark:bg-slate-900 p-2.5 rounded-xl border border-slate-800 font-mono text-[11px]">
                      <span className="text-slate-500 shrink-0">Callback URL:</span>
                      <span className="text-emerald-300 truncate flex-1">{webhookUrl}</span>
                      <button
                        type="button"
                        onClick={handleCopyWebhook}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedWebhook ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-950 dark:bg-slate-900 p-2.5 rounded-xl border border-slate-800 font-mono text-[11px]">
                      <span className="text-slate-500 shrink-0">Verify Token:</span>
                      <span className="text-slate-300 truncate flex-1">{verifyToken}</span>
                      <button
                        type="button"
                        onClick={handleCopyVerifyToken}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedVerifyToken ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedVerifyToken ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

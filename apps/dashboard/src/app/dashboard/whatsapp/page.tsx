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
} from 'lucide-react';
import { WhatsAppIcon } from '@convoza/ui';
import { apiFetch, getApiOrigin } from '../../../lib/api';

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
  const [activeTab, setActiveTab] = useState<'connected' | 'connect-manual' | 'embedded-signup'>(
    'connected'
  );

  // Manual Form State
  const [name, setName] = useState('Emperor Smart Solutions Official');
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

  // Embedded Signup + Coexistence State
  const [isCoexistence, setIsCoexistence] = useState(false);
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
          error: data?.error || 'Verification failed on Meta Graph API.',
        });
      }
    } catch (err: any) {
      setValidationResult({ success: false, error: err.message || 'API connection error' });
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
        'WhatsApp Business Account connected, verified with Meta Graph API, and encrypted with AES-256-GCM!'
      );
      setAccessToken('');
      setValidationResult(null);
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
        'Account quality ratings, display name, and messaging tiers synchronized live from Meta Graph API!'
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Sync failed');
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
      setBpAbout(p.about || 'Official Business Account powered by CONVOZA');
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
          'Opened official Meta-Hosted Embedded Signup window. Once completed, click Sync to refresh your WABA.'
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
                  ? 'WhatsApp Business Account onboarded in Coexistence Mode (Business App + Cloud API synced)!'
                  : 'WhatsApp Business Account onboarded via Meta Embedded Signup!'
              );
              setActiveTab('connected');
            })
            .catch((err: any) => {
              setErrorMsg(err.message || 'Embedded Signup token exchange failed');
            })
            .finally(() => setEsLaunching(false));
        } else {
          setEsLaunching(false);
          setErrorMsg('Meta Embedded Signup dialog was closed before completing authorization.');
        }
      }, loginOptions);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not start Meta Embedded Signup');
      setEsLaunching(false);
    }
  };

  const totalPhones = accounts.reduce((acc, a) => acc + (a.phoneNumbers?.length || 0), 0);
  const firstPhone = accounts.flatMap((a) => a.phoneNumbers || [])[0] || null;

  const cleanWidgetPhone = qrDrawerPhone
    ? String(qrDrawerPhone.displayPhoneNumber || '').replace(/[^\d]/g, '')
    : '919000000000';
  const widgetScriptSnippet = `<script src="https://convoza.emperorsmartsolutions.com/widget/convoza-whatsapp.js" data-phone="${cleanWidgetPhone}" data-brand="${qrDrawerPhone?.verifiedName || 'Support'}" data-cta="${widgetCta}" data-color="${widgetBrandColor}" data-message="${qrPrefilledMsg.replace(/"/g, '&quot;')}" async></script>`;

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              WhatsApp Phone Numbers
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
              Official WABA + Coexistence
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Connect official Meta WABAs, Business App Coexistence numbers, Business Profiles, and QR / Website Widgets.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('embedded-signup')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Meta Embedded Signup
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('connect-manual')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <KeyRound className="w-4 h-4" /> Manual Credentials
          </button>
        </div>
      </div>

      {message && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-semibold shadow-xs">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-800 text-xs font-semibold shadow-xs">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top Asset Health Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
            Registered Numbers
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">{totalPhones} Active</div>
          <div
            className={`text-[11px] font-semibold mt-1 flex items-center gap-1 ${
              accounts.length > 0 ? 'text-emerald-600' : 'text-slate-500'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                accounts.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />{' '}
            {accounts.length} Connected WABA(s)
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
            Quality Rating
          </div>
          <div className="mt-2 text-2xl font-black flex items-center gap-2">
            {accounts.length > 0 && firstPhone ? (
              <>
                <span
                  className={
                    firstPhone.qualityRating === 'RED' ? 'text-rose-600' : 'text-emerald-600'
                  }
                >
                  {firstPhone.qualityRating || 'GREEN'}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  LIVE
                </span>
              </>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Official Meta Cloud API v20.0
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
            Messaging Limit
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {accounts.length > 0 && firstPhone ? firstPhone.messagingLimitTier || 'TIER_1K' : '—'}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Unique recipients / 24 hours
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
            Token Security
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-6 h-6 text-emerald-600" /> AES-256
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            GCM Authenticated Encryption
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('connected')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'connected'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Smartphone className="w-4 h-4" /> Connected Numbers ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('embedded-signup')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'embedded-signup'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sparkles className="w-4 h-4 text-emerald-500" /> Meta Embedded Signup (+ Coexistence)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('connect-manual')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'connect-manual'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <KeyRound className="w-4 h-4" /> Manual Meta Credentials
        </button>
      </div>

      {/* Tab 1: Connected Numbers List */}
      {activeTab === 'connected' && (
        <div className="space-y-6">
          {loadingAccounts ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Loading connected WhatsApp Business Accounts...</span>
            </div>
          ) : accounts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-4">
              <Smartphone className="w-10 h-10 text-emerald-600 mx-auto" />
              <div>
                <h3 className="text-base font-black text-slate-900">
                  No WhatsApp Business Account Connected Yet
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Connect your official Meta WABA using Embedded Signup (with optional WhatsApp Business App Coexistence) or paste your System User Access Token under Manual Credentials.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('connect-manual')}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Connect with WABA Credentials
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('embedded-signup')}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Launch Embedded Signup
                </button>
              </div>
            </div>
          ) : (
            accounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-500/20">
                      <WhatsAppIcon className="w-6 h-6 fill-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-slate-900 tracking-tight">
                          {acc.name}
                        </h3>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {acc.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 font-mono">
                        WABA ID: <span className="font-semibold text-slate-700">{acc.wabaId}</span>{' '}
                        • Onboarded via {acc.onboardingType}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSyncAccount(acc.id)}
                      disabled={syncingId === acc.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncingId === acc.id ? 'animate-spin' : ''}`}
                      />
                      <span>Sync with Meta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnectAccount(acc.id, acc.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      title="Disconnect WABA"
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
                      className="p-5 rounded-2xl bg-gradient-to-r from-slate-50 via-white to-slate-50 border border-slate-200/90 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
                            <Smartphone className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-base font-black text-slate-900">
                                {pn.displayPhoneNumber}
                              </span>
                              {pn.isDefault && (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                                  Primary Sender
                                </span>
                              )}
                              {pn.isCoexistence && (
                                <span className="text-[10px] bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold border border-purple-200">
                                  Coexistence (App + Cloud)
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Verified Name:{' '}
                              <span className="font-bold text-slate-900">{pn.verifiedName}</span>
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              Phone Number ID: {pn.phoneNumberId}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Quality Rating
                            </span>
                            <span
                              className={`font-bold block mt-0.5 ${
                                pn.qualityRating === 'RED' ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {pn.qualityRating}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              24h Tier
                            </span>
                            <span className="font-bold text-slate-900 block mt-0.5">
                              {pn.messagingLimitTier}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                            <span className="text-slate-400 block text-[10px] uppercase font-bold">
                              Meta Status
                            </span>
                            <span className="font-bold text-emerald-600 flex items-center gap-1 mt-0.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                              {pn.codeVerificationStatus || 'VERIFIED'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Wave-2 Action Row: Business Profile & QR Codes / Website Widget */}
                      <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => openProfileDrawer(pn)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold transition-all cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Edit Business Profile</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openQrDrawer(pn)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold transition-all cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                          <span>QR Codes &amp; Website Widget</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}

          {/* Webhook Configuration Diagnostics Box */}
          <div className="p-5 rounded-3xl bg-slate-900 text-slate-200 text-xs border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <span className="font-bold text-white">
                  Meta Cloud API Inbound Webhook Endpoint
                </span>
              </div>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
                Subscribe to: messages, smb_message_echoes, calls, message_template_status_update, account_update
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-[11px]">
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
                  <span>{copiedWebhook ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 font-mono text-[11px]">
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
                  <span>{copiedVerifyToken ? 'Copied' : 'Copy Token'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Meta Embedded Signup Wizard (+ Coexistence) */}
      {activeTab === 'embedded-signup' && (
        <div className="max-w-2xl bg-white rounded-3xl border border-slate-200/90 p-8 shadow-xs space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">
                Official Meta Embedded Signup
              </h2>
              <p className="text-xs text-slate-500">
                Meta App ID:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {esSession?.appId || '4558736907726599'}
                </span>{' '}
                • Independent Tech Provider Flow
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Onboard WhatsApp Business Accounts in under 2 minutes via official Facebook Login for Business. Select standard Cloud API mode or enable <strong>WhatsApp Business App Coexistence</strong> so your team keeps using the mobile WhatsApp Business App alongside CONVOZA.
          </p>

          {/* Coexistence Toggle Card */}
          <label className="flex items-start gap-3.5 p-4 rounded-2xl bg-purple-50/70 border border-purple-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isCoexistence}
              onChange={(e) => setIsCoexistence(e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-purple-400 text-emerald-600 focus:ring-emerald-500"
            />
            <div className="text-xs space-y-1">
              <div className="font-black text-slate-900 flex items-center gap-2">
                <span>Keep WhatsApp Business App Active (Coexistence Mode)</span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-200/70 text-purple-900">
                  v20+ SMB Sync
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Uses Meta&apos;s <code>whatsapp_business_app_onboarding</code> flow and syncs mobile replies via <code>smb_message_echoes</code> without disconnecting your existing WhatsApp Business mobile app.
              </p>
            </div>
          </label>

          <button
            type="button"
            onClick={handleLaunchEmbeddedSignup}
            disabled={esLaunching}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {esLaunching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Connecting to Meta Facebook Login...</span>
              </>
            ) : (
              <>
                <span>
                  {isCoexistence
                    ? 'Launch Coexistence Embedded Signup'
                    : 'Launch Meta Embedded Signup'}
                </span>
                <ExternalLink className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      )}

      {/* Tab 3: Manual WABA Connection Form */}
      {activeTab === 'connect-manual' && (
        <div className="max-w-2xl bg-white rounded-3xl border border-slate-200/90 p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">
                Manual Meta Cloud API Credentials
              </h2>
              <p className="text-xs text-slate-500">
                Connect your existing WABA ID, Phone Number ID, and System User Access Token
              </p>
            </div>
          </div>

          <form onSubmit={handleConnectManual} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                Connection Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Emperor Smart Solutions Official"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                WhatsApp Business Account (WABA) ID
              </label>
              <input
                type="text"
                required
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="e.g. 109823746591029"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                Phone Number ID
              </label>
              <input
                type="text"
                required
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 102938475610293"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                System User / Cloud API Access Token
              </label>
              <input
                type="password"
                required
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="EAAG... (Encrypted at rest with AES-256-GCM)"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono shadow-xs"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={isCoexistenceManual}
                onChange={(e) => setIsCoexistenceManual(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600"
              />
              <span>Mark number as WhatsApp Business App Coexistence enabled</span>
            </label>

            {validationResult && (
              <div
                className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
                  validationResult.success
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border border-rose-200 text-rose-800'
                }`}
              >
                {validationResult.success ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>
                      Valid Meta Credentials! Verified Name:{' '}
                      <strong>{validationResult.details?.verified_name}</strong> (
                      {validationResult.details?.display_phone_number})
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>{validationResult.error}</span>
                  </>
                )}
              </div>
            )}

            <div className="pt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleValidateManual}
                disabled={isValidating || !phoneNumberId || !accessToken}
                className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Validate with Meta Graph API
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !wabaId || !phoneNumberId || !accessToken}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Connect &amp; Encrypt WABA
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Slide-Over Drawer 1: WhatsApp Business Profile Editor */}
      {profileDrawerPhone && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-lg bg-white border-l border-slate-200 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    WhatsApp Business Profile
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {profileDrawerPhone.displayPhoneNumber} • {profileDrawerPhone.verifiedName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileDrawerPhone(null)}
                className="p-2 rounded-xl hover:bg-slate-200 text-slate-500 cursor-pointer"
                aria-label="Close Business Profile drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingProfile ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  <span>Loading Meta WhatsApp Business Profile...</span>
                </div>
              ) : (
                <form onSubmit={handleSaveBusinessProfile} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                      About Status Line (max 139 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={139}
                      value={bpAbout}
                      onChange={(e) => setBpAbout(e.target.value)}
                      placeholder="Official Business Account • Fast Support"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Industry Vertical
                    </label>
                    <select
                      value={bpVertical}
                      onChange={(e) => setBpVertical(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                    >
                      {META_VERTICALS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Business Description (max 512 chars)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={512}
                      value={bpDescription}
                      onChange={(e) => setBpDescription(e.target.value)}
                      placeholder="Describe your products, support hours, and services..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Business Address
                    </label>
                    <input
                      type="text"
                      maxLength={256}
                      value={bpAddress}
                      onChange={(e) => setBpAddress(e.target.value)}
                      placeholder="Office address shown on WhatsApp profile"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Public Support Email
                    </label>
                    <input
                      type="email"
                      value={bpEmail}
                      onChange={(e) => setBpEmail(e.target.value)}
                      placeholder="support@company.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                        Website URL 1
                      </label>
                      <input
                        type="url"
                        value={bpWebsite1}
                        onChange={(e) => setBpWebsite1(e.target.value)}
                        placeholder="https://company.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                        Website URL 2 (Optional)
                      </label>
                      <input
                        type="url"
                        value={bpWebsite2}
                        onChange={(e) => setBpWebsite2(e.target.value)}
                        placeholder="https://shop.company.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setProfileDrawerPhone(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Sync Business Profile to Meta</span>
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
          <div className="w-full max-w-xl bg-white border-l border-slate-200 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Trackable QR Codes &amp; Website Widget
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {qrDrawerPhone.displayPhoneNumber} • {qrDrawerPhone.verifiedName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrDrawerPhone(null)}
                className="p-2 rounded-xl hover:bg-slate-200 text-slate-500 cursor-pointer"
                aria-label="Close QR & Widget drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* Generate Trackable QR Deep Link */}
              <form
                onSubmit={handleCreateQrCode}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="font-black text-slate-900 text-sm">
                  Create Official Meta QR Deep Link
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Pre-Filled Customer Message
                  </label>
                  <input
                    type="text"
                    required
                    value={qrPrefilledMsg}
                    onChange={(e) => setQrPrefilledMsg(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white"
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
                  <span>Generate QR &amp; wa.me Link</span>
                </button>
              </form>

              {/* Saved QR Links */}
              <div className="space-y-2.5">
                <div className="font-bold uppercase tracking-wider text-slate-400 text-[10px]">
                  Active QR Deep Links ({qrLinks.length})
                </div>
                {loadingQr ? (
                  <div className="py-6 text-center text-slate-500">Loading QR links...</div>
                ) : qrLinks.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 text-slate-500 text-center">
                    No QR links generated yet. Create one above for packaging, brochures, or retail counters.
                  </div>
                ) : (
                  qrLinks.map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-bold text-slate-900 truncate">
                          &ldquo;{q.prefilledMessage}&rdquo;
                        </div>
                        <a
                          href={q.deepLinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono text-emerald-700 hover:underline block truncate"
                        >
                          {q.deepLinkUrl}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteQrCode(q.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete QR link"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Embeddable Website Chat Widget Snippet */}
              <div className="p-4 rounded-2xl bg-slate-900 text-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold">
                  <Code2 className="w-4 h-4 text-emerald-400" />
                  <span>1-Line Floating Website WhatsApp Chat Widget</span>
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
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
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
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-xs"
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
                  <span>{copiedWidgetSnippet ? 'Copied Embed Snippet!' : 'Copy <script> Embed Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

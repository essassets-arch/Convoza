'use client';

import React, { useState, useEffect, useCallback } from 'react';
import * as QRCode from 'qrcode';
import {
  User,
  Users2,
  Key,
  Building2,
  ShieldCheck,
  Smartphone,
  Laptop,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  Lock,
  Check,
  X,
  Terminal,
  Loader2,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  LogOut,
  History,
  Download,
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';

type SettingsTab = 'profile' | 'security' | 'org' | 'team' | 'api-keys';

const AVAILABLE_API_SCOPES = [
  { id: 'messages:send', label: 'Send Messages & Templates' },
  { id: 'contacts:read', label: 'View Contacts' },
  { id: 'contacts:write', label: 'Create & Update Contacts' },
  { id: 'templates:read', label: 'View Templates' },
  { id: 'campaigns:read', label: 'View Campaigns' },
  { id: 'campaigns:write', label: 'Launch Campaigns' },
  { id: 'inbox:read', label: 'Read Shared Inbox' },
  { id: 'inbox:write', label: 'Reply & Resolve Chats' },
  { id: 'analytics:read', label: 'View Reports & Analytics' },
];

function formatSecurityEventLabel(action: string): string {
  const map: Record<string, string> = {
    LOGIN_SUCCESS: 'Signed in successfully',
    LOGIN_FAILED: 'Failed sign-in attempt blocked',
    LOGIN_LOCKED: 'Sign-in temporarily paused after repeated failures',
    REFRESH_REUSE_DETECTED: 'Suspicious session replay blocked & devices signed out',
    TWO_FACTOR_ENABLED: 'Two-step authenticator verification turned on',
    TWO_FACTOR_DISABLED: 'Two-step authenticator verification turned off',
    TWO_FACTOR_FAILED: 'Invalid two-step code rejected',
    PASSWORD_CHANGED: 'Account password updated',
    PASSWORD_RESET_REQUESTED: 'Password recovery requested',
    PASSWORD_RESET_COMPLETED: 'Password reset completed',
    SESSION_REVOKED: 'Signed out an active device',
    ALL_SESSIONS_REVOKED: 'Signed out all other active devices',
    API_KEY_CREATED: 'Generated a new developer integration key',
    API_KEY_REVOKED: 'Revoked a developer integration key',
    API_KEY_SCOPE_DENIED: 'Blocked key request lacking permission or IP allowlist',
    CSRF_REJECTED: 'Blocked cross-site forged request',
    BOT_CHALLENGE_FAILED: 'Blocked automated bot request',
  };
  return map[action] || action.replace(/[._]/g, ' ');
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [loading, setLoading] = useState(true);
  const [orgId, setOrgId] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');

  // Tab 1: My Account Profile State
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Tab 2: Account Security, 2FA & Active Devices State
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [busy2fa, setBusy2fa] = useState(false);
  const [showDisable2faModal, setShowDisable2faModal] = useState(false);
  const [disablePw, setDisablePw] = useState('');
  const [showDisablePw, setShowDisablePw] = useState(false);
  const [disableCode, setDisableCode] = useState('');

  const [sessions, setSessions] = useState<any[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [securityLogs, setSecurityLogs] = useState<any[]>([]);

  // Tab 3: Workspace & GST Profile State
  const [orgName, setOrgName] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [gstin, setGstin] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [maskAgentPhones, setMaskAgentPhones] = useState(false);
  const [requireTwoFactor, setRequireTwoFactor] = useState(false);
  const [metaPixelId, setMetaPixelId] = useState('');
  const [metaCapiToken, setMetaCapiToken] = useState('');
  const [hasMetaCapiToken, setHasMetaCapiToken] = useState(false);
  const [isVerifiedSender, setIsVerifiedSender] = useState(false);
  const [dailyUnverifiedCap, setDailyUnverifiedCap] = useState(100);
  const [savingOrg, setSavingOrg] = useState(false);

  // Tab 4: Team & Seats State
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('AGENT');
  const [inviting, setInviting] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  // Tab 5: Scoped Developer Keys State
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('Backend Production Key');
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    'messages:send',
    'contacts:read',
    'templates:read',
  ]);
  const [allowedIpsInput, setAllowedIpsInput] = useState('');
  const [rateLimitPerMin, setRateLimitPerMin] = useState(120);
  const [expiresInDays, setExpiresInDays] = useState<string>('90');
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (
        tabParam === 'security' ||
        tabParam === 'org' ||
        tabParam === 'team' ||
        tabParam === 'api-keys' ||
        tabParam === 'profile'
      ) {
        setActiveTab(tabParam);
      }
    }
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const me = await apiFetch<any>('/auth/me');
      if (me) {
        setCurrentUserId(me.id || '');
        setProfileName(me.name || '');
        setProfileEmail(me.email || '');
        setProfilePhone(me.phone || '');
        setTwoFactorEnabled(Boolean(me.twoFactorEnabled));
      }

      const storedOrgId =
        typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || '' : '';
      const memberships: any[] = Array.isArray(me?.memberships) ? me.memberships : [];
      const activeMem =
        memberships.find((m) => m.organization?.id === storedOrgId) || memberships[0];
      const resolvedOrgId = activeMem?.organization?.id || storedOrgId;

      const [sessionsRes, logsRes] = await Promise.allSettled([
        apiFetch<any[]>('/auth/sessions'),
        apiFetch<any[]>('/auth/security-logs'),
      ]);

      if (sessionsRes.status === 'fulfilled' && Array.isArray(sessionsRes.value)) {
        setSessions(sessionsRes.value);
      }
      if (logsRes.status === 'fulfilled' && Array.isArray(logsRes.value)) {
        setSecurityLogs(logsRes.value);
      }

      if (resolvedOrgId) {
        setOrgId(resolvedOrgId);
        const [orgRes, memRes, keysRes] = await Promise.allSettled([
          apiFetch<any>(`/organizations/${resolvedOrgId}`),
          apiFetch<{ members: any[]; invitations: any[] }>(
            `/organizations/${resolvedOrgId}/members`
          ),
          apiFetch<any[]>('/api-keys'),
        ]);

        if (orgRes.status === 'fulfilled' && orgRes.value) {
          const o = orgRes.value;
          setOrgName(o.name || '');
          setSupportEmail(o.supportEmail || '');
          setTimezone(o.timezone || 'Asia/Kolkata');
          setGstin(o.gstin || '');
          setBillingAddress(o.billingAddress || '');
          setMaskAgentPhones(Boolean(o.maskAgentPhones));
          setRequireTwoFactor(Boolean(o.requireTwoFactor));
          setMetaPixelId(o.metaPixelId || '');
          setHasMetaCapiToken(Boolean(o.hasMetaCapiToken || o.encryptedMetaCapiToken));
          setIsVerifiedSender(Boolean(o.isVerifiedSender || (o.gstin && o.gstin.length >= 10)));
          setDailyUnverifiedCap(Number(o.dailyUnverifiedCap || 100));
        }

        if (memRes.status === 'fulfilled' && memRes.value) {
          setMembers(Array.isArray(memRes.value.members) ? memRes.value.members : []);
          setInvitations(Array.isArray(memRes.value.invitations) ? memRes.value.invitations : []);
        }

        if (keysRes.status === 'fulfilled' && Array.isArray(keysRes.value)) {
          setApiKeys(keysRes.value);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load workspace settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const payload: Record<string, any> = {
        name: profileName.trim(),
        email: profileEmail.trim().toLowerCase(),
        phone: profilePhone.trim(),
      };
      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
      }

      const updated = await apiFetch<any>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      if (updated?.name) {
        localStorage.setItem(
          'convoza_user',
          JSON.stringify({
            id: updated.id,
            name: updated.name,
            email: updated.email,
            twoFactorEnabled,
          })
        );
      }
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Account profile updated! Other signed-in devices are refreshed automatically.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update account profile');
    } finally {
      setSavingProfile(false);
    }
  };

  // ==========================================
  // Security & Two-Step Verification Handlers
  // ==========================================

  const handleStart2faSetup = async () => {
    setBusy2fa(true);
    setErrorMsg(null);
    setMessage(null);
    setRecoveryCodes(null);
    try {
      const res = await apiFetch<{ secret: string; otpauthUri: string }>('/auth/2fa/setup', {
        method: 'POST',
      });
      setSetupSecret(res.secret);
      const dataUrl = await QRCode.toDataURL(res.otpauthUri, {
        width: 210,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(dataUrl);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not start two-step verification setup');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleConfirm2faEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpVerifyCode.trim()) return;
    setBusy2fa(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ twoFactorEnabled: boolean; recoveryCodes: string[] }>(
        '/auth/2fa/enable',
        {
          method: 'POST',
          body: JSON.stringify({ code: totpVerifyCode.trim() }),
        }
      );
      setTwoFactorEnabled(true);
      setRecoveryCodes(res.recoveryCodes || []);
      setSetupSecret(null);
      setQrDataUrl(null);
      setTotpVerifyCode('');
      setMessage('Two-step verification is now active! Save your 8 backup codes below.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification code did not match. Try the latest 6-digit code.');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy2fa(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch('/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: disablePw,
          code: disableCode.trim(),
        }),
      });
      setTwoFactorEnabled(false);
      setShowDisable2faModal(false);
      setDisablePw('');
      setDisableCode('');
      setRecoveryCodes(null);
      setMessage('Two-step verification has been turned off for your account.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not turn off two-step verification');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleDownloadRecoveryCodes = () => {
    if (!recoveryCodes?.length) return;
    const content = [
      'CONVOZA — Single-Use Account Recovery Codes',
      `Account: ${profileEmail}`,
      `Generated: ${new Date().toISOString()}`,
      'Keep these codes in a safe place. Each code works once if you lose your phone.',
      '',
      ...recoveryCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'convoza-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    setErrorMsg(null);
    try {
      await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      setMessage('Device signed out immediately.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to sign out device');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingOthers(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ revokedCount: number }>('/auth/sessions/revoke-others', {
        method: 'POST',
      });
      setMessage(`Signed out ${res?.revokedCount ?? 0} other active device(s).`);
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to sign out other devices');
    } finally {
      setRevokingOthers(false);
    }
  };

  // ==========================================
  // Workspace, Team & Scoped Keys Handlers
  // ==========================================

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingOrg(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const updated = await apiFetch<any>(`/organizations/${orgId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgName.trim(),
          supportEmail: supportEmail.trim(),
          timezone,
          gstin: gstin.trim(),
          billingAddress: billingAddress.trim(),
          maskAgentPhones,
          requireTwoFactor,
          metaPixelId: metaPixelId.trim(),
          ...(metaCapiToken.trim() ? { metaCapiToken: metaCapiToken.trim() } : {}),
        }),
      });
      setMetaCapiToken('');
      if (updated?.name) {
        localStorage.setItem('convoza_org_name', updated.name);
      }
      setMessage('Workspace, security policy & GST profile saved!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update workspace profile');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setInviting(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const res = await apiFetch<any>(`/organizations/${orgId}/invitations`, {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
        }),
      });
      setShowInviteModal(false);
      setInviteEmail('');
      setMessage(
        res?.addedDirectly
          ? 'Existing Convoza user attached directly to this workspace!'
          : 'Team invitation created and recorded!'
      );
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to invite team member');
    } finally {
      setInviting(false);
    }
  };

  const handleChangeMemberRole = async (memberId: string, role: string) => {
    if (!orgId) return;
    setBusyMemberId(memberId);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch(`/organizations/${orgId}/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMessage('Team member role updated.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update member role');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (memberId: string, email: string) => {
    if (!orgId || !window.confirm(`Remove ${email} from this workspace?`)) return;
    setBusyMemberId(memberId);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch(`/organizations/${orgId}/members/${memberId}`, { method: 'DELETE' });
      setMessage(`Removed ${email} from workspace.`);
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to remove member');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRevokeInvitation = async (invId: string, email: string) => {
    if (!orgId) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/organizations/${orgId}/invitations/${invId}`, { method: 'DELETE' });
      setMessage(`Revoked pending invitation for ${email}.`);
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to revoke invitation');
    }
  };

  const toggleScope = (scopeId: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedScopes.length === 0) {
      setErrorMsg('Select at least one permission for this integration key.');
      return;
    }
    setCreatingKey(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const allowedIps = allowedIpsInput
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const expDays = Number(expiresInDays);
      const created = await apiFetch<any>('/api-keys', {
        method: 'POST',
        body: JSON.stringify({
          name: newKeyName.trim() || 'Integration Key',
          scopes: selectedScopes,
          ...(allowedIps.length > 0 ? { allowedIps } : {}),
          rateLimitPerMin: Number(rateLimitPerMin) || 120,
          ...(expDays > 0 ? { expiresInDays: expDays } : {}),
        }),
      });
      setNewKeySecret(created.apiKey);
      setNewKeyName('Backend Integration Key');
      setAllowedIpsInput('');
      setMessage('Integration key generated! Copy your secret below — it is shown only once.');
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate integration key');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (id: string, keyName: string) => {
    if (
      !window.confirm(
        `Revoke integration key "${keyName}"? Connected external servers using it will stop immediately.`
      )
    ) {
      return;
    }
    setRevokingKeyId(id);
    setErrorMsg(null);
    try {
      await apiFetch(`/api-keys/${id}`, { method: 'DELETE' });
      setMessage(`Integration key "${keyName}" revoked.`);
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to revoke key');
    } finally {
      setRevokingKeyId(null);
    }
  };

  const apiEndpointSample = `${
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://convoza.emperorsmartsolutions.com'
  }/api/v1/messages/send`;

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Account, Security &amp; Workspace Settings
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
              {twoFactorEnabled ? '2FA Active' : 'Protected'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage your login credentials, two-step verification, active signed-in devices, GST details, team roles, and developer keys.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSettings}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh</span>
        </button>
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

      {/* 5 Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'profile'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="w-4 h-4" /> My Account
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'security'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4" /> Security &amp; Devices ({sessions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('org')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'org'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" /> Workspace &amp; GST
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('team')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'team'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users2 className="w-4 h-4" /> Team &amp; Seats ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('api-keys')}
          className={`pb-3.5 flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'api-keys'
              ? 'border-b-2 border-emerald-600 text-emerald-700 font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Key className="w-4 h-4" /> Integration Keys ({apiKeys.length})
        </button>
      </div>

      {/* TAB 1: My Account Profile */}
      {activeTab === 'profile' && (
        <div className="max-w-2xl bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              My Account Profile &amp; Password
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update your display name, login email address, phone number, or account password
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="profile-full-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="profile-phone"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+91..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
              >
                Login Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                id="profile-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Change Password (Optional — leave blank to keep current password)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-current-password"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      id="profile-current-password"
                      name="current_password"
                      type={showCurrentPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="profile-new-password"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    New Password (min 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="profile-new-password"
                      name="new_password"
                      type={showNewPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Account Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: Account Security, Two-Step Verification & Active Devices */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {/* Two-Step Authenticator Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      twoFactorEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-black text-slate-900">
                        Two-Step Authenticator Verification
                      </h2>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          twoFactorEnabled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {twoFactorEnabled ? 'Protected' : 'Recommended'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Protect your WhatsApp Business numbers and wallet with Google Authenticator, Authy, or Microsoft Authenticator.
                    </p>
                  </div>
                </div>

                {!twoFactorEnabled && !setupSecret && (
                  <button
                    type="button"
                    disabled={busy2fa}
                    onClick={handleStart2faSetup}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm shadow-emerald-600/20 shrink-0 cursor-pointer"
                  >
                    {busy2fa ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Set Up Authenticator</span>
                  </button>
                )}

                {twoFactorEnabled && (
                  <button
                    type="button"
                    onClick={() => setShowDisable2faModal(true)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Turn Off 2FA
                  </button>
                )}
              </div>

              {/* QR Setup Step */}
              {setupSecret && (
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-5 items-center">
                    {qrDataUrl && (
                      <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qrDataUrl}
                          alt="Scan QR code in your authenticator app"
                          className="w-44 h-44"
                        />
                      </div>
                    )}
                    <div className="space-y-2.5 text-xs">
                      <div className="font-black text-slate-900 text-sm">
                        1. Scan this QR code in your Authenticator app
                      </div>
                      <p className="text-slate-600 leading-relaxed">
                        Open Google Authenticator, Microsoft Authenticator, or Authy on your phone and scan the QR code. Or enter this manual setup key:
                      </p>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200 font-mono text-xs font-bold text-slate-900 select-all break-all">
                        {setupSecret}
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleConfirm2faEnable}
                    className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end gap-3"
                  >
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        2. Enter the 6-digit code shown on your phone
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={totpVerifyCode}
                        onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSetupSecret(null);
                          setQrDataUrl(null);
                        }}
                        className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-600 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy2fa || totpVerifyCode.length < 6}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                      >
                        {busy2fa && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Verify &amp; Activate</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* One-Time Recovery Codes Banner */}
              {recoveryCodes && recoveryCodes.length > 0 && (
                <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-black text-amber-950 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-700" />
                      <span>Save Your 8 Emergency Backup Codes Now (Shown Only Once)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(recoveryCodes.join('\n'));
                          setCopiedRecovery(true);
                          setTimeout(() => setCopiedRecovery(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-bold cursor-pointer"
                      >
                        {copiedRecovery ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedRecovery ? 'Copied!' : 'Copy All'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadRecoveryCodes}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .txt</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {recoveryCodes.map((code) => (
                      <div
                        key={code}
                        className="px-3 py-2 rounded-xl bg-white border border-amber-200 font-mono text-xs font-bold text-slate-900 text-center"
                      >
                        {code}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Active Signed-In Devices */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-slate-900">Active Signed-In Devices</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review every browser currently signed into your account and sign out unfamiliar devices immediately.
                  </p>
                </div>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    disabled={revokingOthers}
                    onClick={handleRevokeOtherSessions}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {revokingOthers ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5" />
                    )}
                    <span>Sign Out Other Devices</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <Laptop className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {s.deviceLabel || 'Web Browser'}
                          </span>
                          {s.isCurrent && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              This Device
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          IP: <span className="font-mono">{s.ipAddress || 'Unknown'}</span> • Last active{' '}
                          {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : 'just now'}
                        </div>
                      </div>
                    </div>

                    {!s.isCurrent && (
                      <button
                        type="button"
                        disabled={revokingSessionId === s.id}
                        onClick={() => handleRevokeSession(s.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 font-bold text-xs self-start sm:self-center cursor-pointer"
                      >
                        {revokingSessionId === s.id ? 'Signing out...' : 'Sign Out'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Recent Security Activity Feed */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-600" />
                <h2 className="text-base font-black text-slate-900">Recent Security Activity</h2>
              </div>
              <p className="text-xs text-slate-500">
                Tamper-evident record of recent sign-ins, two-step checks, password updates, and key events.
              </p>

              {securityLogs.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 text-center text-xs text-slate-500">
                  No recent security events recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto pr-1">
                  {securityLogs.map((log) => (
                    <div key={log.id} className="py-3 space-y-1 text-xs">
                      <div className="font-bold text-slate-900">
                        {formatSecurityEventLabel(log.action)}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                        {log.ipAddress && <span className="font-mono">{log.ipAddress}</span>}
                        <span>•</span>
                        <span>
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Workspace & GST Profile */}
      {activeTab === 'org' && (
        <div className="max-w-2xl bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              Workspace, Security Policy &amp; GST Tax Details
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Printed on your official 18% GST tax invoices and enforced across all workspace members
            </p>
          </div>

          <form onSubmit={handleSaveOrg} autoComplete="off" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                  Workspace / Business Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                  Support &amp; Billing Email
                </label>
                <input
                  type="email"
                  name="convoza_org_support_email"
                  autoComplete="off"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="billing@company.com"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                  Indian GSTIN (Optional)
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="24AAAAA0000A1Z5"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-mono uppercase text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                  Workspace Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST +05:30)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST +04:00)</option>
                  <option value="Europe/London">Europe/London (GMT)</option>
                  <option value="America/New_York">America/New_York (EST)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                Registered Billing Address
              </label>
              <textarea
                rows={3}
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder="Street, City, State, PIN Code, India"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xs leading-relaxed shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-black text-slate-900">
                  Team Security Policies &amp; Customer Data Privacy
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    isVerifiedSender || gstin.trim().length >= 10
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isVerifiedSender || gstin.trim().length >= 10
                    ? 'Verified Sender • Full Meta Tier Unlocked'
                    : `Trial Safeguard • ${dailyUnverifiedCap} Recipients / Day`}
                </span>
              </div>

              <label className="flex items-start gap-3 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={requireTwoFactor}
                  onChange={(e) => setRequireTwoFactor(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <div>
                  <span className="font-bold text-slate-900 block">
                    Require Two-Step Authenticator Verification for All Team Members
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Team members without two-step verification enabled will be prompted to set up an authenticator app before accessing workspace chats or campaigns.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={maskAgentPhones}
                  onChange={(e) => setMaskAgentPhones(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <div>
                  <span className="font-bold text-slate-900 block">
                    Hide Full Customer Phone Numbers for Agent &amp; Viewer Seats
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Masks customer numbers (<code>+91 •••• ••1080</code>) across live chat and blocks contact CSV exports for non-manager seats.
                  </span>
                </div>
              </label>

              <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Meta Pixel / Dataset ID (Click-to-WhatsApp Ads)
                  </label>
                  <input
                    type="text"
                    name="convoza_meta_pixel_id"
                    autoComplete="off"
                    value={metaPixelId}
                    onChange={(e) => setMetaPixelId(e.target.value)}
                    placeholder="e.g. 129384756102938"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Meta Conversions Token {hasMetaCapiToken ? '(Saved)' : ''}
                  </label>
                  <input
                    type="password"
                    name="convoza_meta_capi_token"
                    autoComplete="new-password"
                    value={metaCapiToken}
                    onChange={(e) => setMetaCapiToken(e.target.value)}
                    placeholder={hasMetaCapiToken ? '••••••••••••' : 'EAAG...'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingOrg}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {savingOrg && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Workspace Profile</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: Team & Seats */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Active Team Members
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage team permissions across Shared Inbox, Campaigns, Contacts, and Billing
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" /> Invite Team Member
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="py-3.5 px-6">Member</th>
                    <th className="py-3.5 px-6">Email</th>
                    <th className="py-3.5 px-6">Team Role</th>
                    <th className="py-3.5 px-6">Joined</th>
                    <th className="py-3.5 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const name = m.user?.name || 'Member';
                    const email = m.user?.email || '';
                    const isOwner = m.role === 'ORG_OWNER';
                    const isSelf = m.userId === currentUserId;
                    const busy = busyMemberId === m.id;

                    return (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs">
                              {name.slice(0, 2).toUpperCase()}
                            </div>
                            <span className="font-bold text-slate-900 text-sm">
                              {name}{' '}
                              {isSelf && <span className="text-[10px] text-emerald-600">(You)</span>}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-6 text-slate-600 font-medium">{email}</td>
                        <td className="py-4 px-6">
                          {isOwner ? (
                            <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-md border border-emerald-200">
                              Workspace Owner
                            </span>
                          ) : (
                            <select
                              disabled={busy}
                              value={m.role}
                              onChange={(e) => handleChangeMemberRole(m.id, e.target.value)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold"
                            >
                              <option value="ORG_ADMIN">Admin</option>
                              <option value="MANAGER">Manager</option>
                              <option value="AGENT">Support Agent</option>
                              <option value="VIEWER">Viewer</option>
                            </select>
                          )}
                        </td>
                        <td className="py-4 px-6 text-slate-500">
                          {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-4 px-6 text-right">
                          {!isOwner && !isSelf ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRemoveMember(m.id, email)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Remove member"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Protected</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {invitations.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Pending Invitations ({invitations.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {invitations.map((inv) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{inv.email}</span>
                      <span className="ml-2 text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                        {inv.role}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        Expires {new Date(inv.expiresAt).toLocaleDateString()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeInvitation(inv.id, inv.email)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Scoped Developer Integration Keys */}
      {activeTab === 'api-keys' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                Scoped Integration Keys &amp; IP Allowlists
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Create least-privilege server keys restricted to specific actions and trusted server IP addresses.
              </p>
            </div>

            <form
              onSubmit={handleCreateApiKey}
              className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Key Label <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. Miracle ERP Billing Server"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Allowed Server IPs (Optional)
                  </label>
                  <input
                    type="text"
                    value={allowedIpsInput}
                    onChange={(e) => setAllowedIpsInput(e.target.value)}
                    placeholder="e.g. 203.0.113.10, 198.51.100.0/24"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold uppercase text-slate-700 mb-1">
                      Req / Min
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={rateLimitPerMin}
                      onChange={(e) => setRateLimitPerMin(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-700 mb-1">
                      Expiry
                    </label>
                    <select
                      value={expiresInDays}
                      onChange={(e) => setExpiresInDays(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                    >
                      <option value="30">30 Days</option>
                      <option value="90">90 Days</option>
                      <option value="365">1 Year</option>
                      <option value="0">No Expiry</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="font-bold uppercase text-slate-700 mb-2">
                  Allowed Permissions
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {AVAILABLE_API_SCOPES.map((sc) => (
                    <label
                      key={sc.id}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-emerald-400"
                    >
                      <input
                        type="checkbox"
                        checked={selectedScopes.includes(sc.id)}
                        onChange={() => toggleScope(sc.id)}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                      />
                      <span className="font-semibold text-slate-800">{sc.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creatingKey}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {creatingKey ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Key className="w-4 h-4" />
                  )}
                  <span>Generate Scoped Key</span>
                </button>
              </div>
            </form>

            {newKeySecret && (
              <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl space-y-3 shadow-xs">
                <div className="flex items-center gap-2 text-amber-900 font-black text-xs">
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span>Copy your live integration secret now (shown only once for your protection):</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-white rounded-xl border border-amber-300 font-mono text-xs shadow-xs">
                  <span className="truncate mr-2 font-bold text-slate-900">{newKeySecret}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(newKeySecret);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="text-amber-900 font-bold flex items-center gap-1.5 text-xs bg-amber-100 px-3 py-1.5 rounded-lg shrink-0 transition-colors cursor-pointer"
                  >
                    {copiedKey ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey ? 'Copied!' : 'Copy Secret'}</span>
                  </button>
                </div>
              </div>
            )}

            {apiKeys.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                No integration keys generated yet. Configure permissions above and click{' '}
                <strong>Generate Scoped Key</strong>.
              </div>
            ) : (
              <div className="space-y-3">
                {apiKeys.map((k) => (
                  <div
                    key={k.id}
                    className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900">{k.name}</h3>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                          {k.isActive ? 'Active' : 'Disabled'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                          {k.rateLimitPerMin || 120} req/min
                        </span>
                        {Array.isArray(k.allowedIps) && k.allowedIps.length > 0 && (
                          <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                            IP Locked: {k.allowedIps.join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-slate-500">
                        {k.keyPrefix}_••••••••••••••••••••••••
                      </p>
                      {Array.isArray(k.scopes) && k.scopes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {k.scopes.map((sc: string) => (
                            <span
                              key={sc}
                              className="text-[10px] font-mono bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-5 text-xs text-slate-500 shrink-0">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Expires
                        </span>
                        <span className="font-semibold text-slate-700">
                          {k.expiresAt ? new Date(k.expiresAt).toLocaleDateString() : 'Never'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Last Used
                        </span>
                        <span className="font-semibold text-slate-700">
                          {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={revokingKeyId === k.id}
                        onClick={() => handleRevokeApiKey(k.id, k.name)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition-colors cursor-pointer"
                      >
                        {revokingKeyId === k.id ? 'Revoking...' : 'Revoke'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Live Integration Snippet Box */}
            <div className="p-5 rounded-2xl bg-slate-900 text-slate-200 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" /> Quick Example: Send WhatsApp Template from Your Server
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  POST /api/v1/messages/send
                </span>
              </div>
              <pre className="p-3.5 bg-slate-950 rounded-xl text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed border border-slate-800">
{`curl -X POST "${apiEndpointSample}" \\
  -H "x-api-key: ${newKeySecret || 'cvz_live_your_secret_key_here'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "phoneNumberId": "<YOUR_META_PHONE_NUMBER_ID>",
    "recipientPhone": "+919000000000",
    "type": "TEMPLATE",
    "templateId": "<APPROVED_TEMPLATE_UUID>",
    "templateParameters": { "1": "482913" }
  }'`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Turn Off 2FA */}
      {showDisable2faModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Turn Off Two-Step Verification
              </h3>
              <button
                type="button"
                onClick={() => setShowDisable2faModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDisable2fa} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showDisablePw ? 'text' : 'password'}
                    required
                    value={disablePw}
                    onChange={(e) => setDisablePw(e.target.value)}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    aria-label={showDisablePw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowDisablePw(!showDisablePw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showDisablePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  6-Digit Authenticator or Backup Code
                </label>
                <input
                  type="text"
                  required
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="123456 or ABCD-EFGH"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowDisable2faModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy2fa}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  {busy2fa && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Turn Off</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Invite Team Member */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Invite Team Member
              </h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleInviteMember} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                  Work Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@emperorsmartsolutions.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                  Team Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 shadow-xs"
                >
                  <option value="AGENT">Support Agent — Shared Inbox &amp; Contacts</option>
                  <option value="MANAGER">Manager — Campaigns, Templates &amp; Inbox</option>
                  <option value="ORG_ADMIN">Admin — Full Workspace Administration</option>
                  <option value="VIEWER">Viewer — Read-Only Analytics</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {inviting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send Invitation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

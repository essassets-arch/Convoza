'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  Clock,
  Sliders,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Radio,
  Sparkles,
  Eye,
  EyeOff,
  Copy,
  Check,
  Link2,
  Download,
  FileText,
  User as UserIcon,
  Building2,
  Mail,
  Wallet,
  Calendar,
  Flame,
  Bot,
} from 'lucide-react';
import io from 'socket.io-client';
import { apiFetch, getApiBaseUrl, getApiOrigin } from '../../../lib/api';
import { TalkNexAgentStudioDrawer } from '../../../components/TalkNexAgentStudioDrawer';

interface TalkNexConfigState {
  configured: boolean;
  enabled: boolean;
  convozaOrgId: string;
  talknexBaseUrl: string;
  talknexOrgId: string;
  defaultAgentId: string;
  defaultAgentName: string;
  hasBridgeSecret: boolean;
  autoSyncSummaries: boolean;
  autoSendMissedCallTemplate: boolean;
  missedCallTemplateName: string;
  allowInCallBrochureSend: boolean;
  defaultPhoneNumberId: string;
  lastVerifiedAt: string | null;
}

interface TalkNexAgentOption {
  id: string;
  name: string;
  language?: string;
}

type CallFilterTab = 'ALL' | 'INBOUND' | 'OUTBOUND' | 'MISSED' | 'COMPLETED';
type LeadTempFilter = 'ALL' | 'HOT' | 'WARM' | 'COLD';

interface ExtractedClientDetails {
  customerName?: string;
  company?: string;
  email?: string;
  budget?: string;
  need?: string;
  timeline?: string;
  authority?: string;
  languageDetected?: string;
}

interface CallTranscriptTurn {
  turnIndex: number;
  speaker: 'CALLER' | 'AI' | string;
  text: string;
  language?: string;
  createdAt?: string;
}

interface ConnectedPhoneOption {
  id: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  callingEnabled?: boolean;
  sipConfig?: any;
  offHoursVoiceWebhookUrl?: string | null;
  missedCallAutoReply?: string | null;
}

interface CallRow {
  id: string;
  metaCallId: string;
  phoneNumberId: string;
  conversationId?: string | null;
  talknexSessionId?: string | null;
  direction: 'INBOUND' | 'OUTBOUND' | string;
  status: string;
  durationSeconds: number;
  agentName?: string | null;
  leadTemperature?: 'HOT' | 'WARM' | 'COLD' | string | null;
  leadScore?: number | null;
  transcriptSummary?: string | null;
  nextAction?: string | null;
  endedReason?: string | null;
  recordingUrl?: string | null;
  extractedDetails?: ExtractedClientDetails | null;
  turnCount?: number;
  startedAt: string;
  answeredAt?: string | null;
  endedAt?: string | null;
  contact?: {
    id?: string;
    name?: string | null;
    phone?: string;
    email?: string | null;
  };
  phoneNumber?: {
    displayPhoneNumber?: string;
    verifiedName?: string;
  };
}

interface CallDetailRecord extends CallRow {
  transcriptTurns?: CallTranscriptTurn[] | null;
  contact?: {
    id?: string;
    name?: string | null;
    phone?: string;
    email?: string | null;
    customFields?: Record<string, any> | null;
    tags?: Array<{ id: string; name: string; color?: string | null }>;
  };
}

function getLeadBadgeClasses(temp?: string | null): string {
  const t = String(temp || '').toUpperCase();
  if (t === 'HOT') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (t === 'WARM') return 'bg-amber-50 text-amber-800 border-amber-200';
  if (t === 'COLD') return 'bg-slate-100 text-slate-700 border-slate-200';
  return 'bg-slate-50 text-slate-500 border-slate-200';
}

function formatLanguageLabel(code?: string | null): string {
  const c = String(code || '').toLowerCase();
  if (c === 'hi' || c === 'hi-in') return 'Hindi';
  if (c === 'hinglish') return 'Hinglish';
  if (c === 'gu' || c === 'gu-in') return 'Gujarati';
  if (c === 'en' || c === 'en-in' || c === 'en-us') return 'English';
  return code || '';
}

function formatEndedReasonLabel(reason?: string | null): string {
  const r = String(reason || '').toUpperCase();
  if (!r) return 'Completed';
  if (r === 'CALLER_REQUESTED_HANGUP') return 'Caller asked to end call';
  if (r === 'AGENT_TERMINATED') return 'Ended by team member';
  if (r === 'SILENCE_TIMEOUT') return 'Ended after silence';
  if (r === 'NO_ANSWER') return 'No answer';
  if (r === 'COMPLETED') return 'Completed naturally';
  return r.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase());
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

export default function VoiceCallsPage() {
  const [activeFilter, setActiveFilter] = useState<CallFilterTab>('ALL');
  const [leadFilter, setLeadFilter] = useState<LeadTempFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const limit = 25;

  const [calls, setCalls] = useState<CallRow[]>([]);
  const [totalCallsCount, setTotalCallsCount] = useState(0);
  const [summaryStats, setSummaryStats] = useState<{
    totalCalls: number;
    answeredCount: number;
    missedCount: number;
    avgDurationSeconds: number;
    activeCalls?: number;
    hotLeads?: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [endingCallId, setEndingCallId] = useState<string | null>(null);

  // Slide-Over Drawer 3: Call Details & Full Conversation
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  const [selectedCallDetail, setSelectedCallDetail] = useState<CallDetailRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Slide-Over Drawer: Call & SIP Routing
  const [showRoutingDrawer, setShowRoutingDrawer] = useState(false);
  const [phones, setPhones] = useState<ConnectedPhoneOption[]>([]);
  const [selectedPhoneKey, setSelectedPhoneKey] = useState<string>('');
  const [loadingRouting, setLoadingRouting] = useState(false);
  const [savingRouting, setSavingRouting] = useState(false);

  const [callingEnabled, setCallingEnabled] = useState(false);
  const [inboundCallMode, setInboundCallMode] = useState<'AI_INSTANT' | 'HUMAN_THEN_AI_15S' | 'HUMAN_ONLY'>('AI_INSTANT');
  const [inboundAiFallbackSeconds, setInboundAiFallbackSeconds] = useState(15);
  const [showAdvancedVoice, setShowAdvancedVoice] = useState(false);
  const [sipEnabled, setSipEnabled] = useState(false);
  const [sipUri, setSipUri] = useState('');
  const [sipTransport, setSipTransport] = useState<'TLS' | 'TCP' | 'UDP'>('TLS');
  const [offHoursVoiceWebhookUrl, setOffHoursVoiceWebhookUrl] = useState('');
  const [missedCallAutoReply, setMissedCallAutoReply] = useState(
    'Sorry we missed your WhatsApp call! A team member will call or message you back shortly.'
  );

  // Slide-Over Drawer 2: TalkNex AI Voice Bridge
  const [talknexCfg, setTalknexCfg] = useState<TalkNexConfigState | null>(null);
  const [showTalkNexDrawer, setShowTalkNexDrawer] = useState(false);
  const [showAgentStudioDrawer, setShowAgentStudioDrawer] = useState(false);
  const [savingTalkNex, setSavingTalkNex] = useState(false);
  const [testingTalkNex, setTestingTalkNex] = useState(false);
  const [talknexTestResult, setTalknexTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [talknexAgents, setTalknexAgents] = useState<TalkNexAgentOption[]>([]);
  const [tnEnabled, setTnEnabled] = useState(true);
  const [tnBaseUrl, setTnBaseUrl] = useState('https://talknex.emperorsmartsolutions.com');
  const [tnOrgId, setTnOrgId] = useState('');
  const [tnPairingKey, setTnPairingKey] = useState('');
  const [showTnPairingKey, setShowTnPairingKey] = useState(false);
  const [tnDefaultAgentId, setTnDefaultAgentId] = useState('');
  const [tnDefaultAgentName, setTnDefaultAgentName] = useState('');
  const [tnAutoSyncSummaries, setTnAutoSyncSummaries] = useState(true);
  const [tnAllowBrochure, setTnAllowBrochure] = useState(true);
  const [tnAutoMissedTpl, setTnAutoMissedTpl] = useState(false);
  const [tnMissedTplName, setTnMissedTplName] = useState('');
  const [tnDefaultPhoneId, setTnDefaultPhoneId] = useState('');
  const [copiedConvozaId, setCopiedConvozaId] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadCalls = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const statusParam =
      activeFilter === 'MISSED' ? 'MISSED' : activeFilter === 'COMPLETED' ? 'COMPLETED' : '';
    const directionParam =
      activeFilter === 'INBOUND' ? 'INBOUND' : activeFilter === 'OUTBOUND' ? 'OUTBOUND' : '';

    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (statusParam) qs.set('status', statusParam);
      if (directionParam) qs.set('direction', directionParam);
      if (leadFilter !== 'ALL') qs.set('leadTemperature', leadFilter);
      if (debouncedSearch) {
        qs.set('search', debouncedSearch);
      }

      const res = await apiFetch<any>(`/calls?${qs.toString()}`);
      const items: CallRow[] = Array.isArray(res)
        ? res
        : Array.isArray(res?.items)
        ? res.items
        : [];

      setCalls(items);
      const total = Number(res?.meta?.total ?? res?.total ?? items.length);
      setTotalCallsCount(total);

      const srvSummary = res?.summary || res?.stats || null;
      if (srvSummary) {
        setSummaryStats({
          totalCalls: Number(srvSummary.totalCalls ?? srvSummary.total ?? total),
          answeredCount: Number(
            srvSummary.answeredCount ?? srvSummary.answeredCalls ?? srvSummary.completed ?? 0
          ),
          missedCount: Number(
            srvSummary.missedCount ?? srvSummary.missedCalls ?? srvSummary.missed ?? 0
          ),
          avgDurationSeconds: Number(
            srvSummary.avgDurationSeconds ?? srvSummary.avgDuration ?? 0
          ),
          activeCalls: Number(srvSummary.activeCalls ?? 0),
          hotLeads: Number(srvSummary.hotLeads ?? 0),
        });
      } else if (activeFilter === 'ALL' && leadFilter === 'ALL' && !debouncedSearch) {
        const answered = items.filter(
          (c) => c.status === 'COMPLETED' || c.status === 'IN_PROGRESS'
        );
        const missed = items.filter((c) => c.status === 'MISSED' || c.status === 'REJECTED');
        const avgDur =
          answered.length > 0
            ? Math.round(
                answered.reduce((acc, c) => acc + (Number(c.durationSeconds) || 0), 0) /
                  answered.length
              )
            : 0;
        setSummaryStats({
          totalCalls: total,
          answeredCount: answered.length,
          missedCount: missed.length,
          avgDurationSeconds: avgDur,
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load WhatsApp voice call history');
    } finally {
      setLoading(false);
    }
  }, [activeFilter, leadFilter, debouncedSearch, page]);

  const loadTalkNexConfig = useCallback(async () => {
    try {
      const cfg = await apiFetch<TalkNexConfigState>('/talknex/config');
      setTalknexCfg(cfg);
      setTnEnabled(Boolean(cfg.enabled));
      setTnBaseUrl(cfg.talknexBaseUrl || 'https://talknex.emperorsmartsolutions.com');
      setTnOrgId(cfg.talknexOrgId || '');
      setTnDefaultAgentId(cfg.defaultAgentId || '');
      setTnDefaultAgentName(cfg.defaultAgentName || '');
      setTnAutoSyncSummaries(cfg.autoSyncSummaries ?? true);
      setTnAllowBrochure(cfg.allowInCallBrochureSend ?? true);
      setTnAutoMissedTpl(Boolean(cfg.autoSendMissedCallTemplate));
      setTnMissedTplName(cfg.missedCallTemplateName || '');
      setTnDefaultPhoneId(cfg.defaultPhoneNumberId || '');
    } catch {
      // Optional integration
    }
  }, []);

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  // Live call status & post-call summary refresh via real-time updates
  useEffect(() => {
    const socket = io(`${getApiOrigin()}/inbox`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socket.on('call:status', (evt: any) => {
      if (!evt?.callId) return;
      setCalls((prev) =>
        prev.map((c) =>
          c.id === evt.callId
            ? {
                ...c,
                status: evt.status || c.status,
                durationSeconds:
                  evt.durationSeconds !== undefined ? Number(evt.durationSeconds) : c.durationSeconds,
                agentName: evt.agentName ?? c.agentName,
                leadTemperature: evt.leadTemperature ?? c.leadTemperature,
                leadScore: evt.leadScore ?? c.leadScore,
                transcriptSummary: evt.transcriptSummary ?? c.transcriptSummary,
              }
            : c
        )
      );
      setSelectedCallDetail((prev) =>
        prev && prev.id === evt.callId
          ? {
              ...prev,
              status: evt.status || prev.status,
              durationSeconds:
                evt.durationSeconds !== undefined ? Number(evt.durationSeconds) : prev.durationSeconds,
              leadTemperature: evt.leadTemperature ?? prev.leadTemperature,
              leadScore: evt.leadScore ?? prev.leadScore,
              transcriptSummary: evt.transcriptSummary ?? prev.transcriptSummary,
            }
          : prev
      );
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  const openCallDetails = async (callRow: CallRow) => {
    setShowDetailDrawer(true);
    setSelectedCallDetail(callRow);
    setDetailError(null);
    setCopiedSummary(false);
    setLoadingDetail(true);
    try {
      const full = await apiFetch<CallDetailRecord>(`/calls/${encodeURIComponent(callRow.id)}`);
      if (full) {
        setSelectedCallDetail(full);
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Unable to load full call conversation right now.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleEndLiveCall = async (callId: string) => {
    setEndingCallId(callId);
    setBanner(null);
    try {
      await apiFetch(`/calls/${encodeURIComponent(callId)}/hangup`, { method: 'POST' });
      setBanner({ type: 'success', text: 'Active WhatsApp call disconnected immediately.' });
      setCalls((prev) =>
        prev.map((c) => (c.id === callId ? { ...c, status: 'COMPLETED' } : c))
      );
      setSelectedCallDetail((prev) =>
        prev && prev.id === callId ? { ...prev, status: 'COMPLETED' } : prev
      );
      loadCalls();
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Could not disconnect the call right now.',
      });
    } finally {
      setEndingCallId(null);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setBanner(null);
    try {
      const qs = new URLSearchParams();
      if (activeFilter === 'MISSED') qs.set('status', 'MISSED');
      if (activeFilter === 'COMPLETED') qs.set('status', 'COMPLETED');
      if (activeFilter === 'INBOUND') qs.set('direction', 'INBOUND');
      if (activeFilter === 'OUTBOUND') qs.set('direction', 'OUTBOUND');
      if (leadFilter !== 'ALL') qs.set('leadTemperature', leadFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const orgId =
        typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || '' : '';
      const res = await fetch(`${getApiBaseUrl()}/calls/export?${qs.toString()}`, {
        method: 'GET',
        credentials: 'include',
        headers: orgId ? { 'x-organization-id': orgId } : {},
      });
      if (!res.ok) {
        throw new Error(`Export failed (status ${res.status})`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `convoza-voice-calls-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setBanner({ type: 'success', text: 'Call report exported as CSV.' });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Unable to export call report right now.',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  useEffect(() => {
    loadTalkNexConfig();
    apiFetch<any[]>('/whatsapp/accounts')
      .then((accs) => {
        const flat: ConnectedPhoneOption[] = (Array.isArray(accs) ? accs : []).flatMap((a: any) =>
          (a?.phoneNumbers || []).map((pn: any) => ({
            id: pn.id,
            phoneNumberId: pn.phoneNumberId,
            displayPhoneNumber: pn.displayPhoneNumber,
            verifiedName: pn.verifiedName,
            callingEnabled: pn.callingEnabled,
            sipConfig: pn.sipConfig,
            offHoursVoiceWebhookUrl: pn.offHoursVoiceWebhookUrl,
            missedCallAutoReply: pn.missedCallAutoReply,
          }))
        );
        setPhones(flat);
      })
      .catch(() => {});

    if (typeof window !== 'undefined' && window.location.search.includes('openTalkNex=1')) {
      setShowTalkNexDrawer(true);
    }
  }, [loadTalkNexConfig]);

  const handleSaveTalkNex = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTalkNex(true);
    setTalknexTestResult(null);
    setBanner(null);
    try {
      const selectedAgent = talknexAgents.find((a) => a.id === tnDefaultAgentId);
      const saved = await apiFetch<TalkNexConfigState>('/talknex/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: tnEnabled,
          talknexBaseUrl: tnBaseUrl.trim(),
          talknexOrgId: tnOrgId.trim(),
          bridgeSecret: tnPairingKey.trim() || undefined,
          defaultAgentId: tnDefaultAgentId.trim() || undefined,
          defaultAgentName: (selectedAgent?.name || tnDefaultAgentName).trim() || undefined,
          autoSyncSummaries: tnAutoSyncSummaries,
          allowInCallBrochureSend: tnAllowBrochure,
          autoSendMissedCallTemplate: tnAutoMissedTpl,
          missedCallTemplateName: tnMissedTplName.trim() || undefined,
          defaultPhoneNumberId: tnDefaultPhoneId.trim() || undefined,
        }),
      });
      setTalknexCfg(saved);
      setTnPairingKey('');
      setTalknexTestResult({
        ok: true,
        message: 'TalkNex AI Voice settings saved securely! Click "Test Connection" to load your AI agents.',
      });
    } catch (err: any) {
      setTalknexTestResult({
        ok: false,
        message: err?.message || 'Unable to save TalkNex AI Voice settings',
      });
    } finally {
      setSavingTalkNex(false);
    }
  };

  const handleTestTalkNex = async () => {
    setTestingTalkNex(true);
    setTalknexTestResult(null);
    try {
      const res = await apiFetch<{
        connected: boolean;
        organizationName?: string;
        agents?: TalkNexAgentOption[];
      }>('/talknex/test', { method: 'POST', body: '{}' });
      const list = Array.isArray(res?.agents) ? res.agents : [];
      setTalknexAgents(list);
      if (!tnDefaultAgentId && list[0]) {
        setTnDefaultAgentId(list[0].id);
        setTnDefaultAgentName(list[0].name);
      }
      await loadTalkNexConfig();
      setTalknexTestResult({
        ok: true,
        message: `Connected to ${res?.organizationName || 'TalkNex'}! Loaded ${list.length} active AI voice agent(s).`,
      });
    } catch (err: any) {
      setTalknexTestResult({
        ok: false,
        message: err?.message || 'Could not verify connection with TalkNex',
      });
    } finally {
      setTestingTalkNex(false);
    }
  };

  const loadRoutingForPhone = useCallback(async (phone: ConnectedPhoneOption) => {
    setLoadingRouting(true);
    try {
      let data: any;
      try {
        data = await apiFetch<any>(`/calls/routing/${encodeURIComponent(phone.id)}`);
      } catch {
        data = await apiFetch<any>(`/calls/routing/${encodeURIComponent(phone.phoneNumberId)}`);
      }
      const cfg = data?.routing || data || {};
      const sip = cfg.sipConfig || phone.sipConfig || {};
      setCallingEnabled(Boolean(cfg.callingEnabled ?? phone.callingEnabled));
      setInboundCallMode(
        (cfg.inboundCallMode as 'AI_INSTANT' | 'HUMAN_THEN_AI_15S' | 'HUMAN_ONLY') || 'AI_INSTANT'
      );
      setInboundAiFallbackSeconds(Number(cfg.inboundAiFallbackSeconds ?? 15));
      setSipEnabled(Boolean(sip.enabled));
      setSipUri(sip.sipUri || '');
      setSipTransport((sip.transport as 'TLS' | 'TCP' | 'UDP') || 'TLS');
      setOffHoursVoiceWebhookUrl(cfg.offHoursVoiceWebhookUrl || phone.offHoursVoiceWebhookUrl || '');
      setMissedCallAutoReply(
        cfg.missedCallAutoReply ??
          phone.missedCallAutoReply ??
          'Sorry we missed your WhatsApp call! A team member will call or message you back shortly.'
      );
    } catch {
      const sip = phone.sipConfig || {};
      setCallingEnabled(Boolean(phone.callingEnabled));
      setSipEnabled(Boolean(sip.enabled));
      setSipUri(sip.sipUri || '');
      setSipTransport((sip.transport as 'TLS' | 'TCP' | 'UDP') || 'TLS');
      setOffHoursVoiceWebhookUrl(phone.offHoursVoiceWebhookUrl || '');
      setMissedCallAutoReply(
        phone.missedCallAutoReply ||
          'Sorry we missed your WhatsApp call! A team member will call or message you back shortly.'
      );
    } finally {
      setLoadingRouting(false);
    }
  }, []);

  const openRoutingDrawer = async () => {
    setShowRoutingDrawer(true);
    setBanner(null);
    setLoadingRouting(true);
    try {
      const accs = await apiFetch<any[]>('/whatsapp/accounts');
      const flat: ConnectedPhoneOption[] = (Array.isArray(accs) ? accs : []).flatMap(
        (a: any) =>
          (a?.phoneNumbers || []).map((pn: any) => ({
            id: pn.id,
            phoneNumberId: pn.phoneNumberId,
            displayPhoneNumber: pn.displayPhoneNumber,
            verifiedName: pn.verifiedName,
            callingEnabled: pn.callingEnabled,
            sipConfig: pn.sipConfig,
            offHoursVoiceWebhookUrl: pn.offHoursVoiceWebhookUrl,
            missedCallAutoReply: pn.missedCallAutoReply,
          }))
      );
      setPhones(flat);
      if (flat.length > 0) {
        const current = flat.find((p) => p.id === selectedPhoneKey) || flat[0];
        setSelectedPhoneKey(current.id);
        await loadRoutingForPhone(current);
      } else {
        setLoadingRouting(false);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to load connected numbers' });
      setLoadingRouting(false);
    }
  };

  const handleSaveRouting = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = phones.find((p) => p.id === selectedPhoneKey) || phones[0];
    if (!target) return;

    setSavingRouting(true);
    setBanner(null);
    const bodyPayload = JSON.stringify({
      callingEnabled,
      inboundCallMode,
      inboundAiFallbackSeconds: Number(inboundAiFallbackSeconds) || 15,
      sipConfig: {
        enabled: sipEnabled,
        sipUri: sipUri.trim(),
        transport: sipTransport,
      },
      offHoursVoiceWebhookUrl: offHoursVoiceWebhookUrl.trim() || undefined,
      missedCallAutoReply: missedCallAutoReply.trim() || undefined,
    });

    try {
      try {
        await apiFetch(`/calls/routing/${encodeURIComponent(target.id)}`, {
          method: 'PUT',
          body: bodyPayload,
        });
      } catch {
        await apiFetch(`/calls/routing/${encodeURIComponent(target.phoneNumberId)}`, {
          method: 'PUT',
          body: bodyPayload,
        });
      }

      setBanner({
        type: 'success',
        text: `Saved WhatsApp call settings for ${target.displayPhoneNumber}!`,
      });
      setShowRoutingDrawer(false);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save call routing settings' });
    } finally {
      setSavingRouting(false);
    }
  };

  const filteredRows = calls;

  const kpiTotal = summaryStats?.totalCalls ?? totalCallsCount;
  const kpiAnswered =
    summaryStats?.answeredCount ??
    calls.filter((c) => c.status === 'COMPLETED' || c.status === 'IN_PROGRESS').length;
  const kpiMissed =
    summaryStats?.missedCount ??
    calls.filter((c) => c.status === 'MISSED' || c.status === 'REJECTED').length;
  const kpiAvgDur = summaryStats?.avgDurationSeconds ?? 0;

  const totalPages = Math.max(1, Math.ceil(totalCallsCount / limit));

  return (
    <div className="space-y-7 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              WhatsApp Voice Calls
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
              Official Voice Calling
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Answer free incoming customer calls, place approved callbacks, and automate missed-call WhatsApp replies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadCalls}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {exportingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAgentStudioDrawer(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-violet-600/20 transition-all cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>AI Pitch &amp; Training</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTalkNexDrawer(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>TalkNex AI Voice</span>
          </button>

          <button
            type="button"
            onClick={openRoutingDrawer}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
            <span>Call Settings &amp; Auto-Reply</span>
          </button>
        </div>
      </div>

      {/* TalkNex AI Voice Bridge Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-indigo-50/90 via-white to-emerald-50/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/20 border border-indigo-200/80 dark:border-indigo-900/60 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/20">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                TalkNex AI Voice Bridge
              </h2>
              {talknexCfg?.configured && talknexCfg.enabled ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected{talknexCfg.defaultAgentName ? ` • ${talknexCfg.defaultAgentName}` : ''}
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  Ready to Connect
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Let your TalkNex AI Voice Agents answer free incoming WhatsApp calls 24/7 and place live WhatsApp voice calls right from Shared Team Inbox (no telecom line required), automatically saving call summaries and lead scores into team notes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {talknexCfg?.configured && (
            <button
              type="button"
              disabled={testingTalkNex}
              onClick={handleTestTalkNex}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {testingTalkNex ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Test &amp; Sync Agents</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowTalkNexDrawer(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{talknexCfg?.configured ? 'Manage Bridge' : 'Connect TalkNex AI'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold shadow-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveFilter('ALL');
            setPage(1);
          }}
          className={`p-5 rounded-3xl bg-white border text-left transition-all shadow-xs cursor-pointer ${
            activeFilter === 'ALL'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Total Calls
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-black text-slate-900 tabular-nums">
            {kpiTotal.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-slate-500 mt-1.5 block">
            Click to view all call logs →
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('COMPLETED');
            setPage(1);
          }}
          className={`p-5 rounded-3xl bg-white border text-left transition-all shadow-xs cursor-pointer ${
            activeFilter === 'COMPLETED'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Answered
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PhoneIncoming className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-black text-emerald-600 tabular-nums">
            {kpiAnswered.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-slate-500 mt-1.5 block">
            Filter completed voice sessions →
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('MISSED');
            setPage(1);
          }}
          className={`p-5 rounded-3xl bg-white border text-left transition-all shadow-xs cursor-pointer ${
            activeFilter === 'MISSED'
              ? 'border-rose-500 ring-1 ring-rose-500/30'
              : 'border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Missed
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <PhoneMissed className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-black text-rose-600 tabular-nums">
            {kpiMissed.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-slate-500 mt-1.5 block">
            Filter unanswered / missed calls →
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('COMPLETED');
            setPage(1);
          }}
          className="p-5 rounded-3xl bg-white border border-slate-200/90 hover:border-slate-300 text-left transition-all shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Avg Duration
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-black text-slate-900 tabular-nums">
            {formatDuration(kpiAvgDur)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1.5 block">
            Average call talk duration
          </span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'INBOUND', label: 'Inbound' },
                { id: 'OUTBOUND', label: 'Outbound' },
                { id: 'MISSED', label: 'Missed' },
                { id: 'COMPLETED', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveFilter(tab.id);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeFilter === tab.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <label htmlFor="calls-search-input" className="sr-only">
              Search calls by contact, phone, or summary
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="calls-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search caller name, phone, or summary..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Lead Temperature Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Lead Quality:
          </span>
          {(
            [
              { id: 'ALL', label: 'All Leads', dot: 'bg-slate-400' },
              { id: 'HOT', label: 'Hot Leads', dot: 'bg-rose-500' },
              { id: 'WARM', label: 'Warm Leads', dot: 'bg-amber-500' },
              { id: 'COLD', label: 'Cold Leads', dot: 'bg-slate-500' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setLeadFilter(pill.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                leadFilter === pill.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${pill.dot}`} />
              <span>{pill.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Calls Data Table (4 UI States) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((sk) => (
              <div
                key={sk}
                className="h-12 rounded-2xl bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="text-sm font-black text-slate-900">
              Couldn&apos;t load WhatsApp call logs right now
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{errorMsg}</p>
            <button
              type="button"
              onClick={loadCalls}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <PhoneCall className="w-10 h-10 text-emerald-600 mx-auto" />
            <h3 className="text-base font-black text-slate-900">
              {activeFilter !== 'ALL' || debouncedSearch
                ? 'No Calls Match Your Filters'
                : 'No WhatsApp Voice Calls Recorded Yet'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {activeFilter !== 'ALL' || debouncedSearch
                ? 'Clear your active filter or search term to view all voice sessions.'
                : 'Enable WhatsApp Business Calling under Call & SIP Routing, or initiate a call directly from the Shared Team Inbox.'}
            </p>
            {activeFilter !== 'ALL' || leadFilter !== 'ALL' || debouncedSearch ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter('ALL');
                  setLeadFilter('ALL');
                  setSearchInput('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Clear Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openRoutingDrawer}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Configure Call &amp; SIP Routing</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="py-3.5 px-6">Caller / Contact</th>
                    <th className="py-3.5 px-4">Call Summary &amp; Lead</th>
                    <th className="py-3.5 px-4">Direction &amp; Status</th>
                    <th className="py-3.5 px-4 text-right">Duration</th>
                    <th className="py-3.5 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((c) => {
                    const isInbound = c.direction === 'INBOUND';
                    const st = String(c.status || 'RINGING').toUpperCase();
                    const isLive = st === 'RINGING' || st === 'IN_PROGRESS';
                    const temp = c.leadTemperature ? String(c.leadTemperature).toUpperCase() : null;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => openCallDetails(c)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-6 align-top">
                          <div className="font-bold text-slate-900 text-sm">
                            {c.contact?.name || c.extractedDetails?.customerName || c.contact?.phone || 'WhatsApp Contact'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {c.contact?.phone || '—'}
                          </div>
                          {c.phoneNumber?.displayPhoneNumber && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              via {c.phoneNumber.verifiedName || c.phoneNumber.displayPhoneNumber}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top max-w-[360px]">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            {temp && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full border ${getLeadBadgeClasses(
                                  temp
                                )}`}
                              >
                                {temp === 'HOT' && <Flame className="w-3 h-3 text-rose-500" />}
                                <span>
                                  {temp}
                                  {c.leadScore !== null && c.leadScore !== undefined
                                    ? ` • ${c.leadScore}/100`
                                    : ''}
                                </span>
                              </span>
                            )}
                            {c.agentName && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                                <Bot className="w-3 h-3" />
                                <span className="truncate max-w-[140px]">{c.agentName.split('—')[0].trim()}</span>
                              </span>
                            )}
                            {typeof c.turnCount === 'number' && c.turnCount > 0 && (
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                {c.turnCount} {c.turnCount === 1 ? 'turn' : 'turns'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {c.transcriptSummary || 'Call recorded — click Details to inspect.'}
                          </p>
                          {c.extractedDetails?.budget && (
                            <div className="text-[10px] font-semibold text-emerald-700 mt-1">
                              Budget: {c.extractedDetails.budget}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="inline-flex items-center gap-1.5 font-bold text-slate-700 mb-1.5">
                            {isInbound ? (
                              <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <PhoneOutgoing className="w-3.5 h-3.5 text-sky-600" />
                            )}
                            <span>{isInbound ? 'Inbound' : 'Outbound'}</span>
                          </div>
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                st === 'COMPLETED' || st === 'IN_PROGRESS'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : st === 'MISSED' || st === 'REJECTED' || st === 'FAILED'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isLive ? 'animate-pulse ' : ''
                                }${
                                  st === 'COMPLETED' || st === 'IN_PROGRESS'
                                    ? 'bg-emerald-500'
                                    : st === 'MISSED' || st === 'REJECTED' || st === 'FAILED'
                                    ? 'bg-rose-500'
                                    : 'bg-amber-500'
                                }`}
                              />
                              {st === 'IN_PROGRESS' ? 'LIVE CALL' : st}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top text-right">
                          <div className="font-mono font-bold text-slate-800 tabular-nums">
                            {formatDuration(c.durationSeconds)}
                          </div>
                          <div className="text-slate-400 font-mono text-[10px] mt-1 whitespace-nowrap">
                            {c.startedAt ? new Date(c.startedAt).toLocaleString() : '—'}
                          </div>
                        </td>

                        <td
                          className="py-4 px-6 align-top text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {isLive && (
                              <button
                                type="button"
                                disabled={endingCallId === c.id}
                                onClick={() => handleEndLiveCall(c.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-60"
                              >
                                {endingCallId === c.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <PhoneOff className="w-3.5 h-3.5" />
                                )}
                                <span>End Call</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openCallDetails(c)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 font-bold text-xs transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Details</span>
                            </button>
                            {c.conversationId ? (
                              <Link
                                href={`/dashboard/inbox?conversationId=${encodeURIComponent(
                                  c.conversationId
                                )}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>Chat</span>
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {(page - 1) * limit + 1}–
                {Math.min(page * limit, Math.max(totalCallsCount, filteredRows.length))} of{' '}
                {Math.max(totalCallsCount, filteredRows.length)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-slate-700 tabular-nums">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Slide-Over Drawer: Call & SIP Routing per Connected Phone */}
      {showRoutingDrawer && (
        <div className="fixed inset-0 !mt-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-lg bg-white border-l border-slate-200 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Call Routing &amp; Auto-Reply
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Configure WhatsApp voice calling, missed-call auto-replies, and optional phone system forwarding
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRoutingDrawer(false)}
                className="p-2 rounded-xl hover:bg-slate-200 text-slate-500"
                aria-label="Close Call Routing drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingRouting ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  <span>Loading voice routing settings...</span>
                </div>
              ) : phones.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
                  <PhoneCall className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-sm font-bold text-slate-900">
                    No Connected WhatsApp Number
                  </div>
                  <p className="text-xs text-slate-500">
                    Connect a WhatsApp Business number first before enabling voice calling.
                  </p>
                  <Link
                    href="/dashboard/whatsapp"
                    className="inline-block px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Connect WhatsApp Number →
                  </Link>
                </div>
              ) : (
                <form id="sip-routing-form" onSubmit={handleSaveRouting} autoComplete="off" className="space-y-5">
                  <div>
                    <label
                      htmlFor="routing-phone-select"
                      className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                    >
                      WhatsApp Business Number
                    </label>
                    <select
                      id="routing-phone-select"
                      value={selectedPhoneKey}
                      onChange={(e) => {
                        const nextKey = e.target.value;
                        setSelectedPhoneKey(nextKey);
                        const found = phones.find((p) => p.id === nextKey);
                        if (found) loadRoutingForPhone(found);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                    >
                      {phones.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayPhoneNumber} ({p.verifiedName})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Enable WhatsApp Calling */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        Enable WhatsApp Voice Calling
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Allow free inbound customer WhatsApp calls and approved outbound WhatsApp voice calls.
                      </p>
                    </div>
                    <input
                      id="calling-enabled-toggle"
                      type="checkbox"
                      checked={callingEnabled}
                      onChange={(e) => setCallingEnabled(e.target.checked)}
                      className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
                      aria-label="Enable WhatsApp Voice Calling"
                    />
                  </div>

                  {/* Per-Number Incoming WhatsApp Call Routing */}
                  <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-2.5">
                    <label
                      htmlFor="inbound-call-mode-select"
                      className="block text-xs font-black text-slate-900"
                    >
                      Incoming Customer WhatsApp Call Handling (100% Free)
                    </label>
                    <select
                      id="inbound-call-mode-select"
                      value={inboundCallMode}
                      onChange={(e) =>
                        setInboundCallMode(
                          e.target.value as 'AI_INSTANT' | 'HUMAN_THEN_AI_15S' | 'HUMAN_ONLY'
                        )
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-slate-900"
                    >
                      <option value="AI_INSTANT">
                        TalkNex AI Answers Immediately (24/7 — Recommended)
                      </option>
                      <option value="HUMAN_THEN_AI_15S">
                        Ring Human Team First ({inboundAiFallbackSeconds}s), Then TalkNex AI Picks Up
                      </option>
                      <option value="HUMAN_ONLY">
                        Human Team Only (Ring Shared Inbox Browser)
                      </option>
                    </select>
                    {inboundCallMode === 'HUMAN_THEN_AI_15S' && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <label htmlFor="fallback-seconds-input" className="text-[11px] font-semibold text-slate-700">
                          Seconds before TalkNex AI answers unanswered calls:
                        </label>
                        <input
                          id="fallback-seconds-input"
                          type="number"
                          min={5}
                          max={45}
                          value={inboundAiFallbackSeconds}
                          onChange={(e) => setInboundAiFallbackSeconds(Math.min(45, Math.max(5, Number(e.target.value) || 15)))}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-center"
                        />
                      </div>
                    )}
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Applies whenever a customer taps the call icon on this WhatsApp number. Both TalkNex AI and human agents share the same number seamlessly.
                    </p>
                  </div>

                  {/* Collapsible Advanced Phone System Forwarding */}
                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedVoice((prev) => !prev)}
                      className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <span>Advanced Phone System Forwarding (Optional)</span>
                      <span className="text-[11px] text-slate-400">
                        {showAdvancedVoice ? 'Hide' : 'Configure'}
                      </span>
                    </button>

                    {showAdvancedVoice && (
                      <div className="p-4 space-y-4 border-t border-slate-200 bg-white">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-black text-slate-900">
                              Office Phone System / PBX Forwarding
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Optionally forward WhatsApp voice calls to your office PBX or voice server.
                            </p>
                          </div>
                          <input
                            id="sip-enabled-toggle"
                            type="checkbox"
                            checked={sipEnabled}
                            onChange={(e) => setSipEnabled(e.target.checked)}
                            className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
                            aria-label="Enable Phone System Forwarding"
                          />
                        </div>

                        {sipEnabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
                            <div className="sm:col-span-2">
                              <label
                                htmlFor="sip-uri-input"
                                className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                              >
                                Forwarding Address
                              </label>
                              <input
                                id="sip-uri-input"
                                name="convoza_sip_uri"
                                type="text"
                                autoComplete="off"
                                value={sipUri}
                                onChange={(e) => setSipUri(e.target.value)}
                                placeholder="sip:whatsapp@pbx.company.com:5061"
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="sip-transport-select"
                                className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                              >
                                Protocol
                              </label>
                              <select
                                id="sip-transport-select"
                                value={sipTransport}
                                onChange={(e) =>
                                  setSipTransport(e.target.value as 'TLS' | 'TCP' | 'UDP')
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                              >
                                <option value="TLS">TLS (Recommended)</option>
                                <option value="TCP">TCP</option>
                                <option value="UDP">UDP</option>
                              </select>
                            </div>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="off-hours-voice-url"
                            className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                          >
                            After-Hours AI Voice Agent URL (Optional)
                          </label>
                          <input
                            id="off-hours-voice-url"
                            name="convoza_off_hours_voice_url"
                            type="url"
                            autoComplete="off"
                            value={offHoursVoiceWebhookUrl}
                            onChange={(e) => setOffHoursVoiceWebhookUrl(e.target.value)}
                            placeholder="https://voice-agent.company.com/convoza-call"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono"
                          />
                          <span className="text-[10px] text-slate-400 mt-1 block">
                            Secured HTTPS destination required.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Missed Call Auto-Reply */}
                  <div>
                    <label
                      htmlFor="missed-call-reply"
                      className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                    >
                      Missed Call WhatsApp Auto-Reply (Optional)
                    </label>
                    <textarea
                      id="missed-call-reply"
                      rows={3}
                      value={missedCallAutoReply}
                      onChange={(e) => setMissedCallAutoReply(e.target.value)}
                      placeholder="Sorry we missed your call! How can we assist you on WhatsApp?"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs leading-relaxed"
                    />
                  </div>
                </form>
              )}
            </div>

            {phones.length > 0 && (
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRoutingDrawer(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="sip-routing-form"
                  disabled={savingRouting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {savingRouting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Routing Settings</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Drawer 2: TalkNex AI Voice Bridge Setup */}
      {showTalkNexDrawer && (
        <div className="fixed inset-0 !mt-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    TalkNex AI Voice Bridge
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Connect CONVOZA WhatsApp Inbox with your TalkNex AI Voice workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTalkNexDrawer(false)}
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                aria-label="Close TalkNex Bridge drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {talknexCfg?.convozaOrgId && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Your CONVOZA Workspace ID (paste into TalkNex)
                    </div>
                    <div className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                      {talknexCfg.convozaOrgId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(talknexCfg.convozaOrgId);
                      setCopiedConvozaId(true);
                      setTimeout(() => setCopiedConvozaId(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                  >
                    {copiedConvozaId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedConvozaId ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {talknexTestResult && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-2xl border flex items-start gap-2.5 font-semibold ${
                    talknexTestResult.ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {talknexTestResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{talknexTestResult.message}</span>
                </div>
              )}

              <form id="talknex-bridge-form" onSubmit={handleSaveTalkNex} autoComplete="off" className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-black text-slate-900 dark:text-white">
                      Enable TalkNex AI Voice Bridge
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Show 1-click &ldquo;Call with TalkNex AI&rdquo; inside Shared Team Inbox and receive call summaries automatically.
                    </p>
                  </div>
                  <input
                    id="tn-enabled-toggle"
                    type="checkbox"
                    checked={tnEnabled}
                    onChange={(e) => setTnEnabled(e.target.checked)}
                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                    aria-label="Enable TalkNex AI Voice Bridge"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tn-base-url"
                    className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    TalkNex Workspace URL
                  </label>
                  <input
                    id="tn-base-url"
                    name="convoza_tn_url"
                    type="url"
                    autoComplete="off"
                    required
                    value={tnBaseUrl}
                    onChange={(e) => setTnBaseUrl(e.target.value)}
                    placeholder="https://talknex.emperorsmartsolutions.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tn-org-id"
                    className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    TalkNex Workspace ID
                  </label>
                  <input
                    id="tn-org-id"
                    name="convoza_tn_org_id"
                    type="text"
                    autoComplete="off"
                    required
                    value={tnOrgId}
                    onChange={(e) => setTnOrgId(e.target.value)}
                    placeholder="Found in TalkNex → Integrations → CONVOZA Bridge"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tn-pairing-key"
                    className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                  >
                    Shared Pairing Key
                  </label>
                  <div className="relative">
                    <input
                      id="tn-pairing-key"
                      name="convoza_tn_pairing_key"
                      type={showTnPairingKey ? 'text' : 'password'}
                      autoComplete="new-password"
                      required={!talknexCfg?.hasBridgeSecret}
                      value={tnPairingKey}
                      onChange={(e) => setTnPairingKey(e.target.value)}
                      placeholder={
                        talknexCfg?.hasBridgeSecret
                          ? 'Saved securely — leave blank to keep current key'
                          : 'Paste the pairing key generated in TalkNex'
                      }
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTnPairingKey((v) => !v)}
                      aria-label={showTnPairingKey ? 'Hide pairing key' : 'Show pairing key'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showTnPairingKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Default TalkNex AI Agent */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="tn-default-agent"
                      className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider"
                    >
                      Default AI Voice Agent
                    </label>
                    {talknexCfg?.configured && (
                      <button
                        type="button"
                        disabled={testingTalkNex}
                        onClick={handleTestTalkNex}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {testingTalkNex ? 'Loading agents...' : 'Load Live Agents →'}
                      </button>
                    )}
                  </div>
                  {talknexAgents.length > 0 ? (
                    <select
                      id="tn-default-agent"
                      value={tnDefaultAgentId}
                      onChange={(e) => {
                        setTnDefaultAgentId(e.target.value);
                        const found = talknexAgents.find((a) => a.id === e.target.value);
                        if (found) setTnDefaultAgentName(found.name);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-bold"
                    >
                      {talknexAgents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}{a.language ? ` (${a.language})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="tn-default-agent"
                      type="text"
                      value={tnDefaultAgentName || tnDefaultAgentId}
                      onChange={(e) => {
                        setTnDefaultAgentName(e.target.value);
                        setTnDefaultAgentId(e.target.value);
                      }}
                      placeholder="Auto-selected after Test Connection"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  )}
                </div>

                {/* Default WhatsApp Number for TalkNex Brochures */}
                {phones.length > 0 && (
                  <div>
                    <label
                      htmlFor="tn-default-wa"
                      className="block font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5"
                    >
                      Default WhatsApp Number for In-Call Brochures &amp; Follow-Ups
                    </label>
                    <select
                      id="tn-default-wa"
                      value={tnDefaultPhoneId}
                      onChange={(e) => setTnDefaultPhoneId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-semibold"
                    >
                      <option value="">Use workspace primary number automatically</option>
                      {phones.map((p) => (
                        <option key={p.id} value={p.phoneNumberId}>
                          {p.displayPhoneNumber} ({p.verifiedName})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Workflow Automations */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="font-black text-slate-900 dark:text-white">
                    Automated Two-Way Workflows
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tnAutoSyncSummaries}
                      onChange={(e) => setTnAutoSyncSummaries(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-indigo-600 rounded"
                    />
                    <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong>Sync AI call summaries into Inbox:</strong> Post call outcome, lead qualification score, and recording link as a private team note after every TalkNex call.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tnAllowBrochure}
                      onChange={(e) => setTnAllowBrochure(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-indigo-600 rounded"
                    />
                    <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong>Send WhatsApp brochures during calls:</strong> Let your TalkNex AI voice agent send pricing, brochures, or booking links via your verified CONVOZA WhatsApp number while speaking with a customer.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tnAutoMissedTpl}
                      onChange={(e) => setTnAutoMissedTpl(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-indigo-600 rounded"
                    />
                    <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong>Missed-call WhatsApp follow-up:</strong> Automatically send an approved WhatsApp template whenever a TalkNex outbound call goes unanswered.
                    </span>
                  </label>

                  {tnAutoMissedTpl && (
                    <div className="pl-6">
                      <label
                        htmlFor="tn-missed-tpl"
                        className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Approved Follow-Up Template Name
                      </label>
                      <input
                        id="tn-missed-tpl"
                        type="text"
                        value={tnMissedTplName}
                        onChange={(e) => setTnMissedTplName(e.target.value)}
                        placeholder="e.g. missed_call_callback"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  )}
                </div>
              </form>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                disabled={testingTalkNex || !talknexCfg?.configured}
                onClick={handleTestTalkNex}
                className="px-4 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
              >
                {testingTalkNex ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Test Connection</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTalkNexDrawer(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  form="talknex-bridge-form"
                  disabled={savingTalkNex}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {savingTalkNex && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Bridge Settings</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer 3: Call Details & Full Conversation */}
      {showDetailDrawer && selectedCallDetail && (
        <div
          className="fixed inset-0 !mt-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end"
          onClick={() => setShowDetailDrawer(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-black text-slate-900 dark:text-white truncate">
                    {selectedCallDetail.contact?.name ||
                      selectedCallDetail.extractedDetails?.customerName ||
                      selectedCallDetail.contact?.phone ||
                      'WhatsApp Caller'}
                  </h2>
                  {selectedCallDetail.leadTemperature && (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-0.5 rounded-full border ${getLeadBadgeClasses(
                        selectedCallDetail.leadTemperature
                      )}`}
                    >
                      {String(selectedCallDetail.leadTemperature).toUpperCase() === 'HOT' && (
                        <Flame className="w-3 h-3 text-rose-500" />
                      )}
                      <span>
                        {String(selectedCallDetail.leadTemperature).toUpperCase()}
                        {selectedCallDetail.leadScore !== null &&
                        selectedCallDetail.leadScore !== undefined
                          ? ` • ${selectedCallDetail.leadScore}/100`
                          : ''}
                      </span>
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                  <span>{selectedCallDetail.contact?.phone || '—'}</span>
                  <span>•</span>
                  <span>{selectedCallDetail.direction === 'INBOUND' ? 'Inbound Call' : 'Outbound Call'}</span>
                  <span>•</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {formatDuration(selectedCallDetail.durationSeconds)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(selectedCallDetail.status === 'IN_PROGRESS' ||
                  selectedCallDetail.status === 'RINGING') && (
                  <button
                    type="button"
                    disabled={endingCallId === selectedCallDetail.id}
                    onClick={() => handleEndLiveCall(selectedCallDetail.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {endingCallId === selectedCallDetail.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PhoneOff className="w-3.5 h-3.5" />
                    )}
                    <span>End Call</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDetailDrawer(false)}
                  className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                  aria-label="Close call details drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {loadingDetail ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  <span>Loading call summary and conversation...</span>
                </div>
              ) : detailError ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  {detailError}
                </div>
              ) : (
                <>
                  {/* Call Summary Card */}
                  <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Call Summary</span>
                      </span>
                      {selectedCallDetail.transcriptSummary && (
                        <button
                          type="button"
                          onClick={() => {
                            const copyBlock = [
                              `Caller: ${selectedCallDetail.contact?.name || 'Contact'} (${selectedCallDetail.contact?.phone || ''})`,
                              selectedCallDetail.leadTemperature
                                ? `Lead: ${selectedCallDetail.leadTemperature} (${selectedCallDetail.leadScore ?? '-'}/100)`
                                : '',
                              `Summary: ${selectedCallDetail.transcriptSummary}`,
                              selectedCallDetail.nextAction
                                ? `Next Step: ${selectedCallDetail.nextAction}`
                                : '',
                            ]
                              .filter(Boolean)
                              .join('\n');
                            navigator.clipboard?.writeText(copyBlock).catch(() => {});
                            setCopiedSummary(true);
                            setTimeout(() => setCopiedSummary(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                        >
                          {copiedSummary ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedSummary ? 'Copied' : 'Copy Summary'}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                      {selectedCallDetail.transcriptSummary ||
                        'No call summary available for this call.'}
                    </p>
                  </div>

                  {/* Next Step */}
                  {selectedCallDetail.nextAction && (
                    <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 space-y-1">
                      <div className="text-[11px] font-black uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                        Recommended Next Step
                      </div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                        {selectedCallDetail.nextAction}
                      </p>
                    </div>
                  )}

                  {/* Extracted Client Details Grid */}
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Captured Client Details
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        {
                          label: 'Client Name',
                          value:
                            selectedCallDetail.extractedDetails?.customerName ||
                            selectedCallDetail.contact?.name,
                          icon: UserIcon,
                        },
                        {
                          label: 'Company / Business',
                          value: selectedCallDetail.extractedDetails?.company,
                          icon: Building2,
                        },
                        {
                          label: 'Email',
                          value:
                            selectedCallDetail.extractedDetails?.email ||
                            selectedCallDetail.contact?.email,
                          icon: Mail,
                        },
                        {
                          label: 'Budget',
                          value: selectedCallDetail.extractedDetails?.budget,
                          icon: Wallet,
                        },
                        {
                          label: 'Requirement',
                          value: selectedCallDetail.extractedDetails?.need,
                          icon: FileText,
                        },
                        {
                          label: 'Timeline',
                          value: selectedCallDetail.extractedDetails?.timeline,
                          icon: Calendar,
                        },
                        {
                          label: 'Decision Maker',
                          value: selectedCallDetail.extractedDetails?.authority,
                          icon: UserIcon,
                        },
                        {
                          label: 'Language',
                          value: formatLanguageLabel(
                            selectedCallDetail.extractedDetails?.languageDetected
                          ),
                          icon: MessageSquare,
                        },
                        {
                          label: 'Handled By',
                          value: selectedCallDetail.agentName,
                          icon: Bot,
                        },
                        {
                          label: 'Call Outcome',
                          value: formatEndedReasonLabel(selectedCallDetail.endedReason),
                          icon: Clock,
                        },
                      ]
                        .filter((item) => Boolean(item.value))
                        .map((item) => {
                          const Icon = item.icon;
                          return (
                            <div
                              key={item.label}
                              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700"
                            >
                              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                                <Icon className="w-3 h-3" />
                                <span>{item.label}</span>
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 break-words">
                                {item.value}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {Array.isArray(selectedCallDetail.contact?.tags) &&
                      selectedCallDetail.contact.tags.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Contact Tags:
                          </span>
                          {selectedCallDetail.contact.tags.map((t) => (
                            <span
                              key={t.id}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Full Spoken Conversation Transcript */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Full Call Conversation
                      </span>
                      {Array.isArray(selectedCallDetail.transcriptTurns) &&
                        selectedCallDetail.transcriptTurns.length > 0 && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            {selectedCallDetail.transcriptTurns.length} spoken messages
                          </span>
                        )}
                    </div>

                    {Array.isArray(selectedCallDetail.transcriptTurns) &&
                    selectedCallDetail.transcriptTurns.length > 0 ? (
                      <div className="space-y-2.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 max-h-[420px] overflow-y-auto">
                        {selectedCallDetail.transcriptTurns.map((turn, idx) => {
                          const isCaller =
                            String(turn.speaker || '').toUpperCase() === 'CALLER' ||
                            String(turn.speaker || '').toUpperCase() === 'USER';
                          return (
                            <div
                              key={`${turn.turnIndex}-${idx}`}
                              className={`flex ${isCaller ? 'justify-start' : 'justify-end'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                                  isCaller
                                    ? 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                                    : 'bg-emerald-600 text-white rounded-tr-sm'
                                }`}
                              >
                                <div
                                  className={`text-[10px] font-black mb-1 ${
                                    isCaller ? 'text-slate-500 dark:text-slate-400' : 'text-emerald-100'
                                  }`}
                                >
                                  {isCaller
                                    ? selectedCallDetail.contact?.name || 'Caller'
                                    : selectedCallDetail.agentName?.split('—')[0].trim() || 'AI Assistant'}
                                </div>
                                <p className="whitespace-pre-wrap">{turn.text}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                        No spoken conversation turns were captured for this call.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2.5 shrink-0 flex-wrap">
              <div className="flex items-center gap-2">
                {selectedCallDetail.conversationId && (
                  <Link
                    href={`/dashboard/inbox?conversationId=${encodeURIComponent(
                      selectedCallDetail.conversationId
                    )}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Open Inbox Chat</span>
                  </Link>
                )}
                <Link
                  href="/dashboard/contacts"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-white dark:hover:bg-slate-800"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>View Contacts</span>
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailDrawer(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <TalkNexAgentStudioDrawer
        open={showAgentStudioDrawer}
        onClose={() => setShowAgentStudioDrawer(false)}
        defaultAgentId={talknexCfg?.defaultAgentId || undefined}
      />
    </div>
  );
}

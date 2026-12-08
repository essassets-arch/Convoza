'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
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
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';

type CallFilterTab = 'ALL' | 'INBOUND' | 'OUTBOUND' | 'MISSED' | 'COMPLETED';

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
  direction: 'INBOUND' | 'OUTBOUND' | string;
  status: string;
  durationSeconds: number;
  transcriptSummary?: string | null;
  startedAt: string;
  answeredAt?: string | null;
  endedAt?: string | null;
  contact?: {
    id?: string;
    name?: string | null;
    phone?: string;
  };
  phoneNumber?: {
    displayPhoneNumber?: string;
    verifiedName?: string;
  };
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
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Slide-Over Drawer: Call & SIP Routing
  const [showRoutingDrawer, setShowRoutingDrawer] = useState(false);
  const [phones, setPhones] = useState<ConnectedPhoneOption[]>([]);
  const [selectedPhoneKey, setSelectedPhoneKey] = useState<string>('');
  const [loadingRouting, setLoadingRouting] = useState(false);
  const [savingRouting, setSavingRouting] = useState(false);

  const [callingEnabled, setCallingEnabled] = useState(false);
  const [showAdvancedVoice, setShowAdvancedVoice] = useState(false);
  const [sipEnabled, setSipEnabled] = useState(false);
  const [sipUri, setSipUri] = useState('');
  const [sipTransport, setSipTransport] = useState<'TLS' | 'TCP' | 'UDP'>('TLS');
  const [offHoursVoiceWebhookUrl, setOffHoursVoiceWebhookUrl] = useState('');
  const [missedCallAutoReply, setMissedCallAutoReply] = useState(
    'Sorry we missed your WhatsApp call! A team member will call or message you back shortly.'
  );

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
        status: statusParam,
        direction: directionParam,
      });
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
          answeredCount: Number(srvSummary.answeredCount ?? srvSummary.completed ?? 0),
          missedCount: Number(srvSummary.missedCount ?? srvSummary.missed ?? 0),
          avgDurationSeconds: Number(
            srvSummary.avgDurationSeconds ?? srvSummary.avgDuration ?? 0
          ),
        });
      } else if (activeFilter === 'ALL' && !debouncedSearch) {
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
  }, [activeFilter, debouncedSearch, page]);

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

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

  const filteredRows = calls.filter((c) => {
    if (!debouncedSearch) return true;
    const q = debouncedSearch.toLowerCase();
    return (
      (c.contact?.name || '').toLowerCase().includes(q) ||
      (c.contact?.phone || '').toLowerCase().includes(q) ||
      (c.metaCallId || '').toLowerCase().includes(q)
    );
  });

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
            onClick={openRoutingDrawer}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
            <span>Call Settings &amp; Auto-Reply</span>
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
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
            Search calls by contact or phone
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="calls-search-input"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search caller name, +91 phone, or Call ID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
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
            {activeFilter !== 'ALL' || debouncedSearch ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter('ALL');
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
              <table className="w-full text-left text-xs min-w-[680px]">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 uppercase font-bold text-[10px]">
                  <tr>
                    <th className="py-3.5 px-6">Caller / Contact</th>
                    <th className="py-3.5 px-4">Direction</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Duration</th>
                    <th className="py-3.5 px-4">Started At</th>
                    <th className="py-3.5 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((c) => {
                    const isInbound = c.direction === 'INBOUND';
                    const st = String(c.status || 'RINGING').toUpperCase();
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-6">
                          <div className="font-bold text-slate-900 text-sm">
                            {c.contact?.name || c.contact?.phone || 'WhatsApp Contact'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {c.contact?.phone || '—'}
                            {c.phoneNumber?.displayPhoneNumber
                              ? ` • via ${c.phoneNumber.displayPhoneNumber}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                            {isInbound ? (
                              <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <PhoneOutgoing className="w-3.5 h-3.5 text-sky-600" />
                            )}
                            <span>{isInbound ? 'Inbound' : 'Outbound'}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4">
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
                                st === 'COMPLETED' || st === 'IN_PROGRESS'
                                  ? 'bg-emerald-500'
                                  : st === 'MISSED' || st === 'REJECTED' || st === 'FAILED'
                                  ? 'bg-rose-500'
                                  : 'bg-amber-500'
                              }`}
                            />
                            {st}
                          </span>
                        </td>

                        <td className="py-4 px-4 text-right font-mono font-bold text-slate-800 tabular-nums">
                          {formatDuration(c.durationSeconds)}
                        </td>

                        <td className="py-4 px-4 text-slate-500 font-mono text-[11px]">
                          {c.startedAt ? new Date(c.startedAt).toLocaleString() : '—'}
                        </td>

                        <td className="py-4 px-6 text-right">
                          {c.conversationId ? (
                            <Link
                              href={`/dashboard/inbox?conversationId=${encodeURIComponent(
                                c.conversationId
                              )}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 font-bold text-xs transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Open Chat</span>
                            </Link>
                          ) : (
                            <Link
                              href="/dashboard/inbox"
                              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                            >
                              <span>Inbox →</span>
                            </Link>
                          )}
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
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end">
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
                <form id="sip-routing-form" onSubmit={handleSaveRouting} className="space-y-5">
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
                        Allow inbound customer voice calls and live browser call ringing in Shared Inbox.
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
                                type="text"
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
                            type="url"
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
    </div>
  );
}

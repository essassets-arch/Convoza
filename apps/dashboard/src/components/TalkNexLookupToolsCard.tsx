'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PackageSearch,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

type PresetChoice = 'SHOPIFY_ORDER_LOOKUP' | 'WOOCOMMERCE_ORDER_LOOKUP' | 'CUSTOM_REST';

interface LookupTool {
  id: string;
  name: string;
  displayName: string;
  description: string;
  presetType: PresetChoice;
  httpMethod: 'GET' | 'POST';
  endpointUrl: string;
  requireVerifiedPhone: boolean;
  isActive: boolean;
  hasAuthSecret: boolean;
}

export function TalkNexLookupToolsCard() {
  const [tools, setTools] = useState<LookupTool[]>([]);
  const [loading, setLoading] = useState(true);
  const [bridgeUnavailable, setBridgeUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [preset, setPreset] = useState<PresetChoice>('SHOPIFY_ORDER_LOOKUP');
  const [storeDomain, setStoreDomain] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [toolName, setToolName] = useState('');
  const [description, setDescription] = useState('');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'POST'>('GET');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [authType, setAuthType] = useState<'NONE' | 'BEARER' | 'API_KEY_HEADER' | 'BASIC'>('API_KEY_HEADER');
  const [authHeaderName, setAuthHeaderName] = useState('X-Shopify-Access-Token');
  const [authSecret, setAuthSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [responseFieldsInput, setResponseFieldsInput] = useState('');
  const [requireVerifiedPhone, setRequireVerifiedPhone] = useState(true);

  const [testingTool, setTestingTool] = useState<LookupTool | null>(null);
  const [testOrderId, setTestOrderId] = useState('1042');
  const [testCallerPhone, setTestCallerPhone] = useState('+919876543210');
  const [runningTest, setRunningTest] = useState(false);
  const [testResult, setTestResult] = useState<any | null>(null);
  const [deletingTool, setDeletingTool] = useState<LookupTool | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadTools = async () => {
    setLoading(true);
    setError(null);
    setBridgeUnavailable(false);
    try {
      const res: any = await apiFetch('/talknex/agent-studio/tools');
      setTools(Array.isArray(res?.tools) ? res.tools : []);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('not connected') || msg.toLowerCase().includes('not paired') || msg.toLowerCase().includes('disabled')) {
        setBridgeUnavailable(true);
      } else {
        setError(msg || 'Unable to load live order lookups.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTools();
  }, []);

  const handlePresetSwitch = (next: PresetChoice) => {
    setPreset(next);
    if (next === 'SHOPIFY_ORDER_LOOKUP') {
      setAuthType('API_KEY_HEADER');
      setAuthHeaderName('X-Shopify-Access-Token');
      setHttpMethod('GET');
    } else if (next === 'WOOCOMMERCE_ORDER_LOOKUP') {
      setAuthType('BASIC');
      setAuthHeaderName('');
      setHttpMethod('GET');
    } else {
      setAuthType('BEARER');
      setAuthHeaderName('');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fields = responseFieldsInput
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);

      await apiFetch('/talknex/agent-studio/tools', {
        method: 'POST',
        body: JSON.stringify({
          presetType: preset,
          ...(storeDomain.trim() ? { storeDomain: storeDomain.trim() } : {}),
          ...(toolName.trim() ? { name: toolName.trim().toLowerCase() } : {}),
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          httpMethod,
          ...(endpointUrl.trim() ? { endpointUrl: endpointUrl.trim() } : {}),
          authType,
          ...(authHeaderName.trim() ? { authHeaderName: authHeaderName.trim() } : {}),
          ...(authSecret.trim() ? { authSecret: authSecret.trim() } : {}),
          ...(fields.length > 0 ? { responseFields: fields } : {}),
          requireVerifiedPhone,
        }),
      });
      setStoreDomain('');
      setToolName('');
      setDisplayName('');
      setDescription('');
      setEndpointUrl('');
      setAuthSecret('');
      setResponseFieldsInput('');
      notify('Live lookup connected! Both WhatsApp Chat and Voice Calls can use it immediately.');
      await loadTools();
    } catch (err: any) {
      setError(err?.message || 'Unable to save live lookup.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (tool: LookupTool) => {
    try {
      await apiFetch(`/talknex/agent-studio/tools/${encodeURIComponent(tool.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !tool.isActive }),
      });
      await loadTools();
      notify(`${tool.displayName} ${tool.isActive ? 'paused' : 'enabled'}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update lookup.');
    }
  };

  const handleDelete = async () => {
    if (!deletingTool) return;
    try {
      await apiFetch(`/talknex/agent-studio/tools/${encodeURIComponent(deletingTool.id)}`, {
        method: 'DELETE',
      });
      setDeletingTool(null);
      notify('Live lookup removed.');
      await loadTools();
    } catch (err: any) {
      setError(err?.message || 'Unable to delete lookup.');
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testingTool) return;
    setRunningTest(true);
    setTestResult(null);
    try {
      const res: any = await apiFetch(
        `/talknex/agent-studio/tools/${encodeURIComponent(testingTool.id)}/test`,
        {
          method: 'POST',
          body: JSON.stringify({
            arguments: { order_id: testOrderId.trim() },
            callerPhone: testCallerPhone.trim(),
          }),
        }
      );
      setTestResult(res?.result || res);
    } catch (err: any) {
      setTestResult({ ok: false, durationMs: 0, summaryText: err?.message || 'Test failed.' });
    } finally {
      setRunningTest(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <PackageSearch className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">
              Live Order &amp; Business Lookups (Chat + Voice)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect your Shopify store, WooCommerce store, or order system once so your AI checks real-time order status and tracking in WhatsApp Chat and Voice Calls.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTools}
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {bridgeUnavailable ? (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          Connect your TalkNex workspace in <strong>Calls → Voice Settings</strong> to unlock shared Live Order &amp; Business Lookups across WhatsApp Chat and Voice Calls.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'SHOPIFY_ORDER_LOOKUP' as PresetChoice, label: 'Shopify Store', sub: 'Live order & tracking status', icon: ShoppingBag },
              { id: 'WOOCOMMERCE_ORDER_LOOKUP' as PresetChoice, label: 'WooCommerce Store', sub: 'WordPress store order status', icon: Store },
              { id: 'CUSTOM_REST' as PresetChoice, label: 'Custom Order / CRM', sub: 'Any store or business system', icon: Wrench },
            ].map((item) => {
              const Icon = item.icon;
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePresetSwitch(item.id)}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${active
                    ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${active ? 'text-emerald-700' : 'text-slate-500'}`} />
                    <span className="text-xs font-black text-slate-900">{item.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{item.sub}</p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreate} autoComplete="off" className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {preset !== 'CUSTOM_REST' ? (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {preset === 'SHOPIFY_ORDER_LOOKUP' ? 'Shopify Store Domain' : 'WooCommerce Store Domain'}
                  </label>
                  <input
                    type="text"
                    name="convoza_lookup_store_domain"
                    autoComplete="off"
                    required
                    value={storeDomain}
                    onChange={(e) => setStoreDomain(e.target.value)}
                    placeholder={preset === 'SHOPIFY_ORDER_LOOKUP' ? 'yourstore.myshopify.com' : 'yourstore.com'}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Lookup Title</label>
                    <input
                      type="text"
                      name="convoza_lookup_display_name"
                      autoComplete="off"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Check Order Status"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Short Action Name (lowercase)
                    </label>
                    <input
                      type="text"
                      name="convoza_lookup_tool_name"
                      autoComplete="off"
                      required
                      value={toolName}
                      onChange={(e) => setToolName(e.target.value)}
                      placeholder="check_order_status"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {preset === 'SHOPIFY_ORDER_LOOKUP'
                    ? 'Shopify Admin Access Token'
                    : preset === 'WOOCOMMERCE_ORDER_LOOKUP'
                      ? 'Consumer Key & Secret (ck_xxx:cs_xxx)'
                      : 'Access Token / Key (Optional)'}
                </label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    name="convoza_lookup_auth_secret"
                    autoComplete="new-password"
                    value={authSecret}
                    onChange={(e) => setAuthSecret(e.target.value)}
                    placeholder={
                      preset === 'SHOPIFY_ORDER_LOOKUP'
                        ? 'shpat_...'
                        : preset === 'WOOCOMMERCE_ORDER_LOOKUP'
                          ? 'ck_12345:cs_67890'
                          : 'Paste access key'
                    }
                    className="w-full px-3.5 py-2 pr-9 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    aria-label={showSecret ? 'Hide access key' : 'Show access key'}
                    onClick={() => setShowSecret((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {preset === 'CUSTOM_REST' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Destination Web Address (supports {'{{order_id}}'} and {'{{caller_phone}}'})
                  </label>
                  <input
                    type="url"
                    name="convoza_lookup_endpoint_url"
                    autoComplete="off"
                    required
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder="https://store.example.com/orders?id={{order_id}}&phone={{caller_phone_10}}"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Request Type</label>
                  <select
                    value={httpMethod}
                    onChange={(e) => setHttpMethod(e.target.value as 'GET' | 'POST')}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  >
                    <option value="GET">GET (Fetch Record)</option>
                    <option value="POST">POST (Send Query)</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    When should the AI use this lookup?
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Use whenever a customer asks about their order status or delivery tracking."
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Allowed Fields to Share with Customer (comma-separated, optional)
                  </label>
                  <input
                    type="text"
                    value={responseFieldsInput}
                    onChange={(e) => setResponseFieldsInput(e.target.value)}
                    placeholder="order_number, status, tracking_url, estimated_delivery"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireVerifiedPhone}
                  onChange={(e) => setRequireVerifiedPhone(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Only share records matching the customer&apos;s verified phone number</span>
              </label>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{saving ? 'Connecting...' : 'Add Live Lookup'}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
          ) : tools.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
              No live lookups connected yet. Choose Shopify, WooCommerce, or Custom Order / CRM above to enable live customer order checks.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 overflow-hidden">
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900">{tool.displayName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${tool.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                      >
                        {tool.isActive ? 'Active' : 'Paused'}
                      </span>
                      {tool.requireVerifiedPhone && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Phone-Verified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{tool.description}</p>
                    <p className="text-[11px] text-slate-400 mt-1 truncate">{tool.endpointUrl}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTestingTool(tool);
                        setTestResult(null);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(tool)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {tool.isActive ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${tool.displayName}`}
                      onClick={() => setDeletingTool(tool)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {testingTool && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div>
              <h4 className="text-base font-black text-slate-900">
                Test &ldquo;{testingTool.displayName}&rdquo;
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Preview the live order details your AI receives for a sample customer inquiry.
              </p>
            </div>
            <form onSubmit={handleRunTest} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sample Order Number
                  </label>
                  <input
                    type="text"
                    value={testOrderId}
                    onChange={(e) => setTestOrderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sample Customer Phone
                  </label>
                  <input
                    type="text"
                    value={testCallerPhone}
                    onChange={(e) => setTestCallerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
                  />
                </div>
              </div>
              {testResult && (
                <div
                  className={`rounded-2xl p-3 text-xs border ${testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                >
                  <div className="font-bold">
                    {testResult.ok ? 'Lookup Succeeded' : 'Lookup Blocked / Failed'} ({testResult.durationMs || 0}ms)
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap break-all text-[11px] bg-white rounded-xl p-2.5 border border-black/5 text-slate-900">
                    {testResult.data ? JSON.stringify(testResult.data, null, 2) : testResult.summaryText}
                  </pre>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTestingTool(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={runningTest}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {runningTest ? 'Testing...' : 'Run Live Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingTool && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl">
            <h4 className="text-base font-black text-slate-900">
              Remove &ldquo;{deletingTool.displayName}&rdquo;?
            </h4>
            <p className="text-xs text-slate-500">
              Your AI will stop checking live records from this store or system in WhatsApp Chat and Voice Calls.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeletingTool(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Remove Lookup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


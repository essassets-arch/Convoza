'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface VoiceConfigState {
  pitchHz: number;
  speedPercent: number;
  micSensitivity: 'HIGH' | 'NORMAL' | 'NOISY_OFFICE';
  speechMinRms: number;
  bargeInMinRms: number;
  silenceEndMs: number;
  incompleteHoldMs: number;
}

interface StudioAgentSummary {
  id: string;
  name: string;
  industry?: string;
  languagePrimary?: string;
  voiceId?: string;
  isActive?: boolean;
}

interface StudioAgentDetail {
  id: string;
  name: string;
  industry: string;
  languagePrimary: string;
  voiceId: string;
  greetingMessage: string;
  systemPrompt: string;
  isActive: boolean;
  voiceConfig: VoiceConfigState;
}

interface StudioDoc {
  id: string;
  agentId?: string | null;
  title: string;
  sourceType: string;
  status: string;
  chunkCount: number;
  createdAt: string;
}

interface StudioPayload {
  ok: boolean;
  defaults: VoiceConfigState;
  agents: StudioAgentSummary[];
  voiceOptions: Array<{ id: string; label: string; gender: string }>;
  agent: StudioAgentDetail;
  knowledgeDocuments: StudioDoc[];
}

const FALLBACK_DEFAULTS: VoiceConfigState = {
  pitchHz: 2,
  speedPercent: 18,
  micSensitivity: 'NORMAL',
  speechMinRms: 85,
  bargeInMinRms: 240,
  silenceEndMs: 700,
  incompleteHoldMs: 1600,
};

interface Props {
  open: boolean;
  onClose: () => void;
  defaultAgentId?: string;
}

export function TalkNexAgentStudioDrawer({ open, onClose, defaultAgentId }: Props) {
  const [activeTab, setActiveTab] = useState<'voice' | 'training'>('voice');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingDoc, setAddingDoc] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [defaults, setDefaults] = useState<VoiceConfigState>(FALLBACK_DEFAULTS);
  const [agents, setAgents] = useState<StudioAgentSummary[]>([]);
  const [voiceOptions, setVoiceOptions] = useState<Array<{ id: string; label: string; gender: string }>>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(defaultAgentId || '');
  const [agentName, setAgentName] = useState('');
  const [languagePrimary, setLanguagePrimary] = useState('hi-IN');
  const [voiceId, setVoiceId] = useState('priya');
  const [greetingMessage, setGreetingMessage] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [voiceConfig, setVoiceConfig] = useState<VoiceConfigState>(FALLBACK_DEFAULTS);
  const [docs, setDocs] = useState<StudioDoc[]>([]);

  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');

  const loadStudio = useCallback(
    async (agentIdToLoad?: string) => {
      setLoading(true);
      setError(null);
      try {
        const q = agentIdToLoad ? `?agentId=${encodeURIComponent(agentIdToLoad)}` : '';
        const data = await apiFetch<StudioPayload>(`/talknex/agent-studio${q}`);
        setDefaults(data.defaults || FALLBACK_DEFAULTS);
        setAgents(Array.isArray(data.agents) ? data.agents : []);
        setVoiceOptions(Array.isArray(data.voiceOptions) ? data.voiceOptions : []);
        if (data.agent) {
          setSelectedAgentId(data.agent.id);
          setAgentName(data.agent.name || '');
          setLanguagePrimary(data.agent.languagePrimary || 'hi-IN');
          setVoiceId(data.agent.voiceId || 'priya');
          setGreetingMessage(data.agent.greetingMessage || '');
          setSystemPrompt(data.agent.systemPrompt || '');
          setVoiceConfig({ ...FALLBACK_DEFAULTS, ...(data.agent.voiceConfig || {}) });
        }
        setDocs(Array.isArray(data.knowledgeDocuments) ? data.knowledgeDocuments : []);
      } catch (err: any) {
        setError(
          err?.message ||
            'Could not load AI Voice Studio. Make sure TalkNex AI Voice pairing is enabled first.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (open) {
      setNotice(null);
      loadStudio(selectedAgentId || defaultAgentId || undefined);
    }
  }, [open, defaultAgentId, loadStudio]);

  if (!open) return null;

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgentId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; agent: StudioAgentDetail }>('/talknex/agent-studio', {
        method: 'PUT',
        body: JSON.stringify({
          agentId: selectedAgentId,
          name: agentName.trim(),
          languagePrimary,
          voiceId,
          greetingMessage: greetingMessage.trim(),
          systemPrompt: systemPrompt.trim(),
          voiceConfig,
        }),
      });
      if (res?.agent?.voiceConfig) {
        setVoiceConfig({ ...FALLBACK_DEFAULTS, ...res.agent.voiceConfig });
      }
      setNotice('Saved live! Next WhatsApp AI call will use these exact voice & script settings.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save AI Voice settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgentId || newDocTitle.trim().length < 2 || newDocContent.trim().length < 10) {
      setError('Enter a clear title and at least 10 characters of business info to train your AI.');
      return;
    }
    setAddingDoc(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; document: StudioDoc }>(
        '/talknex/agent-studio/knowledge',
        {
          method: 'POST',
          body: JSON.stringify({
            agentId: selectedAgentId,
            title: newDocTitle.trim(),
            content: newDocContent.trim(),
            sourceType: 'TEXT',
          }),
        }
      );
      if (res?.document) {
        setDocs((prev) => [res.document, ...prev]);
      }
      setNewDocTitle('');
      setNewDocContent('');
      setNotice('AI trained successfully! Your voice agent can now answer questions from this info immediately.');
    } catch (err: any) {
      setError(err?.message || 'Unable to add training info.');
    } finally {
      setAddingDoc(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setDeletingDocId(docId);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/talknex/agent-studio/knowledge/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
      });
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      setNotice('Training item removed.');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete training item.');
    } finally {
      setDeletingDocId(null);
    }
  };

  const applyMicPreset = (sens: 'HIGH' | 'NORMAL' | 'NOISY_OFFICE') => {
    setVoiceConfig((prev) => ({
      ...prev,
      micSensitivity: sens,
      speechMinRms: sens === 'HIGH' ? 55 : sens === 'NOISY_OFFICE' ? 135 : 85,
      bargeInMinRms: sens === 'HIGH' ? 170 : sens === 'NOISY_OFFICE' ? 340 : 240,
    }));
  };

  const applyPatiencePreset = (ms: number) => {
    setVoiceConfig((prev) => ({
      ...prev,
      silenceEndMs: ms,
      incompleteHoldMs: ms >= 900 ? 2000 : ms <= 550 ? 1200 : 1600,
    }));
  };

  return (
    <div className="fixed inset-0 !mt-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Mic className="w-4 h-4 text-indigo-600" />
              <span>AI Voice Pitch, Listening &amp; Training</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tune your AI caller&apos;s pitch, speaking pace, listening comfort, and business knowledge live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close AI Voice Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
          {agents.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
              <label htmlFor="studio-agent-select" className="text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
                Active AI Agent:
              </label>
              <select
                id="studio-agent-select"
                value={selectedAgentId}
                onChange={(e) => {
                  setSelectedAgentId(e.target.value);
                  loadStudio(e.target.value);
                }}
                className="w-full sm:flex-1 min-w-0 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.languagePrimary || 'hi-IN'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('voice')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'voice'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Voice Pitch &amp; Listening</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('training')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'training'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Script &amp; AI Training ({docs.length})</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span>Loading AI Voice settings...</span>
            </div>
          ) : activeTab === 'voice' ? (
            <form id="convoza-studio-voice-form" onSubmit={handleSaveAgent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Agent Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Primary Language
                  </label>
                  <select
                    value={languagePrimary}
                    onChange={(e) => setLanguagePrimary(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="hi-IN">Hindi / Hinglish (Auto-adapts to caller)</option>
                    <option value="en-IN">Indian English</option>
                    <option value="gu-IN">Gujarati</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Voice Style
                </label>
                <select
                  value={voiceId}
                  onChange={(e) => setVoiceId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                >
                  {(voiceOptions.length > 0
                    ? voiceOptions
                    : [
                        { id: 'priya', label: 'Priya — Young & Bright (Female)', gender: 'female' },
                        { id: 'ritu', label: 'Ritu — Lively & Crisp (Female)', gender: 'female' },
                        { id: 'suhani', label: 'Suhani — Soft & Gentle (Female)', gender: 'female' },
                        { id: 'shubh', label: 'Shubh — Warm Indian Male', gender: 'male' },
                        { id: 'rohan', label: 'Rohan — Energetic Young Male', gender: 'male' },
                      ]
                  ).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-800 dark:text-white">
                    Voice Pitch &amp; Pace Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => setVoiceConfig({ ...defaults })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset to Recommended Defaults</span>
                  </button>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200 mb-1">
                    <span>Voice Pitch</span>
                    <span className="text-indigo-600">
                      {voiceConfig.pitchHz >= 0 ? `+${voiceConfig.pitchHz} Hz` : `${voiceConfig.pitchHz} Hz`}
                      {voiceConfig.pitchHz === defaults.pitchHz ? ' (Default)' : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-10}
                    max={12}
                    step={1}
                    value={voiceConfig.pitchHz}
                    onChange={(e) =>
                      setVoiceConfig((prev) => ({ ...prev, pitchHz: Number(e.target.value) }))
                    }
                    className="w-full accent-indigo-600"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                    <span>Deeper (-10 Hz)</span>
                    <span>Bright Default (+2 Hz)</span>
                    <span>Higher (+12 Hz)</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200 mb-1">
                    <span>Speaking Speed</span>
                    <span className="text-indigo-600">
                      {voiceConfig.speedPercent >= 0
                        ? `+${voiceConfig.speedPercent}%`
                        : `${voiceConfig.speedPercent}%`}
                      {voiceConfig.speedPercent === defaults.speedPercent ? ' (Default)' : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={35}
                    step={1}
                    value={voiceConfig.speedPercent}
                    onChange={(e) =>
                      setVoiceConfig((prev) => ({ ...prev, speedPercent: Number(e.target.value) }))
                    }
                    className="w-full accent-indigo-600"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                    <span>Relaxed (-15%)</span>
                    <span>Crisp Sales Default (+18%)</span>
                    <span>Rapid (+35%)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Noise Isolation &amp; Mic Comfort
                    </label>
                    <select
                      value={voiceConfig.micSensitivity}
                      onChange={(e) =>
                        applyMicPreset(e.target.value as 'HIGH' | 'NORMAL' | 'NOISY_OFFICE')
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="NORMAL">Smart Auto — Metro &amp; Office Ready (Recommended)</option>
                      <option value="HIGH">Whisper / Quiet Room Boost</option>
                      <option value="NOISY_OFFICE">Heavy Crowd / Metro Shield</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Listening Patience (Numbers &amp; Pauses)
                    </label>
                    <select
                      value={
                        voiceConfig.silenceEndMs <= 580
                          ? '550'
                          : voiceConfig.silenceEndMs >= 850
                          ? '900'
                          : '700'
                      }
                      onChange={(e) => applyPatiencePreset(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="550">Fast Replies</option>
                      <option value="700">Balanced + Auto Phone-Number Hold (Default)</option>
                      <option value="900">Extra Patient Listener</option>
                    </select>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-5 text-xs">
              <form id="convoza-studio-script-form" onSubmit={handleSaveAgent} className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Opening Greeting (First Line Caller Hears)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={greetingMessage}
                    onChange={(e) => setGreetingMessage(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    AI Sales / Support Instructions (Prompt)
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{saving ? 'Saving Script...' : 'Save Greeting & Instructions'}</span>
                </button>
              </form>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <h3 className="font-extrabold text-slate-900 dark:text-white">
                  Train AI on Your Business Info, Pricing &amp; FAQs
                </h3>
                <form onSubmit={handleAddDoc} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <input
                    type="text"
                    placeholder="Title (e.g., Pricing Packages, Services List, Office Timings)"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <textarea
                    rows={4}
                    placeholder="Paste your services, rates, FAQs, or call-handling notes here..."
                    value={newDocContent}
                    onChange={(e) => setNewDocContent(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={addingDoc}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {addingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{addingDoc ? 'Training AI...' : 'Add & Train AI Now'}</span>
                  </button>
                </form>

                <div className="space-y-2">
                  {docs.length === 0 ? (
                    <p className="text-slate-500 text-xs py-2">
                      No training documents added yet. Add your first business info card above.
                    </p>
                  ) : (
                    docs.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">{doc.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {doc.sourceType} · {doc.chunkCount} indexed sections · {doc.status}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={deletingDocId === doc.id}
                          onClick={() => handleDeleteDoc(doc.id)}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                          aria-label={`Delete ${doc.title}`}
                        >
                          {deletingDocId === doc.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-950/40">
          <span className="text-[11px] text-slate-500">
            Changes apply immediately to all incoming &amp; outgoing AI WhatsApp calls.
          </span>
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
            {activeTab === 'voice' && (
              <button
                type="submit"
                form="convoza-studio-voice-form"
                disabled={saving || loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{saving ? 'Saving...' : 'Save Voice Settings'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

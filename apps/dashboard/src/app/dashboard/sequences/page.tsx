'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  GitBranch,
  Plus,
  RefreshCw,
  Clock,
  Users,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Play,
  Pause,
  X,
  Loader2,
  UserPlus,
  MessageSquare,
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';

interface DripStepForm {
  stepOrder: number;
  delayMinutes: number;
  templateId: string;
  messageBody: string;
}

const TRIGGER_LABELS: Record<string, string> = {
  NEW_CONTACT: 'New Contact Added',
  CTWA_LEAD: 'Click-to-WhatsApp Ad Lead',
  KEYWORD: 'Inbound Keyword Match',
  TAG_ADDED: 'Tag Assigned to Contact',
  MANUAL_ENROLL: 'Manual / Segment Enrollment',
};

function formatDelayLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 1440 === 0) return `${minutes / 1440} day(s)`;
  if (minutes % 60 === 0) return `${minutes / 60} hr(s)`;
  return `${minutes} min`;
}

export default function DripSequencesPage() {
  const [sequences, setSequences] = useState<any[]>([]);
  const [phoneNumbers, setPhoneNumbers] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showDrawer, setShowDrawer] = useState(false);
  const [editingSequence, setEditingSequence] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [triggerType, setTriggerType] = useState('NEW_CONTACT');
  const [triggerValue, setTriggerValue] = useState('');
  const [stopOnReply, setStopOnReply] = useState(true);
  const [steps, setSteps] = useState<DripStepForm[]>([
    { stepOrder: 1, delayMinutes: 30, templateId: '', messageBody: 'Hi {{name}}, checking in to see if you have any questions!' },
  ]);
  const [saving, setSaving] = useState(false);

  const [enrollTarget, setEnrollTarget] = useState<any | null>(null);
  const [enrollSegmentId, setEnrollSegmentId] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [seqRes, accRes, tplRes, segRes] = await Promise.allSettled([
        apiFetch<any[]>('/sequences'),
        apiFetch<any[]>('/whatsapp/accounts'),
        apiFetch<any[]>('/templates?status=APPROVED'),
        apiFetch<any[]>('/contacts/segments'),
      ]);

      if (seqRes.status === 'fulfilled' && Array.isArray(seqRes.value)) {
        setSequences(seqRes.value);
      }
      if (accRes.status === 'fulfilled' && Array.isArray(accRes.value)) {
        const nums = accRes.value.flatMap((a: any) => a.phoneNumbers || []);
        setPhoneNumbers(nums);
        if (nums[0]?.phoneNumberId) {
          setPhoneNumberId((prev) => prev || nums[0].phoneNumberId);
        }
      }
      if (tplRes.status === 'fulfilled' && Array.isArray(tplRes.value)) {
        setTemplates(tplRes.value);
      }
      if (segRes.status === 'fulfilled' && Array.isArray(segRes.value)) {
        setSegments(segRes.value);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load drip sequences');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateDrawer = () => {
    setEditingSequence(null);
    setName('');
    setDescription('');
    setPhoneNumberId(phoneNumbers[0]?.phoneNumberId || '');
    setTriggerType('NEW_CONTACT');
    setTriggerValue('');
    setStopOnReply(true);
    setSteps([
      {
        stepOrder: 1,
        delayMinutes: 30,
        templateId: '',
        messageBody: 'Hi {{name}}, thanks for connecting with us! Reply anytime if you need help.',
      },
      {
        stepOrder: 2,
        delayMinutes: 1440,
        templateId: templates[0]?.id || '',
        messageBody: 'Hi {{name}}, sharing a quick follow-up for you today.',
      },
    ]);
    setShowDrawer(true);
  };

  const openEditDrawer = (seq: any) => {
    setEditingSequence(seq);
    setName(seq.name || '');
    setDescription(seq.description || '');
    setPhoneNumberId(seq.phoneNumberId || phoneNumbers[0]?.phoneNumberId || '');
    setTriggerType(seq.triggerType || 'NEW_CONTACT');
    setTriggerValue(seq.triggerValue || '');
    setStopOnReply(seq.stopOnReply !== false);
    setSteps(
      Array.isArray(seq.steps) && seq.steps.length > 0
        ? seq.steps.map((s: any, idx: number) => ({
            stepOrder: idx + 1,
            delayMinutes: Number(s.delayMinutes) || 60,
            templateId: s.templateId || '',
            messageBody: s.messageBody || '',
          }))
        : [{ stepOrder: 1, delayMinutes: 60, templateId: '', messageBody: '' }]
    );
    setShowDrawer(true);
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        stepOrder: prev.length + 1,
        delayMinutes: 1440,
        templateId: templates[0]?.id || '',
        messageBody: '',
      },
    ]);
  };

  const updateStep = (index: number, patch: Partial<DripStepForm>) => {
    setSteps((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, ...patch } : s))
    );
  };

  const removeStep = (index: number) => {
    if (steps.length <= 1) return;
    setSteps((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((s, idx) => ({ ...s, stepOrder: idx + 1 }))
    );
  };

  const handleSaveSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumberId) {
      setErrorMsg('Connect a WhatsApp Business number first before creating a drip sequence.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const normalizedSteps = steps.map((s, idx) => ({
        stepOrder: idx + 1,
        delayMinutes: Math.max(1, Number(s.delayMinutes) || 60),
        ...(s.templateId ? { templateId: s.templateId } : {}),
        ...(s.messageBody.trim() ? { messageBody: s.messageBody.trim() } : {}),
      }));

      if (editingSequence) {
        await apiFetch(`/sequences/${editingSequence.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
            stopOnReply,
            steps: normalizedSteps,
          }),
        });
        setMessage(`Updated drip sequence "${name.trim()}".`);
      } else {
        await apiFetch('/sequences', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
            phoneNumberId,
            triggerType,
            ...(triggerValue.trim() ? { triggerValue: triggerValue.trim() } : {}),
            stopOnReply,
            steps: normalizedSteps,
          }),
        });
        setMessage(`Created drip sequence "${name.trim()}".`);
      }
      setShowDrawer(false);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save drip sequence');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (seq: any) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/sequences/${seq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !seq.isActive }),
      });
      setMessage(`Sequence "${seq.name}" ${seq.isActive ? 'paused' : 'activated'}.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update sequence status');
    }
  };

  const handleDeleteSequence = async (seq: any) => {
    if (!window.confirm(`Delete drip sequence "${seq.name}" and stop pending follow-ups?`)) {
      return;
    }
    setErrorMsg(null);
    try {
      await apiFetch(`/sequences/${seq.id}`, { method: 'DELETE' });
      setMessage(`Deleted drip sequence "${seq.name}".`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete drip sequence');
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTarget) return;
    setEnrolling(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ enrolled: number }>(`/sequences/${enrollTarget.id}/enroll`, {
        method: 'POST',
        body: JSON.stringify(
          enrollSegmentId ? { segmentId: enrollSegmentId } : {}
        ),
      });
      setMessage(`Enrolled ${res?.enrolled ?? 0} opted-in contact(s) into "${enrollTarget.name}".`);
      setEnrollTarget(null);
      setEnrollSegmentId('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to enroll contacts');
    } finally {
      setEnrolling(false);
    }
  };

  const activeCount = sequences.filter((s) => s.isActive).length;
  const totalEnrolled = sequences.reduce(
    (sum, s) => sum + Number(s.enrolledCount || s._count?.enrollments || 0),
    0
  );
  const totalCompleted = sequences.reduce((sum, s) => sum + Number(s.completedCount || 0), 0);

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              WhatsApp Drip Sequences
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-200">
              Auto Stop-on-Reply
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Nurture new leads and Click-to-WhatsApp prospects across multi-day timed follow-ups that pause automatically as soon as a customer replies.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Drip Sequence</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-semibold">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-800 text-xs font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Sequences
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">{sequences.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">{activeCount} currently active</div>
        </div>
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Leads Enrolled
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600">{totalEnrolled}</div>
          <div className="text-[11px] text-slate-500 mt-1">Opted-in contacts nurtured</div>
        </div>
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Completed Journeys
          </div>
          <div className="mt-2 text-2xl font-black text-sky-600">{totalCompleted}</div>
          <div className="text-[11px] text-slate-500 mt-1">Reached final follow-up step</div>
        </div>
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Reply Safeguard
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">Instant</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Stops drip when lead replies
          </div>
        </div>
      </div>

      {/* Sequences List */}
      {loading ? (
        <div className="p-16 bg-white rounded-3xl border border-slate-200 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          <span>Loading drip sequences...</span>
        </div>
      ) : sequences.length === 0 ? (
        <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <GitBranch className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h2 className="text-base font-black text-slate-900">
              Launch Your First Multi-Day WhatsApp Drip Sequence
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Automatically follow up with new Click-to-WhatsApp ad leads after 30 minutes, 24 hours, and 3 days — and pause the moment they reply.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Drip Sequence</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {sequences.map((seq) => (
            <div
              key={seq.id}
              className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">{seq.name}</h3>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                      seq.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {seq.isActive ? 'Active' : 'Paused'}
                  </span>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Trigger: {TRIGGER_LABELS[seq.triggerType] || seq.triggerType}
                    {seq.triggerValue ? ` (${seq.triggerValue})` : ''}
                  </span>
                  {seq.stopOnReply && (
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      Stops on Customer Reply
                    </span>
                  )}
                </div>

                {seq.description && (
                  <p className="text-xs text-slate-500">{seq.description}</p>
                )}

                {/* Visual Step Timeline Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(seq.steps || []).map((st: any) => (
                    <span
                      key={st.id || st.stepOrder}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      <Clock className="w-3 h-3 text-emerald-600" />
                      <span>
                        Step {st.stepOrder}: +{formatDelayLabel(st.delayMinutes)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-bold text-slate-900">
                    {seq.enrolledCount ?? seq._count?.enrollments ?? 0}
                  </span>
                  <span className="text-slate-500">enrolled</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEnrollTarget(seq);
                    setEnrollSegmentId(segments[0]?.id || '');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Enroll Audience</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditDrawer(seq)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Edit Steps
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleActive(seq)}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                  title={seq.isActive ? 'Pause sequence' : 'Activate sequence'}
                >
                  {seq.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteSequence(seq)}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-400 cursor-pointer"
                  title="Delete sequence"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-Over Drawer: Create / Edit Drip Sequence */}
      {showDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  {editingSequence ? 'Edit Drip Sequence' : 'Create WhatsApp Drip Sequence'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Schedule timed follow-up messages across minutes, hours, or days
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSequence} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Sequence Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. 3-Day Ad Lead Nurture"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Sender WhatsApp Number <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    disabled={Boolean(editingSequence)}
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
                  >
                    {phoneNumbers.length === 0 && (
                      <option value="">Connect a WhatsApp number first</option>
                    )}
                    {phoneNumbers.map((pn) => (
                      <option key={pn.id} value={pn.phoneNumberId}>
                        {pn.displayPhoneNumber} ({pn.verifiedName || 'Verified'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Short Goal / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Follows up with prospective buyers who haven't booked a demo yet"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              {!editingSequence && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold uppercase text-slate-700 mb-1">
                      Enrollment Trigger
                    </label>
                    <select
                      value={triggerType}
                      onChange={(e) => setTriggerType(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                    >
                      <option value="NEW_CONTACT">New Contact Added</option>
                      <option value="CTWA_LEAD">Click-to-WhatsApp Ad Lead</option>
                      <option value="KEYWORD">Inbound Keyword Match</option>
                      <option value="MANUAL_ENROLL">Manual / Saved Segment Enrollment</option>
                    </select>
                  </div>

                  {triggerType === 'KEYWORD' && (
                    <div>
                      <label className="block font-bold uppercase text-slate-700 mb-1">
                        Trigger Keyword
                      </label>
                      <input
                        type="text"
                        value={triggerValue}
                        onChange={(e) => setTriggerValue(e.target.value)}
                        placeholder="e.g. brochure"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                      />
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stopOnReply}
                  onChange={(e) => setStopOnReply(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <span className="font-bold text-slate-900">
                  Automatically stop remaining drip steps as soon as the customer replies
                </span>
              </label>

              {/* Multi-Step Timeline Builder */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-black uppercase tracking-wider text-slate-700">
                    Follow-Up Steps ({steps.length})
                  </span>
                  <button
                    type="button"
                    onClick={addStep}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Step
                  </button>
                </div>

                {steps.map((st, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-900 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        Step {idx + 1}
                      </span>
                      {steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStep(idx)}
                          className="text-rose-600 font-bold hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Wait Delay (Minutes)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={43200}
                          required
                          value={st.delayMinutes}
                          onChange={(e) =>
                            updateStep(idx, { delayMinutes: Number(e.target.value) })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                        />
                        <span className="text-[10px] text-slate-500 mt-0.5 block">
                          60 = 1 hour • 1440 = 1 day • 4320 = 3 days
                        </span>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Approved Template (Required after 24h)
                        </label>
                        <select
                          value={st.templateId}
                          onChange={(e) => updateStep(idx, { templateId: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                        >
                          <option value="">Session Text Message (within 24h)</option>
                          {templates.map((tpl) => (
                            <option key={tpl.id} value={tpl.id}>
                              {tpl.name} ({tpl.category})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Message Body / Fallback Preview (supports <code>{'{{name}}'}</code>)
                      </label>
                      <textarea
                        rows={2}
                        value={st.messageBody}
                        onChange={(e) => updateStep(idx, { messageBody: e.target.value })}
                        placeholder="Hi {{name}}, let us know if you'd like a quick walkthrough!"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowDrawer(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingSequence ? 'Save Changes' : 'Launch Drip Sequence'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Enroll Contacts / Saved Segment */}
      {enrollTarget && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                Enroll Audience in &ldquo;{enrollTarget.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setEnrollTarget(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEnrollSubmit} className="space-y-4">
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1.5">
                  Target Audience
                </label>
                <select
                  value={enrollSegmentId}
                  onChange={(e) => setEnrollSegmentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  <option value="">All Recent Opted-In Contacts (Up to 500)</option>
                  {segments.map((seg) => (
                    <option key={seg.id} value={seg.id}>
                      Saved Segment: {seg.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Only opted-in contacts not already active in this sequence will be enrolled.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEnrollTarget(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enrolling}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {enrolling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Start Drip Follow-Ups</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

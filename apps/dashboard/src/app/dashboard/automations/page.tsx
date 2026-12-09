'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Bot,
  Plus,
  Trash2,
  CheckCircle2,
  Zap,
  ArrowRight,
  Sparkles,
  X,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Plug,
  Send,
  Copy,
  Check,
  Eye,
  EyeOff,
  Play,
  GitBranch,
  Headphones,
  ChevronDown,
  ChevronUp,
  Sliders,
  Link2,
} from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import {
  formatAiEngineLabel,
  formatAutomationCondition,
  formatAutomationTriggerLabel,
} from '../../../lib/ui-formatters';
import { TalkNexLookupToolsCard } from '../../../components/TalkNexLookupToolsCard';
import { TalkNexAgentStudioDrawer } from '../../../components/TalkNexAgentStudioDrawer';

type StudioSectionTab =
  | 'ai-agent'
  | 'flows'
  | 'bot-flows'
  | 'inbox-ops'
  | 'connectors';
type ValidTrigger = 'KEYWORD_DETECTED' | 'INCOMING_MESSAGE' | 'NEW_CONTACT';
type ValidActionType = 'SEND_TEXT_MESSAGE' | 'ADD_TAG' | 'ASSIGN_AGENT' | 'RESOLVE_CONVERSATION';

interface AutomationRuleItem {
  id: string;
  name: string;
  description?: string | null;
  trigger: ValidTrigger | string;
  conditions: Array<{ field: string; operator: string; value: string }>;
  actions: Array<{ type: string; config?: Record<string, any> }>;
  isActive: boolean;
  executionCount: number;
  _count?: { executions: number };
  createdAt: string;
}

const CONNECTOR_PROVIDERS = [
  {
    id: 'SHOPIFY',
    label: 'Shopify Store',
    hint: 'Abandoned Cart recovery, Order Confirmation & 1-tap COD verification buttons',
  },
  {
    id: 'WOOCOMMERCE',
    label: 'WooCommerce',
    hint: 'WordPress WooCommerce order status & Cash-on-Delivery confirmation alerts',
  },
  {
    id: 'MIRACLE_ERP',
    label: 'Miracle Accounting ERP',
    hint: 'Automatic GST Invoice PDF & ledger payment reminder dispatch for Indian SMEs',
  },
  {
    id: 'INDIAMART',
    label: 'IndiaMART Lead Sync',
    hint: 'Instant WhatsApp greeting & CRM capture when a new buyer inquiry arrives',
  },
  {
    id: 'RAZORPAY',
    label: 'Razorpay Payments',
    hint: 'Instant payment receipt & invoice confirmation when a payment is completed',
  },
  {
    id: 'CUSTOM_WEBHOOK',
    label: 'Custom CRM / ERP Connection',
    hint: 'Connect Tally, Zoho, LeadSquared, or any custom business system',
  },
] as const;

function summarizeConditions(rule: AutomationRuleItem): string {
  if (rule.trigger === 'INCOMING_MESSAGE') return 'Every inbound customer WhatsApp message';
  if (rule.trigger === 'NEW_CONTACT') return 'When a new WhatsApp contact is registered';
  const conds = Array.isArray(rule.conditions) ? rule.conditions : [];
  if (conds.length === 0) return 'Any inbound message';
  return conds.map(formatAutomationCondition).join(' AND ');
}

function summarizeActions(rule: AutomationRuleItem): string {
  const acts = Array.isArray(rule.actions) ? rule.actions : [];
  if (acts.length === 0) return 'No action configured';
  return acts
    .map((a) => {
      if (a.type === 'SEND_TEXT_MESSAGE') return `Send Reply: "${a.config?.text || ''}"`;
      if (a.type === 'ADD_TAG') return `Tag Contact: "${a.config?.tagName || ''}"`;
      if (a.type === 'ASSIGN_AGENT') return 'Auto-Assign Conversation to Agent';
      if (a.type === 'RESOLVE_CONVERSATION') return 'Mark Conversation Resolved';
      if (a.type === 'SEND_TEMPLATE') return 'Send Approved Meta Template';
      return a.type;
    })
    .join(' + ');
}

export default function AutomationsPage() {
  const [sectionTab, setSectionTab] = useState<StudioSectionTab>('ai-agent');
  const [rules, setRules] = useState<AutomationRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Create Rule Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<ValidTrigger>('KEYWORD_DETECTED');
  const [operator, setOperator] = useState<'CONTAINS' | 'EQUALS' | 'STARTS_WITH'>('CONTAINS');
  const [keyword, setKeyword] = useState('');
  const [actionType, setActionType] = useState<ValidActionType>('SEND_TEXT_MESSAGE');
  const [responseText, setResponseText] = useState('');
  const [tagName, setTagName] = useState('');
  const [alsoAddTag, setAlsoAddTag] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Tab 1: TalkNex-First AI Chatbot State
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiProviderMode, setAiProviderMode] = useState<
    'TALKNEX_BRAIN' | 'PLATFORM_DEFAULT' | 'OPENAI_COMPATIBLE' | 'CUSTOM_WEBHOOK'
  >('TALKNEX_BRAIN');
  const [togglingAi, setTogglingAi] = useState(false);
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [showLookupTools, setShowLookupTools] = useState(false);
  const [studioDrawerOpen, setStudioDrawerOpen] = useState(false);

  // Unified TalkNex Brain & Shared Training Docs State
  const [talknexLinked, setTalknexLinked] = useState(false);
  const [talknexDefaultAgentId, setTalknexDefaultAgentId] = useState('');
  const [talknexDefaultAgentName, setTalknexDefaultAgentName] = useState('');
  const [talknexAgents, setTalknexAgents] = useState<
    Array<{ id: string; name: string; languagePrimary?: string; isActive?: boolean }>
  >([]);
  const [talknexDocs, setTalknexDocs] = useState<
    Array<{ id: string; title: string; sourceType: string; status: string; chunkCount: number; createdAt: string }>
  >([]);
  const [loadingTalknexStudio, setLoadingTalknexStudio] = useState(false);
  const [provisioningTalknex, setProvisioningTalknex] = useState(false);
  const [switchingAgent, setSwitchingAgent] = useState(false);
  const [showAddDocForm, setShowAddDocForm] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');
  const [addingTalknexDoc, setAddingTalknexDoc] = useState(false);
  const [deletingTalknexDocId, setDeletingTalknexDocId] = useState<string | null>(null);
  const [showManualPairForm, setShowManualPairForm] = useState(false);
  const [manualTalknexOrgId, setManualTalknexOrgId] = useState('');
  const [manualPairingKey, setManualPairingKey] = useState('');
  const [showManualPairingKey, setShowManualPairingKey] = useState(false);
  const [savingManualPair, setSavingManualPair] = useState(false);
  const [aiEndpointUrl, setAiEndpointUrl] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiHasApiKey, setAiHasApiKey] = useState(false);
  const [showAiApiKey, setShowAiApiKey] = useState(false);
  const [aiWebhookSecret, setAiWebhookSecret] = useState('');
  const [aiHasWebhookSecret, setAiHasWebhookSecret] = useState(false);
  const [showAiSecret, setShowAiSecret] = useState(false);
  const [aiModelName, setAiModelName] = useState('convoza-llm-v1');
  const [aiTemperature, setAiTemperature] = useState(0.3);
  const [aiSystemPrompt, setAiSystemPrompt] = useState(
    'You are a helpful, concise WhatsApp business assistant. Answer accurately using the provided knowledge base. If unsure or the user asks for a human, escalate politely.'
  );
  const [aiHandoffKeywords, setAiHandoffKeywords] = useState(
    'human, agent, support person, call me, manager'
  );
  const [aiHandoffMessage, setAiHandoffMessage] = useState(
    'Connecting you with a specialist on our team right away.'
  );
  const [aiTotalReplies, setAiTotalReplies] = useState(0);
  const [savingAi, setSavingAi] = useState(false);

  // AI Sandbox Test State
  const [testPrompt, setTestPrompt] = useState('What are your pricing plans and GST invoice options?');
  const [testingAi, setTestingAi] = useState(false);
  const [testResponse, setTestResponse] = useState<any | null>(null);

  // Tab 3: Knowledge Base Snippets State
  const [snippets, setSnippets] = useState<any[]>([]);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState('FAQ');
  const [kbContent, setKbContent] = useState('');
  const [addingKb, setAddingKb] = useState(false);

  // Tab 4: Store & ERP Connectors State
  const [connectors, setConnectors] = useState<any[]>([]);
  const [phones, setPhones] = useState<any[]>([]);
  const [showConnectorModal, setShowConnectorModal] = useState(false);
  const [connProvider, setConnProvider] = useState<string>('SHOPIFY');
  const [connName, setConnName] = useState('Primary Shopify Store');
  const [connPhoneId, setConnPhoneId] = useState('');
  const [connSecret, setConnSecret] = useState('');
  const [showConnSecret, setShowConnSecret] = useState(false);
  const [creatingConnector, setCreatingConnector] = useState(false);
  const [testingConnectorId, setTestingConnectorId] = useState<string | null>(null);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // Wave-3 Tab: Multi-Step Interactive Bot Flows
  const [botFlows, setBotFlows] = useState<any[]>([]);
  const [showBotFlowModal, setShowBotFlowModal] = useState(false);
  const [bfName, setBfName] = useState('');
  const [bfKeywords, setBfKeywords] = useState('hi, menu, catalog');
  const [bfSteps, setBfSteps] = useState<
    Array<{
      type: 'MESSAGE' | 'BUTTON_PROMPT' | 'CAPTURE_ATTRIBUTE' | 'RAZORPAY_LINK' | 'ASSIGN_AGENT';
      body: string;
      buttonsCsv: string;
      captureFieldKey: string;
      paymentAmountInr: number;
    }>
  >([
    {
      type: 'BUTTON_PROMPT',
      body: 'Welcome! How can we help you today?',
      buttonsCsv: 'View Pricing, Book Demo, Talk to Team',
      captureFieldKey: 'intent',
      paymentAmountInr: 999,
    },
    {
      type: 'CAPTURE_ATTRIBUTE',
      body: 'Great! Which city is your business located in?',
      buttonsCsv: '',
      captureFieldKey: 'city',
      paymentAmountInr: 999,
    },
    {
      type: 'ASSIGN_AGENT',
      body: 'Thanks {{name}}! Routing your chat from {{city}} to an advisor now.',
      buttonsCsv: '',
      captureFieldKey: '',
      paymentAmountInr: 999,
    },
  ]);
  const [creatingBotFlow, setCreatingBotFlow] = useState(false);

  // Wave-3 Tab: Shared Inbox Routing, Business Hours Out-of-Office, CSAT & /Quick-Replies
  const [orgId, setOrgId] = useState('');
  const [assignmentMode, setAssignmentMode] = useState('MANUAL');
  const [bhEnabled, setBhEnabled] = useState(false);
  const [bhStartHour, setBhStartHour] = useState(9);
  const [bhEndHour, setBhEndHour] = useState(19);
  const [bhAwayMessage, setBhAwayMessage] = useState(
    'Thanks for messaging us! Our team is offline right now (Mon–Sat, 9 AM – 7 PM IST) and will reply first thing in the morning.'
  );
  const [csatEnabled, setCsatEnabled] = useState(false);
  const [csatPromptText, setCsatPromptText] = useState(
    'Your support chat has been marked resolved. How would you rate your experience today?'
  );
  const [savingInboxOps, setSavingInboxOps] = useState(false);

  const [quickReplies, setQuickReplies] = useState<any[]>([]);
  const [qrShortcut, setQrShortcut] = useState('');
  const [qrTitle, setQrTitle] = useState('');
  const [qrBody, setQrBody] = useState('');
  const [addingQr, setAddingQr] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTalkNexStudio = useCallback(async (agentIdOverride?: string) => {
    setLoadingTalknexStudio(true);
    try {
      const q = agentIdOverride ? `?agentId=${encodeURIComponent(agentIdOverride)}` : '';
      const studio = await apiFetch<any>(`/talknex/agent-studio${q}`);
      if (studio) {
        if (Array.isArray(studio.agents)) {
          setTalknexAgents(studio.agents);
        }
        if (studio.agent) {
          setTalknexDefaultAgentId(studio.agent.id || '');
          setTalknexDefaultAgentName(studio.agent.name || '');
        }
        if (Array.isArray(studio.knowledgeDocuments)) {
          setTalknexDocs(studio.knowledgeDocuments);
        }
      }
    } catch {
      // Keep UI clean if TalkNex studio is temporarily unreachable
    } finally {
      setLoadingTalknexStudio(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const storedOrgId =
        typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || '' : '';

      const [rulesRes, aiRes, kbRes, connRes, accRes, bfRes, qrRes, meRes, tnRes] =
        await Promise.allSettled([
          apiFetch<AutomationRuleItem[]>('/automations'),
          apiFetch<any>('/ai-agent/config'),
          apiFetch<any[]>('/ai-agent/knowledge'),
          apiFetch<any[]>('/connectors'),
          apiFetch<any[]>('/whatsapp/accounts'),
          apiFetch<any[]>('/bot-flows'),
          apiFetch<any[]>('/inbox/quick-replies'),
          apiFetch<any>('/auth/me'),
          apiFetch<any>('/talknex/config'),
        ]);

      if (rulesRes.status === 'fulfilled' && Array.isArray(rulesRes.value)) {
        setRules(rulesRes.value);
      }
      if (aiRes.status === 'fulfilled' && aiRes.value) {
        const c = aiRes.value;
        setAiEnabled(Boolean(c.isEnabled));
        setAiProviderMode(c.providerMode || 'TALKNEX_BRAIN');
        setAiEndpointUrl(c.endpointUrl || '');
        setAiHasApiKey(Boolean(c.hasApiKey));
        setAiHasWebhookSecret(Boolean(c.hasWebhookSecret));
        setAiModelName(c.modelName || 'convoza-llm-v1');
        setAiTemperature(Number(c.temperature ?? 0.3));
        if (c.systemPrompt) setAiSystemPrompt(c.systemPrompt);
        if (Array.isArray(c.handoffKeywords)) {
          setAiHandoffKeywords(c.handoffKeywords.join(', '));
        }
        if (c.handoffMessage) setAiHandoffMessage(c.handoffMessage);
        setAiTotalReplies(Number(c.totalRepliesCount || 0));
      }
      if (tnRes.status === 'fulfilled' && tnRes.value) {
        const tn = tnRes.value;
        const linked = Boolean(tn.configured && tn.enabled);
        setTalknexLinked(linked);
        setTalknexDefaultAgentId(tn.defaultAgentId || '');
        setTalknexDefaultAgentName(tn.defaultAgentName || '');
        if (linked) {
          void loadTalkNexStudio(tn.defaultAgentId || undefined);
        } else {
          setTalknexAgents([]);
          setTalknexDocs([]);
        }
      }
      if (kbRes.status === 'fulfilled' && Array.isArray(kbRes.value)) {
        setSnippets(kbRes.value);
      }
      if (connRes.status === 'fulfilled' && Array.isArray(connRes.value)) {
        setConnectors(connRes.value);
      }
      if (accRes.status === 'fulfilled' && Array.isArray(accRes.value)) {
        const flat = accRes.value.flatMap((a: any) => a?.phoneNumbers || []);
        setPhones(flat);
        if (flat[0]) setConnPhoneId((prev) => prev || flat[0].phoneNumberId);
      }
      if (bfRes.status === 'fulfilled' && Array.isArray(bfRes.value)) {
        setBotFlows(bfRes.value);
      }
      if (qrRes.status === 'fulfilled' && Array.isArray(qrRes.value)) {
        setQuickReplies(qrRes.value);
      }

      const memberships: any[] =
        meRes.status === 'fulfilled' && Array.isArray(meRes.value?.memberships)
          ? meRes.value.memberships
          : [];
      const activeOrgId =
        memberships.find((m) => m.organization?.id === storedOrgId)?.organization?.id ||
        memberships[0]?.organization?.id ||
        storedOrgId;
      if (activeOrgId) {
        setOrgId(activeOrgId);
        const orgData = await apiFetch<any>(`/organizations/${activeOrgId}`).catch(() => null);
        if (orgData) {
          setAssignmentMode(orgData.inboxAssignmentMode || 'MANUAL');
          setCsatEnabled(Boolean(orgData.csatEnabled));
          if (orgData.csatPromptText) setCsatPromptText(orgData.csatPromptText);
          const bh = orgData.businessHoursConfig || {};
          setBhEnabled(Boolean(bh.enabled));
          if (bh.startHour !== undefined) setBhStartHour(Number(bh.startHour));
          if (bh.endHour !== undefined) setBhEndHour(Number(bh.endHour));
          if (bh.awayMessage) setBhAwayMessage(String(bh.awayMessage));
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load automation studio');
    } finally {
      setLoading(false);
    }
  }, [loadTalkNexStudio]);

  const handleToggleAiInstant = async (nextEnabled: boolean) => {
    setTogglingAi(true);
    setErrorMsg(null);
    setMessage(null);
    const prevEnabled = aiEnabled;
    setAiEnabled(nextEnabled);
    try {
      await apiFetch('/ai-agent/config', {
        method: 'PUT',
        body: JSON.stringify({
          isEnabled: nextEnabled,
          providerMode: aiProviderMode || 'TALKNEX_BRAIN',
        }),
      });
      setMessage(
        nextEnabled
          ? 'TalkNex AI Chatbot is now ON for WhatsApp messages!'
          : 'AI Chatbot paused. Your team can reply manually in Shared Team Inbox.'
      );
    } catch (err: any) {
      setAiEnabled(prevEnabled);
      setErrorMsg(err.message || 'Could not update AI Chatbot status');
    } finally {
      setTogglingAi(false);
    }
  };

  const handleAutoProvisionTalkNex = async () => {
    setProvisioningTalknex(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const res = await apiFetch<any>('/talknex/auto-provision', {
        method: 'POST',
        body: '{}',
      });
      setTalknexLinked(true);
      setAiEnabled(true);
      setAiProviderMode('TALKNEX_BRAIN');
      setShowManualPairForm(false);
      await loadAll();
      setMessage(
        `TalkNex AI is now active with ${res?.defaultAgentName || 'your AI Assistant'}! Add your business info below and test a reply right away.`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to activate TalkNex AI automatically.');
    } finally {
      setProvisioningTalknex(false);
    }
  };

  const handleManualPairTalkNex = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTalknexOrgId.trim() || !manualPairingKey.trim()) return;
    setSavingManualPair(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch('/talknex/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          talknexOrgId: manualTalknexOrgId.trim(),
          bridgeSecret: manualPairingKey.trim(),
        }),
      });
      await apiFetch('/ai-agent/config', {
        method: 'PUT',
        body: JSON.stringify({
          isEnabled: true,
          providerMode: 'TALKNEX_BRAIN',
        }),
      });
      setManualPairingKey('');
      setShowManualPairForm(false);
      await loadAll();
      setMessage('Your existing TalkNex account is now linked and active for WhatsApp Chat!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not link TalkNex account. Check your Workspace ID and Pairing Key.');
    } finally {
      setSavingManualPair(false);
    }
  };

  const handleSwitchTalkNexAgent = async (agentId: string) => {
    if (!agentId) return;
    setSwitchingAgent(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const res = await apiFetch<any>('/talknex/default-agent', {
        method: 'PUT',
        body: JSON.stringify({ agentId }),
      });
      setTalknexDefaultAgentId(res?.defaultAgentId || agentId);
      setTalknexDefaultAgentName(res?.defaultAgentName || '');
      await loadTalkNexStudio(agentId);
      setMessage(`Switched active AI Assistant to ${res?.defaultAgentName || 'selected assistant'} for both Chat & Voice.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not switch AI Assistant');
    } finally {
      setSwitchingAgent(false);
    }
  };

  const handleAddTalkNexDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocContent.trim()) return;
    setAddingTalknexDoc(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch('/talknex/agent-studio/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          agentId: talknexDefaultAgentId || undefined,
          title: newDocTitle.trim(),
          content: newDocContent.trim(),
          sourceType: 'TEXT',
        }),
      });
      setNewDocTitle('');
      setNewDocContent('');
      setShowAddDocForm(false);
      await loadTalkNexStudio(talknexDefaultAgentId || undefined);
      setMessage('Training doc saved! Both your WhatsApp Chatbot and Voice Assistant know it right now.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not save training document');
    } finally {
      setAddingTalknexDoc(false);
    }
  };

  const handleDeleteTalkNexDoc = async (docId: string, title: string) => {
    if (!window.confirm(`Remove "${title}" from your AI training docs?`)) return;
    setDeletingTalknexDocId(docId);
    setErrorMsg(null);
    try {
      await apiFetch(`/talknex/agent-studio/knowledge/${docId}`, { method: 'DELETE' });
      setTalknexDocs((prev) => prev.filter((d) => d.id !== docId));
      setMessage(`Removed "${title}" from your AI training docs.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not remove training document');
    } finally {
      setDeletingTalknexDocId(null);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleRule = async (rule: AutomationRuleItem) => {
    setBusyId(rule.id);
    setErrorMsg(null);
    setMessage(null);
    const endpoint = rule.isActive
      ? `/automations/${rule.id}/deactivate`
      : `/automations/${rule.id}/activate`;
    try {
      await apiFetch(endpoint, { method: 'POST', body: '{}' });
      await loadAll();
      setMessage(`Automation "${rule.name}" ${rule.isActive ? 'paused' : 'activated'}.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update automation state');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async (rule: AutomationRuleItem) => {
    if (!window.confirm(`Delete automation rule "${rule.name}"?`)) return;
    setBusyId(rule.id);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch(`/automations/${rule.id}`, { method: 'DELETE' });
      await loadAll();
      setMessage(`Automation "${rule.name}" deleted.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete automation rule');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMessage(null);

    const conditions =
      triggerType === 'KEYWORD_DETECTED' && keyword.trim()
        ? [{ field: 'body', operator, value: keyword.trim() }]
        : [];

    const actions: Array<{ type: ValidActionType; config: Record<string, any> }> = [];

    if (actionType === 'SEND_TEXT_MESSAGE') {
      actions.push({ type: 'SEND_TEXT_MESSAGE', config: { text: responseText.trim() } });
    } else if (actionType === 'ADD_TAG') {
      actions.push({ type: 'ADD_TAG', config: { tagName: tagName.trim() } });
    } else if (actionType === 'ASSIGN_AGENT') {
      actions.push({ type: 'ASSIGN_AGENT', config: {} });
    } else if (actionType === 'RESOLVE_CONVERSATION') {
      actions.push({ type: 'RESOLVE_CONVERSATION', config: {} });
    }

    if (actionType !== 'ADD_TAG' && alsoAddTag.trim()) {
      actions.push({ type: 'ADD_TAG', config: { tagName: alsoAddTag.trim() } });
    }

    setIsCreating(true);
    try {
      await apiFetch('/automations', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          trigger: triggerType,
          conditions,
          actions,
          isActive: true,
        }),
      });

      setShowAddModal(false);
      setName('');
      setDescription('');
      setKeyword('');
      setResponseText('');
      setTagName('');
      setAlsoAddTag('');
      setMessage('Automation rule created and activated!');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create automation rule');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const payload: Record<string, any> = {
        isEnabled: aiEnabled,
        providerMode: aiProviderMode,
        endpointUrl: aiEndpointUrl.trim(),
        modelName: aiModelName.trim() || 'convoza-llm-v1',
        temperature: Number(aiTemperature),
        systemPrompt: aiSystemPrompt.trim(),
        handoffKeywords: aiHandoffKeywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        handoffMessage: aiHandoffMessage.trim(),
      };
      if (aiApiKey.trim()) payload.apiKey = aiApiKey.trim();
      if (aiWebhookSecret.trim()) payload.webhookSecret = aiWebhookSecret.trim();

      await apiFetch('/ai-agent/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setAiApiKey('');
      setAiWebhookSecret('');
      await loadAll();
      setMessage('AI Chatbot settings saved securely!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save AI Chatbot settings');
    } finally {
      setSavingAi(false);
    }
  };

  const handleTestAiReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    setTestingAi(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/ai-agent/test-reply', {
        method: 'POST',
        body: JSON.stringify({ message: testPrompt.trim() }),
      });
      setTestResponse(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'AI test reply failed');
    } finally {
      setTestingAi(false);
    }
  };

  const handleAddKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbContent.trim()) return;
    setAddingKb(true);
    setErrorMsg(null);
    try {
      await apiFetch('/ai-agent/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          title: kbTitle.trim(),
          category: kbCategory,
          content: kbContent.trim(),
        }),
      });
      setKbTitle('');
      setKbContent('');
      await loadAll();
      setMessage('Knowledge Base snippet added for AI grounding!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to add Knowledge Base snippet');
    } finally {
      setAddingKb(false);
    }
  };

  const handleDeleteKnowledge = async (id: string) => {
    try {
      await apiFetch(`/ai-agent/knowledge/${id}`, { method: 'DELETE' });
      setSnippets((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete snippet');
    }
  };

  const handleCreateConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connPhoneId) {
      setErrorMsg('Connect a WhatsApp phone number first before creating a store/ERP connector.');
      return;
    }
    setCreatingConnector(true);
    setErrorMsg(null);
    try {
      await apiFetch('/connectors', {
        method: 'POST',
        body: JSON.stringify({
          provider: connProvider,
          name: connName.trim(),
          phoneNumberId: connPhoneId,
          secret: connSecret.trim() || undefined,
        }),
      });
      setShowConnectorModal(false);
      setConnSecret('');
      await loadAll();
      setMessage('Store / ERP Connector created! Copy its unique connection link below.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create connector');
    } finally {
      setCreatingConnector(false);
    }
  };

  const handleTestConnector = async (id: string) => {
    setTestingConnectorId(id);
    setErrorMsg(null);
    setMessage(null);
    try {
      const res = await apiFetch<any>(`/connectors/${id}/test`, {
        method: 'POST',
        body: '{}',
      });
      await loadAll();
      setMessage(
        `Simulated ${res?.eventKind || 'event'} cleanly! Message queued/dispatched to ${res?.contactPhone || 'test contact'}.`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Connector test event failed');
    } finally {
      setTestingConnectorId(null);
    }
  };

  const handleDeleteConnector = async (id: string, label: string) => {
    if (!window.confirm(`Delete connector "${label}"?`)) return;
    try {
      await apiFetch(`/connectors/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete connector');
    }
  };

  const handleCreateBotFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingBotFlow(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const nodes = bfSteps.map((st, idx) => {
        const nodeId = `step_${idx + 1}`;
        const nextNodeId = idx + 1 < bfSteps.length ? `step_${idx + 2}` : undefined;
        const buttons =
          st.type === 'BUTTON_PROMPT'
            ? st.buttonsCsv
                .split(',')
                .map((b) => b.trim())
                .filter(Boolean)
                .slice(0, 3)
                .map((title, bi) => ({ id: `btn_${idx + 1}_${bi + 1}`, title: title.slice(0, 20) }))
            : undefined;

        return {
          id: nodeId,
          type: st.type,
          bodyText: st.body.trim(),
          ...(buttons ? { buttons } : {}),
          ...(st.captureFieldKey.trim() ? { attributeKey: st.captureFieldKey.trim() } : {}),
          ...(st.type === 'RAZORPAY_LINK'
            ? { paymentAmountInr: Number(st.paymentAmountInr) || 500, paymentDescription: bfName.trim() }
            : {}),
          ...(nextNodeId ? { nextNodeId } : {}),
        };
      });

      await apiFetch('/bot-flows', {
        method: 'POST',
        body: JSON.stringify({
          name: bfName.trim(),
          triggerKeywords: bfKeywords
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
          matchMode: 'CONTAINS',
          entryNodeId: 'step_1',
          nodes,
          isActive: true,
        }),
      });
      setShowBotFlowModal(false);
      setBfName('');
      setMessage('Multi-step interactive chatbot flow published!');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create interactive bot flow');
    } finally {
      setCreatingBotFlow(false);
    }
  };

  const handleToggleBotFlow = async (flow: any) => {
    try {
      await apiFetch(`/bot-flows/${flow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !flow.isActive }),
      });
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update bot flow');
    }
  };

  const handleDeleteBotFlow = async (flow: any) => {
    if (!window.confirm(`Delete interactive flow "${flow.name}"?`)) return;
    try {
      await apiFetch(`/bot-flows/${flow.id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete bot flow');
    }
  };

  const handleSaveInboxOps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingInboxOps(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await apiFetch(`/organizations/${orgId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          inboxAssignmentMode: assignmentMode,
          businessHoursConfig: {
            enabled: bhEnabled,
            startHour: Number(bhStartHour),
            endHour: Number(bhEndHour),
            workDays: [1, 2, 3, 4, 5, 6],
            awayMessage: bhAwayMessage.trim(),
          },
          csatEnabled,
          csatPromptText: csatPromptText.trim(),
        }),
      });
      setMessage('Inbox assignment routing, business hours & CSAT survey settings saved!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save inbox routing settings');
    } finally {
      setSavingInboxOps(false);
    }
  };

  const handleAddQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingQr(true);
    setErrorMsg(null);
    try {
      await apiFetch('/inbox/quick-replies', {
        method: 'POST',
        body: JSON.stringify({
          shortcut: qrShortcut.trim().replace(/^\//, ''),
          title: qrTitle.trim(),
          body: qrBody.trim(),
        }),
      });
      setQrShortcut('');
      setQrTitle('');
      setQrBody('');
      setMessage('Saved /quick-reply shortcut for Shared Inbox!');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save quick reply');
    } finally {
      setAddingQr(false);
    }
  };

  const handleDeleteQuickReply = async (id: string) => {
    try {
      await apiFetch(`/inbox/quick-replies/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete quick reply');
    }
  };

  const totalExecutions = rules.reduce(
    (sum, r) => sum + Number(r.executionCount ?? r._count?.executions ?? 0),
    0
  );
  const activeCount = rules.filter((r) => r.isActive).length;

  return (
    <div className="space-y-7 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              AI Chatbot &amp; Automations
            </h1>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                aiEnabled
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {aiEnabled
                ? aiProviderMode === 'TALKNEX_BRAIN'
                  ? 'TalkNex AI Active'
                  : 'AI Replies Active'
                : 'TalkNex AI Ready'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Powered by TalkNex AI by default — train your assistant once to answer both WhatsApp Chats and Voice Calls.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAll}
            aria-label="Refresh AI Chatbot & Automations"
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          {sectionTab === 'flows' && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Create Rule Flow
            </button>
          )}

          {sectionTab === 'bot-flows' && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowBotFlowModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> New Interactive Bot Flow
            </button>
          )}

          {sectionTab === 'connectors' && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowConnectorModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Add Store / ERP Connector
            </button>
          )}
        </div>
      </div>

      {/* 5 Streamlined Navigation Tabs — AI Chatbot First */}
      <div className="inline-flex p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs gap-1.5 overflow-x-auto max-w-full">
        {(
          [
            {
              id: 'ai-agent',
              label: `AI Chatbot (${aiEnabled ? 'Active' : 'Off'})`,
              icon: Bot,
            },
            { id: 'flows', label: `Rule Flows (${rules.length})`, icon: Zap },
            { id: 'bot-flows', label: `Interactive Bot Flows (${botFlows.length})`, icon: GitBranch },
            {
              id: 'inbox-ops',
              label: `Inbox Routing & Shortcuts (${quickReplies.length})`,
              icon: Headphones,
            },
            { id: 'connectors', label: `Store & ERP Connectors (${connectors.length})`, icon: Plug },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = sectionTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                active ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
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

      {/* TAB 1: RULE FLOWS */}
      {sectionTab === 'flows' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                Rule Executions
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900">
                {totalExecutions.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                Automated triggers fired
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                Active Rule Flows
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-600">
                {activeCount} / {rules.length}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                Keyword &amp; event rules
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                AI Auto-Replies
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900">
                {aiTotalReplies.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                24h free service window
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <div className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                Store Connectors
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900">{connectors.length}</div>
              <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                Shopify • ERP • IndiaMART
              </div>
            </div>
          </div>

          {loading && rules.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span>Loading automation flows...</span>
            </div>
          ) : rules.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <Bot className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                No Automation Rules Configured Yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create your first keyword responder, welcome message flow, or automatic agent assignment rule.
              </p>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create First Automation
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {rules.map((rule) => {
                const busy = busyId === rule.id;
                const execs = Number(rule.executionCount ?? rule._count?.executions ?? 0);
                return (
                  <div
                    key={rule.id}
                    className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs hover:shadow-md transition-all duration-200"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold ${
                            rule.isActive
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Bot className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-black text-slate-900 tracking-tight">
                              {rule.name}
                            </h3>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                rule.isActive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {rule.isActive ? 'ACTIVE' : 'PAUSED'}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {rule.description ? `${rule.description} • ` : ''}Created{' '}
                            {new Date(rule.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleRule(rule)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer ${
                            rule.isActive
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20'
                          }`}
                        >
                          {busy ? 'Updating...' : rule.isActive ? 'Pause Flow' : 'Activate Flow'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteRule(rule)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
                          title="Delete automation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 md:grid-cols-11 gap-3 items-center text-xs">
                      <div className="md:col-span-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                        <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                          <Zap className="w-3.5 h-3.5 text-amber-500" /> Trigger Event
                        </div>
                        <div className="font-bold text-slate-900">
                          {formatAutomationTriggerLabel(rule.trigger)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {summarizeConditions(rule)}
                        </div>
                      </div>

                      <div className="md:col-span-1 flex justify-center text-slate-400">
                        <ArrowRight className="w-5 h-5 hidden md:block" />
                        <span className="block md:hidden text-center text-xs font-bold">↓</span>
                      </div>

                      <div className="md:col-span-6 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-1">
                        <div className="flex items-center gap-1.5 text-emerald-800 font-bold uppercase text-[10px] tracking-wider">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Automated Action
                        </div>
                        <div className="font-bold text-emerald-950 break-words">
                          {summarizeActions(rule)}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Executed {execs.toLocaleString()} time(s)
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 1B: MULTI-STEP INTERACTIVE BOT FLOWS */}
      {sectionTab === 'bot-flows' && (
        <div className="space-y-4">
          {botFlows.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <GitBranch className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                Build Multi-Step Interactive WhatsApp Flows
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                Guide customers through reply buttons, capture answers (city, budget, plan) straight into contact attributes, send in-chat payment links, and hand off warm leads to your team.
              </p>
              <button
                type="button"
                onClick={() => setShowBotFlowModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Build First Interactive Flow
              </button>
            </div>
          ) : (
            botFlows.map((bf) => (
              <div
                key={bf.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-black text-slate-900">{bf.name}</h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        bf.isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {bf.isActive ? 'ACTIVE' : 'PAUSED'}
                    </span>
                    <span className="text-[10px] font-mono bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-md">
                      Triggers: {(bf.triggerKeywords || []).join(', ') || 'Any'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {Array.isArray(bf.nodes) ? bf.nodes.length : 0} interactive step(s) •{' '}
                    <strong>{bf.triggeredCount || 0}</strong> triggered •{' '}
                    <strong>{bf.completedCount || 0}</strong> completed
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleBotFlow(bf)}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {bf.isActive ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBotFlow(bf)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3B: SHARED INBOX ROUTING, BUSINESS HOURS, CSAT & /QUICK-REPLIES */}
      {sectionTab === 'inbox-ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
          <form
            onSubmit={handleSaveInboxOps}
            className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5"
          >
            <div>
              <h2 className="text-base font-black text-slate-900">
                Agent Assignment, Business Hours &amp; CSAT
              </h2>
              <p className="text-slate-500 mt-0.5">
                Automate how incoming customer chats are distributed and rated across your team
              </p>
            </div>

            <div>
              <label className="block font-bold uppercase text-slate-700 mb-1.5">
                Auto-Assignment Routing Mode
              </label>
              <select
                value={assignmentMode}
                onChange={(e) => setAssignmentMode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
              >
                <option value="MANUAL">Manual — Unassigned queue until an agent replies</option>
                <option value="ROUND_ROBIN">Round-Robin — Rotate evenly across active agents</option>
                <option value="LEAST_BUSY">Least-Busy — Route to agent with fewest open chats</option>
              </select>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-black text-slate-900">
                  Out-of-Office Auto-Reply Outside Business Hours
                </span>
                <input
                  type="checkbox"
                  checked={bhEnabled}
                  onChange={(e) => setBhEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
              </label>

              {bhEnabled && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Open Hour (0-23)</label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={bhStartHour}
                        onChange={(e) => setBhStartHour(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Close Hour (1-24)</label>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={bhEndHour}
                        onChange={(e) => setBhEndHour(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Away Message</label>
                    <textarea
                      rows={2}
                      value={bhAwayMessage}
                      onChange={(e) => setBhAwayMessage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-black text-slate-900">
                  Send 1-Tap CSAT Rating Buttons When Chat is Resolved
                </span>
                <input
                  type="checkbox"
                  checked={csatEnabled}
                  onChange={(e) => setCsatEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
              </label>
              {csatEnabled && (
                <input
                  type="text"
                  value={csatPromptText}
                  onChange={(e) => setCsatPromptText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={savingInboxOps}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {savingInboxOps ? 'Saving...' : 'Save Inbox Routing & CSAT'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleAddQuickReply}
              className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-3"
            >
              <h2 className="text-base font-black text-slate-900">
                Canned <code>/quick-reply</code> Shortcuts
              </h2>
              <p className="text-slate-500">
                Agents type <code>/</code> in Shared Inbox to insert saved answers in 1 click.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Slash Shortcut
                  </label>
                  <input
                    type="text"
                    required
                    value={qrShortcut}
                    onChange={(e) => setQrShortcut(e.target.value)}
                    placeholder="e.g. upi"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={qrTitle}
                    onChange={(e) => setQrTitle(e.target.value)}
                    placeholder="UPI Payment Info"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Message Text
                </label>
                <textarea
                  rows={2}
                  required
                  value={qrBody}
                  onChange={(e) => setQrBody(e.target.value)}
                  placeholder="You can complete your payment securely via our official UPI / Card link."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="submit"
                disabled={addingQr}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
              >
                {addingQr ? 'Saving...' : 'Save /Quick-Reply Shortcut'}
              </button>
            </form>

            <div className="space-y-2.5">
              {quickReplies.map((q) => (
                <div
                  key={q.id}
                  className="p-4 bg-white rounded-2xl border border-slate-200 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        /{q.shortcut}
                      </span>
                      <span className="font-bold text-slate-900">{q.title}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{q.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuickReply(q.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: TALKNEX-FIRST AI CHATBOT (UNIFIED CHAT + VOICE BRAIN) */}
      {sectionTab === 'ai-agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Clean 1-Switch Control + Unified Business Training Docs */}
          <div className="lg:col-span-7 space-y-5 text-xs">
            {!talknexLinked && aiProviderMode === 'TALKNEX_BRAIN' ? (
              <div className="bg-white rounded-3xl border border-emerald-200 p-6 sm:p-8 shadow-xs space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 mb-1.5">
                      Built-in TalkNex AI
                    </span>
                    <h2 className="text-lg font-black text-slate-900">
                      AI WhatsApp Autopilot
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Turn on your built-in TalkNex AI Assistant in one click. Add your business info once and let it answer WhatsApp chats and voice calls automatically in English, Hindi, Hinglish, and Gujarati.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={provisioningTalknex}
                    onClick={handleAutoProvisionTalkNex}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-60 transition"
                  >
                    {provisioningTalknex ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {provisioningTalknex
                        ? 'Setting up your TalkNex AI...'
                        : 'Activate TalkNex AI (1-Click Setup)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowManualPairForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-bold cursor-pointer transition"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Already have a TalkNex account? Link manually</span>
                  </button>
                </div>

                {showManualPairForm && (
                  <form
                    onSubmit={handleManualPairTalkNex}
                    autoComplete="off"
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="font-black text-slate-800">Link Existing TalkNex Workspace</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          TalkNex Workspace ID
                        </label>
                        <input
                          type="text"
                          name="convoza_talknex_org_id"
                          autoComplete="off"
                          required
                          value={manualTalknexOrgId}
                          onChange={(e) => setManualTalknexOrgId(e.target.value)}
                          placeholder="Paste your TalkNex Workspace ID"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          Pairing Key
                        </label>
                        <div className="relative">
                          <input
                            type={showManualPairingKey ? 'text' : 'password'}
                            name="convoza_talknex_pairing_key"
                            autoComplete="new-password"
                            required
                            value={manualPairingKey}
                            onChange={(e) => setManualPairingKey(e.target.value)}
                            placeholder="Paste your Pairing Key"
                            className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowManualPairingKey((v) => !v)}
                            aria-label="Toggle pairing key visibility"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {showManualPairingKey ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={savingManualPair}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingManualPair && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Connect Account &amp; Turn On AI</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <>
                {/* Card 1: Clean 1-Switch TalkNex AI Hero Card */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-black text-slate-900">
                          AI WhatsApp Autopilot
                        </h2>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            aiProviderMode === 'TALKNEX_BRAIN'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          <Sparkles className="w-3 h-3" />
                          {aiProviderMode === 'TALKNEX_BRAIN'
                            ? 'TalkNex AI Connected'
                            : formatAiEngineLabel(aiProviderMode)}
                        </span>
                      </div>
                      <p className="text-slate-500">
                        Automatically replies to incoming WhatsApp messages using your shared business knowledge.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={aiEnabled}
                      aria-label="Toggle AI WhatsApp Autopilot"
                      disabled={togglingAi}
                      onClick={() => handleToggleAiInstant(!aiEnabled)}
                      className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl border font-black transition shrink-0 cursor-pointer disabled:opacity-60 ${
                        aiEnabled
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20 hover:bg-emerald-700'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          aiEnabled ? 'bg-white' : 'bg-slate-400'
                        }`}
                      />
                      <span>
                        {togglingAi
                          ? 'Updating...'
                          : aiEnabled
                            ? 'AI Replies ON'
                            : 'AI Replies OFF'}
                      </span>
                    </button>
                  </div>

                  {/* Active TalkNex Assistant Row */}
                  {talknexLinked && aiProviderMode === 'TALKNEX_BRAIN' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Active TalkNex AI Assistant (Chat + Voice)
                        </div>
                        {talknexAgents.length > 1 ? (
                          <select
                            aria-label="Select active TalkNex AI Assistant"
                            disabled={switchingAgent}
                            value={talknexDefaultAgentId}
                            onChange={(e) => handleSwitchTalkNexAgent(e.target.value)}
                            className="w-full sm:max-w-sm px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                          >
                            {talknexAgents.map((ag) => (
                              <option key={ag.id} value={ag.id}>
                                {ag.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="text-sm font-black text-slate-900 truncate">
                            {talknexDefaultAgentName || 'TalkNex AI Assistant'}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setStudioDrawerOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold shrink-0 cursor-pointer transition"
                      >
                        <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Voice &amp; Prompt Settings</span>
                      </button>
                    </div>
                  )}

                  {/* Quick Status Strip */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
                    <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                      {talknexDocs.length} Training {talknexDocs.length === 1 ? 'Doc' : 'Docs'} Synced
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80">
                      {aiTotalReplies.toLocaleString()} AI Replies Sent
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80">
                      Auto Hindi • Hinglish • Gujarati • English
                    </span>
                  </div>
                </div>

                {/* Card 2: Unified Business Training Docs (Shared by WhatsApp Chat & Voice Calls) */}
                {talknexLinked && aiProviderMode === 'TALKNEX_BRAIN' && (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-emerald-600" />
                          <h3 className="text-base font-black text-slate-900">
                            Business Training Docs
                          </h3>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Chat + Voice
                          </span>
                        </div>
                        <p className="text-slate-500 mt-0.5">
                          Add pricing, FAQs, or policies once — both your WhatsApp Chatbot and Voice Calls answer from here.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowAddDocForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 cursor-pointer transition"
                      >
                        {showAddDocForm ? (
                          <>
                            <X className="w-3.5 h-3.5" />
                            <span>Close</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Training Doc</span>
                          </>
                        )}
                      </button>
                    </div>

                    {showAddDocForm && (
                      <form
                        onSubmit={handleAddTalkNexDoc}
                        autoComplete="off"
                        className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3"
                      >
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Topic / Document Title
                          </label>
                          <input
                            type="text"
                            required
                            value={newDocTitle}
                            onChange={(e) => setNewDocTitle(e.target.value)}
                            placeholder="e.g. Service Pricing, Delivery & Refund Policy"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Business Facts, Pricing, or FAQs
                          </label>
                          <textarea
                            rows={4}
                            required
                            value={newDocContent}
                            onChange={(e) => setNewDocContent(e.target.value)}
                            placeholder="Paste exact prices, timings, offers, or answers your AI should share with customers..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white leading-relaxed"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddDocForm(false)}
                            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={addingTalknexDoc}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            {addingTalknexDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>{addingTalknexDoc ? 'Training AI...' : 'Save & Train AI'}</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {loadingTalknexStudio && talknexDocs.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        <span>Loading your synced training documents...</span>
                      </div>
                    ) : talknexDocs.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                        <BookOpen className="w-7 h-7 text-emerald-600 mx-auto" />
                        <div className="text-sm font-black text-slate-900">
                          No Business Training Docs Yet
                        </div>
                        <p className="text-slate-500 max-w-md mx-auto">
                          Add your pricing, services, or FAQs so TalkNex AI gives exact, accurate answers on WhatsApp.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAddDocForm(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Your First Training Doc</span>
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 overflow-hidden">
                        {talknexDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="px-4 py-3 bg-white hover:bg-slate-50/70 flex items-center justify-between gap-3 transition"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{doc.title}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {doc.status === 'READY' ? 'Ready' : doc.status}
                                </span>
                                <span>•</span>
                                <span>
                                  {doc.chunkCount || 1}{' '}
                                  {(doc.chunkCount || 1) === 1 ? 'section' : 'sections'} indexed
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={deletingTalknexDocId === doc.id}
                              onClick={() => handleDeleteTalkNexDoc(doc.id, doc.title)}
                              aria-label={`Remove ${doc.title}`}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {deletingTalknexDocId === doc.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Column: Live AI Reply Playground */}
          <div className="lg:col-span-5 lg:sticky lg:top-6 bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-black">Live AI Reply Playground</h3>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Ask any customer question to preview how your AI replies on WhatsApp using your training docs and live store lookups.
            </p>

            <form onSubmit={handleTestAiReply} className="space-y-3">
              <textarea
                rows={3}
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Ask a sample customer question..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <button
                type="submit"
                disabled={testingAi}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {testingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Test AI Reply</span>
              </button>
            </form>

            {testResponse && (
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-medium text-emerald-400">
                  <span>AI Brain: {formatAiEngineLabel(testResponse.providerUsed)}</span>
                  <span>{testResponse.latencyMs}ms</span>
                </div>
                <p className="text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {testResponse.reply}
                </p>
                {Array.isArray(testResponse.matchedSnippets) &&
                  testResponse.matchedSnippets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {testResponse.matchedSnippets.slice(0, 3).map((src: string, idx: number) => (
                        <span
                          key={`${src}-${idx}`}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                        >
                          Source: {src}
                        </span>
                      ))}
                    </div>
                  )}
                {testResponse.handoffTriggered && (
                  <div className="text-[10px] font-bold text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-lg border border-amber-500/30">
                    Human Handoff Triggered ({testResponse.handoffReason})
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Section 1: Live Store & Order Lookups */}
          <div className="lg:col-span-12">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowLookupTools((v) => !v)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <Plug className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-slate-900">
                      Live Order &amp; Store Lookups
                    </div>
                    <div className="text-xs text-slate-500">
                      Optional — connect Shopify, WooCommerce, or your CRM so your AI checks live order status during chats and calls.
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 shrink-0">
                  <span>{showLookupTools ? 'Hide' : 'Configure'}</span>
                  {showLookupTools ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {showLookupTools && (
                <div className="px-6 pb-6 border-t border-slate-100 pt-5">
                  <TalkNexLookupToolsCard />
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Section 2: Advanced Settings (Collapsed by Default) */}
          <div className="lg:col-span-12">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setShowAdvancedAi((v) => !v)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    <Sliders className="w-4 h-4 text-slate-600" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-slate-900">
                      Advanced Settings
                    </div>
                    <div className="text-xs text-slate-500">
                      Human handoff keywords, custom AI engine override, and fallback options.
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 shrink-0">
                  <span>{showAdvancedAi ? 'Hide' : 'Expand'}</span>
                  {showAdvancedAi ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {showAdvancedAi && (
                <div className="px-6 pb-6 border-t border-slate-100 pt-5 space-y-6">
                  <form
                    onSubmit={handleSaveAiConfig}
                    autoComplete="off"
                    className="space-y-5"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                          Human Handoff Keywords (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={aiHandoffKeywords}
                          onChange={(e) => setAiHandoffKeywords(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                        />
                      </div>

                      <div>
                        <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                          Handoff Escalation Message
                        </label>
                        <input
                          type="text"
                          value={aiHandoffMessage}
                          onChange={(e) => setAiHandoffMessage(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1.5">
                        AI Assistant Engine (Default: TalkNex AI)
                      </label>
                      <select
                        value={aiProviderMode}
                        onChange={(e) => setAiProviderMode(e.target.value as any)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                      >
                        <option value="TALKNEX_BRAIN">
                          TalkNex Unified AI Brain (Default — Shared Chat + Voice Knowledge &amp; Live Order Lookups)
                        </option>
                        <option value="PLATFORM_DEFAULT">
                          Standard CONVOZA Knowledge Responder
                        </option>
                        <option value="OPENAI_COMPATIBLE">
                          Connect Your Own AI Assistant (Custom Link)
                        </option>
                        <option value="CUSTOM_WEBHOOK">
                          Custom Business System Connection
                        </option>
                      </select>
                    </div>

                    {aiProviderMode !== 'PLATFORM_DEFAULT' && aiProviderMode !== 'TALKNEX_BRAIN' && (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div>
                          <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                            Custom AI Service Link (HTTPS required)
                          </label>
                          <input
                            type="url"
                            name="convoza_ai_endpoint_url"
                            autoComplete="off"
                            required
                            value={aiEndpointUrl}
                            onChange={(e) => setAiEndpointUrl(e.target.value)}
                            placeholder={
                              aiProviderMode === 'OPENAI_COMPATIBLE'
                                ? 'https://llm.yourdomain.com/v1/chat/completions'
                                : 'https://llm.yourdomain.com/convoza/webhook'
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                              Access Key {aiHasApiKey ? '(Saved — leave blank to keep)' : ''}
                            </label>
                            <div className="relative">
                              <input
                                type={showAiApiKey ? 'text' : 'password'}
                                name="convoza_ai_api_key"
                                autoComplete="new-password"
                                value={aiApiKey}
                                onChange={(e) => setAiApiKey(e.target.value)}
                                placeholder={aiHasApiKey ? '••••••••••••' : 'sk-...'}
                                className="w-full pl-3.5 pr-9 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => setShowAiApiKey((v) => !v)}
                                aria-label="Toggle access key visibility"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showAiApiKey ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {aiProviderMode === 'OPENAI_COMPATIBLE' ? (
                            <div>
                              <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                                AI Model Name
                              </label>
                              <input
                                type="text"
                                value={aiModelName}
                                onChange={(e) => setAiModelName(e.target.value)}
                                placeholder="convoza-llm-v1"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                              />
                            </div>
                          ) : (
                            <div>
                              <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                                Security Signing Key {aiHasWebhookSecret ? '(Saved)' : ''}
                              </label>
                              <div className="relative">
                                <input
                                  type={showAiSecret ? 'text' : 'password'}
                                  name="convoza_ai_webhook_secret"
                                  autoComplete="new-password"
                                  value={aiWebhookSecret}
                                  onChange={(e) => setAiWebhookSecret(e.target.value)}
                                  placeholder={aiHasWebhookSecret ? '••••••••••••' : 'whsec_...'}
                                  className="w-full pl-3.5 pr-9 py-2.5 rounded-xl border border-slate-300 bg-white font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowAiSecret((v) => !v)}
                                  aria-label="Toggle signing key visibility"
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  {showAiSecret ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {aiProviderMode !== 'TALKNEX_BRAIN' && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                            Custom Persona &amp; Guardrail Instructions
                          </label>
                          <textarea
                            rows={3}
                            value={aiSystemPrompt}
                            onChange={(e) => setAiSystemPrompt(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 leading-relaxed"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase text-slate-700 tracking-wider mb-1">
                            Creativity ({aiTemperature})
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="1.5"
                            value={aiTemperature}
                            onChange={(e) => setAiTemperature(Number(e.target.value))}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={savingAi}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        {savingAi && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Save Advanced Settings</span>
                      </button>

                      {aiProviderMode !== 'TALKNEX_BRAIN' && (
                        <button
                          type="button"
                          onClick={() => setAiProviderMode('TALKNEX_BRAIN')}
                          className="text-emerald-700 hover:text-emerald-800 font-bold underline cursor-pointer"
                        >
                          Switch back to TalkNex AI (Recommended)
                        </button>
                      )}
                    </div>
                  </form>

                  {/* Legacy Local Fallback Snippets — Only shown if using a non-TalkNex engine */}
                  {aiProviderMode !== 'TALKNEX_BRAIN' && (
                    <div className="pt-5 border-t border-slate-200 space-y-4">
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          Local Fallback Knowledge Snippets ({snippets.length})
                        </h4>
                        <p className="text-slate-500 mt-0.5">
                          Used only when Standard CONVOZA Responder or a Custom Engine is selected instead of TalkNex AI.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <form
                          onSubmit={handleAddKnowledge}
                          className="lg:col-span-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                        >
                          <input
                            type="text"
                            required
                            value={kbTitle}
                            onChange={(e) => setKbTitle(e.target.value)}
                            placeholder="Snippet Title (e.g. Shipping Policy)"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                          />
                          <select
                            value={kbCategory}
                            onChange={(e) => setKbCategory(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                          >
                            <option value="FAQ">FAQ</option>
                            <option value="PRICING">Pricing &amp; Plans</option>
                            <option value="SHIPPING">Shipping &amp; Returns</option>
                            <option value="PRODUCT">Product Specs</option>
                          </select>
                          <textarea
                            rows={3}
                            required
                            value={kbContent}
                            onChange={(e) => setKbContent(e.target.value)}
                            placeholder="Enter fallback answer..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                          />
                          <button
                            type="submit"
                            disabled={addingKb}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            {addingKb ? 'Saving...' : 'Add Local Snippet'}
                          </button>
                        </form>

                        <div className="lg:col-span-7 space-y-2.5">
                          {snippets.length === 0 ? (
                            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-slate-500">
                              No local fallback snippets added.
                            </div>
                          ) : (
                            snippets.map((s) => (
                              <div
                                key={s.id}
                                className="p-4 rounded-2xl bg-white border border-slate-200 flex items-start justify-between gap-3"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900">{s.title}</span>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      {s.category}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 whitespace-pre-wrap">{s.content}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteKnowledge(s.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Delete snippet"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STORE & ERP CONNECTORS */}
      {sectionTab === 'connectors' && (
        <div className="space-y-4">
          {connectors.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <Plug className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                No Store or ERP Connectors Yet
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                Connect Shopify (Abandoned Cart &amp; 1-tap COD confirmation), WooCommerce, Miracle Accounting ERP (GST Invoice PDFs), IndiaMART Leads, or Razorpay in 1 click.
              </p>
              <button
                type="button"
                onClick={() => setShowConnectorModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Store / ERP Connector
              </button>
            </div>
          ) : (
            connectors.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                        {c.provider}
                      </span>
                      <h3 className="text-base font-black text-slate-900">{c.name}</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sender: {c.phoneNumber?.displayPhoneNumber || c.phoneNumberId} • Events Processed:{' '}
                      <strong>{c.eventsCount || 0}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={testingConnectorId === c.id}
                      onClick={() => handleTestConnector(c.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {testingConnectorId === c.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Simulate Test Event</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConnector(c.id, c.name)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-slate-950 text-emerald-300 p-3 rounded-xl font-mono text-[11px]">
                  <span className="text-slate-400 shrink-0">Connection Link:</span>
                  <span className="truncate flex-1">{c.webhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(c.webhookUrl);
                      setCopiedTokenId(c.id);
                      setTimeout(() => setCopiedTokenId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-sans font-bold text-xs cursor-pointer"
                  >
                    {copiedTokenId === c.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedTokenId === c.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal: Create Live Automation Rule */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Create Automation Flow
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRule} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                  Flow Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Pricing Inquiry Auto-Responder"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                  Trigger Event
                </label>
                <select
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as ValidTrigger)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                >
                  <option value="KEYWORD_DETECTED">Inbound Keyword Match</option>
                  <option value="INCOMING_MESSAGE">Every Inbound Message</option>
                  <option value="NEW_CONTACT">First Message / New Contact</option>
                </select>
              </div>

              {triggerType === 'KEYWORD_DETECTED' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Match Rule
                    </label>
                    <select
                      value={operator}
                      onChange={(e) => setOperator(e.target.value as any)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      <option value="CONTAINS">Contains</option>
                      <option value="EQUALS">Exact Match</option>
                      <option value="STARTS_WITH">Starts With</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                      Keyword <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="e.g. PRICE"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono uppercase"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                  Primary Automated Action
                </label>
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as ValidActionType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                >
                  <option value="SEND_TEXT_MESSAGE">Send Instant WhatsApp Reply</option>
                  <option value="ADD_TAG">Tag Contact in CRM</option>
                  <option value="ASSIGN_AGENT">Route Chat to Active Team Member</option>
                  <option value="RESOLVE_CONVERSATION">Mark Chat Resolved</option>
                </select>
              </div>

              {actionType === 'SEND_TEXT_MESSAGE' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                    Automated Reply Text <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    placeholder="Hello! Thank you for contacting us. An advisor will assist you shortly."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              )}

              {actionType === 'ADD_TAG' ? (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                    CRM Tag Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={tagName}
                    onChange={(e) => setTagName(e.target.value)}
                    placeholder="e.g. High Intent Lead"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                    Also Apply CRM Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={alsoAddTag}
                    onChange={(e) => setAlsoAddTag(e.target.value)}
                    placeholder="e.g. Pricing Lead"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save &amp; Activate Flow</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Store / ERP Connector */}
      {showConnectorModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">Add Store / ERP Connector</h3>
              <button
                type="button"
                onClick={() => setShowConnectorModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateConnector} autoComplete="off" className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Platform / ERP Provider
                </label>
                <select
                  value={connProvider}
                  onChange={(e) => {
                    setConnProvider(e.target.value);
                    const found = CONNECTOR_PROVIDERS.find((p) => p.id === e.target.value);
                    if (found) setConnName(found.label);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  {CONNECTOR_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {CONNECTOR_PROVIDERS.find((p) => p.id === connProvider)?.hint}
                </p>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Connector Label
                </label>
                <input
                  type="text"
                  required
                  value={connName}
                  onChange={(e) => setConnName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  WhatsApp Sender Number
                </label>
                <select
                  value={connPhoneId}
                  onChange={(e) => setConnPhoneId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                >
                  {phones.length === 0 ? (
                    <option value="">No connected WhatsApp number</option>
                  ) : (
                    phones.map((p) => (
                      <option key={p.phoneNumberId} value={p.phoneNumberId}>
                        {p.displayPhoneNumber} ({p.verifiedName})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Security Secret Key (Optional — Stored securely)
                </label>
                <div className="relative">
                  <input
                    type={showConnSecret ? 'text' : 'password'}
                    name="convoza_connector_secret"
                    autoComplete="new-password"
                    value={connSecret}
                    onChange={(e) => setConnSecret(e.target.value)}
                    placeholder="Shopify secret key or custom security token"
                    className="w-full pl-3.5 pr-9 py-2.5 rounded-xl border border-slate-300 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConnSecret((v) => !v)}
                    aria-label="Toggle connector secret visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                  >
                    {showConnSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowConnectorModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingConnector || !connPhoneId}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {creatingConnector ? 'Creating...' : 'Create Store Connector'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Multi-Step Interactive Bot Flow */}
      {showBotFlowModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                Build Multi-Step Interactive Bot Flow
              </h3>
              <button
                type="button"
                onClick={() => setShowBotFlowModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBotFlow} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Flow Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bfName}
                    onChange={(e) => setBfName(e.target.value)}
                    placeholder="e.g. Lead Qualification & Demo Flow"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Trigger Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    required
                    value={bfKeywords}
                    onChange={(e) => setBfKeywords(e.target.value)}
                    placeholder="hi, hello, demo, menu"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-black uppercase text-slate-700">
                    Conversation Steps ({bfSteps.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBfSteps((prev) => [
                        ...prev,
                        {
                          type: 'MESSAGE',
                          body: 'Thanks for sharing!',
                          buttonsCsv: '',
                          captureFieldKey: '',
                          paymentAmountInr: 999,
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                  >
                    + Add Step
                  </button>
                </div>

                {bfSteps.map((st, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-900">Step {idx + 1}</span>
                      {bfSteps.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setBfSteps((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Step Type</label>
                        <select
                          value={st.type}
                          onChange={(e) =>
                            setBfSteps((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, type: e.target.value as any } : item
                              )
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                        >
                          <option value="BUTTON_PROMPT">Interactive Reply Buttons (Wait for tap)</option>
                          <option value="CAPTURE_ATTRIBUTE">Ask Question &amp; Save to Contact</option>
                          <option value="MESSAGE">Send Text Message</option>
                          <option value="RAZORPAY_LINK">Send In-Chat Payment Link (₹)</option>
                          <option value="ASSIGN_AGENT">Hand Off to Live Agent</option>
                        </select>
                      </div>

                      {(st.type === 'CAPTURE_ATTRIBUTE' || st.type === 'BUTTON_PROMPT') && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Save Reply Into Contact Field
                          </label>
                          <input
                            type="text"
                            value={st.captureFieldKey}
                            onChange={(e) =>
                              setBfSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, captureFieldKey: e.target.value } : item
                                )
                              )
                            }
                            placeholder="e.g. city or budget"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                          />
                        </div>
                      )}

                      {st.type === 'RAZORPAY_LINK' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Payment Amount (₹ INR)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={st.paymentAmountInr}
                            onChange={(e) =>
                              setBfSteps((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, paymentAmountInr: Number(e.target.value) }
                                    : item
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
                          />
                        </div>
                      )}
                    </div>

                    {st.type === 'BUTTON_PROMPT' && (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Button Labels (up to 3, comma-separated)
                        </label>
                        <input
                          type="text"
                          value={st.buttonsCsv}
                          onChange={(e) =>
                            setBfSteps((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, buttonsCsv: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Pricing, Book Demo, Support"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Prompt / Message Text
                      </label>
                      <input
                        type="text"
                        value={st.body}
                        onChange={(e) =>
                          setBfSteps((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, body: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBotFlowModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBotFlow}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {creatingBotFlow ? 'Publishing...' : 'Publish Interactive Flow'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Voice & Prompt Studio Drawer (Accessible directly from AI Chatbot too!) */}
      <TalkNexAgentStudioDrawer
        open={studioDrawerOpen}
        onClose={() => {
          setStudioDrawerOpen(false);
          if (talknexLinked) {
            void loadTalkNexStudio(talknexDefaultAgentId || undefined);
          }
        }}
        defaultAgentId={talknexDefaultAgentId || undefined}
      />
    </div>
  );
}

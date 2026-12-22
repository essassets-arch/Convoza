'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  Clock,
  Send,
  Check,
  AlertCircle,
  ShieldCheck,
  CheckCheck,
  User,
  Plus,
  ChevronLeft,
  X,
  RefreshCw,
  Loader2,
  Inbox as InboxIcon,
  Bot,
  PhoneCall,
  PhoneForwarded,
  PhoneOff,
  Megaphone,
  Sparkles,
  MapPin,
  MousePointerClick,
  CheckCircle2,
  IndianRupee,
  Zap,
  ChevronDown,
  Smartphone,
  Sparkles as AiVoiceIcon,
  ExternalLink,
} from 'lucide-react';
import io, { Socket } from 'socket.io-client';
import { apiFetch, getApiOrigin } from '../../../lib/api';
import {
  ACTIVE_PHONE_EVENT,
  getStoredActivePhoneId,
  setStoredActivePhoneId,
} from '../../../lib/active-phone';
import { SoftphoneBar, OutboundCallTrigger } from '../../../components/SoftphoneBar';

interface ConnectedPhoneBadge {
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  isCoexistence?: boolean;
}

interface CallReadinessInfo {
  conversationId: string;
  isWindowActive: boolean;
  callingEnabled: boolean;
  inboundCallMode?: 'AI_INSTANT' | 'HUMAN_THEN_AI_15S' | 'HUMAN_ONLY' | string;
  callPermissionStatus: string;
  callPermissionGranted: boolean;
  messagingLimitTier: string;
  isStarterUnverifiedTier: boolean;
  requestsLast24h: number;
  requestsLast7d: number;
  canRequestPermission: boolean;
  canPlaceWhatsAppCall: boolean;
  talknexReady?: boolean;
  hasLiveSipTrunk?: boolean;
  canTriggerTalkNexWhatsAppCall?: boolean;
  canTriggerTalkNexPhoneCall?: boolean;
  canTriggerTalkNexAiCall: boolean;
  talknexAgentName?: string;
  blockReasonCode:
    | 'WINDOW_CLOSED'
    | 'CALLING_DISABLED'
    | 'DAILY_LIMIT_REACHED'
    | 'WEEKLY_LIMIT_REACHED'
    | 'TIER_LOW_WARNING'
    | null;
  explanation: string;
  recommendedAction: string;
}

interface UiConversation {
  id: string;
  contactId: string;
  phoneNumberId: string;
  metaPhoneNumberId: string;
  senderDisplayPhone: string;
  senderVerifiedName: string;
  contact: {
    name: string;
    phone: string;
    email: string;
    tags: string[];
  };
  status: string;
  unreadCount: number;
  lastMessagePreview: string;
  lastMessageAt: string;
  isWindowActive: boolean;
  assignedAgent: { id?: string; name: string } | null;
  aiBotPaused: boolean;
  aiPausedReason?: string | null;
  ctwaClid?: string | null;
  adSourceId?: string | null;
  adHeadline?: string | null;
  adSourceUrl?: string | null;
  callPermissionStatus: string;
  callPermissionExpiresAt?: string | null;
}

function mapApiConv(c: any): UiConversation {
  const isWin =
    c.isWindowActive !== undefined
      ? Boolean(c.isWindowActive)
      : Boolean(c.customerWindowExpiresAt && new Date(c.customerWindowExpiresAt) > new Date());

  return {
    id: c.id,
    contactId: c.contactId,
    phoneNumberId: c.phoneNumberId || '',
    metaPhoneNumberId: c.phoneNumber?.phoneNumberId || c.phoneNumberId || '',
    senderDisplayPhone: c.phoneNumber?.displayPhoneNumber || '',
    senderVerifiedName: c.phoneNumber?.verifiedName || '',
    contact: {
      name: c.contact?.name || c.contact?.phone || 'WhatsApp User',
      phone: c.contact?.phone || '',
      email: c.contact?.email || '',
      tags: Array.isArray(c.contact?.tags)
        ? c.contact.tags.map((t: any) => (typeof t === 'string' ? t : t?.name || '')).filter(Boolean)
        : [],
    },
    status: c.status || 'OPEN',
    unreadCount: c.unreadCount || 0,
    lastMessagePreview: c.lastMessagePreview || '',
    lastMessageAt: c.lastMessageAt
      ? new Date(c.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '',
    isWindowActive: isWin,
    assignedAgent: c.assignedAgent || null,
    aiBotPaused: Boolean(c.aiBotPaused),
    aiPausedReason: c.aiPausedReason || null,
    ctwaClid: c.ctwaClid || null,
    adSourceId: c.adSourceId || null,
    adHeadline: c.adHeadline || null,
    adSourceUrl: c.adSourceUrl || null,
    callPermissionStatus: c.callPermissionStatus || 'NONE',
    callPermissionExpiresAt: c.callPermissionExpiresAt || null,
  };
}

function hasValidCallPermission(conv: UiConversation | null): boolean {
  if (!conv) return false;
  if (String(conv.callPermissionStatus || '').toUpperCase() !== 'GRANTED') return false;
  if (!conv.callPermissionExpiresAt) return true;
  return new Date(conv.callPermissionExpiresAt) > new Date();
}

export default function SharedInboxPage() {
  const [conversations, setConversations] = useState<UiConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'ACTIVE_24H' | 'RESOLVED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activePhoneId, setActivePhoneId] = useState<string>('ALL');
  const [connectedPhones, setConnectedPhones] = useState<ConnectedPhoneBadge[]>([]);
  const activePhoneIdRef = useRef<string>('ALL');

  const [messages, setMessages] = useState<any[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [internalNotes, setInternalNotes] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [showMobileProfile, setShowMobileProfile] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [inboxSocket, setInboxSocket] = useState<Socket | null>(null);

  // Wave-2 & Pillar 3/4: AI Bot Toggle, Programmatic Voice Call Guardrails & TalkNex AI Bridge
  const [togglingBot, setTogglingBot] = useState(false);
  const [requestingCallPerm, setRequestingCallPerm] = useState(false);
  const [outboundCallTrigger, setOutboundCallTrigger] = useState<OutboundCallTrigger | null>(null);
  const [callReadiness, setCallReadiness] = useState<CallReadinessInfo | null>(null);
  const [showCallPopover, setShowCallPopover] = useState(false);
  const [triggeringTalkNex, setTriggeringTalkNex] = useState(false);
  const [activeCallForConv, setActiveCallForConv] = useState<{
    id: string;
    status: string;
    agentName?: string | null;
    talknexSessionId?: string | null;
  } | null>(null);
  const [endingActiveCall, setEndingActiveCall] = useState(false);
  const callPopoverRef = useRef<HTMLDivElement>(null);

  // CTWA Conversion Modal State
  const [showCapiModal, setShowCapiModal] = useState(false);
  const [capiEventName, setCapiEventName] = useState<'Purchase' | 'Lead'>('Purchase');
  const [capiValueInr, setCapiValueInr] = useState('1499');
  const [loggingCapi, setLoggingCapi] = useState(false);

  // Wave-3: Canned Quick Replies (/shortcuts) & In-Chat Razorpay Payment Link Modal
  const [savedQuickReplies, setSavedQuickReplies] = useState<
    Array<{ id: string; shortcut: string; title: string; body: string }>
  >([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmountInr, setPayAmountInr] = useState('999');
  const [payDescription, setPayDescription] = useState('Order Payment');
  const [creatingPaymentLink, setCreatingPaymentLink] = useState(false);

  // Interactive Composer Mode State
  const [composerMode, setComposerMode] = useState<'TEXT' | 'INTERACTIVE'>('TEXT');
  const [interactiveKind, setInteractiveKind] = useState<'REPLY_BUTTONS' | 'LOCATION_REQUEST'>(
    'REPLY_BUTTONS'
  );
  const [interactiveBody, setInteractiveBody] = useState(
    'How would you like to proceed with your order?'
  );
  const [interactiveButtons, setInteractiveButtons] = useState<Array<{ id: string; title: string }>>([
    { id: 'btn_1', title: 'Confirm Order' },
    { id: 'btn_2', title: 'Talk to Agent' },
  ]);

  const selectedIdRef = useRef<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    selectedIdRef.current = selectedConvId;
  }, [selectedConvId]);

  useEffect(() => {
    activePhoneIdRef.current = activePhoneId;
  }, [activePhoneId]);

  useEffect(() => {
    const initialPhone = getStoredActivePhoneId();
    activePhoneIdRef.current = initialPhone;
    setActivePhoneId(initialPhone);

    apiFetch<any[]>('/whatsapp/accounts')
      .then((accs) => {
        const flat: ConnectedPhoneBadge[] = (Array.isArray(accs) ? accs : []).flatMap((a: any) =>
          (a?.phoneNumbers || []).map((pn: any) => ({
            phoneNumberId: pn.phoneNumberId,
            displayPhoneNumber: pn.displayPhoneNumber,
            verifiedName: pn.verifiedName || a.name || 'WhatsApp',
            isCoexistence: Boolean(pn.isCoexistence),
          }))
        );
        setConnectedPhones(flat);
      })
      .catch(() => {});

    const onPhoneSwitch = (e: Event) => {
      const next = (e as CustomEvent)?.detail?.phoneNumberId || 'ALL';
      activePhoneIdRef.current = next;
      setActivePhoneId(next);
      setShowCallPopover(false);
    };
    window.addEventListener(ACTIVE_PHONE_EVENT, onPhoneSwitch);
    return () => window.removeEventListener(ACTIVE_PHONE_EVENT, onPhoneSwitch);
  }, []);

  useEffect(() => {
    if (!showCallPopover) return;
    const onOutside = (e: MouseEvent) => {
      if (callPopoverRef.current && !callPopoverRef.current.contains(e.target as Node)) {
        setShowCallPopover(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCallPopover(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [showCallPopover]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const loadConversations = useCallback(async (overridePhoneId?: string) => {
    setLoadingList(true);
    setListError(null);
    const filterPhone = overridePhoneId ?? activePhoneIdRef.current;
    try {
      const qs = new URLSearchParams({ page: '1', limit: '100' });
      if (filterPhone && filterPhone !== 'ALL') {
        qs.set('phoneNumberId', filterPhone);
      }
      const res = await apiFetch<{ items: any[] }>(`/inbox/conversations?${qs.toString()}`);
      const raw = Array.isArray(res) ? res : res?.items || [];
      const items = raw.map(mapApiConv);
      setConversations(items);

      const queryConvId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('conversationId')
          : null;

      if (queryConvId && items.some((i) => i.id === queryConvId) && !selectedIdRef.current) {
        selectedIdRef.current = queryConvId;
        setSelectedConvId(queryConvId);
        setMobileView('chat');
      } else if (
        items.length > 0 &&
        (!selectedIdRef.current || !items.some((i) => i.id === selectedIdRef.current))
      ) {
        selectedIdRef.current = items[0].id;
        setSelectedConvId(items[0].id);
      } else if (items.length === 0) {
        selectedIdRef.current = '';
        setSelectedConvId('');
        setMessages([]);
        setInternalNotes([]);
        setCallReadiness(null);
      }
    } catch (err: any) {
      setListError(err?.message || 'Unable to load live conversations');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadConversationDetail = useCallback(async (convId: string) => {
    if (!convId) return;
    setReplyError(null);
    setMessagesError(null);
    setLoadingMessages(true);
    try {
      const encodedId = encodeURIComponent(convId);
      const [detailOutcome, msgOutcome, readinessOutcome, activeCallsOutcome] =
        await Promise.allSettled([
          apiFetch<any>(`/inbox/conversations/${encodedId}`),
          apiFetch<{ items: any[] }>(`/inbox/conversations/${encodedId}/messages?page=1&limit=100`),
          apiFetch<CallReadinessInfo>(`/calls/readiness/${encodedId}`),
          apiFetch<{ items?: any[] }>(`/calls?conversationId=${encodedId}&status=ACTIVE&limit=1`),
        ]);

      if (selectedIdRef.current && selectedIdRef.current !== convId) {
        return;
      }

      if (readinessOutcome.status === 'fulfilled' && readinessOutcome.value) {
        setCallReadiness(readinessOutcome.value);
      } else {
        setCallReadiness(null);
      }

      if (activeCallsOutcome.status === 'fulfilled') {
        const liveItem = Array.isArray(activeCallsOutcome.value?.items)
          ? activeCallsOutcome.value.items[0]
          : null;
        if (liveItem && (liveItem.status === 'IN_PROGRESS' || liveItem.status === 'RINGING')) {
          setActiveCallForConv({
            id: liveItem.id,
            status: liveItem.status,
            agentName: liveItem.agentName || null,
            talknexSessionId: liveItem.talknexSessionId || null,
          });
        } else {
          setActiveCallForConv(null);
        }
      } else {
        setActiveCallForConv(null);
      }

      if (msgOutcome.status === 'fulfilled') {
        const msgRes: any = msgOutcome.value;
        const rawMessages = Array.isArray(msgRes)
          ? msgRes
          : Array.isArray(msgRes?.items)
          ? msgRes.items
          : [];

        const msgItems = rawMessages.map((m: any) => ({
          id: m.id,
          direction: m.direction,
          type: m.type || 'TEXT',
          templateName: m.template?.name || null,
          body: m.body || (m.template?.name ? `[Template: ${m.template.name}]` : ''),
          time: m.createdAt
            ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now',
          status: m.status,
          errorMessage: m.errorMessage,
        }));
        setMessages(msgItems);
        scrollToBottom();
      } else {
        setMessagesError(msgOutcome.reason?.message || 'Unable to load message history');
      }

      if (detailOutcome.status === 'fulfilled') {
        const detail = detailOutcome.value;
        const notes = (detail?.notes || []).map((n: any) => ({
          id: n.id,
          author: n.user?.name || 'Agent',
          content: n.content,
          date: n.createdAt
            ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now',
        }));
        setInternalNotes(notes);

        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  unreadCount: 0,
                  status: detail?.status || c.status,
                  isWindowActive:
                    detail?.isWindowActive !== undefined
                      ? Boolean(detail.isWindowActive)
                      : c.isWindowActive,
                  aiBotPaused:
                    detail?.aiBotPaused !== undefined ? Boolean(detail.aiBotPaused) : c.aiBotPaused,
                  aiPausedReason: detail?.aiPausedReason ?? c.aiPausedReason,
                  ctwaClid: detail?.ctwaClid ?? c.ctwaClid,
                  adSourceId: detail?.adSourceId ?? c.adSourceId,
                  adHeadline: detail?.adHeadline ?? c.adHeadline,
                  adSourceUrl: detail?.adSourceUrl ?? c.adSourceUrl,
                  callPermissionStatus: detail?.callPermissionStatus || c.callPermissionStatus,
                  callPermissionExpiresAt:
                    detail?.callPermissionExpiresAt ?? c.callPermissionExpiresAt,
                }
              : c
          )
        );
      }
    } finally {
      if (!selectedIdRef.current || selectedIdRef.current === convId) {
        setLoadingMessages(false);
      }
    }
  }, []);

  useEffect(() => {
    loadConversations(activePhoneId);
  }, [activePhoneId, loadConversations]);

  useEffect(() => {
    apiFetch<any[]>('/inbox/quick-replies')
      .then((res) => {
        if (Array.isArray(res)) setSavedQuickReplies(res);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedConvId) {
      loadConversationDetail(selectedConvId);
    }
  }, [selectedConvId, loadConversationDetail]);

  // Persistent Real-Time Socket.IO Connection (Cookie-Authenticated + Softphone)
  useEffect(() => {
    const activeOrgId =
      typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || undefined : undefined;
    const socket = io(`${getApiOrigin()}/inbox`, {
      withCredentials: true,
      auth: activeOrgId ? { organizationId: activeOrgId } : undefined,
      transports: ['websocket', 'polling'],
    });
    setInboxSocket(socket);

    let hasConnectedOnce = false;

    socket.on('connect', () => {
      setSocketConnected(true);
      const currentOrgId =
        typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || '' : '';
      if (currentOrgId) {
        socket.emit('org:join', { organizationId: currentOrgId });
      }
      if (hasConnectedOnce) {
        loadConversations();
        if (selectedIdRef.current) {
          loadConversationDetail(selectedIdRef.current);
        }
      }
      hasConnectedOnce = true;
    });
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('conversation:update', (updatedConv: any) => {
      const mapped = mapApiConv(updatedConv);
      const currentPhoneFilter = activePhoneIdRef.current;
      if (
        currentPhoneFilter &&
        currentPhoneFilter !== 'ALL' &&
        mapped.metaPhoneNumberId &&
        mapped.metaPhoneNumberId !== currentPhoneFilter &&
        mapped.phoneNumberId !== currentPhoneFilter
      ) {
        return;
      }
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === mapped.id);
        if (exists) {
          const updatedList = prev.map((c) =>
            c.id === mapped.id
              ? {
                  ...c,
                  ...mapped,
                  phoneNumberId: mapped.phoneNumberId || c.phoneNumberId,
                  metaPhoneNumberId: mapped.metaPhoneNumberId || c.metaPhoneNumberId,
                  senderDisplayPhone: mapped.senderDisplayPhone || c.senderDisplayPhone,
                  senderVerifiedName: mapped.senderVerifiedName || c.senderVerifiedName,
                  contact: mapped.contact.phone ? mapped.contact : c.contact,
                  unreadCount: selectedIdRef.current === mapped.id ? 0 : mapped.unreadCount,
                }
              : c
          );
          const target = updatedList.find((c) => c.id === mapped.id)!;
          return [target, ...updatedList.filter((c) => c.id !== mapped.id)];
        }
        if (!selectedIdRef.current) {
          selectedIdRef.current = mapped.id;
          setSelectedConvId(mapped.id);
        }
        return [mapped, ...prev];
      });
    });

    socket.on('bot:handoff', (evt: { conversationId: string; reason?: string }) => {
      if (!evt?.conversationId) return;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === evt.conversationId
            ? { ...c, aiBotPaused: true, aiPausedReason: evt.reason || 'Human handoff requested' }
            : c
        )
      );
    });

    socket.on('message:new', (msg: any) => {
      const formattedTime = msg?.createdAt
        ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (msg?.conversationId) {
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === msg.conversationId);
          if (!exists) return prev;
          const updated = prev.map((c) =>
            c.id === msg.conversationId
              ? {
                  ...c,
                  lastMessagePreview: msg.body || c.lastMessagePreview,
                  lastMessageAt: formattedTime,
                  isWindowActive: msg.direction === 'INBOUND' ? true : c.isWindowActive,
                  unreadCount:
                    selectedIdRef.current === msg.conversationId
                      ? 0
                      : msg.direction === 'INBOUND'
                      ? c.unreadCount + 1
                      : c.unreadCount,
                }
              : c
          );
          const target = updated.find((c) => c.id === msg.conversationId)!;
          return [target, ...updated.filter((c) => c.id !== msg.conversationId)];
        });
      }

      if (msg.conversationId === selectedIdRef.current) {
        setMessages((prev) => {
          if (prev.some((p) => p.id === msg.id)) return prev;
          return [
            ...prev,
            {
              id: msg.id,
              direction: msg.direction,
              type: msg.type || 'TEXT',
              templateName: msg.template?.name || null,
              body: msg.body || (msg.template?.name ? `[Template: ${msg.template.name}]` : ''),
              time: formattedTime,
              status: msg.status || 'DELIVERED',
              errorMessage: msg.errorMessage,
            },
          ];
        });
        scrollToBottom();
      } else {
        loadConversations();
      }
    });

    socket.on('message:status', (evt: any) => {
      if (evt.conversationId === selectedIdRef.current) {
        setMessages((prev) =>
          prev.map((m) => (m.id === evt.messageId ? { ...m, status: evt.status } : m))
        );
      }
    });

    socket.on('call:status', (evt: any) => {
      if (!evt?.callId) return;
      const st = String(evt.status || '').toUpperCase();
      const isCurrentConv = evt.conversationId && evt.conversationId === selectedIdRef.current;

      if (st === 'IN_PROGRESS' || st === 'RINGING') {
        if (isCurrentConv) {
          setActiveCallForConv({
            id: evt.callId,
            status: st,
            agentName: evt.agentName || null,
            talknexSessionId: evt.talknexSessionId || null,
          });
        }
      } else {
        setActiveCallForConv((prev) => (prev && prev.id === evt.callId ? null : prev));
        if (isCurrentConv && evt.transcriptSummary) {
          loadConversationDetail(selectedIdRef.current);
        }
      }
    });

    return () => {
      socket.disconnect();
      setInboxSocket(null);
    };
  }, [loadConversations, loadConversationDetail]);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || conversations[0] || null;
  const callPermGranted = hasValidCallPermission(activeConv);
  const hasCtwaAttribution = Boolean(activeConv?.ctwaClid || activeConv?.adSourceId);

  const quickReplies = [
    ...savedQuickReplies.map((q) => ({
      label: `/${q.shortcut} • ${q.title}`,
      body: q.body,
      shortcut: q.shortcut,
    })),
    {
      label: 'Greeting',
      body: 'Hello! How can we help you today?',
      shortcut: 'hello',
    },
    {
      label: 'Checking',
      body: 'Thank you for reaching out! Checking this for you right now.',
      shortcut: 'check',
    },
    {
      label: 'Processed',
      body: 'Your request has been processed.',
      shortcut: 'done',
    },
  ];

  const slashQuery =
    replyText.startsWith('/') && !replyText.includes(' ')
      ? replyText.slice(1).toLowerCase()
      : null;
  const matchingSlashReplies =
    slashQuery !== null
      ? quickReplies.filter(
          (q) =>
            q.shortcut.toLowerCase().includes(slashQuery) ||
            q.label.toLowerCase().includes(slashQuery)
        )
      : [];

  const handleSendPaymentLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const amt = Number(payAmountInr);
    if (!amt || amt < 1) {
      setReplyError('Enter a valid amount of ₹1 or more.');
      return;
    }
    setCreatingPaymentLink(true);
    setReplyError(null);
    try {
      const created = await apiFetch<any>('/inbox/payment-links', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConv.id,
          amountInr: amt,
          description: payDescription.trim() || 'Order Payment',
        }),
      });
      setShowPaymentModal(false);
      showToast(
        `Sent ₹${amt.toLocaleString('en-IN')} UPI/Card payment link (${created?.shortUrl || 'ready'})!`
      );
      loadConversationDetail(activeConv.id);
    } catch (err: any) {
      setReplyError(err.message || 'Failed to generate payment link');
    } finally {
      setCreatingPaymentLink(false);
    }
  };

  const handleToggleBot = async () => {
    if (!activeConv || togglingBot) return;
    const nextPaused = !activeConv.aiBotPaused;
    setTogglingBot(true);
    setReplyError(null);
    try {
      await apiFetch(`/inbox/conversations/${encodeURIComponent(activeConv.id)}/toggle-bot`, {
        method: 'POST',
        body: JSON.stringify({ aiBotPaused: nextPaused }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, aiBotPaused: nextPaused } : c))
      );
      showToast(nextPaused ? 'AI Bot paused — Human takeover active.' : 'AI Bot resumed for this chat.');
    } catch (err: any) {
      setReplyError(err.message || 'Failed to toggle AI bot state');
    } finally {
      setTogglingBot(false);
    }
  };

  const handleRequestCallPermission = async () => {
    if (!activeConv || requestingCallPerm) return;
    setRequestingCallPerm(true);
    setReplyError(null);
    setShowCallPopover(false);
    try {
      await apiFetch('/calls/request-permission', {
        method: 'POST',
        body: JSON.stringify({ conversationId: activeConv.id }),
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id ? { ...c, callPermissionStatus: 'REQUESTED' } : c
        )
      );
      showToast('WhatsApp Call Permission prompt sent to customer.');
      loadConversationDetail(activeConv.id);
    } catch (err: any) {
      setReplyError(err.message || 'Failed to send call permission request');
    } finally {
      setRequestingCallPerm(false);
    }
  };

  const handleTriggerTalkNexAiCall = async (channel: 'WHATSAPP' | 'PSTN_SIP' = 'WHATSAPP') => {
    if (!activeConv || triggeringTalkNex) return;
    setTriggeringTalkNex(true);
    setReplyError(null);
    setShowCallPopover(false);
    try {
      const res = await apiFetch<any>('/talknex/trigger-call', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConv.id,
          channel,
          reason:
            channel === 'WHATSAPP'
              ? 'WhatsApp Voice AI call triggered from CONVOZA Shared Team Inbox'
              : 'Phone call triggered from CONVOZA Shared Team Inbox',
        }),
      });
      if (res?.callId) {
        setActiveCallForConv({
          id: res.callId,
          status: res.status || 'RINGING',
          agentName: res.agentName || callReadiness?.talknexAgentName || 'AI Assistant',
          talknexSessionId: res.sessionId || null,
        });
      }
      showToast(
        res?.message ||
          `Ringing ${activeConv.contact.name} on WhatsApp with ${callReadiness?.talknexAgentName || 'TalkNex AI'}!`
      );
      loadConversationDetail(activeConv.id);
    } catch (err: any) {
      setReplyError(err.message || 'Unable to start TalkNex AI voice call right now.');
    } finally {
      setTriggeringTalkNex(false);
    }
  };

  const handleEndActiveAiCall = async () => {
    if (!activeCallForConv || endingActiveCall) return;
    setEndingActiveCall(true);
    setReplyError(null);
    try {
      await apiFetch(`/calls/${encodeURIComponent(activeCallForConv.id)}/hangup`, {
        method: 'POST',
      });
      setActiveCallForConv(null);
      showToast('Active WhatsApp call ended immediately.');
      if (activeConv) {
        loadConversationDetail(activeConv.id);
      }
    } catch (err: any) {
      setReplyError(err?.message || 'Unable to end the active call right now.');
    } finally {
      setEndingActiveCall(false);
    }
  };

  const handleInitiateCall = () => {
    if (!activeConv) return;
    setOutboundCallTrigger({
      conversationId: activeConv.id,
      contactName: activeConv.contact.name,
      contactPhone: activeConv.contact.phone,
      nonce: Date.now(),
    });
  };

  const handleLogCapiConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const numericVal = Math.max(0, Number(capiValueInr) || 0);
    setLoggingCapi(true);
    setReplyError(null);
    try {
      await apiFetch('/analytics/ctwa/conversion', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConv.id,
          eventName: capiEventName,
          valueInr: numericVal,
        }),
      });
      setShowCapiModal(false);
      showToast(
        `Logged Meta CAPI "${capiEventName}" conversion (₹${numericVal.toLocaleString('en-IN')})!`
      );
    } catch (err: any) {
      setReplyError(err.message || 'Failed to send Meta Conversions API event');
    } finally {
      setLoggingCapi(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;

    if (composerMode === 'INTERACTIVE') {
      const bodyClean = interactiveBody.trim();
      if (!bodyClean) return;

      const cleanBtns = interactiveButtons
        .map((b, idx) => ({
          id: b.id || `btn_${idx + 1}`,
          title: b.title.trim().slice(0, 20),
        }))
        .filter((b) => b.title.length > 0)
        .slice(0, 3);

      if (interactiveKind === 'REPLY_BUTTONS' && cleanBtns.length === 0) {
        setReplyError('Add at least 1 reply button title (max 20 chars).');
        return;
      }

      setSendingReply(true);
      setReplyError(null);
      try {
        const interactivePayload =
          interactiveKind === 'REPLY_BUTTONS'
            ? {
                kind: 'REPLY_BUTTONS' as const,
                bodyText: bodyClean,
                buttons: cleanBtns,
              }
            : {
                kind: 'LOCATION_REQUEST' as const,
                bodyText: bodyClean,
              };

        const sent = await apiFetch(`/inbox/conversations/${activeConv.id}/reply`, {
          method: 'POST',
          body: JSON.stringify({
            type: 'INTERACTIVE',
            body: bodyClean,
            interactive: interactivePayload,
          }),
        });

        const previewSummary =
          interactiveKind === 'REPLY_BUTTONS'
            ? `${bodyClean}\n\n[Buttons: ${cleanBtns.map((b) => b.title).join(' | ')}]`
            : `${bodyClean}\n\n[📍 Location Request]`;

        setMessages((prev) => {
          if (prev.some((m) => m.id === sent.id)) return prev;
          return [
            ...prev,
            {
              id: sent.id || `m_${Date.now()}`,
              direction: 'OUTBOUND',
              type: 'INTERACTIVE',
              body: sent.body || previewSummary,
              time: 'Just now',
              status: sent.status || 'SENT',
            },
          ];
        });
        setComposerMode('TEXT');
        scrollToBottom();
      } catch (err: any) {
        setReplyError(err.message || 'Failed to send interactive message');
      } finally {
        setSendingReply(false);
      }
      return;
    }

    if (!replyText.trim()) return;
    const textToSend = replyText.trim();
    setSendingReply(true);
    setReplyError(null);
    setReplyText('');

    try {
      const sent = await apiFetch(`/inbox/conversations/${activeConv.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ type: 'TEXT', body: textToSend }),
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [
          ...prev,
          {
            id: sent.id,
            direction: 'OUTBOUND',
            type: 'TEXT',
            body: textToSend,
            time: 'Just now',
            status: sent.status || 'SENT',
          },
        ];
      });
      scrollToBottom();
    } catch (err: any) {
      setReplyText(textToSend);
      setReplyError(err.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleResolve = async () => {
    if (!activeConv) return;
    const nextStatus = activeConv.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED';
    try {
      await apiFetch(`/inbox/conversations/${activeConv.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, status: nextStatus } : c))
      );
    } catch {}
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim() || !activeConv) return;

    const content = newNoteText.trim();
    setNewNoteText('');
    try {
      const created = await apiFetch(`/inbox/conversations/${activeConv.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setInternalNotes((prev) => [
        {
          id: created.id || `n_${Date.now()}`,
          author: created.user?.name || 'You',
          content,
          date: 'Just now',
        },
        ...prev,
      ]);
    } catch {}
  };

  const filteredConversations = conversations.filter((c) => {
    const s = searchTerm.toLowerCase();
    const matchesSearch =
      c.contact.name.toLowerCase().includes(s) ||
      c.contact.phone.includes(s) ||
      c.lastMessagePreview.toLowerCase().includes(s);

    if (!matchesSearch) return false;
    if (filter === 'UNREAD') return c.unreadCount > 0;
    if (filter === 'ACTIVE_24H') return c.isWindowActive;
    if (filter === 'RESOLVED') return c.status === 'RESOLVED';
    return true;
  });

  const renderStatusTicks = (status?: string) => {
    if (status === 'READ') return <CheckCheck className="w-3.5 h-3.5 text-sky-500" />;
    if (status === 'DELIVERED') return <CheckCheck className="w-3.5 h-3.5 text-slate-400" />;
    if (status === 'FAILED') return <AlertCircle className="w-3.5 h-3.5 text-rose-500" />;
    return <Check className="w-3.5 h-3.5 text-slate-400" />;
  };

  const renderCRMContent = () => {
    if (!activeConv) return null;
    return (
      <>
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Customer Profile
            </h3>
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Opted-In
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                WhatsApp Contact
              </span>
              <span className="font-bold text-slate-900 block text-sm">
                {activeConv.contact.name}
              </span>
              <span className="font-mono text-slate-600 block">{activeConv.contact.phone}</span>
              {activeConv.contact.email && (
                <span className="text-slate-500 block">{activeConv.contact.email}</span>
              )}
            </div>

            {/* AI Bot Mode & Voice Call Status Summary */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-slate-400">AI Autopilot</span>
                <button
                  type="button"
                  disabled={togglingBot}
                  onClick={handleToggleBot}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                    activeConv.aiBotPaused
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  <Bot className="w-3 h-3" />
                  <span>{activeConv.aiBotPaused ? 'Bot Paused / Human Mode' : 'AI Active'}</span>
                </button>
              </div>
              {activeConv.aiBotPaused && activeConv.aiPausedReason && (
                <p className="text-[11px] text-amber-700 leading-snug">
                  Paused: {activeConv.aiPausedReason}
                </p>
              )}

              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  Voice Permission
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-700">
                  {callPermGranted ? 'GRANTED' : activeConv.callPermissionStatus || 'NONE'}
                </span>
              </div>
            </div>

            {/* Click-to-WhatsApp Ad Attribution Card */}
            {hasCtwaAttribution && (
              <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-800">
                  <Megaphone className="w-3.5 h-3.5 text-purple-600" />
                  <span>Click-to-WhatsApp Ad Lead</span>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  Ad Lead: {activeConv.adHeadline || activeConv.adSourceId}
                </div>
                {activeConv.ctwaClid && (
                  <div className="text-[10px] font-mono text-slate-500 truncate">
                    CLID: {activeConv.ctwaClid}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowCapiModal(true)}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Log Meta CAPI Conversion</span>
                </button>
              </div>
            )}

            {activeConv.contact.tags.length > 0 && (
              <div className="pt-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Tags
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activeConv.contact.tags.map((t, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Internal Team Notes */}
        <div className="pt-4 border-t border-slate-100 flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Internal Team Notes
            </h3>
            <span className="text-[10px] text-slate-400">Private to team</span>
          </div>

          <form onSubmit={handleAddNote} className="mb-4">
            <label htmlFor="inbox-note-input" className="sr-only">
              Internal team note
            </label>
            <textarea
              id="inbox-note-input"
              rows={2}
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Add private note for fellow agents..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs mb-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
            >
              Post Internal Note
            </button>
          </form>

          <div className="space-y-2.5 overflow-y-auto">
            {internalNotes.map((note) => (
              <div
                key={note.id}
                className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl text-xs space-y-1"
              >
                <div className="flex justify-between items-center text-[10px] text-amber-800 font-bold">
                  <span>{note.author}</span>
                  <span className="text-amber-600 font-normal">{note.date}</span>
                </div>
                <p className="text-slate-800 leading-relaxed text-[11px]">{note.content}</p>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="flex flex-col">
      {/* Live Browser Voice Softphone Bar */}
      <SoftphoneBar
        socket={inboxSocket}
        outboundTrigger={outboundCallTrigger}
        onSelectConversation={(convId) => {
          setSelectedConvId(convId);
          setMobileView('chat');
        }}
        onCallEnded={() => {
          if (selectedIdRef.current) {
            loadConversationDetail(selectedIdRef.current);
          }
        }}
        onFallbackAiCall={
          callPermGranted && (callReadiness?.canTriggerTalkNexWhatsAppCall ?? callReadiness?.talknexReady)
            ? () => handleTriggerTalkNexAiCall('WHATSAPP')
            : undefined
        }
      />

      {actionToast && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between shadow-xs"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="h-[calc(100vh-7.5rem)] sm:h-[calc(100vh-9rem)] bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-md overflow-hidden flex relative">
        {/* COLUMN 1: Conversations List */}
        <div
          className={`w-full md:w-80 lg:w-[340px] border-r border-slate-200/80 flex-col shrink-0 bg-white ${
            mobileView === 'list' ? 'flex' : 'hidden md:flex'
          }`}
        >
          <div className="p-4 border-b border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-black text-slate-900 tracking-tight">
                  Live WhatsApp Inbox
                </h1>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                    socketConnected
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  {socketConnected ? 'Live' : 'Sync'}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    loadConversations();
                    if (selectedIdRef.current) {
                      loadConversationDetail(selectedIdRef.current);
                    }
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Refresh chats"
                  aria-label="Refresh conversations"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                </button>
                <Link
                  href="/dashboard/messages"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                  title="Start new outbound chat"
                >
                  <Plus className="w-3 h-3" /> New
                </Link>
              </div>
            </div>

            {/* Inline Multi-Number Switcher (shown whenever 2+ numbers are connected) */}
            {connectedPhones.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setStoredActivePhoneId('ALL')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                    activePhoneId === 'ALL'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>All ({connectedPhones.length})</span>
                </button>
                {connectedPhones.map((pn) => {
                  const isActive = activePhoneId === pn.phoneNumberId;
                  const shortDigits = pn.displayPhoneNumber.slice(-5);
                  return (
                    <button
                      key={pn.phoneNumberId}
                      type="button"
                      onClick={() => setStoredActivePhoneId(pn.phoneNumberId)}
                      title={`${pn.verifiedName} (${pn.displayPhoneNumber})`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <span className="truncate max-w-[90px]">{pn.verifiedName}</span>
                      <span className="opacity-75 font-mono">…{shortDigits}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search Box */}
            <div className="relative">
              <label htmlFor="inbox-search-input" className="sr-only">
                Search conversations
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="inbox-search-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search phone, name or text..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex gap-1.5 text-[10px] font-bold overflow-x-auto pb-1">
              {(['ALL', 'UNREAD', 'ACTIVE_24H', 'RESOLVED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    filter === f
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f === 'ACTIVE_24H' ? '24h Open' : f.charAt(0) + f.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Conversations Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingList && conversations.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((sk) => (
                  <div key={sk} className="p-3 rounded-xl bg-slate-50 animate-pulse space-y-2">
                    <div className="h-3.5 bg-slate-200 rounded w-1/2" />
                    <div className="h-2.5 bg-slate-200 rounded w-3/4" />
                  </div>
                ))}
              </div>
            ) : listError && conversations.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                <div className="text-xs font-bold text-slate-800">Couldn&apos;t load chats</div>
                <p className="text-[11px] text-slate-500">{listError}</p>
                <button
                  type="button"
                  onClick={() => loadConversations()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <InboxIcon className="w-9 h-9 text-slate-300 mx-auto" />
                <div className="text-xs font-bold text-slate-800">
                  {conversations.length > 0 ? 'No Matching Conversations' : 'No Live Conversations Yet'}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {conversations.length > 0
                    ? 'Try clearing your search or switching the filter above.'
                    : 'As soon as a customer messages your connected WhatsApp Business number (or you dispatch a message), their chat appears here instantly in real time.'}
                </p>
                {conversations.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setFilter('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Clear Filters
                  </button>
                ) : (
                  <Link
                    href="/dashboard/messages"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5" /> Start First Chat
                  </Link>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.id === selectedConvId;
                return (
                  <button
                    type="button"
                    key={conv.id}
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setMobileView('chat');
                    }}
                    className={`w-full text-left p-4 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-50/70 border-l-4 border-emerald-600'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs shrink-0">
                          {conv.contact.name.replace(/[^\w]/g, '').slice(0, 2).toUpperCase() || 'WA'}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-slate-900 block truncate">
                            {conv.contact.name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono block truncate">
                            {conv.contact.phone}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium shrink-0">
                        {conv.lastMessageAt}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 truncate mt-2 leading-relaxed">
                      {conv.lastMessagePreview}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        {conv.isWindowActive ? (
                          <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            24h Open
                          </span>
                        ) : (
                          <span className="text-[9px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                            Template Req
                          </span>
                        )}
                        {(conv.ctwaClid || conv.adSourceId) && (
                          <span className="text-[9px] font-bold text-purple-800 bg-purple-100 px-1.5 py-0.5 rounded-full">
                            CTWA Ad
                          </span>
                        )}
                        {conv.aiBotPaused && (
                          <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-full">
                            Human
                          </span>
                        )}
                        {activePhoneId === 'ALL' && connectedPhones.length > 1 && conv.senderDisplayPhone && (
                          <span
                            className="text-[9px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-full truncate max-w-[125px]"
                            title={`Received on ${conv.senderDisplayPhone} (${conv.senderVerifiedName})`}
                          >
                            {conv.senderVerifiedName || conv.senderDisplayPhone.slice(-5)}
                          </span>
                        )}
                      </div>

                      {conv.unreadCount > 0 && (
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* COLUMN 2: Message Thread & Composer */}
        {activeConv ? (
          <div
            className={`flex-1 flex-col bg-[#ECE5DD] border-r border-slate-200/80 relative min-w-0 ${
              mobileView === 'chat' ? 'flex' : 'hidden md:flex'
            }`}
          >
            {/* Chat Header */}
            <div className="bg-white border-b border-slate-200/80 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-xs z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  className="md:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                  aria-label="Back to conversations list"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs shrink-0">
                  {activeConv.contact.name.replace(/[^\w]/g, '').slice(0, 2).toUpperCase() || 'WA'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                      {activeConv.contact.name}
                    </h2>
                    {hasCtwaAttribution && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded-full max-w-[190px] truncate">
                        <Megaphone className="w-3 h-3 shrink-0 text-purple-600" />
                        <span className="truncate">
                          Ad Lead: {activeConv.adHeadline || activeConv.adSourceId}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono truncate">
                    {activeConv.contact.phone}
                    {activeConv.senderDisplayPhone ? (
                      <span className="font-sans text-slate-400">
                        {' '}
                        • via {activeConv.senderVerifiedName || activeConv.senderDisplayPhone}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                {/* 1-Click AI Bot Status Pill */}
                <button
                  type="button"
                  disabled={togglingBot}
                  onClick={handleToggleBot}
                  title="Click to switch between AI Autopilot and Human Agent mode"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
                    activeConv.aiBotPaused
                      ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {togglingBot ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Bot className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {activeConv.aiBotPaused ? 'Bot Paused / Human Mode' : 'AI Active'}
                  </span>
                </button>

                {/* Live End AI Call Button when a WhatsApp call is currently active */}
                {activeCallForConv && (
                  <button
                    type="button"
                    disabled={endingActiveCall}
                    onClick={handleEndActiveAiCall}
                    title="Immediately disconnect the live WhatsApp call"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {endingActiveCall ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PhoneOff className="w-3.5 h-3.5 animate-pulse" />
                    )}
                    <span>
                      {activeCallForConv.talknexSessionId ? 'End AI Call' : 'End Call'}
                    </span>
                  </button>
                )}

                {/* Programmatic Voice Call Controls + TalkNex AI Phone Call */}
                <div className="relative flex items-center gap-1.5" ref={callPopoverRef}>
                  {callPermGranted ? (
                    <>
                      <button
                        type="button"
                        onClick={handleInitiateCall}
                        title="Place a live human WhatsApp voice call using your device microphone"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Call on WhatsApp</span>
                      </button>
                      {(callReadiness?.canTriggerTalkNexWhatsAppCall ?? callReadiness?.talknexReady) && (
                        <button
                          type="button"
                          disabled={triggeringTalkNex}
                          onClick={() => handleTriggerTalkNexAiCall('WHATSAPP')}
                          title={`Ring ${activeConv.contact.name} directly on WhatsApp with ${callReadiness?.talknexAgentName || 'TalkNex AI'} (no PC microphone needed)`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {triggeringTalkNex ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <AiVoiceIcon className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden lg:inline">WhatsApp AI Call</span>
                          <span className="lg:hidden">AI Call</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowCallPopover((v) => !v)}
                        aria-expanded={showCallPopover}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                          callReadiness?.canRequestPermission
                            ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                        }`}
                      >
                        {requestingCallPerm || triggeringTalkNex ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <PhoneForwarded className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {callReadiness?.canRequestPermission ? 'Call Customer' : 'Call Options'}
                        </span>
                        <span className="sm:hidden">Call</span>
                        <ChevronDown className="w-3 h-3 opacity-70" />
                      </button>

                      {showCallPopover && (
                        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 z-40 space-y-3.5 text-left">
                          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                            <div>
                              <div className="text-xs font-black text-slate-900">
                                Calling Options &amp; Readiness
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Choose WhatsApp voice (human) or instant TalkNex AI phone call.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowCallPopover(false)}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                              aria-label="Close call options"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Option A: WhatsApp Voice Call (Subject to Meta 24h & Consent Hierarchy) */}
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-slate-900 flex items-center gap-1.5">
                                <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                                <span>WhatsApp Voice Call (Human Agent)</span>
                              </span>
                              <span
                                className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                                  callReadiness?.canRequestPermission
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {callReadiness?.canRequestPermission
                                  ? 'Ready'
                                  : callReadiness?.blockReasonCode === 'WINDOW_CLOSED'
                                  ? '24h Closed'
                                  : 'Limit Reached'}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {callReadiness?.explanation ||
                                (activeConv.isWindowActive
                                  ? '24-hour chat window is open. Request 1-tap customer approval before calling.'
                                  : 'The 24-hour WhatsApp chat window is closed. Meta requires the customer to reply before sending a call permission card.')}
                            </p>

                            {callReadiness?.isStarterUnverifiedTier && callReadiness.canRequestPermission && (
                              <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-900 leading-relaxed">
                                <strong>Heads up:</strong> This number is on Meta&apos;s starter 250/day limit. Inbound calls work free today; verify your business in Meta Business Manager for full outbound calling.
                              </div>
                            )}

                            {callReadiness?.canRequestPermission ?? activeConv.isWindowActive ? (
                              <button
                                type="button"
                                disabled={requestingCallPerm}
                                onClick={handleRequestCallPermission}
                                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                              >
                                {requestingCallPerm ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <PhoneForwarded className="w-3.5 h-3.5" />
                                )}
                                <span>Send 1-Tap Call Permission Request</span>
                              </button>
                            ) : (
                              <Link
                                href={`/dashboard/messages?phone=${encodeURIComponent(
                                  activeConv.contact.phone
                                )}&phoneNumberId=${encodeURIComponent(
                                  activeConv.metaPhoneNumberId || activeConv.phoneNumberId
                                )}`}
                                onClick={() => setShowCallPopover(false)}
                                className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Send Re-Engagement Template First</span>
                              </Link>
                            )}
                          </div>

                          {/* Option B: TalkNex AI on WhatsApp (Native WhatsApp Calling — Zero Telecom Trunk) */}
                          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-indigo-950 flex items-center gap-1.5">
                                <AiVoiceIcon className="w-3.5 h-3.5 text-indigo-600" />
                                <span>TalkNex AI on WhatsApp</span>
                              </span>
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                                {callReadiness?.talknexReady ? 'Connected' : 'Not Connected'}
                              </span>
                            </div>

                            {callReadiness?.talknexReady ? (
                              <>
                                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                                  <strong>{callReadiness.talknexAgentName || 'Your TalkNex AI Agent'}</strong> can dial{' '}
                                  {activeConv.contact.name} directly on WhatsApp as soon as they tap <strong>Allow</strong> on the 7-day Call Permission card — and automatically answers any free incoming WhatsApp call 24/7.
                                </p>
                                {callReadiness?.canTriggerTalkNexPhoneCall && (
                                  <button
                                    type="button"
                                    disabled={triggeringTalkNex}
                                    onClick={() => handleTriggerTalkNexAiCall('PSTN_SIP')}
                                    className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                  >
                                    {triggeringTalkNex ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <PhoneCall className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                      Or Call Regular Phone with {callReadiness.talknexAgentName || 'TalkNex AI'}
                                    </span>
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                                  Connect your TalkNex AI Voice workspace to answer free incoming WhatsApp calls 24/7 and place automated WhatsApp AI calls.
                                </p>
                                <Link
                                  href="/dashboard/calls?openTalkNex=1"
                                  onClick={() => setShowCallPopover(false)}
                                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <span>Connect TalkNex AI Voice</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* CTWA CAPI Conversion Button */}
                {hasCtwaAttribution && (
                  <button
                    type="button"
                    onClick={() => setShowCapiModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span className="hidden xl:inline">Log Meta CAPI Conversion</span>
                    <span className="xl:hidden">Log CAPI</span>
                  </button>
                )}

                <div className="hidden 2xl:flex items-center">
                  {activeConv.isWindowActive ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      24h Open
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full font-bold">
                      <Clock className="w-3 h-3 text-amber-600" />
                      24h Closed
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleToggleResolve}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {activeConv.status === 'RESOLVED' ? 'Reopen' : 'Resolve'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowMobileProfile(!showMobileProfile)}
                  className="xl:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                  title="Customer CRM Profile"
                  aria-label="Open Customer CRM Profile"
                >
                  <User className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* WhatsApp Background Chat Stream */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 wa-chat-canvas">
              <div className="mx-auto bg-amber-50/90 text-amber-900 border border-amber-200/80 rounded-xl px-3 py-1.5 text-[11px] text-center max-w-sm shadow-xs leading-relaxed flex items-center justify-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Official WhatsApp Business Live Inbox</span>
              </div>

              {loadingMessages && messages.length === 0 && (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  <span>Loading conversation messages...</span>
                </div>
              )}

              {messagesError && (
                <div className="mx-auto max-w-md bg-rose-50 text-rose-800 border border-rose-200 rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-3">
                  <span>{messagesError}</span>
                  <button
                    type="button"
                    onClick={() => loadConversationDetail(activeConv.id)}
                    className="font-bold underline shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {messages.map((m) => {
                const isOut = m.direction === 'OUTBOUND';
                return (
                  <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-md px-4 py-3 rounded-2xl shadow-sm text-xs sm:text-sm leading-relaxed ${
                        isOut
                          ? 'wa-bubble-out bg-[#E7FFDB] text-slate-900 rounded-tr-none border border-emerald-900/10'
                          : 'wa-bubble-in bg-white text-slate-900 rounded-tl-none border border-slate-200/80'
                      }`}
                    >
                      {m.type === 'TEMPLATE' && (
                        <div className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-600/10 px-2 py-0.5 rounded-md">
                          <span>Meta Template{m.templateName ? ` • ${m.templateName}` : ''}</span>
                        </div>
                      )}
                      {m.type === 'INTERACTIVE' && (
                        <div className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-800 bg-sky-500/15 px-2 py-0.5 rounded-md">
                          <MousePointerClick className="w-3 h-3" />
                          <span>Interactive Message</span>
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{m.body}</div>
                      {m.errorMessage && (
                        <div className="mt-1.5 text-[11px] text-rose-600 font-medium">
                          Delivery error: {m.errorMessage}
                        </div>
                      )}
                      <div className="mt-1.5 text-[10px] flex items-center justify-end gap-1 text-slate-400">
                        <span>{m.time}</span>
                        {isOut && renderStatusTicks(m.status)}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {replyError && (
              <div
                role="alert"
                className="px-4 py-2.5 bg-rose-50 border-t border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span className="leading-relaxed">{replyError}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <Link
                    href={`/dashboard/messages?phone=${encodeURIComponent(
                      activeConv.contact.phone
                    )}&phoneNumberId=${encodeURIComponent(
                      activeConv.metaPhoneNumberId || activeConv.phoneNumberId
                    )}`}
                    className="font-bold underline text-rose-900"
                  >
                    Send Approved Template →
                  </Link>
                  {callReadiness?.canTriggerTalkNexWhatsAppCall && (
                    <button
                      type="button"
                      onClick={() => handleTriggerTalkNexAiCall('WHATSAPP')}
                      className="font-bold underline text-indigo-700 cursor-pointer"
                    >
                      Call on WhatsApp with TalkNex AI
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick Reply Chips + Composer Mode Switcher */}
            {activeConv.isWindowActive && (
              <div className="px-4 py-2 bg-white/90 border-t border-slate-200 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setComposerMode('TEXT')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      composerMode === 'TEXT'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Text Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerMode('INTERACTIVE')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      composerMode === 'INTERACTIVE'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <MousePointerClick className="w-3 h-3" />
                    <span>Interactive Message</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors cursor-pointer"
                  >
                    <IndianRupee className="w-3 h-3" />
                    <span>Request Payment</span>
                  </button>
                </div>

                {composerMode === 'TEXT' && (
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {quickReplies.slice(0, 6).map((qr, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setReplyText(qr.body)}
                        className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-[11px] font-medium whitespace-nowrap transition-colors border border-slate-200 cursor-pointer"
                        title={qr.body}
                      >
                        {qr.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Composer Bar */}
            <div className="p-3.5 bg-white border-t border-slate-200 shrink-0">
              {activeConv.isWindowActive ? (
                composerMode === 'INTERACTIVE' ? (
                  <form onSubmit={handleSendReply} className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInteractiveKind('REPLY_BUTTONS')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                            interactiveKind === 'REPLY_BUTTONS'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          <MousePointerClick className="w-3.5 h-3.5" />
                          <span>Reply Buttons (up to 3)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInteractiveKind('LOCATION_REQUEST')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                            interactiveKind === 'LOCATION_REQUEST'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Location Request</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setComposerMode('TEXT')}
                        className="text-slate-400 hover:text-slate-700 font-bold"
                      >
                        Cancel
                      </button>
                    </div>

                    <div>
                      <label htmlFor="interactive-body-input" className="sr-only">
                        Interactive prompt body
                      </label>
                      <input
                        id="interactive-body-input"
                        type="text"
                        required
                        value={interactiveBody}
                        onChange={(e) => setInteractiveBody(e.target.value)}
                        placeholder={
                          interactiveKind === 'LOCATION_REQUEST'
                            ? 'Please share your delivery pin location on WhatsApp...'
                            : 'Select an option below...'
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {interactiveKind === 'REPLY_BUTTONS' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[0, 1, 2].map((idx) => {
                          const btn = interactiveButtons[idx] || { id: `btn_${idx + 1}`, title: '' };
                          return (
                            <input
                              key={idx}
                              type="text"
                              maxLength={20}
                              value={btn.title}
                              onChange={(e) => {
                                const copy = [...interactiveButtons];
                                while (copy.length <= idx) {
                                  copy.push({ id: `btn_${copy.length + 1}`, title: '' });
                                }
                                copy[idx] = { id: `btn_${idx + 1}`, title: e.target.value };
                                setInteractiveButtons(copy);
                              }}
                              placeholder={`Button ${idx + 1} ${idx === 0 ? '*' : '(optional)'}`}
                              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                            />
                          );
                        })}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingReply || !interactiveBody.trim()}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>
                          Send {interactiveKind === 'LOCATION_REQUEST' ? 'Location Request' : 'Buttons'}
                        </span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="relative">
                    {slashQuery !== null && matchingSlashReplies.length > 0 && (
                      <div className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 space-y-1 z-20 max-h-48 overflow-y-auto">
                        <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <Zap className="w-3 h-3 text-emerald-600" /> Quick Reply Shortcuts
                        </div>
                        {matchingSlashReplies.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setReplyText(item.body)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs flex flex-col gap-0.5 cursor-pointer"
                          >
                            <span className="font-bold text-slate-900">{item.label}</span>
                            <span className="text-[11px] text-slate-500 truncate">{item.body}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <form onSubmit={handleSendReply} className="flex items-center gap-2.5">
                      <label htmlFor="inbox-reply-input" className="sr-only">
                        Message reply
                      </label>
                      <input
                        id="inbox-reply-input"
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Type a reply or / for quick-reply shortcuts..."
                        className="flex-1 px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />

                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                )
              ) : (
                <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <span className="leading-relaxed">
                    24-hour customer reply window is closed (opens automatically as soon as the customer texts you).
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {callReadiness?.canTriggerTalkNexPhoneCall && (
                      <button
                        type="button"
                        disabled={triggeringTalkNex}
                        onClick={() => handleTriggerTalkNexAiCall('PSTN_SIP')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {triggeringTalkNex ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <AiVoiceIcon className="w-3.5 h-3.5" />
                        )}
                        <span>Call Phone with TalkNex AI</span>
                      </button>
                    )}
                    <Link
                      href={`/dashboard/messages?phone=${encodeURIComponent(
                        activeConv.contact.phone
                      )}&phoneNumberId=${encodeURIComponent(
                        activeConv.metaPhoneNumberId || activeConv.phoneNumberId
                      )}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" /> Re-engage with Template
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 hidden md:flex flex-col items-center justify-center bg-[#ECE5DD]/50 p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <InboxIcon className="w-7 h-7" />
            </div>
            <h3 className="text-base font-black text-slate-900">WA IGNITE Live WhatsApp Desk</h3>
            <p className="text-xs text-slate-600 max-w-md leading-relaxed">
              Connect your WhatsApp Business number under WhatsApp Numbers. Every incoming customer message will pop up here live in real time so your team can reply instantly.
            </p>
          </div>
        )}

        {/* COLUMN 3: Contact Context & Internal CRM Notes */}
        {activeConv && (
          <div className="w-80 bg-white flex-col shrink-0 overflow-y-auto p-6 space-y-6 hidden xl:flex">
            {renderCRMContent()}
          </div>
        )}

        {/* Mobile / Tablet CRM Profile Slide-Over Drawer */}
        {showMobileProfile && activeConv && (
          <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
            <div
              onClick={() => setShowMobileProfile(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            />
            <div className="relative w-full max-w-sm bg-white h-full shadow-2xl z-10 flex flex-col p-6 space-y-6 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
                <h3 className="text-sm font-black text-slate-900">Customer CRM Profile</h3>
                <button
                  type="button"
                  onClick={() => setShowMobileProfile(false)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                  aria-label="Close CRM profile"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderCRMContent()}
            </div>
          </div>
        )}
      </div>

      {/* Modal: Log Meta CAPI Conversion */}
      {showCapiModal && activeConv && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Log Meta CAPI Conversion
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCapiModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
                aria-label="Close conversion modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Attribute a closed deal or qualified lead back to Meta Ads Manager via Conversions API for{' '}
              <strong className="text-slate-900">{activeConv.contact.name}</strong> (
              <span className="font-mono">{activeConv.adHeadline || activeConv.adSourceId}</span>).
            </p>

            <form onSubmit={handleLogCapiConversion} className="space-y-4">
              <div>
                <label
                  htmlFor="capi-event-select"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Conversion Event
                </label>
                <select
                  id="capi-event-select"
                  value={capiEventName}
                  onChange={(e) => setCapiEventName(e.target.value as 'Purchase' | 'Lead')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800"
                >
                  <option value="Purchase">Purchase — Paid Order / Invoice</option>
                  <option value="Lead">Lead — Qualified Sales Lead</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="capi-value-input"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Order / Lead Value (₹ INR)
                </label>
                <input
                  id="capi-value-input"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={capiValueInr}
                  onChange={(e) => setCapiValueInr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCapiModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loggingCapi}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {loggingCapi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send to Meta CAPI</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Send 1-Click In-Chat Razorpay Payment Link */}
      {showPaymentModal && activeConv && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <IndianRupee className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Send In-Chat UPI / Card Payment Link
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-600 leading-relaxed">
              Generate an instant Razorpay payment link for{' '}
              <strong className="text-slate-900">{activeConv.contact.name}</strong> and send an automatic WhatsApp payment receipt as soon as it is paid.
            </p>

            <form onSubmit={handleSendPaymentLink} className="space-y-4">
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Amount (₹ INR) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  step="1"
                  required
                  value={payAmountInr}
                  onChange={(e) => setPayAmountInr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">
                  Order / Invoice Description <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={payDescription}
                  onChange={(e) => setPayDescription(e.target.value)}
                  placeholder="e.g. Order #INV-2048 • Annual Plan"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPaymentLink}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {creatingPaymentLink ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Send Payment Link</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

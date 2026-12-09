import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { InboxGateway } from '../inbox/inbox.gateway';
import { TalkNexBridgeService } from '../talknex-bridge/talknex-bridge.service';
import { formatGuidedMetaErrorForUser } from '../../common/security/meta-error-translator';
import {
  RequestCallPermissionDto,
  InitiateOutboundCallDto,
  AnswerCallDto,
  UpdateCallRoutingDto,
} from './dto/calls.dto';
import {
  decryptSecret,
  META_CONFIG,
  buildMetaMessagePayload,
  assertSafeExternalUrl,
  maskPhoneNumber,
  shouldMaskPhoneForRole,
} from '@convoza/configuration';
import {
  CallDirection,
  CallStatus,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@convoza/shared-types';

@Injectable()
export class CallsService {
  private readonly logger = new Logger(CallsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inboxGateway: InboxGateway,
    @Optional() private readonly talknexBridge?: TalkNexBridgeService
  ) {}

  private buildCallsWhere(
    organizationId: string,
    query: {
      status?: string;
      direction?: string;
      leadTemperature?: string;
      conversationId?: string;
      search?: string;
    }
  ): Record<string, any> {
    const where: Record<string, any> = { organizationId };
    if (query.status) {
      const normalizedStatus = query.status.trim().toUpperCase();
      if (normalizedStatus === 'ACTIVE') {
        where.status = { in: [CallStatus.RINGING, CallStatus.IN_PROGRESS] };
      } else {
        where.status = normalizedStatus as CallStatus;
      }
    }
    if (query.direction) where.direction = query.direction.trim().toUpperCase() as CallDirection;
    if (query.conversationId) where.conversationId = query.conversationId.trim();
    if (query.leadTemperature) {
      const temp = query.leadTemperature.trim().toUpperCase();
      if (temp === 'HOT' || temp === 'WARM' || temp === 'COLD') {
        where.leadTemperature = temp;
      }
    }
    if (query.search?.trim()) {
      const q = query.search.trim().slice(0, 120);
      where.OR = [
        { metaCallId: { contains: q, mode: 'insensitive' } },
        { transcriptSummary: { contains: q, mode: 'insensitive' } },
        { nextAction: { contains: q, mode: 'insensitive' } },
        { agentName: { contains: q, mode: 'insensitive' } },
        { contact: { name: { contains: q, mode: 'insensitive' } } },
        { contact: { phone: { contains: q, mode: 'insensitive' } } },
      ];
    }
    return where;
  }

  private escapeCsvCell(value: unknown): string {
    let str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
    // Neutralize CWE-1236 spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  async getCalls(
    organizationId: string,
    query: {
      page?: number;
      limit?: number;
      status?: string;
      direction?: string;
      leadTemperature?: string;
      conversationId?: string;
      search?: string;
      userRole?: string;
      maskAgentPhones?: boolean;
    }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where = this.buildCallsWhere(organizationId, query);

    const [
      total,
      items,
      totalCalls,
      answeredCalls,
      missedCalls,
      outboundCalls,
      activeCalls,
      hotLeads,
      durationAgg,
    ] = await Promise.all([
      this.prisma.whatsAppCall.count({ where }),
      this.prisma.whatsAppCall.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
        select: {
          id: true,
          organizationId: true,
          phoneNumberId: true,
          contactId: true,
          conversationId: true,
          metaCallId: true,
          direction: true,
          status: true,
          answeredByUserId: true,
          durationSeconds: true,
          talknexSessionId: true,
          agentName: true,
          leadTemperature: true,
          leadScore: true,
          transcriptSummary: true,
          nextAction: true,
          endedReason: true,
          recordingUrl: true,
          extractedDetails: true,
          transcriptTurns: true,
          startedAt: true,
          answeredAt: true,
          endedAt: true,
          contact: { select: { id: true, name: true, phone: true, email: true } },
          phoneNumber: {
            select: { id: true, displayPhoneNumber: true, verifiedName: true },
          },
        },
      }),
      this.prisma.whatsAppCall.count({ where: { organizationId } }),
      this.prisma.whatsAppCall.count({
        where: { organizationId, status: { in: [CallStatus.COMPLETED, CallStatus.IN_PROGRESS] } },
      }),
      this.prisma.whatsAppCall.count({
        where: { organizationId, status: CallStatus.MISSED },
      }),
      this.prisma.whatsAppCall.count({
        where: { organizationId, direction: CallDirection.OUTBOUND },
      }),
      this.prisma.whatsAppCall.count({
        where: { organizationId, status: { in: [CallStatus.RINGING, CallStatus.IN_PROGRESS] } },
      }),
      this.prisma.whatsAppCall.count({
        where: { organizationId, leadTemperature: 'HOT' },
      }),
      this.prisma.whatsAppCall.aggregate({
        where: { organizationId, durationSeconds: { gt: 0 } },
        _avg: { durationSeconds: true },
      }),
    ]);

    const mask = shouldMaskPhoneForRole(query.userRole, query.maskAgentPhones);
    const sanitized = items.map((c) => {
      const turnCount = Array.isArray(c.transcriptTurns) ? c.transcriptTurns.length : 0;
      const { transcriptTurns: _omitTurns, ...rest } = c;
      return {
        ...rest,
        turnCount,
        contact: c.contact
          ? {
              ...c.contact,
              phone: mask ? maskPhoneNumber(c.contact.phone) : c.contact.phone,
            }
          : null,
      };
    });

    return {
      items: sanitized,
      stats: {
        totalCalls,
        answeredCalls,
        answeredCount: answeredCalls,
        missedCalls,
        missedCount: missedCalls,
        outboundCalls,
        activeCalls,
        hotLeads,
        avgDurationSeconds: Math.round(durationAgg._avg.durationSeconds || 0),
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getCallDetail(
    organizationId: string,
    callId: string,
    opts: { userRole?: string; maskAgentPhones?: boolean } = {}
  ) {
    const call = await this.prisma.whatsAppCall.findFirst({
      where: { id: callId, organizationId },
      include: {
        contact: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            customFields: true,
            tags: {
              include: {
                tag: { select: { id: true, name: true, color: true } },
              },
            },
          },
        },
        phoneNumber: {
          select: { id: true, displayPhoneNumber: true, verifiedName: true },
        },
      },
    });
    if (!call) {
      throw new NotFoundException('Call record not found');
    }

    const mask = shouldMaskPhoneForRole(opts.userRole, opts.maskAgentPhones);
    const { sdpOffer: _omitOffer, sdpAnswer: _omitAnswer, ...safeCall } = call;
    return {
      ...safeCall,
      turnCount: Array.isArray(call.transcriptTurns) ? call.transcriptTurns.length : 0,
      contact: call.contact
        ? {
            id: call.contact.id,
            name: call.contact.name,
            phone: mask ? maskPhoneNumber(call.contact.phone) : call.contact.phone,
            email: call.contact.email,
            customFields: call.contact.customFields,
            tags: (call.contact.tags || []).map((ct) => ct.tag),
          }
        : null,
    };
  }

  async exportCallsCsv(
    organizationId: string,
    query: {
      status?: string;
      direction?: string;
      leadTemperature?: string;
      search?: string;
      userRole?: string;
      maskAgentPhones?: boolean;
    }
  ): Promise<string> {
    const where = this.buildCallsWhere(organizationId, query);
    const rows = await this.prisma.whatsAppCall.findMany({
      where,
      take: 2000,
      orderBy: { startedAt: 'desc' },
      select: {
        startedAt: true,
        direction: true,
        status: true,
        durationSeconds: true,
        agentName: true,
        leadTemperature: true,
        leadScore: true,
        transcriptSummary: true,
        nextAction: true,
        extractedDetails: true,
        contact: { select: { name: true, phone: true, email: true } },
        phoneNumber: { select: { displayPhoneNumber: true } },
      },
    });

    const mask = shouldMaskPhoneForRole(query.userRole, query.maskAgentPhones);
    const header = [
      'Started At',
      'Caller Name',
      'Caller Phone',
      'Caller Email',
      'Business Number',
      'Direction',
      'Status',
      'Duration (s)',
      'AI Agent',
      'Lead Temperature',
      'Lead Score',
      'Company',
      'Budget',
      'Requirement',
      'Timeline',
      'Call Summary',
      'Next Step',
    ];

    const lines = [header.map((h) => this.escapeCsvCell(h)).join(',')];
    for (const r of rows) {
      const details = (r.extractedDetails || {}) as Record<string, any>;
      const rawPhone = r.contact?.phone || '';
      const displayPhone = mask && rawPhone ? maskPhoneNumber(rawPhone) : rawPhone;
      const cells = [
        r.startedAt ? new Date(r.startedAt).toISOString() : '',
        r.contact?.name || details.customerName || '',
        displayPhone,
        r.contact?.email || details.email || '',
        r.phoneNumber?.displayPhoneNumber || '',
        r.direction,
        r.status,
        r.durationSeconds ?? 0,
        r.agentName || '',
        r.leadTemperature || '',
        r.leadScore !== null && r.leadScore !== undefined ? `${r.leadScore}/100` : '',
        details.company || '',
        details.budget || '',
        details.need || '',
        details.timeline || '',
        r.transcriptSummary || '',
        r.nextAction || '',
      ];
      lines.push(cells.map((c) => this.escapeCsvCell(c)).join(','));
    }

    return lines.join('\r\n');
  }

  async getRoutingConfig(organizationId: string, phoneId: string) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    return {
      phoneId: phone.id,
      phoneNumberId: phone.phoneNumberId,
      displayPhoneNumber: phone.displayPhoneNumber,
      verifiedName: phone.verifiedName,
      callingEnabled: phone.callingEnabled,
      inboundCallMode: (phone as any).inboundCallMode || 'AI_INSTANT',
      inboundAiFallbackSeconds: Number((phone as any).inboundAiFallbackSeconds ?? 15),
      sipConfig: phone.sipConfig || { enabled: false, sipUri: '', transport: 'TLS' },
      offHoursVoiceWebhookUrl: phone.offHoursVoiceWebhookUrl || '',
      missedCallAutoReply:
        phone.missedCallAutoReply ||
        'Sorry we missed your WhatsApp call! Please leave a message here and our team will call or reply shortly.',
    };
  }

  private async syncMetaCallingSettings(
    phoneNumberId: string,
    encryptedToken: string | undefined,
    enabled: boolean
  ): Promise<{ synced: boolean; error?: string }> {
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    if (!hasLiveToken) {
      return { synced: false };
    }

    try {
      await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${phoneNumberId}/settings`,
        {
          calling: enabled
            ? {
                status: 'ENABLED',
                call_icon_visibility: 'DEFAULT',
                callback_permission_status: 'ENABLED',
              }
            : { status: 'DISABLED' },
        },
        {
          headers: {
            Authorization: `Bearer ${decryptedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
      return { synced: true };
    } catch (err: any) {
      const msg =
        err.response?.data?.error?.error_user_msg ||
        err.response?.data?.error?.message ||
        err.message;
      this.logger.warn(`Meta Calling settings sync failed for ${phoneNumberId}: ${msg}`);
      return { synced: false, error: msg };
    }
  }

  async updateRoutingConfig(
    organizationId: string,
    phoneId: string,
    dto: UpdateCallRoutingDto
  ) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
      include: {
        whatsappAccount: { include: { credentials: true } },
      },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    let safeVoiceUrl: string | null | undefined = undefined;
    if (dto.offHoursVoiceWebhookUrl !== undefined) {
      const trimmed = dto.offHoursVoiceWebhookUrl.trim();
      if (trimmed) {
        try {
          safeVoiceUrl = assertSafeExternalUrl(trimmed);
        } catch (err: any) {
          throw new BadRequestException(err.message);
        }
      } else {
        safeVoiceUrl = null;
      }
    }

    if (dto.callingEnabled !== undefined) {
      const syncResult = await this.syncMetaCallingSettings(
        phone.phoneNumberId,
        phone.whatsappAccount?.credentials?.encryptedToken,
        dto.callingEnabled
      );
      if (syncResult.error) {
        throw new BadRequestException(
          `Could not update Calling API status on Meta: ${syncResult.error}`
        );
      }
    }

    await this.prisma.phoneNumber.update({
      where: { id: phone.id },
      data: {
        ...(dto.callingEnabled !== undefined && { callingEnabled: dto.callingEnabled }),
        ...(dto.inboundCallMode !== undefined && { inboundCallMode: dto.inboundCallMode }),
        ...(dto.inboundAiFallbackSeconds !== undefined && {
          inboundAiFallbackSeconds: dto.inboundAiFallbackSeconds,
        }),
        ...(dto.sipConfig !== undefined && { sipConfig: dto.sipConfig as any }),
        ...(safeVoiceUrl !== undefined && { offHoursVoiceWebhookUrl: safeVoiceUrl }),
        ...(dto.missedCallAutoReply !== undefined && {
          missedCallAutoReply: dto.missedCallAutoReply.trim() || null,
        }),
      },
    });

    return this.getRoutingConfig(organizationId, phone.id);
  }

  /**
   * Programmatic Pre-Flight Hierarchy Check before asking Meta for call permission or placing a call.
   * Enforces: 24h Window -> Meta Calling Status -> Business Verification Tier -> 1/day & 2/week Consent Cap -> TalkNex AI availability.
   */
  async getCallingReadiness(organizationId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
      include: {
        contact: true,
        phoneNumber: true,
      },
    });
    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    const now = Date.now();
    const isWindowActive = Boolean(
      conv.customerWindowExpiresAt && new Date(conv.customerWindowExpiresAt).getTime() > now
    );
    const callPermGranted =
      conv.callPermissionStatus === 'GRANTED' &&
      (!conv.callPermissionExpiresAt || new Date(conv.callPermissionExpiresAt).getTime() > now);

    const since24h = new Date(now - 24 * 60 * 60 * 1000);
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);

    const [reqCount24h, reqCount7d, talknexCfg] = await Promise.all([
      this.prisma.message.count({
        where: {
          organizationId,
          contactId: conv.contactId,
          direction: MessageDirection.OUTBOUND,
          type: MessageType.INTERACTIVE,
          body: { startsWith: '[Call Permission Request]' },
          status: { not: MessageStatus.FAILED },
          createdAt: { gte: since24h },
        },
      }),
      this.prisma.message.count({
        where: {
          organizationId,
          contactId: conv.contactId,
          direction: MessageDirection.OUTBOUND,
          type: MessageType.INTERACTIVE,
          body: { startsWith: '[Call Permission Request]' },
          status: { not: MessageStatus.FAILED },
          createdAt: { gte: since7d },
        },
      }),
      this.prisma.talkNexBridgeConfig
        .findUnique({ where: { organizationId } })
        .catch(() => null),
    ]);

    const talknexReady = Boolean(talknexCfg?.enabled && talknexCfg?.talknexOrgId);
    const hasLiveSipTrunk = Boolean((talknexCfg as any)?.hasLiveSipTrunk);
    const canTriggerTalkNexWhatsAppCall = Boolean(talknexReady && callPermGranted);
    const canTriggerTalkNexPhoneCall = Boolean(talknexReady && hasLiveSipTrunk);
    const tier = String(conv.phoneNumber?.messagingLimitTier || 'TIER_250').toUpperCase();
    const isStarterUnverifiedTier = tier === 'TIER_50' || tier === 'TIER_250';

    let blockReasonCode:
      | 'WINDOW_CLOSED'
      | 'CALLING_DISABLED'
      | 'DAILY_LIMIT_REACHED'
      | 'WEEKLY_LIMIT_REACHED'
      | 'TIER_LOW_WARNING'
      | null = null;
    let explanation = 'Ready to request WhatsApp call permission or place a WhatsApp voice call.';
    let recommendedAction = 'Send a 1-tap call permission prompt to this customer.';

    if (callPermGranted) {
      explanation = 'Customer has granted 7-day WhatsApp calling permission.';
      recommendedAction = talknexReady
        ? 'Call live on WhatsApp with TalkNex AI (zero PC mic needed) or place a human WhatsApp voice call from your browser.'
        : 'Place a live human WhatsApp voice call right from your browser.';
    } else if (!isWindowActive) {
      blockReasonCode = 'WINDOW_CLOSED';
      explanation =
        'The 24-hour WhatsApp customer reply window is closed. Meta blocks call permission prompts until the customer replies.';
      recommendedAction = canTriggerTalkNexPhoneCall
        ? 'Send an approved re-engagement template so they reply, OR place an instant TalkNex AI Phone Call.'
        : 'Send an approved WhatsApp template first — as soon as the customer replies, you can request 7-day WhatsApp call permission (or they can call your WhatsApp number free anytime!).';
    } else if (reqCount24h >= 1) {
      blockReasonCode = 'DAILY_LIMIT_REACHED';
      explanation =
        'Meta allows at most 1 call permission request per customer every 24 hours, and you already sent one today.';
      recommendedAction = canTriggerTalkNexPhoneCall
        ? 'Wait for the customer to tap Allow on your existing prompt, OR call them immediately via TalkNex Phone AI.'
        : 'Wait for the customer to tap Allow on today’s request, or invite them to call your WhatsApp number directly (inbound calls are 100% free).';
    } else if (reqCount7d >= 2) {
      blockReasonCode = 'WEEKLY_LIMIT_REACHED';
      explanation =
        'Meta allows at most 2 call permission requests per customer in a 7-day rolling window.';
      recommendedAction = canTriggerTalkNexPhoneCall
        ? 'Place a normal phone call via TalkNex AI instead, or ask the customer to call your WhatsApp number directly (inbound WhatsApp calls are 100% free).'
        : 'Ask the customer to tap the call button on your WhatsApp profile (incoming WhatsApp calls are always 100% free and TalkNex AI answers automatically).';
    } else if (isStarterUnverifiedTier) {
      blockReasonCode = 'TIER_LOW_WARNING';
      explanation =
        'This number is currently on Meta’s starter 250/day limit. Inbound customer WhatsApp calls work free today, while Meta may require Business Verification (2,000+/day) for outbound WhatsApp calls.';
      recommendedAction =
        'You can still request permission inside this open 24h chat, or verify your business in Meta Business Manager to unlock full outbound calling.';
    }

    const canRequestPermission =
      !callPermGranted &&
      isWindowActive &&
      reqCount24h < 1 &&
      reqCount7d < 2;

    return {
      conversationId: conv.id,
      phoneNumberId: conv.phoneNumberId,
      isWindowActive,
      callingEnabled: Boolean(conv.phoneNumber?.callingEnabled),
      inboundCallMode: (conv.phoneNumber as any)?.inboundCallMode || 'AI_INSTANT',
      callPermissionStatus: conv.callPermissionStatus,
      callPermissionGranted: callPermGranted,
      messagingLimitTier: tier,
      isStarterUnverifiedTier,
      requestsLast24h: reqCount24h,
      requestsLast7d: reqCount7d,
      canRequestPermission,
      canPlaceWhatsAppCall: callPermGranted,
      talknexReady,
      hasLiveSipTrunk,
      canTriggerTalkNexWhatsAppCall,
      canTriggerTalkNexPhoneCall,
      canTriggerTalkNexAiCall: canTriggerTalkNexWhatsAppCall || canTriggerTalkNexPhoneCall,
      talknexAgentName: talknexCfg?.defaultAgentName || 'TalkNex AI Agent',
      blockReasonCode,
      explanation,
      recommendedAction,
    };
  }

  /**
   * Send official Meta 1-tap Call Permission Request inside a conversation
   */
  async requestCallPermission(organizationId: string, dto: RequestCallPermissionDto) {
    const readiness = await this.getCallingReadiness(organizationId, dto.conversationId);
    if (readiness.callPermissionGranted) {
      return {
        success: true,
        alreadyGranted: true,
        callPermissionStatus: 'GRANTED',
        message: 'Customer already granted WhatsApp calling permission — you can call them right away.',
      };
    }
    if (!readiness.canRequestPermission) {
      throw new BadRequestException(`${readiness.explanation} Next step: ${readiness.recommendedAction}`);
    }

    const conv = await this.prisma.conversation.findFirst({
      where: { id: dto.conversationId, organizationId },
      include: {
        contact: true,
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
    });
    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    const bodyText =
      dto.bodyText?.trim() ||
      'May our team call you on WhatsApp to help resolve your request quickly?';

    const encryptedToken = conv.phoneNumber.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    let liveWamid: string | undefined;
    if (hasLiveToken) {
      const payload = buildMetaMessagePayload({
        recipientPhone: conv.contact.phone,
        type: MessageType.INTERACTIVE,
        interactive: {
          kind: 'CALL_PERMISSION_REQUEST',
          bodyText,
        },
      });
      const sendPermissionRequest = () =>
        axios.post(`${META_CONFIG.GRAPH_API_BASE}/${conv.phoneNumberId}/messages`, payload, {
          headers: {
            Authorization: `Bearer ${decryptedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        });

      try {
        const res = await sendPermissionRequest();
        liveWamid = res.data?.messages?.[0]?.id;
      } catch (err: any) {
        const metaCode = err.response?.data?.error?.code;
        if (metaCode === 130000) {
          // Auto-enable Meta Calling API on this phone number and retry once
          const syncRes = await this.syncMetaCallingSettings(
            conv.phoneNumberId,
            encryptedToken,
            true
          );
          if (syncRes.synced) {
            await this.prisma.phoneNumber
              .update({
                where: { id: conv.phoneNumber.id },
                data: { callingEnabled: true },
              })
              .catch(() => {});
            try {
              const retryRes = await sendPermissionRequest();
              liveWamid = retryRes.data?.messages?.[0]?.id;
            } catch (retryErr: any) {
              const retryCode = retryErr.response?.data?.error?.code;
              const retryMsg =
                retryErr.response?.data?.error?.error_user_msg ||
                retryErr.response?.data?.error?.message ||
                retryErr.message;
              throw new BadRequestException(formatGuidedMetaErrorForUser(retryCode, retryMsg));
            }
          } else {
            throw new BadRequestException(
              formatGuidedMetaErrorForUser(130000, syncRes.error)
            );
          }
        } else {
          const rawCode = err.response?.data?.error?.code;
          const msg =
            err.response?.data?.error?.error_user_msg ||
            err.response?.data?.error?.message ||
            err.message;
          throw new BadRequestException(formatGuidedMetaErrorForUser(rawCode, msg));
        }
      }
    }

    const message = await this.prisma.message.create({
      data: {
        organizationId,
        phoneNumberId: conv.phoneNumberId,
        contactId: conv.contactId,
        conversationId: conv.id,
        direction: MessageDirection.OUTBOUND,
        type: MessageType.INTERACTIVE,
        status: hasLiveToken ? MessageStatus.SENT : MessageStatus.QUEUED,
        wamid: liveWamid,
        sentAt: hasLiveToken ? new Date() : undefined,
        body: `[Call Permission Request] ${bodyText}`,
        billingCategory: 'SERVICE',
        isBillable: false,
      },
    });

    const updatedConv = await this.prisma.conversation.update({
      where: { id: conv.id },
      data: {
        callPermissionStatus: 'REQUESTED',
        lastMessageAt: new Date(),
        lastMessagePreview: `[Call Permission Request]`,
      },
    });

    this.inboxGateway.broadcastNewMessage(organizationId, message);
    this.inboxGateway.broadcastConversationUpdate(organizationId, updatedConv);

    return {
      success: true,
      callPermissionStatus: 'REQUESTED',
      message,
    };
  }

  /**
   * Initiate an outbound WhatsApp VoIP call (requires active 7-day customer call consent)
   */
  async initiateOutboundCall(
    organizationId: string,
    userId: string,
    dto: InitiateOutboundCallDto
  ) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: dto.conversationId, organizationId },
      include: {
        contact: true,
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
    });
    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    const consentValid =
      conv.callPermissionStatus === 'GRANTED' &&
      (!conv.callPermissionExpiresAt || new Date(conv.callPermissionExpiresAt) > new Date());

    if (!consentValid) {
      throw new BadRequestException(
        'Meta policy requires active customer Call Permission before placing an outbound WhatsApp call. Click "Request Call Permission" first.'
      );
    }

    const encryptedToken = conv.phoneNumber.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    let metaCallId = `wacall_local_${crypto.randomBytes(8).toString('hex')}`;
    let sdpAnswer: string | undefined;

    if (hasLiveToken) {
      try {
        const res = await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${conv.phoneNumberId}/calls`,
          {
            messaging_product: 'whatsapp',
            to: conv.contact.phone.replace(/[^\d]/g, ''),
            action: 'connect',
            session: {
              sdp_type: 'offer',
              sdp: dto.sdpOffer,
            },
          },
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
        metaCallId = res.data?.calls?.[0]?.id || res.data?.id || metaCallId;
        sdpAnswer = res.data?.session?.sdp;
      } catch (err: any) {
        const msg =
          err.response?.data?.error?.error_user_msg ||
          err.response?.data?.error?.message ||
          err.message;
        throw new BadRequestException(`Meta Calling API error: ${msg}`);
      }
    }

    const call = await this.prisma.whatsAppCall.create({
      data: {
        organizationId,
        phoneNumberId: conv.phoneNumberId,
        contactId: conv.contactId,
        conversationId: conv.id,
        metaCallId,
        direction: CallDirection.OUTBOUND,
        status: CallStatus.RINGING,
        answeredByUserId: userId,
        sdpOffer: dto.sdpOffer,
        sdpAnswer: sdpAnswer || null,
      },
    });

    this.inboxGateway.broadcastCallStatus(organizationId, {
      callId: call.id,
      metaCallId: call.metaCallId,
      status: call.status,
      durationSeconds: 0,
    });

    return { call, sdpAnswer };
  }

  /**
   * Answer an incoming ringing WhatsApp WebRTC call from Shared Inbox
   */
  async answerIncomingCall(
    organizationId: string,
    callId: string,
    userId: string,
    dto: AnswerCallDto
  ) {
    const call = await this.prisma.whatsAppCall.findFirst({
      where: { id: callId, organizationId },
      include: {
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
    });
    if (!call) {
      throw new NotFoundException('Call session not found');
    }

    const encryptedToken = call.phoneNumber.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    if (hasLiveToken && !call.metaCallId.startsWith('wacall_local_')) {
      try {
        // Meta recommends sending pre_accept before accept to eliminate initial audio clipping
        await axios
          .post(
            `${META_CONFIG.GRAPH_API_BASE}/${call.phoneNumberId}/calls`,
            {
              messaging_product: 'whatsapp',
              call_id: call.metaCallId,
              action: 'pre_accept',
              session: {
                sdp_type: 'answer',
                sdp: dto.sdpAnswer,
              },
            },
            {
              headers: {
                Authorization: `Bearer ${decryptedToken}`,
                'Content-Type': 'application/json',
              },
              timeout: 6000,
            }
          )
          .catch(() => undefined);

        await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${call.phoneNumberId}/calls`,
          {
            messaging_product: 'whatsapp',
            call_id: call.metaCallId,
            action: 'accept',
            session: {
              sdp_type: 'answer',
              sdp: dto.sdpAnswer,
            },
          },
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
      } catch (err: any) {
        const msg = err.response?.data?.error?.message || err.message;
        throw new BadRequestException(`Failed to accept WhatsApp call on Meta: ${msg}`);
      }
    }

    const updated = await this.prisma.whatsAppCall.update({
      where: { id: call.id },
      data: {
        status: CallStatus.IN_PROGRESS,
        answeredByUserId: userId,
        answeredAt: new Date(),
        sdpAnswer: dto.sdpAnswer,
      },
    });

    this.inboxGateway.broadcastCallStatus(organizationId, {
      callId: updated.id,
      metaCallId: updated.metaCallId,
      status: updated.status,
      durationSeconds: 0,
    });

    return updated;
  }

  async rejectOrHangupCall(
    organizationId: string,
    callId: string,
    action: 'reject' | 'terminate'
  ) {
    const call = await this.prisma.whatsAppCall.findFirst({
      where: { id: callId, organizationId },
      include: {
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
    });
    if (!call) {
      throw new NotFoundException('Call session not found');
    }

    const encryptedToken = call.phoneNumber.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    const tasks: Array<Promise<unknown>> = [];

    if (hasLiveToken && !call.metaCallId.startsWith('wacall_local_') && !call.metaCallId.startsWith('talknex_')) {
      tasks.push(
        axios
          .post(
            `${META_CONFIG.GRAPH_API_BASE}/${call.phoneNumberId}/calls`,
            {
              messaging_product: 'whatsapp',
              call_id: call.metaCallId,
              action,
            },
            {
              headers: {
                Authorization: `Bearer ${decryptedToken}`,
                'Content-Type': 'application/json',
              },
              timeout: 6000,
            }
          )
          .catch((err: any) => {
            this.logger.warn(`Meta call ${action} notice: ${err.message}`);
          })
      );
    }

    if (call.talknexSessionId && this.talknexBridge) {
      tasks.push(
        this.talknexBridge
          .relayWhatsAppCallTerminate(
            organizationId,
            call.talknexSessionId,
            call.metaCallId,
            action === 'reject' ? 'AGENT_REJECTED' : 'AGENT_TERMINATED'
          )
          .catch((err: any) => {
            this.logger.warn(`TalkNex call terminate relay notice: ${err?.message || err}`);
          })
      );
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }

    const now = new Date();
    const durationSeconds = call.answeredAt
      ? Math.max(0, Math.round((now.getTime() - new Date(call.answeredAt).getTime()) / 1000))
      : 0;
    const nextStatus = action === 'reject' ? CallStatus.REJECTED : CallStatus.COMPLETED;

    const updated = await this.prisma.whatsAppCall.update({
      where: { id: call.id },
      data: {
        status: nextStatus,
        durationSeconds,
        endedAt: now,
        endedReason: action === 'reject' ? 'AGENT_REJECTED' : 'AGENT_TERMINATED',
      },
    });

    this.inboxGateway.broadcastCallStatus(organizationId, {
      callId: updated.id,
      metaCallId: updated.metaCallId,
      conversationId: updated.conversationId,
      talknexSessionId: updated.talknexSessionId,
      agentName: updated.agentName,
      status: updated.status,
      durationSeconds,
    });

    return updated;
  }
}

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { InboxGateway } from '../inbox/inbox.gateway';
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
    private readonly inboxGateway: InboxGateway
  ) {}

  async getCalls(
    organizationId: string,
    query: {
      page?: number;
      limit?: number;
      status?: string;
      direction?: string;
      userRole?: string;
      maskAgentPhones?: boolean;
    }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: any = { organizationId };
    if (query.status) where.status = query.status as CallStatus;
    if (query.direction) where.direction = query.direction as CallDirection;

    const [
      total,
      items,
      totalCalls,
      answeredCalls,
      missedCalls,
      outboundCalls,
      durationAgg,
    ] = await Promise.all([
      this.prisma.whatsAppCall.count({ where }),
      this.prisma.whatsAppCall.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
        include: {
          contact: { select: { id: true, name: true, phone: true } },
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
      this.prisma.whatsAppCall.aggregate({
        where: { organizationId, durationSeconds: { gt: 0 } },
        _avg: { durationSeconds: true },
      }),
    ]);

    const mask = shouldMaskPhoneForRole(query.userRole, query.maskAgentPhones);
    const sanitized = items.map((c) => ({
      ...c,
      contact: c.contact
        ? {
            ...c.contact,
            phone: mask ? maskPhoneNumber(c.contact.phone) : c.contact.phone,
          }
        : null,
    }));

    return {
      items: sanitized,
      stats: {
        totalCalls,
        answeredCalls,
        missedCalls,
        outboundCalls,
        avgDurationSeconds: Math.round(durationAgg._avg.durationSeconds || 0),
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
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
   * Send official Meta 1-tap Call Permission Request inside a conversation
   */
  async requestCallPermission(organizationId: string, dto: RequestCallPermissionDto) {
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
              const retryMsg =
                retryErr.response?.data?.error?.error_user_msg ||
                retryErr.response?.data?.error?.message ||
                retryErr.message;
              throw new BadRequestException(`Meta Calling permission request failed: ${retryMsg}`);
            }
          } else {
            throw new BadRequestException(
              `Meta Calling permission request failed: ${syncRes.error || 'Could not enable Calling API on Meta for this phone number.'}`
            );
          }
        } else {
          const msg =
            err.response?.data?.error?.error_user_msg ||
            err.response?.data?.error?.message ||
            err.message;
          throw new BadRequestException(`Meta Calling permission request failed: ${msg}`);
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

    if (hasLiveToken && !call.metaCallId.startsWith('wacall_local_')) {
      try {
        await axios.post(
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
            timeout: 8000,
          }
        );
      } catch (err: any) {
        this.logger.warn(`Meta call ${action} notice: ${err.message}`);
      }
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
      },
    });

    this.inboxGateway.broadcastCallStatus(organizationId, {
      callId: updated.id,
      metaCallId: updated.metaCallId,
      status: updated.status,
      durationSeconds,
    });

    return updated;
  }
}

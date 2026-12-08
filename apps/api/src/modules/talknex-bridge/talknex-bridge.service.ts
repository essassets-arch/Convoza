import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisSecurityService } from '../../common/security/redis-security.service';
import { InboxGateway } from '../inbox/inbox.gateway';
import {
  assertSafeExternalUrlResolved,
  buildMetaMessagePayload,
  decryptSecret,
  encryptSecret,
  META_CONFIG,
} from '@convoza/configuration';
import {
  CallDirection,
  CallStatus,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@convoza/shared-types';
import {
  TriggerTalkNexAiCallDto,
  UpsertTalkNexBridgeDto,
} from './dto/talknex-bridge.dto';
import { formatGuidedMetaErrorForUser } from '../../common/security/meta-error-translator';

const MAX_SIGNATURE_DRIFT_MS = 5 * 60 * 1000;

@Injectable()
export class TalkNexBridgeService {
  private readonly logger = new Logger(TalkNexBridgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisSecurity: RedisSecurityService,
    private readonly inboxGateway: InboxGateway
  ) {}

  /**
   * Computes canonical ESS Bridge HMAC-SHA256 signature matching TalkNex byte-for-byte.
   */
  computeBridgeSignature(timestamp: string, nonce: string, rawBody: string, secret: string): string {
    const digest = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${nonce}.${rawBody}`)
      .digest('hex');
    return `sha256=${digest}`;
  }

  private signHeaders(targetOrgId: string, rawBody: string, secret: string): Record<string, string> {
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const signature = this.computeBridgeSignature(timestamp, nonce, rawBody, secret);
    return {
      'Content-Type': 'application/json',
      'X-ESS-Bridge-Org': targetOrgId,
      'X-ESS-Timestamp': timestamp,
      'X-ESS-Nonce': nonce,
      'X-ESS-Bridge-Signature': signature,
    };
  }

  /**
   * Verifies inbound signed webhook from TalkNex with constant-time compare + 5m drift + single-use nonce lock.
   */
  async verifyInboundBridgeRequest(params: {
    targetOrgId?: string;
    timestamp?: string;
    nonce?: string;
    signature?: string;
    rawBody: string;
  }) {
    const orgId = String(params.targetOrgId || '').trim();
    const ts = String(params.timestamp || '').trim();
    const nonce = String(params.nonce || '').trim();
    const sig = String(params.signature || '').trim();

    if (!orgId || !ts || !nonce || !sig) {
      throw new UnauthorizedException('Missing required TalkNex bridge authentication headers');
    }

    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > MAX_SIGNATURE_DRIFT_MS) {
      throw new UnauthorizedException('TalkNex bridge timestamp expired or invalid');
    }

    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId: orgId },
    });
    if (!cfg || !cfg.enabled) {
      throw new ForbiddenException('TalkNex bridge is not enabled for this workspace');
    }

    const secret = decryptSecret(cfg.encryptedBridgeSecret);
    const expected = this.computeBridgeSignature(ts, nonce, params.rawBody, secret);

    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid TalkNex bridge signature');
    }

    const firstUse = await this.redisSecurity.markSingleUseToken(
      `talknex_bridge:${orgId}`,
      nonce,
      310
    );
    if (!firstUse) {
      throw new UnauthorizedException('Replayed TalkNex bridge request rejected');
    }

    return cfg;
  }

  async getConfig(organizationId: string) {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg) {
      return {
        configured: false,
        enabled: false,
        convozaOrgId: organizationId,
        talknexBaseUrl: 'https://talknex.emperorsmartsolutions.com',
        talknexOrgId: '',
        defaultAgentId: '',
        defaultAgentName: '',
        hasBridgeSecret: false,
        autoSyncSummaries: true,
        autoSendMissedCallTemplate: false,
        missedCallTemplateName: '',
        allowInCallBrochureSend: true,
        defaultPhoneNumberId: '',
        lastVerifiedAt: null,
      };
    }

    return {
      configured: true,
      enabled: cfg.enabled,
      convozaOrgId: organizationId,
      talknexBaseUrl: cfg.talknexBaseUrl,
      talknexOrgId: cfg.talknexOrgId,
      defaultAgentId: cfg.defaultAgentId || '',
      defaultAgentName: cfg.defaultAgentName || '',
      hasBridgeSecret: Boolean(cfg.encryptedBridgeSecret),
      autoSyncSummaries: cfg.autoSyncSummaries,
      autoSendMissedCallTemplate: cfg.autoSendMissedCallTemplate,
      missedCallTemplateName: cfg.missedCallTemplateName || '',
      allowInCallBrochureSend: cfg.allowInCallBrochureSend,
      defaultPhoneNumberId: cfg.defaultPhoneNumberId || '',
      lastVerifiedAt: cfg.lastVerifiedAt,
    };
  }

  async upsertConfig(organizationId: string, dto: UpsertTalkNexBridgeDto) {
    const existing = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });

    const rawUrl = (dto.talknexBaseUrl || existing?.talknexBaseUrl || 'https://talknex.emperorsmartsolutions.com')
      .trim()
      .replace(/\/$/, '');

    // Allow HTTPS external URLs (validated against private/metadata SSRF targets)
    await assertSafeExternalUrlResolved(rawUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });

    if (!existing && !dto.bridgeSecret?.trim()) {
      throw new BadRequestException(
        'Please enter your TalkNex Pairing Key (generated inside TalkNex → Integrations → CONVOZA Bridge).'
      );
    }

    const encryptedBridgeSecret = dto.bridgeSecret?.trim()
      ? encryptSecret(dto.bridgeSecret.trim())
      : existing!.encryptedBridgeSecret;

    await this.prisma.talkNexBridgeConfig.upsert({
      where: { organizationId },
      create: {
        organizationId,
        enabled: dto.enabled ?? true,
        talknexBaseUrl: rawUrl,
        talknexOrgId: dto.talknexOrgId.trim(),
        defaultAgentId: dto.defaultAgentId?.trim() || null,
        defaultAgentName: dto.defaultAgentName?.trim() || null,
        encryptedBridgeSecret,
        autoSyncSummaries: dto.autoSyncSummaries ?? true,
        autoSendMissedCallTemplate: dto.autoSendMissedCallTemplate ?? false,
        missedCallTemplateName: dto.missedCallTemplateName?.trim() || null,
        allowInCallBrochureSend: dto.allowInCallBrochureSend ?? true,
        defaultPhoneNumberId: dto.defaultPhoneNumberId?.trim() || null,
      },
      update: {
        ...(dto.enabled !== undefined && { enabled: dto.enabled }),
        talknexBaseUrl: rawUrl,
        talknexOrgId: dto.talknexOrgId.trim(),
        ...(dto.defaultAgentId !== undefined && {
          defaultAgentId: dto.defaultAgentId.trim() || null,
        }),
        ...(dto.defaultAgentName !== undefined && {
          defaultAgentName: dto.defaultAgentName.trim() || null,
        }),
        encryptedBridgeSecret,
        ...(dto.autoSyncSummaries !== undefined && { autoSyncSummaries: dto.autoSyncSummaries }),
        ...(dto.autoSendMissedCallTemplate !== undefined && {
          autoSendMissedCallTemplate: dto.autoSendMissedCallTemplate,
        }),
        ...(dto.missedCallTemplateName !== undefined && {
          missedCallTemplateName: dto.missedCallTemplateName.trim() || null,
        }),
        ...(dto.allowInCallBrochureSend !== undefined && {
          allowInCallBrochureSend: dto.allowInCallBrochureSend,
        }),
        ...(dto.defaultPhoneNumberId !== undefined && {
          defaultPhoneNumberId: dto.defaultPhoneNumberId.trim() || null,
        }),
      },
    });

    return this.getConfig(organizationId);
  }

  async testConnectionAndListAgents(organizationId: string) {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg) {
      throw new BadRequestException(
        'TalkNex bridge is not configured yet. Save your TalkNex Workspace ID and Pairing Key first.'
      );
    }

    const secret = decryptSecret(cfg.encryptedBridgeSecret);
    const targetUrl = `${cfg.talknexBaseUrl.replace(/\/$/, '')}/api/v1/integrations/convoza/ping`;
    await assertSafeExternalUrlResolved(targetUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });

    const bodyStr = JSON.stringify({ convozaOrgId: organizationId });
    const headers = this.signHeaders(cfg.talknexOrgId, bodyStr, secret);

    try {
      const res = await axios.post(targetUrl, bodyStr, {
        headers,
        timeout: 10000,
        maxRedirects: 0,
      });
      const payload = res.data?.data ?? res.data;

      await this.prisma.talkNexBridgeConfig.update({
        where: { organizationId },
        data: {
          lastVerifiedAt: new Date(),
          ...(!cfg.defaultAgentId && payload?.agents?.[0]?.id
            ? {
                defaultAgentId: payload.agents[0].id,
                defaultAgentName: payload.agents[0].name,
              }
            : {}),
        },
      });

      return {
        connected: true,
        organizationName: payload?.organizationName || 'TalkNex Workspace',
        sandboxMode: Boolean(payload?.sandboxMode),
        agents: Array.isArray(payload?.agents) ? payload.agents : [],
        verifiedAt: new Date().toISOString(),
      };
    } catch (err: any) {
      const detail =
        err.response?.data?.message ||
        err.response?.data?.error?.message ||
        err.message ||
        'Could not reach TalkNex server';
      throw new BadRequestException(
        `TalkNex connection check failed: ${detail}. Verify your TalkNex Workspace ID and Pairing Key match on both sides.`
      );
    }
  }

  async triggerAiCall(
    organizationId: string,
    userId: string,
    dto: TriggerTalkNexAiCallDto
  ) {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled) {
      throw new BadRequestException(
        'TalkNex AI Voice Bridge is not enabled yet. Connect your TalkNex workspace under Voice Calls → TalkNex AI Bridge.'
      );
    }

    let contactPhone = dto.contactPhone?.trim() || '';
    let contactName = dto.contactName?.trim() || '';
    let conversationId = dto.conversationId?.trim() || undefined;
    let phoneNumberId = cfg.defaultPhoneNumberId || '';
    let contactId = '';
    let conversationContext = '';

    if (conversationId) {
      const conv = await this.prisma.conversation.findFirst({
        where: { id: conversationId, organizationId },
        include: {
          contact: true,
          messages: {
            take: 5,
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (!conv) {
        throw new NotFoundException('Conversation not found');
      }
      contactPhone = conv.contact.phone;
      contactName = conv.contact.name || conv.contact.phone;
      phoneNumberId = conv.phoneNumberId;
      contactId = conv.contactId;

      if (conv.messages.length > 0) {
        conversationContext = conv.messages
          .slice()
          .reverse()
          .map(
            (m) =>
              `${m.direction === MessageDirection.INBOUND ? 'Customer' : 'Business'}: ${String(m.body || '').slice(0, 180)}`
          )
          .join('\n');
      }
    }

    if (!contactPhone) {
      throw new BadRequestException('A customer phone number or conversation is required.');
    }

    const secret = decryptSecret(cfg.encryptedBridgeSecret);
    const targetUrl = `${cfg.talknexBaseUrl.replace(/\/$/, '')}/api/v1/integrations/convoza/trigger-call`;
    await assertSafeExternalUrlResolved(targetUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });

    const chosenChannel = dto.channel === 'WHATSAPP' ? 'WHATSAPP' : 'PSTN_SIP';
    const bodyObj = {
      convozaOrgId: organizationId,
      conversationId,
      contactPhone,
      contactName: contactName || contactPhone,
      agentId: dto.agentId?.trim() || cfg.defaultAgentId || undefined,
      channel: chosenChannel,
      conversationContext: conversationContext || undefined,
      reason: dto.reason?.trim() || 'Triggered from CONVOZA Shared Team Inbox',
    };
    const bodyStr = JSON.stringify(bodyObj);
    const headers = this.signHeaders(cfg.talknexOrgId, bodyStr, secret);

    let talknexRes: any;
    try {
      const res = await axios.post(targetUrl, bodyStr, {
        headers,
        timeout: 12000,
        maxRedirects: 0,
      });
      talknexRes = res.data?.data ?? res.data;
    } catch (err: any) {
      const detail =
        err.response?.data?.message ||
        err.response?.data?.error?.message ||
        err.message ||
        'TalkNex could not start the AI voice call';
      throw new BadRequestException(`TalkNex AI Call could not start: ${detail}`);
    }

    // Record inside CONVOZA Call Log & Inbox Timeline so agents have full unified history
    if (contactId && phoneNumberId) {
      await this.prisma.whatsAppCall
        .create({
          data: {
            organizationId,
            phoneNumberId,
            contactId,
            conversationId,
            metaCallId: `talknex_${talknexRes?.callRecordId || crypto.randomUUID().slice(0, 12)}`,
            direction: CallDirection.OUTBOUND,
            status: CallStatus.IN_PROGRESS,
            answeredByUserId: userId,
            transcriptSummary: `TalkNex AI Agent (${talknexRes?.agentName || cfg.defaultAgentName || 'AI Voice Agent'}) call initiated${talknexRes?.sandboxMode ? ' (Sandbox)' : ''}.`,
          },
        })
        .catch((e) => this.logger.warn(`Call log persist warning: ${e.message}`));
    }

    if (conversationId) {
      const note = await this.prisma.internalNote
        .create({
          data: {
            conversationId,
            userId,
            content: `[TalkNex AI Voice Call Started] Agent: ${talknexRes?.agentName || cfg.defaultAgentName || 'AI Voice Agent'} • Mode: ${chosenChannel === 'PSTN_SIP' ? 'Phone Call' : 'WhatsApp Voice'}${talknexRes?.sandboxMode ? ' (Sandbox Mode)' : ''} • Ref: ${talknexRes?.callRecordId || 'queued'}`,
          },
          include: { user: { select: { id: true, name: true, avatarUrl: true } } },
        })
        .catch(() => null);

      if (note) {
        this.inboxGateway.broadcastConversationUpdate(organizationId, {
          id: conversationId,
          talknexCallInitiated: true,
        });
      }
    }

    return {
      success: true,
      callRecordId: talknexRes?.callRecordId,
      roomName: talknexRes?.roomName,
      agentName: talknexRes?.agentName || cfg.defaultAgentName || 'TalkNex AI Agent',
      channel: chosenChannel,
      sandboxMode: Boolean(talknexRes?.sandboxMode),
      status: talknexRes?.status || 'INITIATED',
      message:
        talknexRes?.message ||
        `TalkNex AI Voice Agent (${talknexRes?.agentName || cfg.defaultAgentName || 'AI Agent'}) is calling ${contactName || contactPhone}.`,
    };
  }

  /**
   * Handles verified inbound events from TalkNex:
   * - `call.completed`: syncs AI call summary, BANT score, temperature & recording into CONVOZA Inbox
   * - `tool.send_whatsapp`: sends official WhatsApp brochure/template from CONVOZA's verified number
   */
  async handleInboundTalkNexEvent(organizationId: string, cfg: any, payload: Record<string, any>) {
    const event = String(payload?.event || '').trim();

    if (event === 'tool.send_whatsapp') {
      if (!cfg.allowInCallBrochureSend) {
        return { received: true, sent: false, reason: 'In-call WhatsApp sends are disabled in CONVOZA settings' };
      }
      return this.dispatchTemplateForTalkNex(organizationId, cfg, payload);
    }

    if (event === 'call.completed' || event === 'lead.qualified') {
      return this.syncPostCallSummaryIntoInbox(organizationId, cfg, payload);
    }

    return { received: true, ignored: true, event };
  }

  private normalizePhoneDigits(phone: string): string {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (digits.length === 10) return `+91${digits}`;
    return digits ? `+${digits}` : '';
  }

  private async syncPostCallSummaryIntoInbox(
    organizationId: string,
    cfg: any,
    payload: Record<string, any>
  ) {
    if (!cfg.autoSyncSummaries) {
      return { received: true, synced: false, reason: 'Summary sync disabled' };
    }

    const normalizedPhone = this.normalizePhoneDigits(String(payload.contactPhone || ''));
    const explicitConvId = payload.conversationId ? String(payload.conversationId) : undefined;

    let conv = explicitConvId
      ? await this.prisma.conversation.findFirst({
          where: { id: explicitConvId, organizationId },
          include: { contact: true },
        })
      : null;

    if (!conv && normalizedPhone) {
      const bare = normalizedPhone.replace(/^\+/, '');
      const contact = await this.prisma.contact.findFirst({
        where: {
          organizationId,
          OR: [{ phone: normalizedPhone }, { phone: bare }, { phone: { endsWith: bare.slice(-10) } }],
        },
      });
      if (contact) {
        conv = await this.prisma.conversation.findFirst({
          where: { organizationId, contactId: contact.id },
          orderBy: { lastMessageAt: 'desc' },
          include: { contact: true },
        });
      }
    }

    // Update existing call log if present
    if (payload.callRecordId) {
      const metaId = `talknex_${payload.callRecordId}`;
      const existingCall = await this.prisma.whatsAppCall.findFirst({
        where: { organizationId, metaCallId: metaId },
      });
      if (existingCall) {
        await this.prisma.whatsAppCall.update({
          where: { id: existingCall.id },
          data: {
            status:
              payload.status === 'NO_ANSWER' || payload.endedReason === 'NO_ANSWER'
                ? CallStatus.MISSED
                : CallStatus.COMPLETED,
            durationSeconds: Math.max(0, Math.round(Number(payload.durationSeconds || 0))),
            transcriptSummary: String(payload.summary || existingCall.transcriptSummary || ''),
            endedAt: new Date(),
          },
        });
      }
    }

    let noteId: string | undefined;
    if (conv) {
      const ownerMem = await this.prisma.membership.findFirst({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (ownerMem) {
        const dur = Math.max(0, Math.round(Number(payload.durationSeconds || 0)));
        const lines = [
          `[TalkNex AI Call Summary — ${payload.agentName || cfg.defaultAgentName || 'AI Voice Agent'}]`,
          `Outcome: ${payload.status || 'COMPLETED'} • Duration: ${dur}s${payload.temperature ? ` • Lead: ${payload.temperature}` : ''}${payload.score !== undefined ? ` (${payload.score}/100)` : ''}`,
          payload.summary ? `Summary: ${payload.summary}` : '',
          payload.nextAction ? `Next Step: ${payload.nextAction}` : '',
          payload.recordingUrl ? `Recording: ${payload.recordingUrl}` : '',
        ].filter(Boolean);

        const note = await this.prisma.internalNote.create({
          data: {
            conversationId: conv.id,
            userId: ownerMem.userId,
            content: lines.join('\n'),
          },
        });
        noteId = note.id;

        this.inboxGateway.broadcastConversationUpdate(organizationId, {
          id: conv.id,
          lastMessagePreview: `TalkNex AI Call (${dur}s): ${String(payload.summary || 'Completed').slice(0, 80)}`,
        });
      }
    }

    // Optional automatic missed-call follow-up template
    let missedCallSent = false;
    const isMissed =
      payload.status === 'NO_ANSWER' ||
      payload.status === 'BUSY' ||
      payload.endedReason === 'NO_ANSWER';

    if (
      isMissed &&
      cfg.autoSendMissedCallTemplate &&
      cfg.missedCallTemplateName &&
      normalizedPhone
    ) {
      const sentRes = await this.dispatchTemplateForTalkNex(organizationId, cfg, {
        contactPhone: normalizedPhone,
        contactName: payload.contactName,
        templateName: cfg.missedCallTemplateName,
      }).catch(() => ({ sent: false }));
      missedCallSent = Boolean(sentRes?.sent);
    }

    return {
      received: true,
      synced: Boolean(noteId),
      conversationId: conv?.id || null,
      noteId: noteId || null,
      missedCallSent,
    };
  }

  private async dispatchTemplateForTalkNex(
    organizationId: string,
    cfg: any,
    payload: Record<string, any>
  ) {
    const normalizedPhone = this.normalizePhoneDigits(String(payload.contactPhone || ''));
    const templateName = String(payload.templateName || '').trim();
    if (!normalizedPhone || !templateName) {
      throw new BadRequestException('contactPhone and templateName are required');
    }

    const preferredPhoneId = payload.phoneNumberId || cfg.defaultPhoneNumberId;
    const phone =
      (preferredPhoneId
        ? await this.prisma.phoneNumber.findFirst({
            where: { organizationId, phoneNumberId: preferredPhoneId },
            include: { whatsappAccount: { include: { credentials: true } } },
          })
        : null) ||
      (await this.prisma.phoneNumber.findFirst({
        where: { organizationId },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        include: { whatsappAccount: { include: { credentials: true } } },
      }));

    if (!phone || !phone.whatsappAccount?.credentials?.encryptedToken) {
      throw new BadRequestException('No active WhatsApp number found in this CONVOZA workspace');
    }

    const tpl = await this.prisma.template.findFirst({
      where: { organizationId, name: templateName },
    });
    const langCode = tpl?.language || 'en_US';
    const token = decryptSecret(phone.whatsappAccount.credentials.encryptedToken);
    const bodyParams: string[] = Array.isArray(payload.bodyParams)
      ? payload.bodyParams.map((v: any) => String(v))
      : [];

    const metaPayload = buildMetaMessagePayload({
      recipientPhone: normalizedPhone,
      type: MessageType.TEMPLATE,
      templateName,
      templateLanguage: langCode,
      templateComponents:
        bodyParams.length > 0
          ? [
              {
                type: 'body',
                parameters: bodyParams.map((text) => ({ type: 'text', text })),
              },
            ]
          : undefined,
    });

    let wamid: string | undefined;
    try {
      const res = await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}/messages`,
        metaPayload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
      wamid = res.data?.messages?.[0]?.id;
    } catch (err: any) {
      const code = err.response?.data?.error?.code;
      const msg = err.response?.data?.error?.message || err.message;
      throw new BadRequestException(formatGuidedMetaErrorForUser(code, msg));
    }

    // Ensure contact + conversation + message are recorded cleanly in CONVOZA
    const contact = await this.prisma.contact.upsert({
      where: { organizationId_phone: { organizationId, phone: normalizedPhone } },
      create: {
        organizationId,
        phone: normalizedPhone,
        name: String(payload.contactName || normalizedPhone),
      },
      update: {},
    });

    const conv = await this.prisma.conversation.upsert({
      where: {
        organizationId_phoneNumberId_contactId: {
          organizationId,
          phoneNumberId: phone.phoneNumberId,
          contactId: contact.id,
        },
      },
      create: {
        organizationId,
        phoneNumberId: phone.phoneNumberId,
        contactId: contact.id,
        lastMessageAt: new Date(),
        lastMessagePreview: `[TalkNex Brochure] ${templateName}`,
      },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: `[TalkNex Brochure] ${templateName}`,
      },
    });

    const savedMsg = await this.prisma.message.create({
      data: {
        organizationId,
        phoneNumberId: phone.phoneNumberId,
        contactId: contact.id,
        conversationId: conv.id,
        direction: MessageDirection.OUTBOUND,
        type: MessageType.TEMPLATE,
        status: MessageStatus.SENT,
        wamid,
        sentAt: new Date(),
        body: `[Sent during TalkNex AI Call] Template: ${templateName}`,
      },
    });

    this.inboxGateway.broadcastNewMessage(organizationId, savedMsg);

    return {
      received: true,
      sent: true,
      wamid,
      messageId: savedMsg.id,
      conversationId: conv.id,
    };
  }
}

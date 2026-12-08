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
        hasLiveSipTrunk: false,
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
      hasLiveSipTrunk: Boolean((cfg as any).hasLiveSipTrunk),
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

      const hasLiveSipTrunk = Boolean(payload?.hasLiveSipTrunk);

      await this.prisma.talkNexBridgeConfig.update({
        where: { organizationId },
        data: {
          lastVerifiedAt: new Date(),
          hasLiveSipTrunk,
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
        whatsappAiCallingReady: Boolean(payload?.whatsappAiCallingReady ?? true),
        hasLiveSipTrunk,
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

  private async postSignedToTalkNex(
    cfg: any,
    pathSuffix: string,
    bodyObj: Record<string, any>,
    timeoutMs = 15000
  ): Promise<any> {
    const secret = decryptSecret(cfg.encryptedBridgeSecret);
    const targetUrl = `${cfg.talknexBaseUrl.replace(/\/$/, '')}${pathSuffix}`;
    await assertSafeExternalUrlResolved(targetUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });

    const bodyStr = JSON.stringify(bodyObj);
    const headers = this.signHeaders(cfg.talknexOrgId, bodyStr, secret);
    const res = await axios.post(targetUrl, bodyStr, {
      headers,
      timeout: timeoutMs,
      maxRedirects: 0,
    });
    return res.data?.data ?? res.data;
  }

  /**
   * Relay Meta's async outbound `sdp_type: "answer"` webhook to TalkNex's active WhatsApp WebRTC peer.
   */
  async relayOutboundWhatsAppAnswer(
    organizationId: string,
    sessionId: string,
    metaCallId: string,
    sdpAnswer: string
  ): Promise<boolean> {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled) return false;

    try {
      await this.postSignedToTalkNex(cfg, '/api/v1/integrations/convoza/whatsapp-call/answer', {
        convozaOrgId: organizationId,
        sessionId,
        metaCallId,
        sdpAnswer,
      });
      return true;
    } catch (err: any) {
      this.logger.warn(
        `Failed to relay WhatsApp sdpAnswer to TalkNex (session=${sessionId}): ${err.response?.data?.message || err.message}`
      );
      return false;
    }
  }

  /**
   * Ask TalkNex AI (`Riya`) to answer an inbound customer WhatsApp voice call (100% free from Meta).
   */
  async acceptInboundWhatsAppCallViaAi(
    organizationId: string,
    params: {
      conversationId?: string;
      metaCallId: string;
      contactPhone: string;
      contactName?: string;
      sdpOffer: string;
      conversationContext?: string;
    }
  ): Promise<{
    callRecordId: string;
    sessionId: string;
    sdpAnswer: string;
    agentName: string;
  } | null> {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled || !cfg.talknexOrgId) return null;

    try {
      const payload = await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/whatsapp-call/inbound-accept',
        {
          convozaOrgId: organizationId,
          conversationId: params.conversationId,
          metaCallId: params.metaCallId,
          contactPhone: params.contactPhone,
          contactName: params.contactName || params.contactPhone,
          agentId: cfg.defaultAgentId || undefined,
          sdpOffer: params.sdpOffer,
          conversationContext: params.conversationContext || undefined,
        },
        12000
      );
      if (!payload?.sdpAnswer || !payload?.sessionId) {
        return null;
      }
      return {
        callRecordId: String(payload.callRecordId || ''),
        sessionId: String(payload.sessionId),
        sdpAnswer: String(payload.sdpAnswer),
        agentName: String(payload.agentName || cfg.defaultAgentName || 'TalkNex AI Agent'),
      };
    } catch (err: any) {
      this.logger.warn(
        `TalkNex inbound WhatsApp AI accept failed: ${err.response?.data?.message || err.message}`
      );
      return null;
    }
  }

  /**
   * Notify TalkNex that a WhatsApp voice call terminated so it closes the WebRTC peer and finalizes transcript/summary.
   */
  async relayWhatsAppCallTerminate(
    organizationId: string,
    sessionId: string,
    metaCallId?: string,
    reason = 'COMPLETED'
  ): Promise<boolean> {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled) return false;

    try {
      await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/whatsapp-call/terminate',
        {
          convozaOrgId: organizationId,
          sessionId,
          metaCallId,
          reason,
        },
        8000
      );
      return true;
    } catch (err: any) {
      this.logger.warn(
        `TalkNex WhatsApp call terminate relay warning (session=${sessionId}): ${err.response?.data?.message || err.message}`
      );
      return false;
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
    let convRecord: any = null;

    if (conversationId) {
      convRecord = await this.prisma.conversation.findFirst({
        where: { id: conversationId, organizationId },
        include: {
          contact: true,
          phoneNumber: {
            include: { whatsappAccount: { include: { credentials: true } } },
          },
          messages: {
            take: 5,
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (!convRecord) {
        throw new NotFoundException('Conversation not found');
      }
      contactPhone = convRecord.contact.phone;
      contactName = convRecord.contact.name || convRecord.contact.phone;
      phoneNumberId = convRecord.phoneNumberId;
      contactId = convRecord.contactId;

      if (convRecord.messages.length > 0) {
        conversationContext = convRecord.messages
          .slice()
          .reverse()
          .map(
            (m: any) =>
              `${m.direction === MessageDirection.INBOUND ? 'Customer' : 'Business'}: ${String(m.body || '').slice(0, 180)}`
          )
          .join('\n');
      }
    }

    if (!contactPhone) {
      throw new BadRequestException('A customer phone number or conversation is required.');
    }

    // Default to native WhatsApp Voice AI (zero Tata/Airtel SIP trunk required!)
    const chosenChannel = dto.channel === 'PSTN_SIP' ? 'PSTN_SIP' : 'WHATSAPP';

    if (chosenChannel === 'WHATSAPP') {
      if (!convRecord) {
        throw new BadRequestException(
          'Select a WhatsApp conversation with active customer Call Permission to place a WhatsApp AI call.'
        );
      }

      const consentValid =
        convRecord.callPermissionStatus === 'GRANTED' &&
        (!convRecord.callPermissionExpiresAt ||
          new Date(convRecord.callPermissionExpiresAt) > new Date());
      if (!consentValid) {
        throw new BadRequestException(
          'Meta requires 7-day customer Call Permission before placing an outbound WhatsApp AI call. Click "Call Options → Send 1-Tap Call Permission Request" inside an open 24h chat first.'
        );
      }

      // 1. Ask TalkNex Voice Engine to spin up a real WebRTC peer & return RFC 8866 SDP offer (with ICE candidates)
      let offerRes: any;
      try {
        offerRes = await this.postSignedToTalkNex(
          cfg,
          '/api/v1/integrations/convoza/whatsapp-call/offer',
          {
            convozaOrgId: organizationId,
            conversationId,
            contactPhone,
            contactName: contactName || contactPhone,
            agentId: dto.agentId?.trim() || cfg.defaultAgentId || undefined,
            conversationContext: conversationContext || undefined,
            reason: dto.reason?.trim() || 'Triggered from CONVOZA Shared Team Inbox (WhatsApp Voice)',
          },
          15000
        );
      } catch (err: any) {
        const detail =
          err.response?.data?.message ||
          err.response?.data?.error?.message ||
          err.message ||
          'TalkNex voice engine could not prepare a WhatsApp WebRTC call offer';
        throw new BadRequestException(`TalkNex WhatsApp AI Call could not start: ${detail}`);
      }

      const sessionId = String(offerRes?.sessionId || '');
      const sdpOffer = String(offerRes?.sdpOffer || '');
      const resolvedAgentName =
        offerRes?.agentName || cfg.defaultAgentName || 'TalkNex AI Voice Agent';

      if (!sessionId || !sdpOffer) {
        throw new BadRequestException(
          'TalkNex did not return a valid WhatsApp call session offer. Check TalkNex Voice Engine health.'
        );
      }

      // 2. Dial the customer's real WhatsApp app via Meta WhatsApp Business Calling API
      const encryptedToken = convRecord.phoneNumber?.whatsappAccount?.credentials?.encryptedToken;
      const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
      const hasLiveToken =
        Boolean(decryptedToken) &&
        !decryptedToken.includes('placeholder') &&
        !decryptedToken.includes('MetaPermanentToken');

      let metaCallId = `wacall_ai_${crypto.randomBytes(8).toString('hex')}`;
      let sdpAnswer: string | undefined;

      if (hasLiveToken) {
        const sendConnect = () =>
          axios.post(
            `${META_CONFIG.GRAPH_API_BASE}/${phoneNumberId}/calls`,
            {
              messaging_product: 'whatsapp',
              to: contactPhone.replace(/[^\d]/g, ''),
              action: 'connect',
              session: {
                sdp_type: 'offer',
                sdp: sdpOffer,
              },
            },
            {
              headers: {
                Authorization: `Bearer ${decryptedToken}`,
                'Content-Type': 'application/json',
              },
              timeout: 15000,
            }
          );

        try {
          const metaRes = await sendConnect();
          metaCallId = metaRes.data?.calls?.[0]?.id || metaRes.data?.id || metaCallId;
          sdpAnswer = metaRes.data?.session?.sdp;
        } catch (err: any) {
          const metaCode = err.response?.data?.error?.code;
          if (metaCode === 130000) {
            // Auto-enable Meta Calling API on this number and retry once
            try {
              await axios.post(
                `${META_CONFIG.GRAPH_API_BASE}/${phoneNumberId}/settings`,
                {
                  calling: {
                    status: 'ENABLED',
                    call_icon_visibility: 'DEFAULT',
                    callback_permission_status: 'ENABLED',
                  },
                },
                {
                  headers: {
                    Authorization: `Bearer ${decryptedToken}`,
                    'Content-Type': 'application/json',
                  },
                  timeout: 8000,
                }
              );
              const retryRes = await sendConnect();
              metaCallId = retryRes.data?.calls?.[0]?.id || retryRes.data?.id || metaCallId;
              sdpAnswer = retryRes.data?.session?.sdp;
            } catch (retryErr: any) {
              await this.relayWhatsAppCallTerminate(
                organizationId,
                sessionId,
                undefined,
                'META_CONNECT_FAILED'
              );
              const retryCode = retryErr.response?.data?.error?.code;
              const retryMsg =
                retryErr.response?.data?.error?.error_user_msg ||
                retryErr.response?.data?.error?.message ||
                retryErr.message;
              throw new BadRequestException(formatGuidedMetaErrorForUser(retryCode, retryMsg));
            }
          } else {
            await this.relayWhatsAppCallTerminate(
              organizationId,
              sessionId,
              undefined,
              'META_CONNECT_FAILED'
            );
            const rawMsg =
              err.response?.data?.error?.error_user_msg ||
              err.response?.data?.error?.message ||
              err.message;
            throw new BadRequestException(formatGuidedMetaErrorForUser(metaCode, rawMsg));
          }
        }
      }

      // If Meta already returned an inline sdpAnswer, forward it immediately
      if (sdpAnswer) {
        await this.relayOutboundWhatsAppAnswer(organizationId, sessionId, metaCallId, sdpAnswer);
      }

      const call = await this.prisma.whatsAppCall
        .create({
          data: {
            organizationId,
            phoneNumberId,
            contactId,
            conversationId,
            metaCallId,
            talknexSessionId: sessionId,
            direction: CallDirection.OUTBOUND,
            status: sdpAnswer ? CallStatus.IN_PROGRESS : CallStatus.RINGING,
            answeredByUserId: userId,
            sdpOffer,
            sdpAnswer: sdpAnswer || null,
            transcriptSummary: `TalkNex AI Agent (${resolvedAgentName}) ringing customer directly on WhatsApp.`,
          },
        })
        .catch((e) => {
          this.logger.warn(`WhatsApp AI call persist warning: ${e.message}`);
          return null;
        });

      if (call) {
        this.inboxGateway.broadcastCallStatus(organizationId, {
          callId: call.id,
          metaCallId: call.metaCallId,
          status: call.status,
          durationSeconds: 0,
        });
      }

      if (conversationId) {
        const note = await this.prisma.internalNote
          .create({
            data: {
              conversationId,
              userId,
              content: `[TalkNex AI WhatsApp Call Ringing] Agent: ${resolvedAgentName} • Channel: Official WhatsApp Voice • Call ID: ${metaCallId}`,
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
        callId: call?.id,
        metaCallId,
        callRecordId: offerRes?.callRecordId,
        sessionId,
        agentName: resolvedAgentName,
        channel: 'WHATSAPP',
        sandboxMode: !hasLiveToken,
        status: sdpAnswer ? 'IN_PROGRESS' : 'RINGING',
        message: `Ringing ${contactName || contactPhone} on WhatsApp with ${resolvedAgentName}!`,
      };
    }

    // PSTN_SIP fallback path (only when a live telecom SIP trunk is configured in TalkNex)
    if (!(cfg as any).hasLiveSipTrunk) {
      throw new BadRequestException(
        'Regular phone (SIM) dialing requires a live carrier SIP trunk in TalkNex. Use "Call on WhatsApp with TalkNex AI" instead — zero telecom trunk needed!'
      );
    }

    let talknexRes: any;
    try {
      talknexRes = await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/trigger-call',
        {
          convozaOrgId: organizationId,
          conversationId,
          contactPhone,
          contactName: contactName || contactPhone,
          agentId: dto.agentId?.trim() || cfg.defaultAgentId || undefined,
          channel: 'PSTN_SIP',
          conversationContext: conversationContext || undefined,
          reason: dto.reason?.trim() || 'Triggered from CONVOZA Shared Team Inbox',
        },
        12000
      );
    } catch (err: any) {
      const detail =
        err.response?.data?.message ||
        err.response?.data?.error?.message ||
        err.message ||
        'TalkNex could not start the AI voice call';
      throw new BadRequestException(`TalkNex AI Call could not start: ${detail}`);
    }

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
            transcriptSummary: `TalkNex AI Agent (${talknexRes?.agentName || cfg.defaultAgentName || 'AI Voice Agent'}) phone call initiated.`,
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
            content: `[TalkNex AI Voice Call Started] Agent: ${talknexRes?.agentName || cfg.defaultAgentName || 'AI Voice Agent'} • Mode: Phone Call • Ref: ${talknexRes?.callRecordId || 'queued'}`,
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
      channel: 'PSTN_SIP',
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

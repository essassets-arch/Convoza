import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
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
  AiProviderMode,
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
            agentName: resolvedAgentName,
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
          conversationId: call.conversationId,
          talknexSessionId: call.talknexSessionId,
          agentName: call.agentName,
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
   * - `call.terminate_meta`: immediately disconnects active WhatsApp call on Meta when AI ends the call
   * - `call.completed` / `lead.qualified`: syncs AI call summary, lead score, client details & transcript into CONVOZA
   * - `tool.send_whatsapp`: sends official WhatsApp brochure/template from CONVOZA's verified number
   */
  async handleInboundTalkNexEvent(organizationId: string, cfg: any, payload: Record<string, any>) {
    const event = String(payload?.event || '').trim();

    if (event === 'call.terminate_meta') {
      return this.handleRemoteMetaCallTerminate(organizationId, payload);
    }

    if (event === 'call.initiate_whatsapp') {
      return this.handleRemoteInitiateWhatsAppCall(organizationId, cfg, payload);
    }

    if (event === 'tool.send_whatsapp') {
      if (!cfg.allowInCallBrochureSend && !payload.buttons && !payload.mediaUrl) {
        return { received: true, sent: false, reason: 'In-call WhatsApp sends are disabled in CONVOZA settings' };
      }
      return this.dispatchTemplateForTalkNex(organizationId, cfg, payload);
    }

    if (event === 'call.completed' || event === 'lead.qualified') {
      return this.syncPostCallSummaryIntoInbox(organizationId, cfg, payload);
    }

    return { received: true, ignored: true, event };
  }

  /**
   * Forwards inbound WhatsApp text, quick-reply button taps (`call_now_yes`/`call_now_no`),
   * or Meta `call_permission_reply` events to EmperorNexus/TalkNex so pending "Call Now"
   * requests confirm or decline immediately.
   */
  async relayInboundWhatsAppReplyToTalkNex(
    organizationId: string,
    params: {
      contactPhone: string;
      messageText?: string;
      interactiveReplyId?: string;
      interactiveReplyTitle?: string;
      callPermissionResponse?: 'accept' | 'reject';
      whatsappMessageId?: string;
    }
  ): Promise<{ handled: boolean; callInitiated?: boolean; status?: string }> {
    const cfg = await this.prisma.talkNexBridgeConfig
      .findUnique({ where: { organizationId } })
      .catch(() => null);
    if (!cfg || !cfg.enabled || !cfg.talknexOrgId) {
      return { handled: false };
    }

    try {
      const res = await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/whatsapp-reply',
        {
          convozaOrgId: organizationId,
          contactPhone: params.contactPhone,
          messageText: params.messageText || undefined,
          interactiveReplyId: params.interactiveReplyId || undefined,
          interactiveReplyTitle: params.interactiveReplyTitle || undefined,
          callPermissionResponse: params.callPermissionResponse || undefined,
          whatsappMessageId: params.whatsappMessageId || undefined,
        },
        6000
      );
      return {
        handled: Boolean(res?.handled),
        callInitiated: Boolean(res?.callInitiated),
        status: res?.status,
      };
    } catch (err: any) {
      this.logger.warn(
        `relayInboundWhatsAppReplyToTalkNex warning: ${err.response?.data?.message || err.message}`
      );
      return { handled: false };
    }
  }

  /**
   * Handles signed `call.initiate_whatsapp` from EmperorNexus after a website "Call Now"
   * visitor confirms YES on WhatsApp, placing the Meta Cloud API WebRTC outbound call.
   */
  private async handleRemoteInitiateWhatsAppCall(
    organizationId: string,
    cfg: any,
    payload: Record<string, any>
  ) {
    const normalizedPhone = this.normalizePhoneDigits(String(payload.contactPhone || ''));
    const sdpOffer = String(payload.sdpOffer || '').trim();
    const sessionId = String(payload.sessionId || '').trim();
    const contactName = String(payload.contactName || normalizedPhone).trim();
    const agentName = String(payload.agentName || cfg.defaultAgentName || 'EmperorNexus AI').trim();

    if (!normalizedPhone || !sdpOffer || !sessionId) {
      throw new BadRequestException('contactPhone, sdpOffer, and sessionId are required');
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

    const token = decryptSecret(phone.whatsappAccount.credentials.encryptedToken);
    const toDigits = normalizedPhone.replace(/[^\d]/g, '');
    let metaCallId = `wacall_local_${sessionId}`;
    let sdpAnswer: string | undefined;

    if (token && token.length > 20) {
      const metaRes = await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}/calls`,
        {
          messaging_product: 'whatsapp',
          to: toDigits,
          action: 'connect',
          session: {
            sdp_type: 'offer',
            sdp: sdpOffer,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      );
      metaCallId = metaRes.data?.calls?.[0]?.id || metaRes.data?.id || metaCallId;
      sdpAnswer = metaRes.data?.session?.sdp;
    }

    if (sdpAnswer) {
      await this.relayOutboundWhatsAppAnswer(organizationId, sessionId, metaCallId, sdpAnswer);
    }

    const contact = await this.prisma.contact.upsert({
      where: { organizationId_phone: { organizationId, phone: normalizedPhone } },
      create: { organizationId, phone: normalizedPhone, name: contactName },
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
        lastMessagePreview: `[AI Voice Call] ${agentName} calling after WhatsApp YES`,
      },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: `[AI Voice Call] ${agentName} calling after WhatsApp YES`,
      },
    });

    const call = await this.prisma.whatsAppCall
      .create({
        data: {
          organizationId,
          phoneNumberId: phone.phoneNumberId,
          contactId: contact.id,
          conversationId: conv.id,
          metaCallId,
          talknexSessionId: sessionId,
          agentName,
          direction: CallDirection.OUTBOUND,
          status: sdpAnswer ? CallStatus.IN_PROGRESS : CallStatus.RINGING,
          sdpOffer,
          sdpAnswer: sdpAnswer || null,
          transcriptSummary: `${agentName} initiated Call Now WhatsApp voice call after customer YES confirmation.`,
        },
      })
      .catch(() => null);

    if (call) {
      this.inboxGateway.broadcastCallStatus(organizationId, {
        callId: call.id,
        metaCallId: call.metaCallId,
        conversationId: call.conversationId,
        talknexSessionId: call.talknexSessionId,
        agentName: call.agentName,
        status: call.status,
        durationSeconds: 0,
      });
    }

    return {
      received: true,
      initiated: true,
      callId: call?.id || null,
      metaCallId,
      sessionId,
      status: sdpAnswer ? 'IN_PROGRESS' : 'RINGING',
    };
  }

  /**
   * Immediately invokes Meta Cloud API `POST /{phoneNumberId}/calls { action: 'terminate' }`
   * when TalkNex AI ends a WhatsApp call so the customer's phone disconnects on the spot (<1s).
   */
  private async handleRemoteMetaCallTerminate(
    organizationId: string,
    payload: Record<string, any>
  ) {
    const sessionId = String(payload.sessionId || '').trim();
    const metaCallId = String(payload.metaCallId || '').trim();
    const endedReason = String(payload.reason || 'AI_ENDED_CALL').trim().slice(0, 64);

    if (!sessionId && !metaCallId) {
      throw new BadRequestException('sessionId or metaCallId is required');
    }

    const orClauses: any[] = [];
    if (sessionId) orClauses.push({ talknexSessionId: sessionId });
    if (metaCallId) orClauses.push({ metaCallId });

    const call = await this.prisma.whatsAppCall.findFirst({
      where: {
        organizationId,
        OR: orClauses,
      },
      include: {
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
      orderBy: { startedAt: 'desc' },
    });

    if (!call) {
      return { received: true, terminated: false, reason: 'call_not_found' };
    }

    const alreadyEnded =
      call.status === CallStatus.COMPLETED ||
      call.status === CallStatus.MISSED ||
      call.status === CallStatus.REJECTED ||
      call.status === CallStatus.FAILED;

    if (alreadyEnded) {
      return {
        received: true,
        terminated: false,
        alreadyEnded: true,
        callId: call.id,
        metaCallId: call.metaCallId,
      };
    }

    let metaNotified = false;
    const encryptedToken = call.phoneNumber?.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    if (
      hasLiveToken &&
      call.metaCallId &&
      !call.metaCallId.startsWith('wacall_local_') &&
      !call.metaCallId.startsWith('talknex_')
    ) {
      try {
        await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${call.phoneNumberId}/calls`,
          {
            messaging_product: 'whatsapp',
            call_id: call.metaCallId,
            action: 'terminate',
          },
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 6000,
          }
        );
        metaNotified = true;
      } catch (err: any) {
        this.logger.warn(
          `Meta remote call terminate warning for ${call.metaCallId}: ${err.response?.data?.error?.message || err.message}`
        );
      }
    }

    const now = new Date();
    const durationSeconds = call.answeredAt
      ? Math.max(0, Math.round((now.getTime() - new Date(call.answeredAt).getTime()) / 1000))
      : call.durationSeconds || 0;

    const updated = await this.prisma.whatsAppCall.update({
      where: { id: call.id },
      data: {
        status: CallStatus.COMPLETED,
        durationSeconds,
        endedAt: now,
        endedReason,
      },
    });

    this.inboxGateway.broadcastCallStatus(organizationId, {
      callId: updated.id,
      metaCallId: updated.metaCallId,
      conversationId: updated.conversationId,
      talknexSessionId: updated.talknexSessionId,
      agentName: updated.agentName,
      status: updated.status,
      durationSeconds: updated.durationSeconds,
    });

    return {
      received: true,
      terminated: true,
      metaNotified,
      callId: updated.id,
      metaCallId: updated.metaCallId,
      durationSeconds: updated.durationSeconds,
    };
  }

  private normalizePhoneDigits(phone: string): string {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (digits.length === 10) return `+91${digits}`;
    return digits ? `+${digits}` : '';
  }

  private isPlaceholderContactName(name: string | null | undefined, phone: string): boolean {
    const trimmed = String(name || '').trim();
    if (!trimmed) return true;
    const lower = trimmed.toLowerCase();
    if (
      lower === 'whatsapp contact' ||
      lower === 'whatsapp user' ||
      lower === 'unknown' ||
      lower === 'caller' ||
      lower === 'customer'
    ) {
      return true;
    }
    const nameDigits = trimmed.replace(/[^\d]/g, '');
    const phoneDigits = String(phone || '').replace(/[^\d]/g, '');
    if (nameDigits.length >= 8 && phoneDigits && (nameDigits === phoneDigits || nameDigits.endsWith(phoneDigits.slice(-10)))) {
      return true;
    }
    return false;
  }

  private isValidExtractedCustomerName(candidate: string | null | undefined, agentName?: string): boolean {
    const cleaned = String(candidate || '').trim();
    if (cleaned.length < 2 || cleaned.length > 80) return false;
    if (/^\+?\d[\d\s-]{6,}$/.test(cleaned)) return false;
    const lower = cleaned.toLowerCase();
    const blocked = new Set([
      'unknown',
      'caller',
      'customer',
      'user',
      'whatsapp contact',
      'whatsapp user',
      'prospect',
      'lead',
      'n/a',
      'none',
      'null',
      'riya',
      'ai',
      'assistant',
    ]);
    if (blocked.has(lower)) return false;
    if (agentName && agentName.toLowerCase().includes(lower) && lower.length <= 20) {
      return false;
    }
    return true;
  }

  private sanitizeExtractedDetails(raw: any, fallbackName?: string): Record<string, string> | null {
    if (!raw || typeof raw !== 'object') {
      return fallbackName && this.isValidExtractedCustomerName(fallbackName)
        ? { customerName: fallbackName.trim().slice(0, 80) }
        : null;
    }
    const pick = (val: unknown, maxLen = 240): string | undefined => {
      if (typeof val !== 'string') return undefined;
      const trimmed = val.trim();
      if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'n/a') {
        return undefined;
      }
      return trimmed.slice(0, maxLen);
    };

    const details: Record<string, string> = {};
    const customerName = pick(raw.customerName ?? raw.customer_name ?? fallbackName, 80);
    if (customerName) details.customerName = customerName;
    const company = pick(raw.company ?? raw.businessName ?? raw.organizationName, 120);
    if (company) details.company = company;
    const email = pick(raw.email, 160);
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) details.email = email.toLowerCase();
    const budget = pick(raw.budget, 160);
    if (budget) details.budget = budget;
    const need = pick(raw.need ?? raw.requirement, 280);
    if (need) details.need = need;
    const timeline = pick(raw.timeline, 160);
    if (timeline) details.timeline = timeline;
    const authority = pick(raw.authority ?? raw.decisionMaker, 160);
    if (authority) details.authority = authority;
    const languageDetected = pick(raw.languageDetected ?? raw.language_detected, 32);
    if (languageDetected) details.languageDetected = languageDetected;

    return Object.keys(details).length > 0 ? details : null;
  }

  private sanitizeTranscriptTurns(raw: any): Array<{
    turnIndex: number;
    speaker: 'CALLER' | 'AI';
    text: string;
    language?: string;
    createdAt?: string;
  }> | null {
    if (!Array.isArray(raw) || raw.length === 0) return null;
    const turns = raw
      .slice(0, 120)
      .map((item: any, idx: number) => {
        const text = String(item?.text || '').trim();
        if (!text) return null;
        const rawSpeaker = String(item?.speaker || '').toUpperCase();
        const speaker: 'CALLER' | 'AI' =
          rawSpeaker === 'USER' || rawSpeaker === 'CALLER' || rawSpeaker === 'CUSTOMER'
            ? 'CALLER'
            : 'AI';
        return {
          turnIndex: Number.isFinite(Number(item?.turnIndex)) ? Number(item.turnIndex) : idx + 1,
          speaker,
          text: text.slice(0, 2000),
          ...(item?.language ? { language: String(item.language).slice(0, 24) } : {}),
          ...(item?.createdAt ? { createdAt: String(item.createdAt).slice(0, 64) } : {}),
        };
      })
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    return turns.length > 0 ? turns : null;
  }

  private async enrichContactFromCall(
    organizationId: string,
    contact: { id: string; name?: string | null; phone: string; email?: string | null; customFields?: any },
    params: {
      agentName?: string;
      extractedDetails: Record<string, string> | null;
      leadTemperature?: 'HOT' | 'WARM' | 'COLD';
      leadScore?: number;
      summary?: string;
      nextAction?: string;
    }
  ): Promise<{ contactUpdated: boolean; appliedTag: string | null }> {
    const details = params.extractedDetails || {};
    const updateData: Record<string, any> = {};

    if (
      this.isPlaceholderContactName(contact.name, contact.phone) &&
      this.isValidExtractedCustomerName(details.customerName, params.agentName)
    ) {
      updateData.name = details.customerName;
    }

    if (!contact.email && details.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(details.email)) {
      updateData.email = details.email;
    }

    const existingCustom =
      contact.customFields && typeof contact.customFields === 'object' && !Array.isArray(contact.customFields)
        ? { ...(contact.customFields as Record<string, unknown>) }
        : {};

    let customChanged = false;
    const setCustom = (key: string, val: unknown) => {
      if (val !== undefined && val !== null && val !== '') {
        existingCustom[key] = val;
        customChanged = true;
      }
    };

    const tempRank: Record<string, number> = { COLD: 1, WARM: 2, HOT: 3 };
    const existingTemp = String(existingCustom.leadTemperature || '').toUpperCase();
    const incomingTemp = params.leadTemperature ? String(params.leadTemperature).toUpperCase() : '';
    const effectiveTemp: 'HOT' | 'WARM' | 'COLD' | undefined =
      incomingTemp && (tempRank[incomingTemp] || 0) >= (tempRank[existingTemp] || 0)
        ? (incomingTemp as 'HOT' | 'WARM' | 'COLD')
        : existingTemp === 'HOT' || existingTemp === 'WARM' || existingTemp === 'COLD'
        ? (existingTemp as 'HOT' | 'WARM' | 'COLD')
        : undefined;
    const existingScore = Number(existingCustom.leadScore);
    const effectiveScore =
      params.leadScore !== undefined
        ? Number.isFinite(existingScore)
          ? Math.max(existingScore, params.leadScore)
          : params.leadScore
        : undefined;

    setCustom('company', details.company);
    setCustom('budget', details.budget);
    setCustom('requirement', details.need);
    setCustom('timeline', details.timeline);
    setCustom('decisionMaker', details.authority);
    setCustom('preferredLanguage', details.languageDetected);
    setCustom('leadTemperature', effectiveTemp);
    if (effectiveScore !== undefined) setCustom('leadScore', effectiveScore);
    if (params.summary) setCustom('lastCallSummary', params.summary.slice(0, 500));
    if (params.nextAction) setCustom('lastCallNextStep', params.nextAction.slice(0, 300));
    if (customChanged) {
      existingCustom.lastCallAt = new Date().toISOString();
      updateData.customFields = existingCustom;
    }

    let contactUpdated = false;
    if (Object.keys(updateData).length > 0 && this.prisma.contact?.update) {
      await this.prisma.contact
        .update({
          where: { id: contact.id },
          data: updateData,
        })
        .then(() => {
          contactUpdated = true;
        })
        .catch((err) => {
          this.logger.warn(`Contact call enrichment warning for ${contact.id}: ${err.message}`);
        });
    }

    let appliedTag: string | null = null;
    if (effectiveTemp && this.prisma.tag?.upsert && this.prisma.contactTag?.upsert) {
      const tagName = `${effectiveTemp}_LEAD`;
      const tagColor =
        effectiveTemp === 'HOT'
          ? '#EF4444'
          : effectiveTemp === 'WARM'
          ? '#F59E0B'
          : '#64748B';

      try {
        const tag = await this.prisma.tag.upsert({
          where: { organizationId_name: { organizationId, name: tagName } },
          create: { organizationId, name: tagName, color: tagColor },
          update: { color: tagColor },
        });

        // Clear any other stale lead-temperature tags for this contact inside this org
        const otherNames = ['HOT_LEAD', 'WARM_LEAD', 'COLD_LEAD'].filter((n) => n !== tagName);
        if (this.prisma.tag.findMany && this.prisma.contactTag.deleteMany) {
          const otherTags = await this.prisma.tag.findMany({
            where: { organizationId, name: { in: otherNames } },
            select: { id: true },
          });
          if (otherTags.length > 0) {
            await this.prisma.contactTag.deleteMany({
              where: {
                contactId: contact.id,
                tagId: { in: otherTags.map((t) => t.id) },
              },
            });
          }
        }

        await this.prisma.contactTag.upsert({
          where: { contactId_tagId: { contactId: contact.id, tagId: tag.id } },
          create: { contactId: contact.id, tagId: tag.id },
          update: {},
        });
        appliedTag = tagName;
      } catch (err: any) {
        this.logger.warn(`Contact lead tag sync warning for ${contact.id}: ${err.message}`);
      }
    }

    return { contactUpdated, appliedTag };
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
    const sessionId = String(payload.sessionId || '').trim() || undefined;
    const metaCallIdParam = String(payload.metaCallId || '').trim() || undefined;
    const callRecordId = String(payload.callRecordId || '').trim() || undefined;
    const agentName = String(payload.agentName || cfg.defaultAgentName || 'AI Voice Agent').trim();
    const rawTemp = String(payload.temperature || '').trim().toUpperCase();
    const leadTemperature: 'HOT' | 'WARM' | 'COLD' | undefined =
      rawTemp === 'HOT' || rawTemp === 'WARM' || rawTemp === 'COLD' ? rawTemp : undefined;
    const parsedScore =
      payload.score !== undefined && payload.score !== null && Number.isFinite(Number(payload.score))
        ? Math.min(100, Math.max(0, Math.round(Number(payload.score))))
        : undefined;
    const summaryText = String(payload.summary || '').trim();
    const nextActionText = String(payload.nextAction || '').trim();
    const endedReason = String(payload.endedReason || '').trim().slice(0, 64) || undefined;
    const recordingUrl = payload.recordingUrl ? String(payload.recordingUrl).trim().slice(0, 1000) : undefined;
    const extractedDetails = this.sanitizeExtractedDetails(
      payload.extractedDetails,
      typeof payload.contactName === 'string' ? payload.contactName : undefined
    );
    const transcriptTurns = this.sanitizeTranscriptTurns(payload.transcriptTurns);

    let conv = explicitConvId
      ? await this.prisma.conversation.findFirst({
          where: { id: explicitConvId, organizationId },
          include: { contact: true },
        })
      : null;

    let contactRecord: any = conv?.contact || null;

    if (!contactRecord && normalizedPhone) {
      const bare = normalizedPhone.replace(/^\+/, '');
      contactRecord = await this.prisma.contact.findFirst({
        where: {
          organizationId,
          OR: [{ phone: normalizedPhone }, { phone: bare }, { phone: { endsWith: bare.slice(-10) } }],
        },
      });
    }

    if (!conv && contactRecord) {
      conv = await this.prisma.conversation.findFirst({
        where: { organizationId, contactId: contactRecord.id },
        orderBy: { lastMessageAt: 'desc' },
        include: { contact: true },
      });
    }

    // 3-tier tenant-scoped lookup for matching WhatsAppCall (sessionId -> metaCallId -> recent contact call)
    let existingCall: any = null;
    if (sessionId) {
      existingCall = await this.prisma.whatsAppCall.findFirst({
        where: { organizationId, talknexSessionId: sessionId },
        orderBy: { startedAt: 'desc' },
      });
    }
    if (!existingCall && (metaCallIdParam || callRecordId)) {
      const metaCandidates = [
        ...(metaCallIdParam ? [metaCallIdParam] : []),
        ...(callRecordId ? [`talknex_${callRecordId}`] : []),
      ];
      existingCall = await this.prisma.whatsAppCall.findFirst({
        where: { organizationId, metaCallId: { in: metaCandidates } },
        orderBy: { startedAt: 'desc' },
      });
    }
    if (!existingCall && contactRecord) {
      existingCall = await this.prisma.whatsAppCall.findFirst({
        where: {
          organizationId,
          contactId: contactRecord.id,
          startedAt: { gte: new Date(Date.now() - 45 * 60 * 1000) },
        },
        orderBy: { startedAt: 'desc' },
      });
    }

    let updatedCallId: string | null = null;
    if (existingCall) {
      const incomingDur = Math.max(0, Math.round(Number(payload.durationSeconds || 0)));
      const resolvedDuration =
        incomingDur > 0 ? incomingDur : existingCall.durationSeconds || 0;
      const finalStatus =
        payload.status === 'NO_ANSWER' || endedReason === 'NO_ANSWER'
          ? CallStatus.MISSED
          : CallStatus.COMPLETED;

      const updatedCall = await this.prisma.whatsAppCall.update({
        where: { id: existingCall.id },
        data: {
          status: finalStatus,
          durationSeconds: resolvedDuration,
          agentName,
          ...(leadTemperature ? { leadTemperature } : {}),
          ...(parsedScore !== undefined ? { leadScore: parsedScore } : {}),
          transcriptSummary: summaryText || existingCall.transcriptSummary || '',
          ...(nextActionText ? { nextAction: nextActionText } : {}),
          ...(endedReason ? { endedReason } : {}),
          ...(recordingUrl ? { recordingUrl } : {}),
          ...(extractedDetails ? { extractedDetails } : {}),
          ...(transcriptTurns ? { transcriptTurns } : {}),
          endedAt: existingCall.endedAt || new Date(),
        },
      });
      updatedCallId = updatedCall.id;

      this.inboxGateway.broadcastCallStatus(organizationId, {
        callId: updatedCall.id,
        metaCallId: updatedCall.metaCallId,
        conversationId: updatedCall.conversationId,
        talknexSessionId: updatedCall.talknexSessionId,
        agentName: updatedCall.agentName,
        leadTemperature: updatedCall.leadTemperature,
        leadScore: updatedCall.leadScore,
        transcriptSummary: updatedCall.transcriptSummary,
        status: updatedCall.status,
        durationSeconds: updatedCall.durationSeconds,
      });
    }

    // Auto-enrich Contact CRM profile & lead-temperature tags
    let contactEnriched = false;
    let appliedTag: string | null = null;
    if (contactRecord) {
      const enrichRes = await this.enrichContactFromCall(organizationId, contactRecord, {
        agentName,
        extractedDetails,
        leadTemperature,
        leadScore: parsedScore,
        summary: summaryText,
        nextAction: nextActionText,
      });
      contactEnriched = enrichRes.contactUpdated;
      appliedTag = enrichRes.appliedTag;
    }

    let noteId: string | undefined;
    if (conv && !payload.skipInternalNote) {
      const ownerMem = await this.prisma.membership.findFirst({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (ownerMem) {
        const dur = Math.max(0, Math.round(Number(payload.durationSeconds || 0)));
        const lines = [
          `[TalkNex AI Call Summary — ${agentName}]`,
          `Outcome: ${payload.status || 'COMPLETED'} • Duration: ${dur}s${leadTemperature ? ` • Lead: ${leadTemperature}` : ''}${parsedScore !== undefined ? ` (${parsedScore}/100)` : ''}`,
          summaryText ? `Summary: ${summaryText}` : '',
          extractedDetails?.company ? `Company: ${extractedDetails.company}` : '',
          extractedDetails?.budget ? `Budget: ${extractedDetails.budget}` : '',
          extractedDetails?.need ? `Requirement: ${extractedDetails.need}` : '',
          extractedDetails?.timeline ? `Timeline: ${extractedDetails.timeline}` : '',
          nextActionText ? `Next Step: ${nextActionText}` : '',
          recordingUrl ? `Recording: ${recordingUrl}` : '',
          callRecordId ? `Call Ref: ${callRecordId}` : '',
        ].filter(Boolean);

        // Idempotency guard: prevent duplicate notes on webhook retry or backfill
        let existingNote: any = null;
        if (this.prisma.internalNote.findFirst && (callRecordId || summaryText)) {
          existingNote = await this.prisma.internalNote
            .findFirst({
              where: {
                conversationId: conv.id,
                ...(callRecordId
                  ? { content: { contains: callRecordId } }
                  : { content: { contains: summaryText.slice(0, 60) } }),
              },
              select: { id: true },
            })
            .catch(() => null);
        }

        if (existingNote) {
          noteId = existingNote.id;
        } else {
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
            lastMessagePreview: `TalkNex AI Call (${dur}s): ${String(summaryText || 'Completed').slice(0, 80)}`,
          });
        }
      }
    }

    // Optional automatic missed-call follow-up template
    let missedCallSent = false;
    const isMissed =
      payload.status === 'NO_ANSWER' ||
      payload.status === 'BUSY' ||
      endedReason === 'NO_ANSWER';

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
      synced: Boolean(noteId || updatedCallId),
      callId: updatedCallId,
      conversationId: conv?.id || null,
      noteId: noteId || null,
      contactEnriched,
      appliedTag,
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
    const mediaUrl = typeof payload.mediaUrl === 'string' ? payload.mediaUrl.trim() : '';
    const mediaType =
      payload.mediaType === 'document' || payload.mediaType === 'image'
        ? payload.mediaType
        : '';
    const bodyText = typeof payload.bodyText === 'string' ? payload.bodyText.trim() : '';
    const buttons = Array.isArray(payload.buttons) ? payload.buttons : [];

    if (!normalizedPhone || (!templateName && !mediaUrl && !bodyText)) {
      throw new BadRequestException('contactPhone and templateName, mediaUrl, or bodyText are required');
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

    const token = decryptSecret(phone.whatsappAccount.credentials.encryptedToken);
    const toDigits = normalizedPhone.replace(/^\+/, '');
    let metaPayload: Record<string, any>;
    let msgType: MessageType = MessageType.TEMPLATE;
    let previewText = `[EmperorNexus] ${templateName || 'WhatsApp Message'}`;
    let storedBody = `[Sent via EmperorNexus AI] ${templateName || bodyText}`;

    if (mediaUrl && mediaType) {
      await assertSafeExternalUrlResolved(mediaUrl, {
        allowHttp: process.env.NODE_ENV !== 'production',
      });
      const caption = typeof payload.caption === 'string' ? payload.caption.trim().slice(0, 1024) : '';
      const filename =
        typeof payload.filename === 'string' && payload.filename.trim()
          ? payload.filename.trim().slice(0, 120)
          : 'EmperorNexus-Brochure.pdf';
      if (mediaType === 'document') {
        msgType = MessageType.DOCUMENT;
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'document',
          document: { link: mediaUrl, ...(caption ? { caption } : {}), filename },
        };
      } else {
        msgType = MessageType.IMAGE;
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'image',
          image: { link: mediaUrl, ...(caption ? { caption } : {}) },
        };
      }
      previewText = `[EmperorNexus Asset] ${caption || filename}`;
      storedBody = caption || `Shared ${filename}`;
    } else {
      const tpl = templateName
        ? await this.prisma.template.findFirst({
            where: { organizationId, name: templateName },
          })
        : null;

      if (!tpl && bodyText && buttons.length > 0) {
        msgType = MessageType.INTERACTIVE;
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: bodyText.slice(0, 1024) },
            action: {
              buttons: buttons.slice(0, 3).map((b: any, i: number) => ({
                type: 'reply',
                reply: {
                  id: String(b.id || `btn_${i}`).slice(0, 256),
                  title: String(b.title || 'OK').slice(0, 20),
                },
              })),
            },
          },
        };
        previewText = bodyText.slice(0, 120);
        storedBody = bodyText;
      } else if (!tpl && bodyText) {
        msgType = MessageType.TEXT;
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: { body: bodyText.slice(0, 4096) },
        };
        previewText = bodyText.slice(0, 120);
        storedBody = bodyText;
      } else {
        const langCode = tpl?.language || 'en_US';
        const bodyParams: string[] = Array.isArray(payload.bodyParams)
          ? payload.bodyParams.map((v: any) => String(v))
          : [];
        metaPayload = buildMetaMessagePayload({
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
      }
    }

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
        lastMessagePreview: previewText,
      },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: previewText,
      },
    });

    const savedMsg = await this.prisma.message.create({
      data: {
        organizationId,
        phoneNumberId: phone.phoneNumberId,
        contactId: contact.id,
        conversationId: conv.id,
        direction: MessageDirection.OUTBOUND,
        type: msgType,
        status: MessageStatus.SENT,
        wamid,
        sentAt: new Date(),
        body: storedBody,
        ...(mediaUrl ? { mediaUrl } : {}),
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

  private async requirePairedTalkNexConfig(organizationId: string) {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled || !cfg.encryptedBridgeSecret) {
      throw new BadRequestException(
        'TalkNex AI Voice Bridge is not configured or enabled for this workspace yet.'
      );
    }
    return cfg;
  }

  async getAgentStudio(organizationId: string, agentId?: string) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/get',
        {
          convozaOrgId: organizationId,
          agentId: agentId?.trim() || cfg.defaultAgentId || undefined,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to load AI Voice Studio from TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async updateAgentStudio(organizationId: string, payload: Record<string, any>) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      const res = await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/update',
        {
          convozaOrgId: organizationId,
          agentId: payload?.agentId || cfg.defaultAgentId || undefined,
          name: payload?.name,
          languagePrimary: payload?.languagePrimary,
          voiceId: payload?.voiceId,
          greetingMessage: payload?.greetingMessage,
          systemPrompt: payload?.systemPrompt,
          voiceConfig: payload?.voiceConfig,
        }
      );
      if (res?.agent?.id && res?.agent?.name && res.agent.id === cfg.defaultAgentId) {
        await this.prisma.talkNexBridgeConfig
          .update({
            where: { organizationId },
            data: { defaultAgentName: res.agent.name },
          })
          .catch(() => {});
      }
      return res;
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to save AI Voice settings to TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async addAgentTrainingDoc(organizationId: string, payload: Record<string, any>) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/knowledge/add',
        {
          convozaOrgId: organizationId,
          agentId: payload?.agentId || cfg.defaultAgentId || undefined,
          title: payload?.title,
          content: payload?.content,
          sourceType: payload?.sourceType || 'TEXT',
        },
        25000
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to index training document in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async deleteAgentTrainingDoc(organizationId: string, documentId: string) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/knowledge/delete',
        {
          convozaOrgId: organizationId,
          documentId,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to delete training document in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  /**
   * Route WhatsApp Chat replies & Playground tests through TalkNex's Single AI Brain
   * (Shared persona + Fast Redis Hybrid RAG + Live Order/CRM API Tools).
   * Returns null if bridge is not paired/enabled so inbound webhooks fall back cleanly.
   */
  async generateChatReplyViaTalkNex(
    organizationId: string,
    input: {
      message: string;
      conversationId?: string;
      contactPhone?: string;
      contactName?: string | null;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      handoffKeywords?: string[];
      handoffMessage?: string;
      agentId?: string;
    }
  ): Promise<{
    reply: string;
    agentId: string;
    agentName: string;
    languageDetected: string;
    matchedSources: string[];
    ragSource?: string;
    toolsExecuted: Array<{ toolName: string; ok: boolean; durationMs: number }>;
    handoffTriggered: boolean;
    handoffReason?: string;
    latencyMs: number;
  } | null> {
    const cfg = await this.prisma.talkNexBridgeConfig.findUnique({
      where: { organizationId },
    });
    if (!cfg || !cfg.enabled || !cfg.talknexOrgId || !cfg.encryptedBridgeSecret) {
      return null;
    }

    const res = await this.postSignedToTalkNex(
      cfg,
      '/api/v1/integrations/convoza/chat-reply',
      {
        convozaOrgId: organizationId,
        agentId: input.agentId || cfg.defaultAgentId || undefined,
        conversationId: input.conversationId || undefined,
        contactPhone: input.contactPhone || undefined,
        contactName: input.contactName || undefined,
        message: input.message,
        history: (input.history || []).slice(-8),
        handoffKeywords: input.handoffKeywords || [],
        handoffMessage: input.handoffMessage || undefined,
      },
      12000
    );

    if (!res || !res.reply) {
      return null;
    }

    return {
      reply: String(res.reply),
      agentId: String(res.agentId || cfg.defaultAgentId || ''),
      agentName: String(res.agentName || cfg.defaultAgentName || 'TalkNex AI'),
      languageDetected: String(res.languageDetected || 'en-IN'),
      matchedSources: Array.isArray(res.matchedSources) ? res.matchedSources : [],
      ragSource: res.ragSource,
      toolsExecuted: Array.isArray(res.toolsExecuted) ? res.toolsExecuted : [],
      handoffTriggered: Boolean(res.handoffTriggered),
      handoffReason: res.handoffReason || undefined,
      latencyMs: Number(res.latencyMs || 0),
    };
  }

  async listAgentLookupTools(organizationId: string, agentId?: string) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/tools/list',
        {
          convozaOrgId: organizationId,
          agentId: agentId?.trim() || undefined,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to load live lookup tools from TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async createAgentLookupTool(organizationId: string, payload: Record<string, any>) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/tools/create',
        {
          convozaOrgId: organizationId,
          ...payload,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to create live lookup tool in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async updateAgentLookupTool(organizationId: string, toolId: string, payload: Record<string, any>) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/tools/update',
        {
          convozaOrgId: organizationId,
          toolId,
          ...payload,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to update live lookup tool in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async deleteAgentLookupTool(organizationId: string, toolId: string) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/tools/delete',
        {
          convozaOrgId: organizationId,
          toolId,
        }
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to delete live lookup tool in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  async testAgentLookupTool(organizationId: string, toolId: string, payload: Record<string, any>) {
    const cfg = await this.requirePairedTalkNexConfig(organizationId);
    try {
      return await this.postSignedToTalkNex(
        cfg,
        '/api/v1/integrations/convoza/agent-studio/tools/test',
        {
          convozaOrgId: organizationId,
          toolId,
          arguments: payload?.arguments || {},
          callerPhone: payload?.callerPhone || '',
        },
        15000
      );
    } catch (err: any) {
      const detail = err.response?.data?.message || err.message || 'Unable to test live lookup tool in TalkNex';
      throw new BadRequestException(detail);
    }
  }

  /**
   * 1-Click Zero-Setup TalkNex AI Activation:
   * Automatically provisions an isolated TalkNex workspace + default AI assistant for this CONVOZA
   * workspace via platform-signed HMAC handshake and enables TalkNex AI for WhatsApp Chat & Voice.
   */
  async autoProvisionTalkNex(organizationId: string, actorEmail?: string) {
    const provisionKey = String(process.env.ESS_ECOSYSTEM_PROVISION_KEY || '').trim();
    if (!provisionKey || provisionKey.length < 32) {
      throw new ServiceUnavailableException(
        'One-click TalkNex AI activation is not enabled on this server yet. You can link an existing TalkNex account manually under Advanced Settings.'
      );
    }

    const [org, existing] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, supportEmail: true },
      }),
      this.prisma.talkNexBridgeConfig.findUnique({
        where: { organizationId },
      }),
    ]);

    if (!org) {
      throw new NotFoundException('Workspace not found');
    }

    const talknexBaseUrl = (
      existing?.talknexBaseUrl ||
      process.env.TALKNEX_BASE_URL ||
      'https://talknex.emperorsmartsolutions.com'
    )
      .trim()
      .replace(/\/+$/, '');

    const targetUrl = `${talknexBaseUrl}/api/v1/integrations/convoza/auto-provision`;
    const { url: safeUrl } = await assertSafeExternalUrlResolved(targetUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });

    const convozaBaseUrl = (
      process.env.PUBLIC_API_BASE_URL ||
      process.env.CONVOZA_PUBLIC_URL ||
      'https://convoza.emperorsmartsolutions.com'
    )
      .trim()
      .replace(/\/api\/v1\/?$/, '')
      .replace(/\/+$/, '');

    const freshBridgeSecret = crypto.randomBytes(32).toString('hex');
    const payload = {
      convozaOrgId: org.id,
      orgName: org.name,
      ownerEmail: org.supportEmail || actorEmail || '',
      convozaBaseUrl,
      bridgeSecret: freshBridgeSecret,
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const signature = this.computeBridgeSignature(timestamp, nonce, rawBody, provisionKey);

    let resData: any;
    try {
      const res = await axios.post(safeUrl, rawBody, {
        headers: {
          'Content-Type': 'application/json',
          'X-ESS-Provision-Timestamp': timestamp,
          'X-ESS-Provision-Nonce': nonce,
          'X-ESS-Provision-Signature': signature,
        },
        timeout: 15000,
        maxRedirects: 0,
      });
      resData = res.data?.data ?? res.data;
    } catch (err: any) {
      const detail =
        err.response?.data?.message ||
        err.message ||
        'Could not activate TalkNex AI right now. Please try again in a moment.';
      throw new BadRequestException(detail);
    }

    const talknexOrgId = String(resData?.talknexOrgId || '').trim();
    const defaultAgentId = String(resData?.defaultAgentId || '').trim() || null;
    const defaultAgentName = String(resData?.defaultAgentName || '').trim() || null;

    if (!talknexOrgId) {
      throw new BadRequestException('TalkNex returned an incomplete activation response.');
    }

    const encryptedBridgeSecret = encryptSecret(freshBridgeSecret);
    const now = new Date();

    await this.prisma.talkNexBridgeConfig.upsert({
      where: { organizationId },
      create: {
        organizationId,
        enabled: true,
        talknexBaseUrl,
        talknexOrgId,
        defaultAgentId,
        defaultAgentName,
        encryptedBridgeSecret,
        autoSyncSummaries: true,
        autoSendMissedCallTemplate: false,
        allowInCallBrochureSend: true,
        lastVerifiedAt: now,
      },
      update: {
        enabled: true,
        talknexBaseUrl,
        talknexOrgId,
        defaultAgentId,
        defaultAgentName,
        encryptedBridgeSecret,
        lastVerifiedAt: now,
      },
    });

    await this.prisma.aiAgentConfig.upsert({
      where: { organizationId },
      create: {
        organizationId,
        isEnabled: true,
        providerMode: AiProviderMode.TALKNEX_BRAIN,
      },
      update: {
        isEnabled: true,
        providerMode: AiProviderMode.TALKNEX_BRAIN,
      },
    });

    return {
      ok: true,
      provisioned: Boolean(resData?.provisioned),
      reused: Boolean(resData?.reused),
      talknexOrgId,
      defaultAgentId: defaultAgentId || '',
      defaultAgentName: defaultAgentName || 'TalkNex AI Assistant',
    };
  }

  /**
   * Switches the active TalkNex AI Assistant used for both WhatsApp Chat and Voice Calls,
   * verifying the requested agentId belongs to this workspace's paired TalkNex account.
   */
  async switchDefaultAgent(organizationId: string, agentId: string) {
    const cleanId = String(agentId || '').trim();
    if (!cleanId) {
      throw new BadRequestException('Please select a valid AI assistant.');
    }

    const studio = await this.getAgentStudio(organizationId, cleanId);
    const verifiedAgent = studio?.agent;
    if (!verifiedAgent?.id || verifiedAgent.id !== cleanId) {
      throw new NotFoundException('Selected AI assistant was not found in your linked TalkNex workspace.');
    }

    await this.prisma.talkNexBridgeConfig.update({
      where: { organizationId },
      data: {
        defaultAgentId: verifiedAgent.id,
        defaultAgentName: verifiedAgent.name || 'TalkNex AI Assistant',
      },
    });

    return {
      ok: true,
      defaultAgentId: verifiedAgent.id,
      defaultAgentName: verifiedAgent.name || 'TalkNex AI Assistant',
    };
  }
}

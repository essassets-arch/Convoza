import { Injectable, Logger, Optional } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { formatGuidedMetaErrorForUser } from '../../common/security/meta-error-translator';
import { InboxGateway } from '../inbox/inbox.gateway';
import { AutomationsService } from '../automations/automations.service';
import { BillingService } from '../billing/billing.service';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { Wave3GrowthService } from '../wave3-growth/wave3-growth.service';
import { SpamShieldService } from '../../common/services/spam-shield.service';
import { TalkNexBridgeService } from '../talknex-bridge/talknex-bridge.service';
import {
  decryptSecret,
  assertSafeExternalUrl,
  META_CONFIG,
  buildMetaMessagePayload,
} from '@convoza/configuration';
import {
  MessageStatus,
  MessageDirection,
  MessageType,
  AutomationTrigger,
  ConversationStatus,
  CallDirection,
  CallStatus,
  CampaignStatus,
} from '@convoza/shared-types';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inboxGateway: InboxGateway,
    private readonly automationsService: AutomationsService,
    private readonly billingService: BillingService,
    private readonly aiAgentService: AiAgentService,
    private readonly wave3Growth: Wave3GrowthService,
    private readonly spamShield: SpamShieldService,
    @Optional() private readonly talknexBridge?: TalkNexBridgeService
  ) {}

  async processRazorpayWebhook(payload: any) {
    const event = String(payload?.event || '');
    this.logger.log(`Razorpay webhook received: ${event}`);

    if (event === 'payment_link.paid' || event === 'payment.captured') {
      const plEntity = payload?.payload?.payment_link?.entity;
      const payEntity = payload?.payload?.payment?.entity;
      const referenceCode = plEntity?.reference_id || payEntity?.notes?.referenceCode;
      const razorpayLinkId = plEntity?.id || payEntity?.payment_link_id;
      await this.wave3Growth.reconcilePaidPaymentLink({
        referenceCode,
        razorpayLinkId,
      });
    }

    return { received: true };
  }

  /**
   * Handle incoming Meta WhatsApp Cloud API Webhook payload
   */
  async processMetaWebhook(payload: any) {
    if (!payload || payload.object !== 'whatsapp_business_account') {
      return { received: true };
    }

    const entries = payload.entry || [];

    for (const entry of entries) {
      const changes = entry.changes || [];
      for (const change of changes) {
        const val = change.value;
        if (!val) continue;

        // 1. Process Message Status Updates (sent, delivered, read, failed + Meta pricing + campaign spike breaker)
        if (val.statuses && Array.isArray(val.statuses)) {
          for (const statusObj of val.statuses) {
            await this.handleStatusEvent(statusObj);
          }
        }

        // 2. Process Incoming Messages (CTWA referral, COD interactive replies, Call Permission consent, AI Bot)
        if (val.messages && Array.isArray(val.messages)) {
          const metadata = val.metadata;
          for (const messageObj of val.messages) {
            await this.handleIncomingMessage(metadata, messageObj, val.contacts);
          }
        }

        // 2b. Process WhatsApp Business App Coexistence Echoes (smb_message_echoes)
        if (val.message_echoes && Array.isArray(val.message_echoes)) {
          const metadata = val.metadata;
          for (const echoObj of val.message_echoes) {
            await this.handleMessageEcho(metadata, echoObj);
          }
        }

        // 3. Process WhatsApp Business Calling API Events (WebRTC SDP offer & call termination/missed-call auto-reply)
        if (change.field === 'calls' || (val.calls && Array.isArray(val.calls))) {
          const callsList = Array.isArray(val.calls) ? val.calls : [val];
          for (const callObj of callsList) {
            await this.handleCallWebhookEvent(val.metadata, callObj);
          }
        }

        // 4. Process Template Status Updates
        if (change.field === 'message_template_status_update' && val.message_template_id) {
          await this.handleTemplateStatusUpdate(
            String(val.message_template_id),
            val.event,
            val.reason
          );
        }

        // 5. Process WABA Account & Phone Quality Updates (Quality Circuit-Breaker)
        if (
          change.field === 'account_update' ||
          change.field === 'phone_number_quality_update'
        ) {
          await this.handleQualityOrAccountUpdate(entry.id, change.field, val);
        }
      }
    }

    return { success: true };
  }

  private async handleStatusEvent(statusObj: any) {
    const wamid = String(statusObj.id || '');
    if (!wamid) return;
    const statusStr = String(statusObj.status || '').toUpperCase();

    // Handle Meta WhatsApp Calling `wacid.*` status notifications cleanly without message lookup noise
    if (wamid.startsWith('wacid.')) {
      if (
        statusStr === 'TERMINATED' ||
        statusStr === 'REJECTED' ||
        statusStr === 'FAILED' ||
        statusStr === 'COMPLETED'
      ) {
        const activeCall = await this.prisma.whatsAppCall
          .findFirst({
            where: {
              metaCallId: wamid,
              status: { in: [CallStatus.RINGING, CallStatus.IN_PROGRESS] },
            },
          })
          .catch(() => null);

        if (activeCall) {
          const now = new Date();
          const finalStatus =
            statusStr === 'REJECTED'
              ? CallStatus.REJECTED
              : !activeCall.answeredAt && statusStr !== 'COMPLETED'
              ? CallStatus.MISSED
              : CallStatus.COMPLETED;
          const durationSec = activeCall.answeredAt
            ? Math.max(0, Math.round((now.getTime() - activeCall.answeredAt.getTime()) / 1000))
            : 0;

          const updated = await this.prisma.whatsAppCall.update({
            where: { id: activeCall.id },
            data: {
              status: finalStatus,
              durationSeconds: durationSec,
              endedAt: now,
            },
          });

          if (activeCall.talknexSessionId && this.talknexBridge) {
            await this.talknexBridge
              .relayWhatsAppCallTerminate(
                activeCall.organizationId,
                activeCall.talknexSessionId,
                activeCall.metaCallId,
                finalStatus
              )
              .catch(() => undefined);
          }

          this.inboxGateway.broadcastCallStatus(activeCall.organizationId, {
            callId: updated.id,
            metaCallId: updated.metaCallId,
            conversationId: updated.conversationId,
            talknexSessionId: updated.talknexSessionId,
            agentName: updated.agentName,
            status: updated.status,
            durationSeconds: updated.durationSeconds,
          });
        }
      }
      return;
    }

    let newStatus = MessageStatus.SENT;
    if (statusStr === 'DELIVERED') newStatus = MessageStatus.DELIVERED;
    if (statusStr === 'READ') newStatus = MessageStatus.READ;
    if (statusStr === 'FAILED') newStatus = MessageStatus.FAILED;

    const message = await this.prisma.message.findUnique({
      where: { wamid },
    });

    if (!message) {
      this.logger.debug(`Status received for unknown message wamid: ${wamid}`);
      return;
    }

    const timestamp = statusObj.timestamp
      ? new Date(Number(statusObj.timestamp) * 1000)
      : new Date();

    const updateData: any = {
      status: newStatus,
    };

    if (newStatus === MessageStatus.DELIVERED) updateData.deliveredAt = timestamp;
    if (newStatus === MessageStatus.READ) updateData.readAt = timestamp;
    if (newStatus === MessageStatus.FAILED && statusObj.errors) {
      const rawCode = statusObj.errors[0]?.code;
      const rawMsg = statusObj.errors[0]?.error_data?.details || statusObj.errors[0]?.message || 'Delivery failed';
      updateData.errorCode = String(rawCode || '');
      updateData.errorMessage = formatGuidedMetaErrorForUser(rawCode, rawMsg);
    }

    // Reconcile exact Meta Wholesale Cost from Meta's webhook pricing object
    if (statusObj.pricing) {
      const rawCat = String(statusObj.pricing.category || '').toUpperCase();
      const mappedCat: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE' =
        rawCat === 'MARKETING'
          ? 'MARKETING'
          : rawCat === 'AUTHENTICATION'
          ? 'AUTHENTICATION'
          : rawCat === 'UTILITY'
          ? 'UTILITY'
          : 'SERVICE';
      const billable = Boolean(statusObj.pricing.billable);
      const rates = await this.billingService.getRateCard(message.organizationId);
      updateData.billingCategory = mappedCat;
      updateData.isBillable = billable;
      updateData.metaCostPaise = billable ? rates.metaWholesalePaise[mappedCat] ?? 0 : 0;
    }

    await this.prisma.message.update({
      where: { id: message.id },
      data: updateData,
    });

    // Sync CampaignRecipient status for 1-click Smart Retargeting (DELIVERED_NOT_READ, READ_NOT_REPLIED) & 131049 Auto-Retry
    if (newStatus === MessageStatus.DELIVERED || newStatus === MessageStatus.READ) {
      const campRec = await this.prisma.campaignRecipient.findFirst({
        where: { messageId: message.id },
      });
      if (campRec) {
        await this.prisma.campaignRecipient.update({
          where: { id: campRec.id },
          data: { status: newStatus as any },
        });
        await this.prisma.campaign
          .update({
            where: { id: campRec.campaignId },
            data:
              newStatus === MessageStatus.DELIVERED
                ? { deliveredCount: { increment: 1 } }
                : { readCount: { increment: 1 } },
          })
          .catch(() => {});
      }
    }

    // Auto-refund tenant prepaid wallet if Meta reports FAILED + check active campaign failure spike (>15% on >=25 sent)
    if (newStatus === MessageStatus.FAILED) {
      await this.billingService.refundFailedMessageIfCharged(message.id);
      const campRecipient = await this.prisma.campaignRecipient.findFirst({
        where: { messageId: message.id },
        include: { campaign: true },
      });
      if (campRecipient?.campaign && campRecipient.campaign.status === CampaignStatus.PROCESSING) {
        const camp = await this.prisma.campaign.update({
          where: { id: campRecipient.campaignId },
          data: { failedCount: { increment: 1 } },
        });
        const totalAttempted = (camp.sentCount || 0) + (camp.failedCount || 0);
        if (totalAttempted >= 25 && camp.failedCount / totalAttempted > 0.15) {
          await this.spamShield.triggerQualityCircuitBreaker({
            organizationId: camp.organizationId,
            phoneNumberId: camp.phoneNumberId,
            reason: `campaign_failure_spike:${Math.round((camp.failedCount / totalAttempted) * 100)}%_on_campaign_${camp.id}`,
          });
        }

        // Schedule automatic +24h smart retry for Meta 131049 frequency-cap throttled recipients
        if (
          updateData.errorCode === '131049' &&
          campRecipient.campaign.autoRetryThrottle &&
          campRecipient.retryCount < 2
        ) {
          await this.prisma.campaignRecipient.update({
            where: { id: campRecipient.id },
            data: {
              nextRetryAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            },
          });
        }
      }
    }

    await this.prisma.messageStatusEvent.create({
      data: {
        messageId: message.id,
        status: newStatus,
        timestamp,
        rawPayload: statusObj,
      },
    });

    this.inboxGateway.broadcastMessageStatus(message.organizationId, {
      messageId: message.id,
      conversationId: message.conversationId,
      status: newStatus,
      timestamp: timestamp.toISOString(),
    });
  }

  private async handleIncomingMessage(metadata: any, messageObj: any, contactsArr?: any[]) {
    const phoneNumberId = metadata?.phone_number_id;
    if (!phoneNumberId) return;

    // Idempotency guard against Meta webhook retries
    if (messageObj?.id) {
      const duplicate = await this.prisma.message.findUnique({
        where: { wamid: messageObj.id },
        select: { id: true },
      });
      if (duplicate) return;
    }

    const phoneRecord = await this.prisma.phoneNumber.findUnique({
      where: { phoneNumberId },
      include: { organization: { select: { id: true, isSuspended: true } } },
    });

    if (!phoneRecord) {
      this.logger.warn(`Incoming message for unregistered phone number ID: ${phoneNumberId}`);
      return;
    }

    if (phoneRecord.organization?.isSuspended) {
      this.logger.warn(
        `Dropping inbound webhook for suspended organization: ${phoneRecord.organizationId}`
      );
      return;
    }

    const orgId = phoneRecord.organizationId;
    const senderPhone = '+' + String(messageObj.from || '').replace(/[^\d]/g, '');
    const contactProfileName = contactsArr?.[0]?.profile?.name || '';

    const existingContact = await this.prisma.contact.findUnique({
      where: {
        organizationId_phone: {
          organizationId: orgId,
          phone: senderPhone,
        },
      },
    });

    const isNewContact = !existingContact;
    const contact = existingContact
      ? await this.prisma.contact.update({
          where: { id: existingContact.id },
          data: {
            ...(contactProfileName && !existingContact.name ? { name: contactProfileName } : {}),
          },
        })
      : await this.prisma.contact.create({
          data: {
            organizationId: orgId,
            phone: senderPhone,
            name: contactProfileName || undefined,
            consentStatus: 'OPTED_IN',
            consentSource: 'WHATSAPP_INBOUND',
          },
        });

    const windowExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    let body = '';
    let msgType = MessageType.TEXT;
    let mediaUrl: string | undefined;
    let interactiveReplyId = '';

    if (messageObj.type === 'text') {
      body = messageObj.text?.body || '';
      msgType = MessageType.TEXT;
    } else if (messageObj.type === 'button') {
      body = messageObj.button?.text || '';
      interactiveReplyId = messageObj.button?.payload || '';
      msgType = MessageType.INTERACTIVE;
    } else if (messageObj.type === 'interactive') {
      interactiveReplyId =
        messageObj.interactive?.button_reply?.id ||
        messageObj.interactive?.list_reply?.id ||
        '';
      if (messageObj.interactive?.call_permission_reply) {
        const resp = String(
          messageObj.interactive.call_permission_reply.response || ''
        ).toLowerCase();
        body =
          resp === 'accept'
            ? '[Voice Call Permission Granted for 7 Days]'
            : '[Voice Call Permission Declined]';
      } else {
        body =
          messageObj.interactive?.button_reply?.title ||
          messageObj.interactive?.list_reply?.title ||
          '[Interactive Reply]';
      }
      msgType = MessageType.INTERACTIVE;
    } else if (messageObj.type === 'order' && messageObj.order) {
      const parsedOrder = this.wave3Growth.parseWhatsAppOrderCart(messageObj.order);
      body = parsedOrder.summaryText;
      msgType = MessageType.INTERACTIVE;
      const cartTag = await this.prisma.tag.upsert({
        where: { organizationId_name: { organizationId: orgId, name: 'Cart-Order' } },
        create: { organizationId: orgId, name: 'Cart-Order', color: '#8B5CF6' },
        update: {},
      });
      await this.prisma.contactTag.upsert({
        where: { contactId_tagId: { contactId: contact.id, tagId: cartTag.id } },
        create: { contactId: contact.id, tagId: cartTag.id },
        update: {},
      });
    } else if (['image', 'video', 'document', 'audio'].includes(messageObj.type)) {
      body = messageObj[messageObj.type]?.caption || `[${messageObj.type.toUpperCase()}]`;
      msgType = messageObj.type.toUpperCase() as MessageType;
      mediaUrl = messageObj[messageObj.type]?.id;
    }

    // Handle COD Confirmation / Cancellation button reply auto-tagging
    if (interactiveReplyId.startsWith('cod_confirm_') || interactiveReplyId.startsWith('cod_cancel_')) {
      const codTagName = interactiveReplyId.startsWith('cod_confirm_')
        ? 'COD-Confirmed'
        : 'COD-Cancelled';
      const tag = await this.prisma.tag.upsert({
        where: { organizationId_name: { organizationId: orgId, name: codTagName } },
        create: {
          organizationId: orgId,
          name: codTagName,
          color: codTagName === 'COD-Confirmed' ? '#10B981' : '#EF4444',
        },
        update: {},
      });
      await this.prisma.contactTag.upsert({
        where: { contactId_tagId: { contactId: contact.id, tagId: tag.id } },
        create: { contactId: contact.id, tagId: tag.id },
        update: {},
      });
    }

    // Extract Click-to-WhatsApp Ad (CTWA) Referral Attribution
    const referral = messageObj.referral;
    const ctwaFields: Record<string, any> = {};
    if (referral && typeof referral === 'object') {
      if (referral.ctwa_clid) ctwaFields.ctwaClid = String(referral.ctwa_clid);
      if (referral.source_id) ctwaFields.adSourceId = String(referral.source_id);
      if (referral.headline) ctwaFields.adHeadline = String(referral.headline);
      if (referral.source_url) ctwaFields.adSourceUrl = String(referral.source_url);
    }

    // Extract Outbound Voice Call Permission Consent Reply
    const callPermReply = messageObj.interactive?.call_permission_reply;
    const callPermFields: Record<string, any> = {};
    if (callPermReply) {
      const accepted = String(callPermReply.response || '').toLowerCase() === 'accept';
      callPermFields.callPermissionStatus = accepted ? 'GRANTED' : 'DECLINED';
      callPermFields.callPermissionExpiresAt = accepted
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        : null;
    }

    // Auto opt-out compliance when customer texts STOP / UNSUBSCRIBE
    const upperTrim = body.trim().toUpperCase();
    const isOptOut = upperTrim === 'STOP' || upperTrim === 'UNSUBSCRIBE';
    if (isOptOut) {
      await this.prisma.contact.update({
        where: { id: contact.id },
        data: { consentStatus: 'OPTED_OUT' },
      });
    }

    const conversation = await this.prisma.conversation.upsert({
      where: {
        organizationId_phoneNumberId_contactId: {
          organizationId: orgId,
          phoneNumberId,
          contactId: contact.id,
        },
      },
      create: {
        organizationId: orgId,
        phoneNumberId,
        contactId: contact.id,
        status: ConversationStatus.OPEN,
        unreadCount: 1,
        lastMessageAt: new Date(),
        lastMessagePreview: body,
        customerWindowExpiresAt: windowExpiresAt,
        ...ctwaFields,
        ...callPermFields,
      },
      update: {
        status: ConversationStatus.OPEN,
        unreadCount: { increment: 1 },
        lastMessageAt: new Date(),
        lastMessagePreview: body,
        customerWindowExpiresAt: windowExpiresAt,
        ...ctwaFields,
        ...callPermFields,
      },
    });

    const message = await this.prisma.message.create({
      data: {
        organizationId: orgId,
        phoneNumberId,
        contactId: contact.id,
        conversationId: conversation.id,
        direction: MessageDirection.INBOUND,
        type: msgType,
        status: MessageStatus.DELIVERED,
        wamid: messageObj.id,
        body,
        mediaUrl,
        billingCategory: 'SERVICE',
        isBillable: false,
        metaCostPaise: 0,
        chargedPaise: 0,
        deliveredAt: new Date(),
      },
    });

    this.inboxGateway.broadcastNewMessage(orgId, {
      ...message,
      contact: {
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
      },
    });

    this.inboxGateway.broadcastConversationUpdate(orgId, {
      ...conversation,
      isWindowActive: true,
      contact: {
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
        email: contact.email,
      },
    });

    // Wave-3 Hooks: Stop active Drips on reply, update Campaign reply/click attribution, record CSAT, Auto-Assign & Out-of-Office
    this.wave3Growth
      .stopActiveDripsOnCustomerReply(orgId, contact.id)
      .catch((err) => this.logger.warn(`Stop drip on reply warning: ${err.message}`));

    this.prisma.campaignRecipient
      .findFirst({
        where: { contactId: contact.id, campaign: { organizationId: orgId } },
        orderBy: { createdAt: 'desc' },
      })
      .then(async (rec) => {
        if (rec && !rec.repliedAt) {
          await this.prisma.campaignRecipient.update({
            where: { id: rec.id },
            data: {
              repliedAt: new Date(),
              ...(interactiveReplyId ? { clickedAt: new Date() } : {}),
            },
          });
          await this.prisma.campaign.update({
            where: { id: rec.campaignId },
            data: { repliedCount: { increment: 1 } },
          });
        }
      })
      .catch(() => {});

    if (interactiveReplyId.startsWith('csat_score_')) {
      await this.wave3Growth.recordCsatButtonReply(orgId, conversation.id, interactiveReplyId);
    }

    if (!conversation.assignedToUserId) {
      this.wave3Growth
        .autoAssignConversation(orgId, conversation.id)
        .catch((err) => this.logger.warn(`Auto-assign warning: ${err.message}`));
    }

    if (!isOptOut) {
      this.wave3Growth
        .checkAndSendOutOfOffice({
          organizationId: orgId,
          conversationId: conversation.id,
          contactId: contact.id,
          contactPhone: contact.phone,
          phoneNumberId,
        })
        .catch(() => {});
    }

    if (isNewContact) {
      this.wave3Growth
        .autoEnrollByTrigger({
          organizationId: orgId,
          triggerType: 'NEW_CONTACT',
          contactId: contact.id,
        })
        .catch(() => {});
    }
    if (ctwaFields.ctwaClid) {
      this.wave3Growth
        .autoEnrollByTrigger({
          organizationId: orgId,
          triggerType: 'CTWA_LEAD',
          contactId: contact.id,
        })
        .catch(() => {});
    }
    if (body.trim()) {
      this.wave3Growth
        .autoEnrollByTrigger({
          organizationId: orgId,
          triggerType: 'KEYWORD',
          contactId: contact.id,
          triggerValue: body,
        })
        .catch(() => {});
    }

    const autoCtx = {
      contactId: contact.id,
      contactPhone: contact.phone,
      conversationId: conversation.id,
      phoneNumberId,
      messageText: body,
    };

    if (isNewContact) {
      this.automationsService
        .evaluateRules(orgId, AutomationTrigger.NEW_CONTACT, autoCtx)
        .catch((err) => this.logger.error(`NEW_CONTACT automation failed: ${err.message}`));
    }

    this.automationsService
      .evaluateRules(orgId, AutomationTrigger.INCOMING_MESSAGE, autoCtx)
      .catch((err) => this.logger.error(`INCOMING_MESSAGE automation failed: ${err.message}`));

    this.automationsService
      .evaluateRules(orgId, AutomationTrigger.KEYWORD_DETECTED, autoCtx)
      .catch((err) => this.logger.error(`KEYWORD_DETECTED automation failed: ${err.message}`));

    // Forward YES/NO/button/call_permission replies to EmperorNexus/TalkNex for pending Call Now confirmations
    let handledByCallNow = false;
    if (this.talknexBridge && !isOptOut && (body.trim() || interactiveReplyId || callPermReply)) {
      const callNowRes = await this.talknexBridge
        .relayInboundWhatsAppReplyToTalkNex(orgId, {
          contactPhone: contact.phone,
          messageText: body.trim() || undefined,
          interactiveReplyId: interactiveReplyId || undefined,
          interactiveReplyTitle:
            messageObj.interactive?.button_reply?.title ||
            messageObj.interactive?.list_reply?.title ||
            undefined,
          callPermissionResponse: callPermReply
            ? String(callPermReply.response || '').toLowerCase() === 'accept'
              ? 'accept'
              : 'reject'
            : undefined,
          whatsappMessageId: messageObj.id,
        })
        .catch(() => ({ handled: false }));
      handledByCallNow = Boolean(callNowRes?.handled);
    }

    // Run Multi-Step Interactive Chatbot Flow FIRST; fall back to Custom LLM AI Agent only if no flow matched
    if (
      !handledByCallNow &&
      !isOptOut &&
      !interactiveReplyId.startsWith('csat_score_') &&
      (body.trim() || interactiveReplyId)
    ) {
      this.wave3Growth
        .handleInboundBotFlow({
          organizationId: orgId,
          conversationId: conversation.id,
          contact,
          phoneNumberId,
          inboundText: body,
          interactiveReplyId,
        })
        .then((handledByFlow) => {
          if (!handledByFlow && messageObj.type === 'text' && body.trim()) {
            return this.aiAgentService.handleInboundAutoReply({
              organizationId: orgId,
              conversationId: conversation.id,
              contactId: contact.id,
              contactName: contact.name,
              contactPhone: contact.phone,
              phoneNumberId,
              inboundText: body,
            });
          }
        })
        .catch((err) => this.logger.error(`Inbound BotFlow/AI pipeline failed: ${err.message}`));
    }
  }

  private async handleCallWebhookEvent(metadata: any, callObj: any) {
    const phoneNumberId = metadata?.phone_number_id || callObj?.to;
    const metaCallId = callObj?.id || callObj?.call_id;
    if (!phoneNumberId || !metaCallId) return;

    const phoneRecord = await this.prisma.phoneNumber.findFirst({
      where: {
        OR: [{ phoneNumberId: String(phoneNumberId) }, { displayPhoneNumber: String(phoneNumberId) }],
      },
      include: {
        organization: { select: { id: true, isSuspended: true } },
        whatsappAccount: { include: { credentials: true } },
      },
    });

    if (!phoneRecord || phoneRecord.organization?.isSuspended) return;

    const orgId = phoneRecord.organizationId;
    const eventStr = String(callObj.event || callObj.status || '').toLowerCase();
    const sdpType = String(callObj.session?.sdp_type || '').toLowerCase();
    const directionStr = String(callObj.direction || '').toUpperCase();
    const callerPhone = '+' + String(callObj.from || callObj.to || '').replace(/[^\d]/g, '');

    const existingCallRecord = await this.prisma.whatsAppCall.findUnique({
      where: { metaCallId: String(metaCallId) },
      include: { contact: true },
    });

    // CASE A: Outbound Business-Initiated Call Answered by Customer (`sdp_type: "answer"`)
    const isOutboundAnswer =
      sdpType === 'answer' ||
      directionStr === 'BUSINESS_INITIATED' ||
      Boolean(
        existingCallRecord &&
          existingCallRecord.direction === CallDirection.OUTBOUND &&
          (eventStr === 'connect' || eventStr === 'accept' || eventStr === 'answered')
      );

    if (isOutboundAnswer && existingCallRecord && eventStr !== 'terminate' && eventStr !== 'missed' && eventStr !== 'rejected') {
      const answerSdp = callObj.session?.sdp || existingCallRecord.sdpAnswer || null;
      const updatedOutbound = await this.prisma.whatsAppCall.update({
        where: { id: existingCallRecord.id },
        data: {
          status: CallStatus.IN_PROGRESS,
          answeredAt: existingCallRecord.answeredAt || new Date(),
          ...(answerSdp ? { sdpAnswer: answerSdp } : {}),
        },
      });

      const talknexSessionId = (existingCallRecord as any).talknexSessionId as string | null;
      if (talknexSessionId && answerSdp && this.talknexBridge) {
        await this.talknexBridge.relayOutboundWhatsAppAnswer(
          orgId,
          talknexSessionId,
          existingCallRecord.metaCallId,
          answerSdp
        );
      }

      this.inboxGateway.broadcastCallStatus(orgId, {
        callId: updatedOutbound.id,
        metaCallId: updatedOutbound.metaCallId,
        status: updatedOutbound.status,
        durationSeconds: 0,
        ...(answerSdp ? { sdpAnswer: answerSdp } : {}),
      });
      return;
    }

    // CASE B: Inbound Customer-Initiated WhatsApp Voice Call (`event: "connect"` / `sdp_type: "offer"`)
    if ((eventStr === 'connect' || sdpType === 'offer') && eventStr !== 'terminate') {
      const contact = await this.prisma.contact.upsert({
        where: { organizationId_phone: { organizationId: orgId, phone: callerPhone } },
        create: {
          organizationId: orgId,
          phone: callerPhone,
          consentStatus: 'OPTED_IN',
          consentSource: 'WHATSAPP_INBOUND',
        },
        update: {},
      });

      const conversation = await this.prisma.conversation.upsert({
        where: {
          organizationId_phoneNumberId_contactId: {
            organizationId: orgId,
            phoneNumberId: phoneRecord.phoneNumberId,
            contactId: contact.id,
          },
        },
        create: {
          organizationId: orgId,
          phoneNumberId: phoneRecord.phoneNumberId,
          contactId: contact.id,
          status: ConversationStatus.OPEN,
          lastMessageAt: new Date(),
          lastMessagePreview: '[Incoming WhatsApp Voice Call]',
        },
        update: {
          lastMessageAt: new Date(),
        },
      });

      const offerSdp = callObj.session?.sdp || null;
      const callRecord = await this.prisma.whatsAppCall.upsert({
        where: { metaCallId: String(metaCallId) },
        create: {
          organizationId: orgId,
          phoneNumberId: phoneRecord.phoneNumberId,
          contactId: contact.id,
          conversationId: conversation.id,
          metaCallId: String(metaCallId),
          direction: CallDirection.INBOUND,
          status: CallStatus.RINGING,
          sdpOffer: offerSdp,
        },
        update: {
          status: CallStatus.RINGING,
          sdpOffer: offerSdp || undefined,
        },
      });

      const encryptedToken = phoneRecord.whatsappAccount?.credentials?.encryptedToken;
      const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
      const hasLiveToken =
        Boolean(decryptedToken) &&
        !decryptedToken.includes('placeholder') &&
        !decryptedToken.includes('MetaPermanentToken');

      const tryAnswerInboundWithTalkNexAi = async (): Promise<boolean> => {
        if (!this.talknexBridge || !offerSdp) return false;
        const fresh = await this.prisma.whatsAppCall.findUnique({
          where: { id: callRecord.id },
        });
        if (!fresh || fresh.status !== CallStatus.RINGING) {
          return false;
        }

        const aiRes = await this.talknexBridge.acceptInboundWhatsAppCallViaAi(orgId, {
          conversationId: conversation.id,
          metaCallId: String(metaCallId),
          contactPhone: callerPhone,
          contactName: contact.name || callerPhone,
          sdpOffer: offerSdp,
        });
        if (!aiRes?.sdpAnswer) return false;

        if (hasLiveToken) {
          try {
            await axios
              .post(
                `${META_CONFIG.GRAPH_API_BASE}/${phoneRecord.phoneNumberId}/calls`,
                {
                  messaging_product: 'whatsapp',
                  call_id: String(metaCallId),
                  action: 'pre_accept',
                  session: { sdp_type: 'answer', sdp: aiRes.sdpAnswer },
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
              `${META_CONFIG.GRAPH_API_BASE}/${phoneRecord.phoneNumberId}/calls`,
              {
                messaging_product: 'whatsapp',
                call_id: String(metaCallId),
                action: 'accept',
                session: { sdp_type: 'answer', sdp: aiRes.sdpAnswer },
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
            this.logger.warn(
              `Meta accept for inbound AI WhatsApp call failed: ${err.response?.data?.error?.message || err.message}`
            );
            await this.talknexBridge.relayWhatsAppCallTerminate(
              orgId,
              aiRes.sessionId,
              String(metaCallId),
              'META_ACCEPT_FAILED'
            );
            return false;
          }
        }

        const updatedAiCall = await this.prisma.whatsAppCall.update({
          where: { id: callRecord.id },
          data: {
            status: CallStatus.IN_PROGRESS,
            answeredAt: new Date(),
            sdpAnswer: aiRes.sdpAnswer,
            talknexSessionId: aiRes.sessionId,
            agentName: aiRes.agentName,
            transcriptSummary: `Answered live on WhatsApp by ${aiRes.agentName}.`,
          },
        });

        this.inboxGateway.broadcastCallStatus(orgId, {
          callId: updatedAiCall.id,
          metaCallId: updatedAiCall.metaCallId,
          conversationId: updatedAiCall.conversationId,
          talknexSessionId: updatedAiCall.talknexSessionId,
          agentName: updatedAiCall.agentName,
          status: updatedAiCall.status,
          durationSeconds: 0,
        });
        return true;
      };

      const inboundMode = String((phoneRecord as any).inboundCallMode || 'AI_INSTANT').toUpperCase();
      const fallbackSec = Math.min(
        45,
        Math.max(5, Number((phoneRecord as any).inboundAiFallbackSeconds ?? 15))
      );

      if (inboundMode === 'AI_INSTANT' && this.talknexBridge && offerSdp) {
        const answeredByAi = await tryAnswerInboundWithTalkNexAi();
        if (answeredByAi) {
          return;
        }
      }

      // Ring human team in Shared Inbox (for HUMAN_ONLY, HUMAN_THEN_AI_15S, or if AI_INSTANT fallback needed)
      this.inboxGateway.broadcastIncomingCall(orgId, {
        ...callRecord,
        callId: callRecord.id,
        contact: { id: contact.id, name: contact.name, phone: contact.phone },
      });

      if (inboundMode === 'HUMAN_THEN_AI_15S' && this.talknexBridge && offerSdp) {
        const timer = setTimeout(() => {
          tryAnswerInboundWithTalkNexAi().catch((err) =>
            this.logger.warn(`Inbound 15s AI fallback failed: ${err?.message || err}`)
          );
        }, fallbackSec * 1000);
        if (typeof (timer as any).unref === 'function') {
          (timer as any).unref();
        }
      }

      // Forward to Off-Hours Voice-AI Webhook if configured on PhoneNumber
      if (phoneRecord.offHoursVoiceWebhookUrl) {
        try {
          const safeUrl = assertSafeExternalUrl(phoneRecord.offHoursVoiceWebhookUrl);
          axios
            .post(
              safeUrl,
              {
                event: 'convoza.call.incoming',
                callId: callRecord.id,
                metaCallId: callRecord.metaCallId,
                callerPhone,
                sdpOffer: offerSdp,
              },
              { timeout: 6000 }
            )
            .catch(() => undefined);
        } catch {
          // Ignore invalid URL at webhook runtime
        }
      }
      return;
    }

    // CASE C: Call Terminated / Rejected / Missed / Completed
    if (
      eventStr === 'terminate' ||
      eventStr === 'missed' ||
      eventStr === 'completed' ||
      eventStr === 'rejected'
    ) {
      const existingCall = existingCallRecord;
      if (!existingCall) return;

      const wasAnswered = Boolean(existingCall.answeredAt);
      const finalStatus =
        eventStr === 'rejected'
          ? CallStatus.REJECTED
          : eventStr === 'missed' || (!wasAnswered && eventStr === 'terminate')
          ? CallStatus.MISSED
          : CallStatus.COMPLETED;
      const durationSec = Number(
        callObj.duration ||
          (existingCall.answeredAt
            ? Math.max(0, Math.round((Date.now() - existingCall.answeredAt.getTime()) / 1000))
            : 0)
      );

      const updatedCall = await this.prisma.whatsAppCall.update({
        where: { id: existingCall.id },
        data: {
          status: finalStatus,
          durationSeconds: durationSec,
          endedAt: new Date(),
        },
      });

      const talknexSessionId = (existingCall as any).talknexSessionId as string | null;
      if (talknexSessionId && this.talknexBridge) {
        await this.talknexBridge
          .relayWhatsAppCallTerminate(
            orgId,
            talknexSessionId,
            existingCall.metaCallId,
            finalStatus
          )
          .catch(() => undefined);
      }

      this.inboxGateway.broadcastCallStatus(orgId, {
        callId: updatedCall.id,
        metaCallId: updatedCall.metaCallId,
        conversationId: updatedCall.conversationId,
        talknexSessionId: updatedCall.talknexSessionId,
        agentName: updatedCall.agentName,
        status: updatedCall.status,
        durationSeconds: updatedCall.durationSeconds,
      });

      // Send automatic missed-call WhatsApp reply when configured
      if (finalStatus === CallStatus.MISSED && phoneRecord.missedCallAutoReply) {
        const encryptedToken = phoneRecord.whatsappAccount?.credentials?.encryptedToken;
        const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
        if (decryptedToken && !decryptedToken.includes('placeholder')) {
          const payload = buildMetaMessagePayload({
            recipientPhone: existingCall.contact.phone,
            type: MessageType.TEXT,
            body: phoneRecord.missedCallAutoReply,
          });
          axios
            .post(`${META_CONFIG.GRAPH_API_BASE}/${phoneRecord.phoneNumberId}/messages`, payload, {
              headers: { Authorization: `Bearer ${decryptedToken}` },
              timeout: 8000,
            })
            .catch(() => undefined);
        }
      }
    }
  }

  private async handleQualityOrAccountUpdate(wabaId: string, field: string, val: any) {
    const rawQuality = String(
      val?.current_limit || val?.new_quality_score || val?.quality_score || val?.event || ''
    ).toUpperCase();
    const displayPhone = val?.display_phone_number;

    this.logger.log(
      `Meta ${field} received: waba=${val?.waba_info?.waba_id || wabaId}, signal=${rawQuality}`
    );

    if (
      rawQuality.includes('RED') ||
      rawQuality.includes('FLAGGED') ||
      rawQuality.includes('BANNED') ||
      rawQuality.includes('DISABLED')
    ) {
      const phones = await this.prisma.phoneNumber.findMany({
        where: displayPhone
          ? { displayPhoneNumber: String(displayPhone) }
          : { whatsappAccount: { wabaId: String(val?.waba_info?.waba_id || wabaId) } },
      });

      for (const phone of phones) {
        await this.prisma.phoneNumber.update({
          where: { id: phone.id },
          data: { qualityRating: 'RED' },
        });
        await this.spamShield.triggerQualityCircuitBreaker({
          organizationId: phone.organizationId,
          phoneNumberId: phone.phoneNumberId,
          reason: `meta_quality_${rawQuality.toLowerCase()}`,
        });
      }
    }
  }

  private async handleTemplateStatusUpdate(metaTemplateId: string, event?: string, reason?: string) {
    const statusUpper = (event || '').toUpperCase();
    let mappedStatus: 'APPROVED' | 'REJECTED' | 'PAUSED' | 'DISABLED' | 'PENDING' = 'PENDING';
    if (statusUpper === 'APPROVED') mappedStatus = 'APPROVED';
    else if (statusUpper === 'REJECTED') mappedStatus = 'REJECTED';
    else if (statusUpper === 'PAUSED') mappedStatus = 'PAUSED';
    else if (statusUpper === 'DISABLED') mappedStatus = 'DISABLED';

    await this.prisma.template.updateMany({
      where: { metaTemplateId },
      data: {
        status: mappedStatus,
        rejectionReason: reason && reason !== 'NONE' ? reason : null,
      },
    });
    this.logger.log(`Template ${metaTemplateId} status updated via Meta webhook -> ${mappedStatus}`);
  }

  private async handleMessageEcho(metadata: any, echoObj: any) {
    const phoneNumberId = metadata?.phone_number_id;
    if (!phoneNumberId || !echoObj?.to) return;

    const phoneRecord = await this.prisma.phoneNumber.findUnique({
      where: { phoneNumberId },
      include: { organization: { select: { isSuspended: true } } },
    });
    if (!phoneRecord || phoneRecord.organization?.isSuspended) return;

    const orgId = phoneRecord.organizationId;
    const recipientPhone = '+' + String(echoObj.to).replace(/[^\d]/g, '');
    const body = echoObj.text?.body || `[${(echoObj.type || 'MEDIA').toUpperCase()}]`;

    const contact = await this.prisma.contact.upsert({
      where: {
        organizationId_phone: {
          organizationId: orgId,
          phone: recipientPhone,
        },
      },
      create: {
        organizationId: orgId,
        phone: recipientPhone,
        consentStatus: 'OPTED_IN',
        consentSource: 'WHATSAPP_INBOUND',
      },
      update: {},
    });

    const conversation = await this.prisma.conversation.upsert({
      where: {
        organizationId_phoneNumberId_contactId: {
          organizationId: orgId,
          phoneNumberId,
          contactId: contact.id,
        },
      },
      create: {
        organizationId: orgId,
        phoneNumberId,
        contactId: contact.id,
        status: ConversationStatus.OPEN,
        lastMessageAt: new Date(),
        lastMessagePreview: body,
      },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: body,
      },
    });

    if (echoObj.id) {
      const exists = await this.prisma.message.findUnique({ where: { wamid: echoObj.id } });
      if (exists) return;
    }

    const message = await this.prisma.message.create({
      data: {
        organizationId: orgId,
        phoneNumberId,
        contactId: contact.id,
        conversationId: conversation.id,
        direction: MessageDirection.OUTBOUND,
        type: MessageType.TEXT,
        status: MessageStatus.SENT,
        wamid: echoObj.id,
        body,
        billingCategory: 'SERVICE',
        isBillable: false,
        sentAt: new Date(),
      },
    });

    this.inboxGateway.broadcastNewMessage(orgId, message);
    this.inboxGateway.broadcastConversationUpdate(orgId, {
      ...conversation,
      contact: { id: contact.id, name: contact.name, phone: contact.phone },
    });
  }
}

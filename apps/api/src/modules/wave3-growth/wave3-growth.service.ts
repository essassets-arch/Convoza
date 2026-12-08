import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { SpamShieldService } from '../../common/services/spam-shield.service';
import { InboxGateway } from '../inbox/inbox.gateway';
import {
  CampaignRecipientStatus,
  CampaignStatus,
  ChatbotFlowNode,
  ConsentStatus,
  ConversationStatus,
  InboxAssignmentMode,
  JobStatus,
  JobType,
  MessageDirection,
  MessageStatus,
  MessageType,
  RetargetFilterType,
  TemplateStatus,
} from '@convoza/shared-types';
import { maskPhoneNumber, shouldMaskPhoneForRole } from '@convoza/configuration';
import {
  CreateChatPaymentLinkDto,
  CreateChatbotFlowDto,
  CreateDripSequenceDto,
  CreateQuickReplyDto,
  CreateRetargetCampaignDto,
  CreateSavedSegmentDto,
  EnrollDripContactsDto,
  SegmentFilterDto,
  UpdateChatbotFlowDto,
  UpdateDripSequenceDto,
  UpdateQuickReplyDto,
} from './dto/wave3-growth.dto';

@Injectable()
export class Wave3GrowthService {
  private readonly logger = new Logger(Wave3GrowthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly spamShield: SpamShieldService,
    private readonly inboxGateway: InboxGateway
  ) {}

  // ==========================================
  // 1. Drip Sequences & Smart Broadcast Retargeting
  // ==========================================

  async listDripSequences(organizationId: string) {
    return this.prisma.dripSequence.findMany({
      where: { organizationId },
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
        _count: { select: { enrollments: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createDripSequence(organizationId: string, dto: CreateDripSequenceDto) {
    if (!dto.steps || dto.steps.length === 0) {
      throw new BadRequestException('Add at least one step to create a drip sequence');
    }

    const phone = await this.prisma.phoneNumber.findFirst({
      where: { organizationId, phoneNumberId: dto.phoneNumberId },
    });
    if (!phone) {
      throw new NotFoundException('Selected WhatsApp phone number was not found');
    }

    const textsToScan = [
      dto.name,
      ...dto.steps.map((s) => s.messageBody || ''),
    ];
    await this.spamShield.assertCleanContent({
      organizationId,
      source: 'CAMPAIGN',
      textPayloads: textsToScan,
    });

    const orderedSteps = [...dto.steps]
      .sort((a, b) => a.stepOrder - b.stepOrder)
      .map((s, idx) => ({
        stepOrder: idx + 1,
        delayMinutes: Math.max(1, Number(s.delayMinutes) || 60),
        templateId: s.templateId || null,
        messageBody: s.messageBody?.trim() || null,
        variableMapping: (s.variableMapping as any) || {},
      }));

    return this.prisma.dripSequence.create({
      data: {
        organizationId,
        phoneNumberId: dto.phoneNumberId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        triggerType: dto.triggerType,
        triggerValue: dto.triggerValue?.trim() || null,
        stopOnReply: dto.stopOnReply !== false,
        isActive: dto.isActive !== false,
        steps: {
          create: orderedSteps,
        },
      },
      include: {
        steps: { orderBy: { stepOrder: 'asc' } },
      },
    });
  }

  async updateDripSequence(organizationId: string, id: string, dto: UpdateDripSequenceDto) {
    const seq = await this.prisma.dripSequence.findFirst({
      where: { id, organizationId },
    });
    if (!seq) throw new NotFoundException('Drip sequence not found');

    return this.prisma.$transaction(async (tx) => {
      if (dto.steps && dto.steps.length > 0) {
        await tx.dripStep.deleteMany({ where: { dripSequenceId: id } });
        const ordered = [...dto.steps]
          .sort((a, b) => a.stepOrder - b.stepOrder)
          .map((s, idx) => ({
            dripSequenceId: id,
            stepOrder: idx + 1,
            delayMinutes: Math.max(1, Number(s.delayMinutes) || 60),
            templateId: s.templateId || null,
            messageBody: s.messageBody?.trim() || null,
            variableMapping: (s.variableMapping as any) || {},
          }));
        await tx.dripStep.createMany({ data: ordered });
      }

      return tx.dripSequence.update({
        where: { id },
        data: {
          ...(dto.name && { name: dto.name.trim() }),
          ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
          ...(dto.stopOnReply !== undefined && { stopOnReply: dto.stopOnReply }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      });
    });
  }

  async deleteDripSequence(organizationId: string, id: string) {
    const deleted = await this.prisma.dripSequence.deleteMany({
      where: { id, organizationId },
    });
    if (deleted.count === 0) throw new NotFoundException('Drip sequence not found');
    return { deleted: true };
  }

  async enrollContactsInSequence(
    organizationId: string,
    sequenceId: string,
    dto: EnrollDripContactsDto
  ) {
    const seq = await this.prisma.dripSequence.findFirst({
      where: { id: sequenceId, organizationId },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    if (!seq) throw new NotFoundException('Drip sequence not found');
    const firstStep = seq.steps[0];
    if (!firstStep) throw new BadRequestException('Sequence has no steps configured');

    let targetContactIds: string[] = [];
    if (dto.segmentId) {
      const seg = await this.prisma.savedSegment.findFirst({
        where: { id: dto.segmentId, organizationId },
      });
      if (!seg) throw new NotFoundException('Saved segment not found');
      const contacts = await this.resolveSegmentContacts(
        organizationId,
        (seg.filters as any) || {},
        5000
      );
      targetContactIds = contacts.map((c) => c.id);
    } else if (Array.isArray(dto.contactIds) && dto.contactIds.length > 0) {
      const validContacts = await this.prisma.contact.findMany({
        where: {
          organizationId,
          id: { in: dto.contactIds },
          consentStatus: ConsentStatus.OPTED_IN,
        },
        select: { id: true },
      });
      targetContactIds = validContacts.map((c) => c.id);
    }

    if (targetContactIds.length === 0) {
      return { enrolled: 0 };
    }

    const firstStepAt = new Date(Date.now() + firstStep.delayMinutes * 60 * 1000);
    const rows = targetContactIds.map((contactId) => ({
      dripSequenceId: seq.id,
      organizationId,
      contactId,
      currentStepOrder: 1,
      status: 'ACTIVE',
      nextStepAt: firstStepAt,
    }));

    const created = await this.prisma.dripEnrollment.createMany({
      data: rows,
      skipDuplicates: true,
    });

    if (created.count > 0) {
      await this.prisma.dripSequence.update({
        where: { id: seq.id },
        data: { enrolledCount: { increment: created.count } },
      });
    }

    return { enrolled: created.count, nextStepAt: firstStepAt };
  }

  async autoEnrollByTrigger(params: {
    organizationId: string;
    triggerType: 'NEW_CONTACT' | 'CTWA_LEAD' | 'KEYWORD' | 'TAG_ADDED';
    contactId: string;
    triggerValue?: string;
  }): Promise<number> {
    const sequences = await this.prisma.dripSequence.findMany({
      where: {
        organizationId: params.organizationId,
        isActive: true,
        triggerType: params.triggerType,
      },
      include: { steps: { orderBy: { stepOrder: 'asc' }, take: 1 } },
    });

    let count = 0;
    for (const seq of sequences) {
      const step1 = seq.steps[0];
      if (!step1) continue;
      if (seq.triggerValue && params.triggerValue) {
        const expected = seq.triggerValue.toLowerCase().trim();
        const actual = params.triggerValue.toLowerCase().trim();
        if (!actual.includes(expected)) continue;
      }

      const nextStepAt = new Date(Date.now() + step1.delayMinutes * 60 * 1000);
      const res = await this.prisma.dripEnrollment.createMany({
        data: [
          {
            dripSequenceId: seq.id,
            organizationId: params.organizationId,
            contactId: params.contactId,
            currentStepOrder: 1,
            status: 'ACTIVE',
            nextStepAt,
          },
        ],
        skipDuplicates: true,
      });
      if (res.count > 0) {
        count += res.count;
        await this.prisma.dripSequence
          .update({
            where: { id: seq.id },
            data: { enrolledCount: { increment: 1 } },
          })
          .catch(() => {});
      }
    }
    return count;
  }

  /**
   * Immediately halts any active stopOnReply Drip Sequences when the customer replies!
   */
  async stopActiveDripsOnCustomerReply(organizationId: string, contactId: string): Promise<number> {
    const active = await this.prisma.dripEnrollment.findMany({
      where: {
        organizationId,
        contactId,
        status: 'ACTIVE',
        dripSequence: { stopOnReply: true },
      },
      select: { id: true },
    });

    if (active.length === 0) return 0;

    const res = await this.prisma.dripEnrollment.updateMany({
      where: { id: { in: active.map((a) => a.id) } },
      data: {
        status: 'STOPPED_ON_REPLY',
        completedAt: new Date(),
      },
    });
    return res.count;
  }

  /**
   * Smart Campaign Retargeting (Delivered-Not-Read, Read-Not-Replied, Clicked-Button, Failed-Retryable)
   */
  async createRetargetCampaign(organizationId: string, dto: CreateRetargetCampaignDto) {
    const parent = await this.prisma.campaign.findFirst({
      where: { id: dto.parentCampaignId, organizationId },
    });
    if (!parent) {
      throw new NotFoundException('Source campaign not found');
    }

    const template = await this.prisma.template.findFirst({
      where: { id: dto.templateId, organizationId },
    });
    if (!template || template.status !== TemplateStatus.APPROVED) {
      throw new BadRequestException('Select an approved WhatsApp template for retargeting');
    }

    const phoneNumberId = dto.phoneNumberId || parent.phoneNumberId;
    const filter = dto.retargetFilter as RetargetFilterType;

    const recipientWhere: any = {
      campaignId: parent.id,
      contact: {
        organizationId,
        consentStatus: ConsentStatus.OPTED_IN,
      },
    };

    if (filter === RetargetFilterType.DELIVERED_NOT_READ) {
      recipientWhere.status = CampaignRecipientStatus.DELIVERED;
      recipientWhere.repliedAt = null;
    } else if (filter === RetargetFilterType.READ_NOT_REPLIED) {
      recipientWhere.status = CampaignRecipientStatus.READ;
      recipientWhere.repliedAt = null;
    } else if (filter === RetargetFilterType.CLICKED_BUTTON) {
      recipientWhere.clickedAt = { not: null };
    } else if (filter === RetargetFilterType.FAILED_RETRYABLE) {
      recipientWhere.status = CampaignRecipientStatus.FAILED;
    } else {
      throw new BadRequestException(`Unsupported retargeting filter: ${dto.retargetFilter}`);
    }

    const matchedRecipients = await this.prisma.campaignRecipient.findMany({
      where: recipientWhere,
      select: { contactId: true },
      take: 50000,
    });

    const uniqueContactIds = Array.from(new Set(matchedRecipients.map((r) => r.contactId)));

    await this.spamShield.assertCleanContent({
      organizationId,
      source: 'CAMPAIGN',
      textPayloads: [dto.name, JSON.stringify(template.components || [])],
    });
    await this.spamShield.assertBroadcastRecipientAllowance(
      organizationId,
      uniqueContactIds.length
    );

    return this.prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.create({
        data: {
          organizationId,
          phoneNumberId,
          templateId: template.id,
          name: dto.name.trim(),
          status: CampaignStatus.DRAFT,
          parentCampaignId: parent.id,
          retargetFilter: filter,
          totalRecipients: uniqueContactIds.length,
          queuedCount: uniqueContactIds.length,
          variableMapping: (dto.variableMapping as any) || (parent.variableMapping as any) || {},
        },
      });

      if (uniqueContactIds.length > 0) {
        const rows = uniqueContactIds.map((contactId) => ({
          campaignId: campaign.id,
          contactId,
          status: CampaignRecipientStatus.QUEUED,
        }));
        for (let i = 0; i < rows.length; i += 1000) {
          await tx.campaignRecipient.createMany({
            data: rows.slice(i, i + 1000),
            skipDuplicates: true,
          });
        }
      }

      return campaign;
    });
  }

  // ==========================================
  // 2. Multi-Step Interactive Chatbot Flow Engine
  // ==========================================

  async listBotFlows(organizationId: string) {
    return this.prisma.chatbotFlow.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createBotFlow(organizationId: string, dto: CreateChatbotFlowDto) {
    if (!Array.isArray(dto.nodes) || dto.nodes.length === 0) {
      throw new BadRequestException('A bot flow must include at least one step node');
    }

    return this.prisma.chatbotFlow.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        triggerKeywords: (dto.triggerKeywords || []).map((k) => k.trim()).filter(Boolean),
        matchMode: dto.matchMode || 'CONTAINS',
        entryNodeId: dto.entryNodeId,
        nodes: dto.nodes as any,
        isActive: dto.isActive !== false,
      },
    });
  }

  async updateBotFlow(organizationId: string, id: string, dto: UpdateChatbotFlowDto) {
    const flow = await this.prisma.chatbotFlow.findFirst({ where: { id, organizationId } });
    if (!flow) throw new NotFoundException('Bot flow not found');

    return this.prisma.chatbotFlow.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
        ...(dto.triggerKeywords && {
          triggerKeywords: dto.triggerKeywords.map((k) => k.trim()).filter(Boolean),
        }),
        ...(dto.matchMode && { matchMode: dto.matchMode }),
        ...(dto.entryNodeId && { entryNodeId: dto.entryNodeId }),
        ...(dto.nodes && { nodes: dto.nodes as any }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteBotFlow(organizationId: string, id: string) {
    const res = await this.prisma.chatbotFlow.deleteMany({ where: { id, organizationId } });
    if (res.count === 0) throw new NotFoundException('Bot flow not found');
    return { deleted: true };
  }

  /**
   * Evaluates & advances multi-step interactive Chatbot Flows on inbound WhatsApp messages.
   * Returns `true` if a flow handled the message (preventing duplicate LLM auto-reply).
   */
  async handleInboundBotFlow(params: {
    organizationId: string;
    conversationId: string;
    contact: { id: string; phone: string; name?: string | null; customFields?: any };
    phoneNumberId: string;
    inboundText: string;
    interactiveReplyId?: string;
  }): Promise<boolean> {
    const textNorm = params.inboundText.trim();
    const lowerText = textNorm.toLowerCase();

    // 1. Check active session for this contact
    let activeSession = await this.prisma.chatbotFlowSession.findFirst({
      where: {
        organizationId: params.organizationId,
        contactId: params.contact.id,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
      include: { chatbotFlow: true },
      orderBy: { updatedAt: 'desc' },
    });

    let flow: any = activeSession?.chatbotFlow || null;
    let currentNodeId = activeSession?.currentNodeId || '';
    let capturedVars: Record<string, any> =
      (activeSession?.capturedVars as Record<string, any>) || {};
    let waitingInputAdvance = Boolean(activeSession);

    // 2. If no active session, check keyword triggers across active flows
    if (!flow) {
      const activeFlows = await this.prisma.chatbotFlow.findMany({
        where: { organizationId: params.organizationId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

      for (const candidate of activeFlows) {
        const keywords: string[] = Array.isArray(candidate.triggerKeywords)
          ? candidate.triggerKeywords
          : [];
        if (candidate.matchMode === 'ANY_INBOUND') {
          flow = candidate;
          break;
        }
        const matched = keywords.some((kw) => {
          const k = kw.toLowerCase().trim();
          if (!k) return false;
          return candidate.matchMode === 'EXACT' ? lowerText === k : lowerText.includes(k);
        });
        if (matched) {
          flow = candidate;
          break;
        }
      }

      if (!flow) return false;

      currentNodeId = flow.entryNodeId;
      waitingInputAdvance = false;
      activeSession = await this.prisma.chatbotFlowSession.create({
        data: {
          chatbotFlowId: flow.id,
          organizationId: params.organizationId,
          contactId: params.contact.id,
          phoneNumberId: params.phoneNumberId,
          currentNodeId,
          capturedVars: {},
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        },
        include: { chatbotFlow: true },
      });

      await this.prisma.chatbotFlow
        .update({
          where: { id: flow.id },
          data: { triggeredCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    const nodes: ChatbotFlowNode[] = Array.isArray(flow.nodes) ? flow.nodes : [];
    const findNode = (id?: string) => nodes.find((n) => n.id === id);

    // If resuming from a prompt node, capture the user's answer/button tap first
    if (waitingInputAdvance) {
      const waitingNode = findNode(currentNodeId);
      if (!waitingNode) {
        await this.prisma.chatbotFlowSession.update({
          where: { id: activeSession!.id },
          data: { status: 'COMPLETED' },
        });
        return false;
      }

      const attrKey = (waitingNode.attributeKey || (waitingNode as any).captureFieldKey || '').trim();
      if (waitingNode.type === 'CAPTURE_ATTRIBUTE' && attrKey) {
        capturedVars[attrKey] = textNorm;
        const mergedCustom = {
          ...((params.contact.customFields as Record<string, any>) || {}),
          [attrKey]: textNorm,
        };
        await this.prisma.contact.update({
          where: { id: params.contact.id },
          data: { customFields: mergedCustom as any },
        });
        currentNodeId = waitingNode.nextNodeId || '';
      } else if (
        (waitingNode.type === 'BUTTON_PROMPT' || waitingNode.type === 'LIST_PROMPT') &&
        Array.isArray(waitingNode.buttons)
      ) {
        const chosenBtn = waitingNode.buttons.find(
          (b) =>
            (params.interactiveReplyId && b.id === params.interactiveReplyId) ||
            b.title.toLowerCase() === lowerText
        );
        if (attrKey) {
          const val = chosenBtn?.title || textNorm;
          capturedVars[attrKey] = val;
          const mergedCustom = {
            ...((params.contact.customFields as Record<string, any>) || {}),
            [attrKey]: val,
          };
          await this.prisma.contact.update({
            where: { id: params.contact.id },
            data: { customFields: mergedCustom as any },
          });
        }
        currentNodeId = chosenBtn?.nextNodeId || waitingNode.nextNodeId || '';
      } else {
        currentNodeId = waitingNode.nextNodeId || '';
      }
    }

    // Walk up to 6 chained nodes safely (prevents infinite cycles)
    let safetyHops = 0;
    while (currentNodeId && safetyHops < 6) {
      safetyHops++;
      const node = findNode(currentNodeId);
      if (!node) {
        currentNodeId = '';
        break;
      }

      const renderedBody = this.interpolateFlowVariables(
        node.bodyText || (node as any).body || '',
        params.contact,
        capturedVars
      );

      if (node.type === 'MESSAGE') {
        await this.enqueueFlowOutboundMessage({
          organizationId: params.organizationId,
          conversationId: params.conversationId,
          contactId: params.contact.id,
          contactPhone: params.contact.phone,
          phoneNumberId: params.phoneNumberId,
          type: MessageType.TEXT,
          body: renderedBody,
        });
        currentNodeId = node.nextNodeId || '';
        continue;
      }

      if (node.type === 'CONDITION_BRANCH') {
        const actualVal = String(
          capturedVars[node.conditionField || ''] ??
            (params.contact.customFields as any)?.[node.conditionField || ''] ??
            ''
        )
          .trim()
          .toLowerCase();
        const targetVal = String(node.conditionEquals || '').trim().toLowerCase();
        currentNodeId =
          actualVal === targetVal ? node.trueNextNodeId || '' : node.falseNextNodeId || '';
        continue;
      }

      if (node.type === 'RAZORPAY_LINK' && node.paymentAmountInr) {
        await this.createAndSendChatPaymentLink(params.organizationId, {
          conversationId: params.conversationId,
          amountInr: node.paymentAmountInr,
          description: node.paymentDescription || node.title || 'Order Payment',
        });
        currentNodeId = node.nextNodeId || '';
        continue;
      }

      if (node.type === 'ASSIGN_AGENT') {
        if (renderedBody) {
          await this.enqueueFlowOutboundMessage({
            organizationId: params.organizationId,
            conversationId: params.conversationId,
            contactId: params.contact.id,
            contactPhone: params.contact.phone,
            phoneNumberId: params.phoneNumberId,
            type: MessageType.TEXT,
            body: renderedBody,
          });
        }
        await this.autoAssignConversation(params.organizationId, params.conversationId);
        await this.prisma.conversation.update({
          where: { id: params.conversationId },
          data: { aiBotPaused: true, aiPausedReason: `Handed off by flow: ${flow.name}` },
        });
        await this.prisma.chatbotFlowSession.update({
          where: { id: activeSession!.id },
          data: { status: 'HANDED_OFF', capturedVars: capturedVars as any },
        });
        return true;
      }

      // Prompt nodes that send a prompt and WAIT for customer's next reply
      if (node.type === 'CAPTURE_ATTRIBUTE') {
        await this.enqueueFlowOutboundMessage({
          organizationId: params.organizationId,
          conversationId: params.conversationId,
          contactId: params.contact.id,
          contactPhone: params.contact.phone,
          phoneNumberId: params.phoneNumberId,
          type: MessageType.TEXT,
          body: renderedBody || 'Please type your response below:',
        });
        await this.prisma.chatbotFlowSession.update({
          where: { id: activeSession!.id },
          data: {
            currentNodeId: node.id,
            capturedVars: capturedVars as any,
          },
        });
        return true;
      }

      if (node.type === 'BUTTON_PROMPT' || node.type === 'LIST_PROMPT') {
        const buttons = (node.buttons || []).slice(0, 3).map((b, i) => ({
          id: b.id || `flow_btn_${i + 1}`,
          title: b.title.slice(0, 20),
        }));
        await this.enqueueFlowOutboundMessage({
          organizationId: params.organizationId,
          conversationId: params.conversationId,
          contactId: params.contact.id,
          contactPhone: params.contact.phone,
          phoneNumberId: params.phoneNumberId,
          type: MessageType.INTERACTIVE,
          body: renderedBody || 'Choose an option below:',
          interactive: {
            kind: 'REPLY_BUTTONS',
            bodyText: renderedBody || 'Choose an option below:',
            buttons,
          },
        });
        await this.prisma.chatbotFlowSession.update({
          where: { id: activeSession!.id },
          data: {
            currentNodeId: node.id,
            capturedVars: capturedVars as any,
          },
        });
        return true;
      }

      break;
    }

    // Flow completed
    await this.prisma.chatbotFlowSession.update({
      where: { id: activeSession!.id },
      data: {
        status: 'COMPLETED',
        capturedVars: capturedVars as any,
      },
    });
    await this.prisma.chatbotFlow
      .update({
        where: { id: flow.id },
        data: { completedCount: { increment: 1 } },
      })
      .catch(() => {});

    return true;
  }

  private interpolateFlowVariables(
    template: string,
    contact: { name?: string | null; phone: string; customFields?: any },
    vars: Record<string, any>
  ): string {
    return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key: string) => {
      if (key === 'name' || key === 'contact.name') return contact.name || 'there';
      if (key === 'phone' || key === 'contact.phone') return contact.phone;
      if (vars[key] !== undefined) return String(vars[key]);
      const cf = (contact.customFields as Record<string, any>) || {};
      if (cf[key] !== undefined) return String(cf[key]);
      return '';
    });
  }

  private async enqueueFlowOutboundMessage(params: {
    organizationId: string;
    conversationId: string;
    contactId: string;
    contactPhone: string;
    phoneNumberId: string;
    type: MessageType;
    body: string;
    interactive?: any;
  }) {
    await this.prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          organizationId: params.organizationId,
          phoneNumberId: params.phoneNumberId,
          contactId: params.contactId,
          conversationId: params.conversationId,
          direction: MessageDirection.OUTBOUND,
          type: params.type,
          status: MessageStatus.QUEUED,
          body: params.body,
          templateParameters: params.interactive ? { interactive: params.interactive } : undefined,
        },
      });

      await tx.outboxEvent.create({
        data: {
          organizationId: params.organizationId,
          type: JobType.SEND_INDIVIDUAL_MESSAGE,
          status: JobStatus.PENDING,
          payload: {
            messageId: msg.id,
            organizationId: params.organizationId,
            phoneNumberId: params.phoneNumberId,
            recipientPhone: params.contactPhone,
            type: params.type,
            body: params.body,
            interactive: params.interactive,
          },
        },
      });
    });
  }

  // ==========================================
  // 3. Enterprise Inbox Routing, Quick Replies, Business Hours & CSAT
  // ==========================================

  async listQuickReplies(organizationId: string) {
    return this.prisma.quickReplySnippet.findMany({
      where: { organizationId },
      orderBy: { shortcut: 'asc' },
      take: 200,
    });
  }

  async createQuickReply(organizationId: string, dto: CreateQuickReplyDto) {
    const shortcut = dto.shortcut.replace(/^\//, '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!shortcut) {
      throw new BadRequestException('Shortcut must contain letters or numbers (e.g. pricing)');
    }

    const exists = await this.prisma.quickReplySnippet.findUnique({
      where: { organizationId_shortcut: { organizationId, shortcut } },
    });
    if (exists) {
      throw new ConflictException(`Quick reply /${shortcut} already exists`);
    }

    return this.prisma.quickReplySnippet.create({
      data: {
        organizationId,
        shortcut,
        title: dto.title.trim(),
        body: dto.body.trim(),
        mediaUrl: dto.mediaUrl?.trim() || null,
      },
    });
  }

  async updateQuickReply(organizationId: string, id: string, dto: UpdateQuickReplyDto) {
    const existing = await this.prisma.quickReplySnippet.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Quick reply not found');

    const shortcut = dto.shortcut
      ? dto.shortcut.replace(/^\//, '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
      : undefined;

    return this.prisma.quickReplySnippet.update({
      where: { id },
      data: {
        ...(shortcut && { shortcut }),
        ...(dto.title && { title: dto.title.trim() }),
        ...(dto.body && { body: dto.body.trim() }),
        ...(dto.mediaUrl !== undefined && { mediaUrl: dto.mediaUrl?.trim() || null }),
      },
    });
  }

  async deleteQuickReply(organizationId: string, id: string) {
    const res = await this.prisma.quickReplySnippet.deleteMany({
      where: { id, organizationId },
    });
    if (res.count === 0) throw new NotFoundException('Quick reply not found');
    return { deleted: true };
  }

  /**
   * Automatic Round-Robin or Least-Busy Agent Assignment
   */
  async autoAssignConversation(
    organizationId: string,
    conversationId: string
  ): Promise<string | null> {
    const [org, conv, eligibleMembers] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, inboxAssignmentMode: true, lastAssignedIdx: true },
      }),
      this.prisma.conversation.findFirst({
        where: { id: conversationId, organizationId },
        select: { id: true, assignedToUserId: true },
      }),
      this.prisma.membership.findMany({
        where: {
          organizationId,
          isActive: true,
          role: { in: ['ORG_OWNER', 'ORG_ADMIN', 'MANAGER', 'AGENT'] as any },
          user: { isActive: true },
        },
        orderBy: { createdAt: 'asc' },
        select: { userId: true },
      }),
    ]);

    if (!org || !conv || conv.assignedToUserId || eligibleMembers.length === 0) {
      return conv?.assignedToUserId || null;
    }

    const mode = org.inboxAssignmentMode as InboxAssignmentMode;
    if (mode === InboxAssignmentMode.MANUAL) {
      return null;
    }

    let chosenUserId: string;

    if (mode === InboxAssignmentMode.LEAST_BUSY) {
      const openCounts = await this.prisma.conversation.groupBy({
        by: ['assignedToUserId'],
        where: {
          organizationId,
          status: ConversationStatus.OPEN,
          assignedToUserId: { in: eligibleMembers.map((m) => m.userId) },
        },
        _count: { _all: true },
      });
      const loadMap = new Map<string, number>();
      for (const row of openCounts) {
        if (row.assignedToUserId) loadMap.set(row.assignedToUserId, row._count._all);
      }
      chosenUserId = eligibleMembers.reduce((best, cur) => {
        const bestLoad = loadMap.get(best.userId) ?? 0;
        const curLoad = loadMap.get(cur.userId) ?? 0;
        return curLoad < bestLoad ? cur : best;
      }).userId;
    } else {
      // ROUND_ROBIN
      const nextIdx = (org.lastAssignedIdx + 1) % eligibleMembers.length;
      chosenUserId = eligibleMembers[nextIdx].userId;
      await this.prisma.organization.update({
        where: { id: organizationId },
        data: { lastAssignedIdx: nextIdx },
      });
    }

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { assignedToUserId: chosenUserId },
    });

    return chosenUserId;
  }

  /**
   * Business Hours Out-of-Office Auto-Responder
   */
  async checkAndSendOutOfOffice(params: {
    organizationId: string;
    conversationId: string;
    contactId: string;
    contactPhone: string;
    phoneNumberId: string;
  }): Promise<boolean> {
    const org = await this.prisma.organization.findUnique({
      where: { id: params.organizationId },
      select: { timezone: true, businessHoursConfig: true },
    });

    const cfg = (org?.businessHoursConfig as any) || null;
    if (!cfg || !cfg.enabled || !cfg.awayMessage) return false;

    const tz = org?.timezone || 'Asia/Kolkata';
    let localHour = new Date().getHours();
    let localDay = new Date().getDay();
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        hour12: false,
        weekday: 'short',
      });
      const parts = fmt.formatToParts(new Date());
      const hPart = parts.find((p) => p.type === 'hour')?.value;
      const wPart = parts.find((p) => p.type === 'weekday')?.value;
      if (hPart !== undefined) localHour = Number(hPart) % 24;
      const dayMap: Record<string, number> = {
        Sun: 0,
        Mon: 1,
        Tue: 2,
        Wed: 3,
        Thu: 4,
        Fri: 5,
        Sat: 6,
      };
      if (wPart && dayMap[wPart] !== undefined) localDay = dayMap[wPart];
    } catch {}

    const workDays: number[] = Array.isArray(cfg.workDays) ? cfg.workDays : [1, 2, 3, 4, 5, 6];
    const startHour = Number(cfg.startHour ?? 9);
    const endHour = Number(cfg.endHour ?? 19);

    const isOpenNow =
      workDays.includes(localDay) && localHour >= startHour && localHour < endHour;
    if (isOpenNow) return false;

    await this.enqueueFlowOutboundMessage({
      organizationId: params.organizationId,
      conversationId: params.conversationId,
      contactId: params.contactId,
      contactPhone: params.contactPhone,
      phoneNumberId: params.phoneNumberId,
      type: MessageType.TEXT,
      body: String(cfg.awayMessage).trim(),
    });
    return true;
  }

  /**
   * Dispatches 1-Tap CSAT Survey when conversation is resolved (if enabled on org)
   */
  async dispatchCsatPromptIfEnabled(organizationId: string, conversationId: string): Promise<boolean> {
    const [org, conv] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { csatEnabled: true, csatPromptText: true },
      }),
      this.prisma.conversation.findFirst({
        where: { id: conversationId, organizationId },
        include: { contact: true },
      }),
    ]);

    if (!org?.csatEnabled || !conv) return false;
    const windowOpen =
      conv.customerWindowExpiresAt && conv.customerWindowExpiresAt > new Date();
    if (!windowOpen) return false;

    const promptBody =
      org.csatPromptText ||
      'Your support chat has been marked resolved. How would you rate your experience today?';

    await this.enqueueFlowOutboundMessage({
      organizationId,
      conversationId: conv.id,
      contactId: conv.contactId,
      contactPhone: conv.contact.phone,
      phoneNumberId: conv.phoneNumberId,
      type: MessageType.INTERACTIVE,
      body: promptBody,
      interactive: {
        kind: 'REPLY_BUTTONS',
        bodyText: promptBody,
        buttons: [
          { id: 'csat_score_5', title: 'Great (5/5)' },
          { id: 'csat_score_3', title: 'Okay (3/5)' },
          { id: 'csat_score_1', title: 'Poor (1/5)' },
        ],
      },
    });
    return true;
  }

  async recordCsatButtonReply(
    organizationId: string,
    conversationId: string,
    interactiveReplyId: string
  ): Promise<boolean> {
    if (!interactiveReplyId.startsWith('csat_score_')) return false;
    const score = Number(interactiveReplyId.replace('csat_score_', ''));
    if (![1, 2, 3, 4, 5].includes(score)) return false;

    await this.prisma.conversation.updateMany({
      where: { id: conversationId, organizationId },
      data: { csatScore: score },
    });
    return true;
  }

  // ==========================================
  // 4. In-Chat Razorpay Payment Links (Integer Paise!) & Catalog Order Carts
  // ==========================================

  async listChatPaymentLinks(organizationId: string, conversationId?: string) {
    return this.prisma.chatPaymentLink.findMany({
      where: {
        organizationId,
        ...(conversationId ? { conversationId } : {}),
      },
      include: {
        contact: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createAndSendChatPaymentLink(organizationId: string, dto: CreateChatPaymentLinkDto) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: dto.conversationId, organizationId },
      include: { contact: true, organization: { select: { name: true } } },
    });
    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    // Strict integer minor-unit precision (100 paise = ₹1.00)
    const amountPaise = Math.round(Number(dto.amountInr) * 100);
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      throw new BadRequestException('Amount must be at least ₹1.00');
    }

    const referenceCode = `CVZ-PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    const useLiveRazorpay =
      Boolean(rzpKeyId && rzpKeySecret) && process.env.PAYMENT_SANDBOX_MODE !== 'true';

    let shortUrl = '';
    let razorpayLinkId: string | null = null;
    let isSandbox = !useLiveRazorpay;

    if (useLiveRazorpay) {
      const authBasic = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpRes = await axios.post(
        'https://api.razorpay.com/v1/payment_links',
        {
          amount: amountPaise,
          currency: 'INR',
          accept_partial: false,
          reference_id: referenceCode,
          description: dto.description.trim(),
          customer: {
            name: conv.contact.name || 'Customer',
            contact: conv.contact.phone,
            ...(conv.contact.email ? { email: conv.contact.email } : {}),
          },
          notify: { sms: false, email: false },
          reminder_enable: true,
        },
        {
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json',
          },
          timeout: 12000,
        }
      );
      razorpayLinkId = rzpRes.data?.id || null;
      shortUrl = rzpRes.data?.short_url;
    } else {
      const baseSite =
        process.env.DASHBOARD_URL || 'https://convoza.emperorsmartsolutions.com';
      shortUrl = `${baseSite.replace(/\/$/, '')}/pay/${referenceCode}`;
    }

    const paymentLink = await this.prisma.chatPaymentLink.create({
      data: {
        organizationId,
        conversationId: conv.id,
        contactId: conv.contactId,
        phoneNumberId: conv.phoneNumberId,
        amountPaise,
        currency: 'INR',
        description: dto.description.trim(),
        referenceCode,
        razorpayLinkId,
        shortUrl,
        status: 'CREATED',
        isSandbox,
      },
    });

    const formattedInr = (amountPaise / 100).toFixed(2);
    const chatText = `Payment Request from ${conv.organization.name}\n\nAmount: ₹${formattedInr}\nFor: ${paymentLink.description}\nRef: ${referenceCode}\n\nPay securely via UPI / Card: ${shortUrl}`;

    await this.enqueueFlowOutboundMessage({
      organizationId,
      conversationId: conv.id,
      contactId: conv.contactId,
      contactPhone: conv.contact.phone,
      phoneNumberId: conv.phoneNumberId,
      type: MessageType.TEXT,
      body: chatText,
    });

    return paymentLink;
  }

  /**
   * Reconciles Razorpay `payment_link.paid` webhook (atomically marks PAID & dispatches WhatsApp receipt!)
   */
  async reconcilePaidPaymentLink(params: {
    referenceCode?: string;
    razorpayLinkId?: string;
  }): Promise<boolean> {
    const clauses: any[] = [];
    if (params.referenceCode) clauses.push({ referenceCode: params.referenceCode });
    if (params.razorpayLinkId) clauses.push({ razorpayLinkId: params.razorpayLinkId });
    if (clauses.length === 0) return false;

    const link = await this.prisma.chatPaymentLink.findFirst({
      where: {
        OR: clauses,
        status: { not: 'PAID' },
      },
      include: { contact: true },
    });

    if (!link) return false;

    const updated = await this.prisma.chatPaymentLink.updateMany({
      where: { id: link.id, status: { not: 'PAID' } },
      data: { status: 'PAID', paidAt: new Date() },
    });

    if (updated.count === 0) return false;

    if (link.conversationId) {
      const formattedInr = (link.amountPaise / 100).toFixed(2);
      await this.enqueueFlowOutboundMessage({
        organizationId: link.organizationId,
        conversationId: link.conversationId,
        contactId: link.contactId,
        contactPhone: link.contact.phone,
        phoneNumberId: link.phoneNumberId,
        type: MessageType.TEXT,
        body: `Payment Received: ₹${formattedInr}\nRef: ${link.referenceCode}\nThank you! Your payment for "${link.description}" is confirmed.`,
      });
    }

    return true;
  }

  /**
   * Formats inbound WhatsApp Product Catalog Order (`messageObj.type === 'order'`) using integer minor-unit math.
   */
  parseWhatsAppOrderCart(orderObj: any): {
    summaryText: string;
    totalPaise: number;
    itemCount: number;
    currency: string;
  } {
    const items: any[] = Array.isArray(orderObj?.product_items) ? orderObj.product_items : [];
    let totalPaise = 0;
    let itemCount = 0;
    let currency = 'INR';

    const lines = items.map((item) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPaise = Math.round(Number(item.item_price || 0) * 100);
      const linePaise = qty * unitPaise;
      totalPaise += linePaise;
      itemCount += qty;
      if (item.currency) currency = String(item.currency).toUpperCase();
      const sku = item.product_retailer_id || 'ITEM';
      return `• ${sku} × ${qty} (${currency} ${(linePaise / 100).toFixed(2)})`;
    });

    const note = orderObj?.text ? `\nNote: ${String(orderObj.text).trim()}` : '';
    const summaryText = `[WhatsApp Catalog Order — ${itemCount} item(s) • ${currency} ${(totalPaise / 100).toFixed(2)}]\n${lines.join('\n')}${note}`;

    return {
      summaryText,
      totalPaise,
      itemCount,
      currency,
    };
  }

  // ==========================================
  // 5. Custom Contact Attributes & Saved Smart Segments
  // ==========================================

  async listSavedSegments(organizationId: string) {
    return this.prisma.savedSegment.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createSavedSegment(organizationId: string, dto: CreateSavedSegmentDto) {
    const matched = await this.resolveSegmentContacts(organizationId, dto.filters, 500);
    const segment = await this.prisma.savedSegment.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        filters: dto.filters as any,
      },
    });
    return {
      ...segment,
      previewCount: matched.length,
    };
  }

  async deleteSavedSegment(organizationId: string, id: string) {
    const res = await this.prisma.savedSegment.deleteMany({ where: { id, organizationId } });
    if (res.count === 0) throw new NotFoundException('Saved segment not found');
    return { deleted: true };
  }

  async previewSegment(
    organizationId: string,
    filters: SegmentFilterDto,
    opts?: { userRole?: string; maskAgentPhones?: boolean }
  ) {
    const matched = await this.resolveSegmentContacts(organizationId, filters, 50);
    const mask = shouldMaskPhoneForRole(opts?.userRole, opts?.maskAgentPhones);
    return {
      count: matched.length,
      sample: matched.slice(0, 20).map((c) => ({
        ...c,
        phone: mask ? maskPhoneNumber(c.phone) : c.phone,
      })),
    };
  }

  async resolveSegmentContacts(
    organizationId: string,
    filters: SegmentFilterDto,
    maxLimit = 5000
  ) {
    const where: any = {
      organizationId,
      consentStatus: (filters.consentStatus as ConsentStatus) || ConsentStatus.OPTED_IN,
    };

    if (Array.isArray(filters.tagIds) && filters.tagIds.length > 0) {
      where.tags = { some: { tagId: { in: filters.tagIds } } };
    }

    if (filters.activeWithinDays) {
      const cutoff = new Date(Date.now() - filters.activeWithinDays * 24 * 60 * 60 * 1000);
      where.conversations = { some: { lastMessageAt: { gte: cutoff } } };
    }

    if (filters.ctwaOnly) {
      where.conversations = {
        some: {
          ...(where.conversations?.some || {}),
          ctwaClid: { not: null },
        },
      };
    }

    const candidates = await this.prisma.contact.findMany({
      where,
      take: Math.min(10000, maxLimit),
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        customFields: true,
        consentStatus: true,
      },
    });

    if (filters.customFieldKey?.trim()) {
      const key = filters.customFieldKey.trim();
      const targetVal = String(filters.customFieldValue ?? '').trim().toLowerCase();
      return candidates.filter((c) => {
        const cf = (c.customFields as Record<string, any>) || {};
        if (!(key in cf)) return false;
        if (!targetVal) return Boolean(cf[key]);
        return String(cf[key] ?? '').toLowerCase().includes(targetVal);
      });
    }

    return candidates;
  }
}

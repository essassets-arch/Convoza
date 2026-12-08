import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { SpamShieldService } from '../../common/services/spam-shield.service';
import { InboxGateway } from './inbox.gateway';
import {
  decryptSecret,
  META_CONFIG,
  buildMetaMessagePayload,
  maskPhoneNumber,
  shouldMaskPhoneForRole,
} from '@convoza/configuration';
import {
  AssignConversationDto,
  ResolveConversationDto,
  AddInternalNoteDto,
  InboxReplyDto,
  ToggleConversationBotDto,
} from './dto/inbox.dto';
import {
  ConversationStatus,
  MessageDirection,
  MessageStatus,
  MessageType,
  JobType,
  JobStatus,
  TemplateStatus,
} from '@convoza/shared-types';

@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: InboxGateway,
    private readonly billingService: BillingService,
    private readonly spamShield: SpamShieldService
  ) {}

  async getConversations(
    organizationId: string,
    query: {
      status?: string;
      assignedTo?: string; // 'me', 'unassigned', or userId
      unreadOnly?: boolean;
      search?: string;
      phoneNumberId?: string;
      currentUserId?: string;
      userRole?: string;
      maskAgentPhones?: boolean;
      page?: number;
      limit?: number;
    }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: any = { organizationId };

    if (query.status) {
      where.status = query.status as ConversationStatus;
    }

    if (query.assignedTo === 'me' && query.currentUserId) {
      where.assignedToUserId = query.currentUserId;
    } else if (query.assignedTo === 'unassigned') {
      where.assignedToUserId = null;
    } else if (query.assignedTo && query.assignedTo !== 'all') {
      where.assignedToUserId = query.assignedTo;
    }

    if (query.unreadOnly) {
      where.unreadCount = { gt: 0 };
    }

    if (query.phoneNumberId) {
      where.phoneNumberId = query.phoneNumberId;
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { contact: { name: { contains: term, mode: 'insensitive' } } },
        { contact: { phone: { contains: term } } },
        { lastMessagePreview: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastMessageAt: 'desc' },
        include: {
          contact: {
            include: {
              tags: { include: { tag: true } },
            },
          },
          assignedAgent: {
            select: { id: true, name: true, email: true, avatarUrl: true },
          },
          phoneNumber: {
            select: {
              id: true,
              phoneNumberId: true,
              displayPhoneNumber: true,
              verifiedName: true,
              callingEnabled: true,
              messagingLimitTier: true,
              qualityRating: true,
              isCoexistence: true,
            },
          },
        },
      }),
    ]);

    const mask = shouldMaskPhoneForRole(query.userRole, query.maskAgentPhones);
    const enriched = items.map((c) => {
      const isWindowActive =
        c.customerWindowExpiresAt && new Date(c.customerWindowExpiresAt) > new Date();

      return {
        ...c,
        isWindowActive,
        contact: {
          ...c.contact,
          phone: mask ? maskPhoneNumber(c.contact.phone) : c.contact.phone,
          tags: c.contact.tags.map((t) => t.tag),
        },
      };
    });

    return {
      items: enriched,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getConversationById(
    organizationId: string,
    id: string,
    opts?: { userRole?: string; maskAgentPhones?: boolean }
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id, organizationId },
      include: {
        contact: {
          include: {
            tags: { include: { tag: true } },
            consentRecords: { take: 5, orderBy: { recordedAt: 'desc' } },
          },
        },
        assignedAgent: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
        phoneNumber: {
          select: {
            id: true,
            phoneNumberId: true,
            displayPhoneNumber: true,
            verifiedName: true,
            callingEnabled: true,
            messagingLimitTier: true,
            qualityRating: true,
            isCoexistence: true,
          },
        },
        notes: {
          include: {
            user: { select: { id: true, name: true, avatarUrl: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    // Reset unread count when opened
    if (conversation.unreadCount > 0) {
      await this.prisma.conversation.update({
        where: { id },
        data: { unreadCount: 0 },
      });
      conversation.unreadCount = 0;
    }

    const isWindowActive =
      conversation.customerWindowExpiresAt &&
      new Date(conversation.customerWindowExpiresAt) > new Date();

    const mask = shouldMaskPhoneForRole(opts?.userRole, opts?.maskAgentPhones);

    return {
      ...conversation,
      isWindowActive,
      contact: {
        ...conversation.contact,
        phone: mask ? maskPhoneNumber(conversation.contact.phone) : conversation.contact.phone,
        tags: conversation.contact.tags.map((t) => t.tag),
      },
    };
  }

  async getConversationMessages(
    organizationId: string,
    conversationId: string,
    page?: number,
    limit?: number
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const skip = (safePage - 1) * safeLimit;

    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const [total, latestMessages] = await Promise.all([
      this.prisma.message.count({ where: { conversationId } }),
      this.prisma.message.findMany({
        where: { conversationId },
        skip,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          statusEvents: { orderBy: { timestamp: 'asc' } },
        },
      }),
    ]);

    const messages = [...latestMessages].reverse();

    return {
      items: messages,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async replyToConversation(
    organizationId: string,
    conversationId: string,
    userId: string,
    dto: InboxReplyDto
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
      include: {
        contact: true,
        phoneNumber: {
          include: {
            whatsappAccount: {
              include: { credentials: true },
            },
          },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const isWindowActive =
      conversation.customerWindowExpiresAt &&
      new Date(conversation.customerWindowExpiresAt) > new Date();

    let template: any = null;

    if (dto.type === MessageType.TEMPLATE) {
      if (!dto.templateId) {
        throw new BadRequestException('Template ID is required when sending template message');
      }
      template = await this.prisma.template.findFirst({
        where: { id: dto.templateId, organizationId },
      });
      if (!template || template.status !== TemplateStatus.APPROVED) {
        throw new BadRequestException('Specified template must be approved by Meta');
      }
    } else {
      if (!isWindowActive) {
        throw new BadRequestException(
          '24-hour customer window is closed. Meta policy mandates an approved template message to re-engage with the customer.'
        );
      }
    }

    const replyCategory: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE' =
      dto.type === MessageType.TEMPLATE && template?.category
        ? (template.category as any)
        : 'SERVICE';

    const costEval = await this.billingService.evaluateAndDebitMessageCost(
      organizationId,
      replyCategory,
      template ? `Inbox Template (${template.name})` : `Inbox 24h Service Reply`
    );

    const encryptedToken = conversation.phoneNumber?.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveMetaToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    let liveWamid: string | undefined;

    await this.spamShield.assertCleanContent({
      organizationId,
      userId,
      source: 'MESSAGE',
      textPayloads: [
        dto.body || '',
        dto.interactive?.bodyText || '',
        dto.interactive?.headerText || '',
      ],
    });

    if (hasLiveMetaToken) {
      const metaPayload = buildMetaMessagePayload({
        recipientPhone: conversation.contact.phone,
        type: dto.type,
        body: dto.body,
        mediaUrl: dto.mediaUrl,
        templateName: template?.name,
        templateLanguage: template?.language,
        templateCategory: template?.category,
        templateComponents: (template?.components as any[]) || [],
        templateParameters: dto.templateParameters || null,
        interactive: dto.interactive as any,
      });

      try {
        const metaRes = await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${conversation.phoneNumberId}/messages`,
          metaPayload,
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
        liveWamid = metaRes.data?.messages?.[0]?.id;
      } catch (err: any) {
        if (costEval.chargedPaise > 0) {
          await this.prisma.$transaction(async (tx) => {
            const updatedOrg = await tx.organization.update({
              where: { id: organizationId },
              data: { walletBalancePaise: { increment: costEval.chargedPaise } },
            });
            await tx.walletTransaction.create({
              data: {
                organizationId,
                type: 'CREDIT_REFUND',
                amountPaise: costEval.chargedPaise,
                balanceAfterPaise: updatedOrg.walletBalancePaise,
                description: `Auto-refund: Meta API rejected inbox reply`,
              },
            });
          });
        }
        const metaErrMsg =
          err.response?.data?.error?.error_user_msg ||
          err.response?.data?.error?.message ||
          err.message;
        this.logger.error(`Meta Cloud API inbox reply failed: ${metaErrMsg}`);
        throw new BadRequestException(`Meta Cloud API error: ${metaErrMsg}`);
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const message = await tx.message.create({
        data: {
          organizationId,
          phoneNumberId: conversation.phoneNumberId,
          contactId: conversation.contactId,
          conversationId: conversation.id,
          direction: MessageDirection.OUTBOUND,
          type: dto.type,
          status: hasLiveMetaToken ? MessageStatus.SENT : MessageStatus.QUEUED,
          wamid: liveWamid,
          sentAt: hasLiveMetaToken ? now : undefined,
          body: dto.body || (template ? `[Template: ${template.name}]` : undefined),
          templateId: dto.templateId,
          templateParameters: (dto.templateParameters as any) || null,
          billingCategory: costEval.billingCategory,
          isBillable: costEval.isBillable,
          metaCostPaise: costEval.metaCostPaise,
          chargedPaise: costEval.chargedPaise,
          mediaUrl: dto.mediaUrl,
        },
      });

      if (hasLiveMetaToken) {
        await tx.messageStatusEvent.create({
          data: {
            messageId: message.id,
            status: MessageStatus.SENT,
            timestamp: now,
          },
        });
      } else {
        // Enqueue to outbox
        await tx.outboxEvent.create({
          data: {
            organizationId,
            type: JobType.SEND_INDIVIDUAL_MESSAGE,
            payload: {
              messageId: message.id,
              phoneNumberId: conversation.phoneNumberId,
              recipientPhone: conversation.contact.phone,
              type: dto.type,
              body: dto.body,
              templateName: template?.name,
              templateLanguage: template?.language,
              templateCategory: template?.category,
              templateComponents: template?.components,
              templateParameters: dto.templateParameters,
              mediaUrl: dto.mediaUrl,
            },
            status: JobStatus.PENDING,
            idempotencyKey: `reply_${message.id}`,
          },
        });
      }

      // Update conversation
      const updatedConv = await tx.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: now,
          lastMessagePreview: dto.body || (template ? `Template: ${template.name}` : 'Media'),
          status: ConversationStatus.OPEN,
        },
      });

      return { message, conversation: updatedConv };
    });

    // Broadcast to real-time room
    this.gateway.broadcastNewMessage(organizationId, result.message);
    this.gateway.broadcastConversationUpdate(organizationId, result.conversation);

    return result.message;
  }

  async assignConversation(
    organizationId: string,
    conversationId: string,
    dto: AssignConversationDto
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (dto.assignedToUserId) {
      const member = await this.prisma.membership.findFirst({
        where: {
          organizationId,
          userId: dto.assignedToUserId,
          isActive: true,
        },
      });
      if (!member) {
        throw new BadRequestException('Agent is not an active member of this organization');
      }
    }

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        assignedToUserId: dto.assignedToUserId || null,
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
    });

    this.gateway.broadcastConversationUpdate(organizationId, updated);
    return updated;
  }

  async resolveConversation(
    organizationId: string,
    conversationId: string,
    dto: ResolveConversationDto
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { status: dto.status },
      include: { contact: true },
    });

    // If conversation was resolved and workspace has CSAT enabled (within active 24h window), dispatch 1-tap CSAT buttons
    if (dto.status === ConversationStatus.RESOLVED) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { csatEnabled: true, csatPromptText: true },
      });
      const windowOpen =
        updated.customerWindowExpiresAt && updated.customerWindowExpiresAt > new Date();
      if (org?.csatEnabled && windowOpen) {
        const promptText =
          org.csatPromptText ||
          'Your support chat has been marked resolved. How would you rate our support today?';
        const interactive = {
          kind: 'REPLY_BUTTONS',
          bodyText: promptText,
          buttons: [
            { id: 'csat_score_5', title: 'Great (5/5)' },
            { id: 'csat_score_3', title: 'Okay (3/5)' },
            { id: 'csat_score_1', title: 'Poor (1/5)' },
          ],
        };
        const csatMsg = await this.prisma.message.create({
          data: {
            organizationId,
            phoneNumberId: updated.phoneNumberId,
            contactId: updated.contactId,
            conversationId: updated.id,
            direction: MessageDirection.OUTBOUND,
            type: MessageType.INTERACTIVE,
            status: MessageStatus.QUEUED,
            body: promptText,
            templateParameters: { interactive } as any,
          },
        });
        await this.prisma.outboxEvent.create({
          data: {
            organizationId,
            type: JobType.SEND_INDIVIDUAL_MESSAGE,
            status: JobStatus.PENDING,
            payload: {
              messageId: csatMsg.id,
              organizationId,
              phoneNumberId: updated.phoneNumberId,
              recipientPhone: updated.contact.phone,
              type: MessageType.INTERACTIVE,
              body: promptText,
              interactive,
            },
          },
        });
      }
    }

    this.gateway.broadcastConversationUpdate(organizationId, updated);
    return updated;
  }

  async addInternalNote(
    organizationId: string,
    conversationId: string,
    userId: string,
    dto: AddInternalNoteDto
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

      return this.prisma.internalNote.create({
      data: {
        conversationId,
        userId,
        content: dto.content.trim(),
      },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
  }

  async toggleConversationBot(
    organizationId: string,
    conversationId: string,
    dto: ToggleConversationBotDto
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        aiBotPaused: dto.aiBotPaused,
        aiPausedReason: dto.aiBotPaused ? dto.reason || 'Paused by agent' : null,
      },
    });

    this.gateway.broadcastConversationUpdate(organizationId, updated);
    return updated;
  }
}


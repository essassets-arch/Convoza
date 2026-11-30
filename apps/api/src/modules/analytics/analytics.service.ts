import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decryptSecret,
  META_CONFIG,
  maskPhoneNumber,
  shouldMaskPhoneForRole,
} from '@convoza/configuration';
import {
  MessageStatus,
  MessageDirection,
  CampaignStatus,
  ConversationStatus,
} from '@convoza/shared-types';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getDashboardMetrics(organizationId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalMessages,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      inboundCount,
      activeCampaigns,
      totalContacts,
      optedInContacts,
      connectedNumbers,
      openConversations,
      active24hChats,
      approvedTemplates,
      monthlyOutboundMessages,
    ] = await Promise.all([
      this.prisma.message.count({ where: { organizationId } }),
      this.prisma.message.count({
        where: {
          organizationId,
          direction: MessageDirection.OUTBOUND,
          status: { in: [MessageStatus.SENT, MessageStatus.DELIVERED, MessageStatus.READ] },
        },
      }),
      this.prisma.message.count({
        where: {
          organizationId,
          direction: MessageDirection.OUTBOUND,
          status: { in: [MessageStatus.DELIVERED, MessageStatus.READ] },
        },
      }),
      this.prisma.message.count({
        where: { organizationId, direction: MessageDirection.OUTBOUND, status: MessageStatus.READ },
      }),
      this.prisma.message.count({
        where: { organizationId, direction: MessageDirection.OUTBOUND, status: MessageStatus.FAILED },
      }),
      this.prisma.message.count({
        where: { organizationId, direction: MessageDirection.INBOUND },
      }),
      this.prisma.campaign.count({
        where: { organizationId, status: { in: [CampaignStatus.PROCESSING, CampaignStatus.SCHEDULED] } },
      }),
      this.prisma.contact.count({ where: { organizationId } }),
      this.prisma.contact.count({ where: { organizationId, consentStatus: 'OPTED_IN' } }),
      this.prisma.phoneNumber.count({ where: { organizationId } }),
      this.prisma.conversation.count({
        where: { organizationId, status: ConversationStatus.OPEN },
      }),
      this.prisma.conversation.count({
        where: { organizationId, customerWindowExpiresAt: { gt: now } },
      }),
      this.prisma.template.count({
        where: { organizationId, status: 'APPROVED' },
      }),
      this.prisma.message.findMany({
        where: {
          organizationId,
          direction: MessageDirection.OUTBOUND,
          createdAt: { gte: startOfMonth },
        },
        select: {
          billingCategory: true,
          type: true,
          metaCostPaise: true,
          chargedPaise: true,
          walletRefunded: true,
        },
      }),
    ]);

    const totalOutboundAttempts = sentCount + failedCount;
    const deliveryRate = totalOutboundAttempts > 0 ? Number(((deliveredCount / totalOutboundAttempts) * 100).toFixed(1)) : 0;
    const readRate = deliveredCount > 0 ? Number(((readCount / deliveredCount) * 100).toFixed(1)) : 0;
    const replyRate = deliveredCount > 0 ? Number(Math.min(100, (inboundCount / deliveredCount) * 100).toFixed(1)) : 0;
    const failureRate = totalOutboundAttempts > 0 ? Number(((failedCount / totalOutboundAttempts) * 100).toFixed(1)) : 0;

    let monthMetaCostPaise = 0;
    let monthWalletChargedPaise = 0;
    const categoryBreakdown: Record<string, { count: number; metaCostInr: number }> = {
      MARKETING: { count: 0, metaCostInr: 0 },
      UTILITY: { count: 0, metaCostInr: 0 },
      AUTHENTICATION: { count: 0, metaCostInr: 0 },
      SERVICE: { count: 0, metaCostInr: 0 },
    };

    for (const m of monthlyOutboundMessages) {
      const cat = m.billingCategory || (m.type === 'TEMPLATE' ? 'UTILITY' : 'SERVICE');
      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = { count: 0, metaCostInr: 0 };
      }
      categoryBreakdown[cat].count += 1;
      categoryBreakdown[cat].metaCostInr = Number(
        (categoryBreakdown[cat].metaCostInr + (m.metaCostPaise || 0) / 100).toFixed(2)
      );
      monthMetaCostPaise += m.metaCostPaise || 0;
      if (!m.walletRefunded) {
        monthWalletChargedPaise += m.chargedPaise || 0;
      }
    }

    return {
      totalMessages,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      replyCount: inboundCount,
      activeCampaigns,
      totalContacts,
      optedInContacts,
      connectedNumbers,
      openConversations,
      active24hChats,
      approvedTemplates,
      monthlyCost: {
        metaEstimatedInr: Number((monthMetaCostPaise / 100).toFixed(2)),
        walletChargedInr: Number((monthWalletChargedPaise / 100).toFixed(2)),
        categoryBreakdown,
      },
      rates: {
        deliveryRate,
        readRate,
        replyRate,
        failureRate,
      },
    };
  }

  async getTimeseries(organizationId: string, days = 7) {
    const safeDays = Math.min(90, Math.max(1, Number(days) || 7));
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (safeDays - 1));
    startDate.setHours(0, 0, 0, 0);

    const messages = await this.prisma.message.findMany({
      where: {
        organizationId,
        createdAt: { gte: startDate },
      },
      select: {
        id: true,
        status: true,
        direction: true,
        metaCostPaise: true,
        createdAt: true,
      },
    });

    const dayMap = new Map<
      string,
      {
        date: string;
        label: string;
        sent: number;
        delivered: number;
        read: number;
        failed: number;
        inbound: number;
        metaCostInr: number;
      }
    >();

    for (let i = 0; i < safeDays; i++) {
      const d = new Date();
      d.setDate(d.getDate() - (safeDays - 1 - i));
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dayMap.set(key, { date: key, label, sent: 0, delivered: 0, read: 0, failed: 0, inbound: 0, metaCostInr: 0 });
    }

    for (const msg of messages) {
      const key = msg.createdAt.toISOString().split('T')[0];
      const entry = dayMap.get(key);
      if (entry) {
        if (msg.direction === MessageDirection.INBOUND) {
          entry.inbound++;
        } else {
          entry.sent++;
          entry.metaCostInr = Number((entry.metaCostInr + (msg.metaCostPaise || 0) / 100).toFixed(2));
          if (msg.status === MessageStatus.DELIVERED || msg.status === MessageStatus.READ) {
            entry.delivered++;
          }
          if (msg.status === MessageStatus.READ) {
            entry.read++;
          }
          if (msg.status === MessageStatus.FAILED) {
            entry.failed++;
          }
        }
      }
    }

    return Array.from(dayMap.values());
  }

  async getCampaignsPerformance(organizationId: string) {
    return this.prisma.campaign.findMany({
      where: { organizationId },
      take: 15,
      orderBy: { createdAt: 'desc' },
      include: {
        template: { select: { name: true, category: true } },
        phoneNumber: { select: { displayPhoneNumber: true, verifiedName: true } },
      },
    });
  }

  /**
   * Click-to-WhatsApp Ads (CTWA) Attribution Analytics
   */
  async getCtwaAttribution(
    organizationId: string,
    opts?: { userRole?: string; maskAgentPhones?: boolean }
  ) {
    const now = new Date();
    const ctwaConversations = await this.prisma.conversation.findMany({
      where: {
        organizationId,
        OR: [{ ctwaClid: { not: null } }, { adSourceId: { not: null } }],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        contact: { select: { id: true, name: true, phone: true } },
      },
    });

    const sourceMap = new Map<
      string,
      {
        adSourceId: string;
        adHeadline: string;
        adSourceUrl: string;
        leadsCount: number;
        latestAt: Date;
      }
    >();

    let activeWindows = 0;
    for (const c of ctwaConversations) {
      if (c.customerWindowExpiresAt && new Date(c.customerWindowExpiresAt) > now) {
        activeWindows++;
      }
      const key = c.adSourceId || c.adHeadline || 'Meta Click-to-WhatsApp Ad';
      const existing = sourceMap.get(key);
      if (existing) {
        existing.leadsCount += 1;
        if (c.createdAt > existing.latestAt) existing.latestAt = c.createdAt;
      } else {
        sourceMap.set(key, {
          adSourceId: c.adSourceId || 'CTWA',
          adHeadline: c.adHeadline || 'Click-to-WhatsApp Campaign',
          adSourceUrl: c.adSourceUrl || '',
          leadsCount: 1,
          latestAt: c.createdAt,
        });
      }
    }

    const mask = shouldMaskPhoneForRole(opts?.userRole, opts?.maskAgentPhones);

    return {
      totalCtwaLeads: ctwaConversations.length,
      activeWindows,
      sources: Array.from(sourceMap.values()).sort((a, b) => b.leadsCount - a.leadsCount),
      recentLeads: ctwaConversations.slice(0, 25).map((c) => ({
        id: c.id,
        ctwaClid: c.ctwaClid,
        adSourceId: c.adSourceId,
        adHeadline: c.adHeadline,
        adSourceUrl: c.adSourceUrl,
        createdAt: c.createdAt,
        contact: c.contact
          ? {
              ...c.contact,
              phone: mask ? maskPhoneNumber(c.contact.phone) : c.contact.phone,
            }
          : null,
      })),
    };
  }

  /**
   * Dispatch Lead / Purchase conversion event to Meta Conversions API (CAPI)
   */
  async fireMetaCapiConversion(
    organizationId: string,
    body: {
      conversationId: string;
      eventName: 'Lead' | 'Purchase' | 'QualifiedLead';
      valueInr?: number;
      currency?: string;
    }
  ) {
    const [org, conv] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: organizationId } }),
      this.prisma.conversation.findFirst({
        where: { id: body.conversationId, organizationId },
        include: { contact: true },
      }),
    ]);

    if (!conv) {
      throw new NotFoundException('Conversation not found');
    }

    const digits = conv.contact.phone.replace(/[^\d]/g, '');
    const hashedPhone = crypto.createHash('sha256').update(digits).digest('hex');

    const eventPayload = {
      data: [
        {
          event_name: body.eventName || 'Lead',
          event_time: Math.floor(Date.now() / 1000),
          action_source: 'business_messaging',
          messaging_channel: 'whatsapp',
          user_data: {
            ph: [hashedPhone],
            ...(conv.ctwaClid ? { ctwa_clid: conv.ctwaClid } : {}),
          },
          custom_data: {
            currency: body.currency || 'INR',
            value: Number(body.valueInr || 0),
          },
        },
      ],
    };

    let dispatchedToMeta = false;
    if (org?.metaPixelId && org?.encryptedMetaCapiToken) {
      const capiToken = decryptSecret(org.encryptedMetaCapiToken);
      if (capiToken) {
        try {
          await axios.post(
            `${META_CONFIG.GRAPH_API_BASE}/${org.metaPixelId}/events`,
            eventPayload,
            {
              params: { access_token: capiToken },
              timeout: 10000,
            }
          );
          dispatchedToMeta = true;
        } catch (err: any) {
          const msg = err.response?.data?.error?.message || err.message;
          throw new BadRequestException(`Meta Conversions API error: ${msg}`);
        }
      }
    }

    await this.prisma.auditLog.create({
      data: {
        organizationId,
        action: 'CTWA_CAPI_CONVERSION',
        resource: 'Conversation',
        resourceId: conv.id,
        metadata: {
          eventName: body.eventName,
          valueInr: body.valueInr || 0,
          ctwaClid: conv.ctwaClid,
          dispatchedToMeta,
        },
      },
    });

    return {
      success: true,
      dispatchedToMeta,
      note: dispatchedToMeta
        ? 'Conversion event sent live to Meta Conversions API.'
        : 'Conversion recorded locally. Configure Meta Pixel ID & CAPI Token in Settings to push live to Meta Ads Manager.',
    };
  }
}

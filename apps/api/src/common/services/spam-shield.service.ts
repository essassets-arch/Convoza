import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignStatus, SubscriptionStatus } from '@convoza/shared-types';

const FALLBACK_BLOCKED_KEYWORDS = [
  'guaranteed crypto profit',
  'illegal betting',
  'teenpatti cash hack',
  'instant loan without kyc',
  'adult escort',
  'whatsapp account suspended click here',
  'double your money in 24 hours',
];

const FALLBACK_BLOCKED_DOMAINS = [
  'bit.ly/free-cash',
  'tinyurl.com/loan-hack',
  'ngrok-free.app/phish',
];

@Injectable()
export class SpamShieldService {
  private readonly logger = new Logger(SpamShieldService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getPolicyConfig() {
    const rows = await this.prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            'SPAM_BLOCKED_KEYWORDS',
            'SPAM_BLOCKED_DOMAINS',
            'DEFAULT_TRIAL_DAILY_RECIPIENT_CAP',
          ],
        },
      },
    });

    const map = new Map(rows.map((r) => [r.key, r.value]));
    const rawKeywords = map.get('SPAM_BLOCKED_KEYWORDS');
    const rawDomains = map.get('SPAM_BLOCKED_DOMAINS');
    const trialCap = Math.max(10, Number(map.get('DEFAULT_TRIAL_DAILY_RECIPIENT_CAP') || 100));

    const keywords = (rawKeywords ? rawKeywords.split(',') : FALLBACK_BLOCKED_KEYWORDS)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const domains = (rawDomains ? rawDomains.split(',') : FALLBACK_BLOCKED_DOMAINS)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    return {
      keywords,
      domains,
      trialDailyCap: trialCap,
      rawKeywords: rawKeywords ?? FALLBACK_BLOCKED_KEYWORDS.join(','),
      rawDomains: rawDomains ?? FALLBACK_BLOCKED_DOMAINS.join(','),
    };
  }

  /**
   * Scan template components or message text against prohibited scam/gambling/phishing patterns.
   * Logs blocked attempts to SpamIncidentLog and throws BadRequestException.
   */
  async assertCleanContent(params: {
    organizationId: string;
    userId?: string;
    source: 'TEMPLATE' | 'CAMPAIGN' | 'MESSAGE';
    textPayloads: string[];
  }) {
    const combined = params.textPayloads.filter(Boolean).join(' \n ');
    if (!combined.trim()) return;

    const normalized = combined.toLowerCase();
    const policy = await this.getPolicyConfig();

    let matchedRule: string | null = null;
    for (const kw of policy.keywords) {
      if (kw && normalized.includes(kw)) {
        matchedRule = `keyword:${kw}`;
        break;
      }
    }

    if (!matchedRule) {
      for (const dom of policy.domains) {
        if (dom && normalized.includes(dom)) {
          matchedRule = `domain:${dom}`;
          break;
        }
      }
    }

    if (matchedRule) {
      const excerpt = combined.slice(0, 240);
      await this.prisma.spamIncidentLog.create({
        data: {
          organizationId: params.organizationId,
          userId: params.userId,
          source: params.source,
          matchedRule,
          blockedExcerpt: excerpt,
          actionTaken: `BLOCKED_${params.source}`,
        },
      });

      this.logger.warn(
        `Anti-Spam Shield blocked ${params.source} for org=${params.organizationId} (${matchedRule})`
      );

      throw new BadRequestException(
        `Content blocked by CONVOZA Anti-Spam & Meta Compliance Shield (${matchedRule}). Prohibited scam, gambling, loan-sharking, or phishing content is not permitted.`
      );
    }
  }

  /**
   * Enforce daily recipient cap (default 100/day) for unverified free-trial organizations.
   * Automatically unlocked when organization is verified by Super Admin, has a GSTIN on file,
   * or holds an ACTIVE paid subscription.
   */
  async assertBroadcastRecipientAllowance(
    organizationId: string,
    requestedRecipients: number,
    userId?: string
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: { subscription: true },
    });
    if (!org) return;

    const hasPaidActiveSub = org.subscription?.status === SubscriptionStatus.ACTIVE;
    const isTrusted =
      org.isVerifiedSender || Boolean(org.gstin && org.gstin.trim().length >= 10) || hasPaidActiveSub;

    if (isTrusted) return;

    const policy = await this.getPolicyConfig();
    const cap = org.dailyUnverifiedCap || policy.trialDailyCap || 100;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sentToday = await this.prisma.message.count({
      where: {
        organizationId,
        direction: 'OUTBOUND',
        createdAt: { gte: startOfToday },
      },
    });

    if (sentToday + requestedRecipients > cap) {
      await this.prisma.spamIncidentLog.create({
        data: {
          organizationId,
          userId,
          source: 'CAMPAIGN',
          matchedRule: `unverified_trial_cap:${cap}`,
          blockedExcerpt: `Requested ${requestedRecipients} recipients (already sent ${sentToday} today)`,
          actionTaken: 'BLOCKED_TRIAL_VOLUME_CAP',
        },
      });

      throw new BadRequestException(
        `Unverified trial accounts are limited to ${cap} outbound broadcast recipients per day (${sentToday}/${cap} used today). Upgrade to an active plan, add your business GSTIN in Settings, or request Sender Verification from support.`
      );
    }
  }

  /**
   * Quality Circuit-Breaker: automatically pause active/scheduled campaigns for a phone number
   * if Meta downgrades phone quality to RED or failure rate spikes above 15%.
   */
  async triggerQualityCircuitBreaker(params: {
    organizationId: string;
    phoneNumberId: string;
    reason: string;
  }) {
    const paused = await this.prisma.campaign.updateMany({
      where: {
        organizationId: params.organizationId,
        phoneNumberId: params.phoneNumberId,
        status: { in: [CampaignStatus.PROCESSING, CampaignStatus.SCHEDULED] },
      },
      data: {
        status: CampaignStatus.PAUSED,
      },
    });

    await this.prisma.spamIncidentLog.create({
      data: {
        organizationId: params.organizationId,
        source: 'QUALITY_CIRCUIT_BREAKER',
        matchedRule: params.reason,
        blockedExcerpt: `Phone ${params.phoneNumberId} paused ${paused.count} active/scheduled campaign(s)`,
        actionTaken: `AUTO_PAUSED_${paused.count}_CAMPAIGNS`,
      },
    });

    this.logger.warn(
      `Quality Circuit-Breaker tripped for phone=${params.phoneNumberId} (org=${params.organizationId}): paused ${paused.count} campaigns — ${params.reason}`
    );

    return { pausedCampaignsCount: paused.count };
  }
}

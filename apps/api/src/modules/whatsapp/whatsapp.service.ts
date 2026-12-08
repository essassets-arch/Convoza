import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ManualConnectDto,
  ValidateManualCredentialsDto,
  EmbeddedSignupCallbackDto,
  UpdateBusinessProfileDto,
  CreateQrCodeDto,
} from './dto/whatsapp.dto';
import * as crypto from 'crypto';
import { encryptSecret, decryptSecret, META_CONFIG } from '@convoza/configuration';
import {
  WhatsAppAccountStatus,
  QualityRating,
  MessagingTier,
  OnboardingType,
} from '@convoza/shared-types';

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(private readonly prisma: PrismaService) { }

  /**
   * Validate Phone Number ID and Access Token against Meta Graph API
   */
  async validateMetaCredentials(dto: ValidateManualCredentialsDto) {
    try {
      const response = await axios.get(
        `${META_CONFIG.GRAPH_API_BASE}/${dto.phoneNumberId}`,
        {
          params: {
            fields:
              'display_phone_number,verified_name,status,quality_rating,messaging_limit_tier,code_verification_status,is_on_biz_app,name_status',
          },
          headers: {
            Authorization: `Bearer ${dto.accessToken}`,
          },
          timeout: 10000,
        }
      );

      return {
        isValid: true,
        data: response.data,
      };
    } catch (err: any) {
      this.logger.warn(`Meta validation failed: ${err.response?.data?.error?.message || err.message}`);
      return {
        isValid: false,
        error: err.response?.data?.error?.message || 'Failed to authenticate with Meta Graph API. Please verify Phone Number ID and Access Token.',
      };
    }
  }

  private resolveVerificationStatus(metaData: any, isCoexistence = false): string {
    const liveStatus = String(metaData?.status || '').toUpperCase();
    const isBizApp = Boolean(metaData?.is_on_biz_app) || isCoexistence;
    if (liveStatus === 'CONNECTED') {
      return isBizApp ? 'COEXISTENCE_CONNECTED' : 'CONNECTED';
    }
    const raw = String(metaData?.code_verification_status || '').toUpperCase();
    if (raw === 'VERIFIED') return 'CONNECTED';
    return raw || 'CONNECTED';
  }

  /**
   * Connect a WhatsApp account manually using WABA ID, Phone Number ID, and Access Token
   */
  async connectManualAccount(
    organizationId: string,
    dto: ManualConnectDto,
    onboardingType: OnboardingType = OnboardingType.MANUAL
  ) {
    // 1. Verify credentials with Meta API
    const validation = await this.validateMetaCredentials({
      phoneNumberId: dto.phoneNumberId,
      accessToken: dto.accessToken,
    });

    if (!validation.isValid) {
      throw new BadRequestException(validation.error);
    }

    const metaData = validation.data;

    // 2. Check for duplicate WABA or Phone Number ID
    const existingPhone = await this.prisma.phoneNumber.findUnique({
      where: { phoneNumberId: dto.phoneNumberId },
    });

    if (existingPhone && existingPhone.organizationId !== organizationId) {
      throw new ConflictException('This WhatsApp phone number is already registered to another organization');
    }

    // 3. Subscribe app to WABA webhooks on Meta (best-effort)
    let webhookSubscribed = true;
    try {
      await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${dto.wabaId}/subscribed_apps`,
        {},
        {
          headers: { Authorization: `Bearer ${dto.accessToken}` },
          timeout: 8000,
        }
      );
    } catch (subErr: any) {
      this.logger.warn(
        `WABA webhook subscription warning (${dto.wabaId}): ${subErr.response?.data?.error?.message || subErr.message}`
      );
    }

    // 4. Encrypt the access token securely using AES-256-GCM
    const encryptedToken = encryptSecret(dto.accessToken);

    return this.prisma.$transaction(async (tx) => {
      // Upsert WhatsApp Account
      const account = await tx.whatsAppAccount.upsert({
        where: {
          organizationId_wabaId: {
            organizationId,
            wabaId: dto.wabaId,
          },
        },
        create: {
          organizationId,
          wabaId: dto.wabaId,
          name: dto.name.trim(),
          onboardingType,
          status: WhatsAppAccountStatus.CONNECTED,
          webhookSubscribed: true,
          webhookSubscribedAt: new Date(),
        },
        update: {
          name: dto.name.trim(),
          onboardingType,
          status: WhatsAppAccountStatus.CONNECTED,
        },
      });

      // Save encrypted credentials
      await tx.integrationCredential.upsert({
        where: { whatsappAccountId: account.id },
        create: {
          whatsappAccountId: account.id,
          encryptedToken,
        },
        update: {
          encryptedToken,
        },
      });

      // Map Meta quality and tier
      const qualityRating = this.mapQualityRating(metaData.quality_rating);
      const messagingLimitTier = this.mapMessagingTier(metaData.messaging_limit_tier);
      const isCoexistenceFlag = Boolean(dto.isCoexistence || metaData.is_on_biz_app);
      const cleanVerificationStatus = this.resolveVerificationStatus(metaData, isCoexistenceFlag);

      // Create or update Phone Number record
      const phoneNumber = await tx.phoneNumber.upsert({
        where: { phoneNumberId: dto.phoneNumberId },
        create: {
          organizationId,
          whatsappAccountId: account.id,
          phoneNumberId: dto.phoneNumberId,
          displayPhoneNumber: metaData.display_phone_number || 'WhatsApp Business',
          verifiedName: metaData.verified_name || dto.name,
          qualityRating,
          messagingLimitTier,
          codeVerificationStatus: cleanVerificationStatus,
          isCoexistence: isCoexistenceFlag,
          isDefault: true,
          lastSyncedAt: new Date(),
        },
        update: {
          displayPhoneNumber: metaData.display_phone_number || 'WhatsApp Business',
          verifiedName: metaData.verified_name || dto.name,
          qualityRating,
          messagingLimitTier,
          codeVerificationStatus: cleanVerificationStatus,
          isCoexistence: isCoexistenceFlag,
          lastSyncedAt: new Date(),
        },
      });

      return {
        account: {
          id: account.id,
          wabaId: account.wabaId,
          name: account.name,
          status: account.status,
          webhookSubscribed: account.webhookSubscribed,
        },
        phoneNumber,
      };
    });
  }

  /**
   * Generate configuration for Meta Embedded Signup dialog
   */
  async getEmbeddedSignupSession(organizationId: string, isCoexistence = false) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    return {
      appId: META_CONFIG.APP_ID,
      version: META_CONFIG.GRAPH_API_VERSION,
      configId: META_CONFIG.CONFIG_ID,
      hostedEmbeddedSignupUrl: META_CONFIG.HOSTED_ES_URL,
      state: `org_${organizationId}_${Date.now()}`,
      redirectUri: `${process.env.DASHBOARD_URL || 'https://convoza.emperorsmartsolutions.com'}/dashboard/whatsapp`,
      scope: 'whatsapp_business_management,whatsapp_business_messaging',
      isCoexistence,
      featureType: isCoexistence ? 'whatsapp_business_app_onboarding' : undefined,
    };
  }

  /**
   * Handle server-side OAuth code exchange for Meta Embedded Signup
   */
  async handleEmbeddedSignupCallback(organizationId: string, dto: EmbeddedSignupCallbackDto) {
    try {
      // 1. Exchange code for access token via Graph API OAuth
      const tokenResponse = await axios.get(META_CONFIG.OAUTH_ACCESS_TOKEN_URL, {
        params: {
          client_id: META_CONFIG.APP_ID,
          client_secret: META_CONFIG.APP_SECRET,
          code: dto.code,
        },
        timeout: 10000,
      });

      const userAccessToken = tokenResponse.data.access_token;

      // 2. Resolve WABA and Phone Numbers if not provided directly
      let wabaId = dto.wabaId;
      let phoneNumberId = dto.phoneNumberId;

      if (!wabaId || !phoneNumberId) {
        // Query shared WABA accounts
        const debugTokenRes = await axios.get(`${META_CONFIG.GRAPH_API_BASE}/debug_token`, {
          params: {
            input_token: userAccessToken,
            access_token: `${META_CONFIG.APP_ID}|${META_CONFIG.APP_SECRET}`,
          },
        });
        const granularScopes = debugTokenRes.data.data.granular_scopes || [];
        const wabaScope = granularScopes.find((s: any) => s.scope === 'whatsapp_business_management');
        if (wabaScope && wabaScope.target_ids && wabaScope.target_ids.length > 0) {
          wabaId = wabaScope.target_ids[0];
        }
      }

      if (!wabaId) {
        throw new BadRequestException('Could not resolve WhatsApp Business Account from Embedded Signup');
      }

      // Query phone numbers under WABA
      const phoneRes = await axios.get(`${META_CONFIG.GRAPH_API_BASE}/${wabaId}/phone_numbers`, {
        headers: { Authorization: `Bearer ${userAccessToken}` },
      });

      const phoneList = phoneRes.data.data || [];
      if (phoneList.length === 0) {
        throw new BadRequestException('No WhatsApp phone numbers found under this WABA');
      }

      const primaryPhone = phoneNumberId
        ? phoneList.find((p: any) => p.id === phoneNumberId) || phoneList[0]
        : phoneList[0];

      // 3. Connect the account using resolved credentials (marked as EMBEDDED_SIGNUP)
      const connected = await this.connectManualAccount(
        organizationId,
        {
          name: primaryPhone.verified_name || 'Meta Connected Account',
          wabaId,
          phoneNumberId: primaryPhone.id,
          accessToken: userAccessToken,
          isCoexistence: Boolean(dto.isCoexistence),
        },
        OnboardingType.EMBEDDED_SIGNUP
      );

      return connected;
    } catch (err: any) {
      this.logger.error(`Embedded Signup exchange failed: ${err.response?.data?.error?.message || err.message}`);
      throw new BadRequestException(
        `Meta onboarding exchange failed: ${err.response?.data?.error?.message || err.message}`
      );
    }
  }

  /**
   * Get all connected WhatsApp accounts and phone numbers for organization
   */
  async getAccounts(organizationId: string) {
    const accounts = await this.prisma.whatsAppAccount.findMany({
      where: { organizationId },
      include: {
        phoneNumbers: true,
        credentials: {
          select: {
            id: true,
            createdAt: true,
            tokenExpiresAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return accounts.map((acc) => ({
      id: acc.id,
      wabaId: acc.wabaId,
      name: acc.name,
      status: acc.status,
      onboardingType: acc.onboardingType,
      webhookSubscribed: acc.webhookSubscribed,
      webhookSubscribedAt: acc.webhookSubscribedAt,
      createdAt: acc.createdAt,
      phoneNumbers: acc.phoneNumbers,
    }));
  }

  /**
   * Sync account status & phone numbers with Meta Cloud API
   */
  async syncAccount(organizationId: string, accountId: string) {
    const account = await this.prisma.whatsAppAccount.findFirst({
      where: { id: accountId, organizationId },
      include: {
        credentials: true,
        phoneNumbers: true,
      },
    });

    if (!account) {
      throw new NotFoundException('WhatsApp account not found');
    }

    if (!account.credentials) {
      throw new BadRequestException('No credentials stored for this account');
    }

    const decryptedToken = decryptSecret(account.credentials.encryptedToken);

    // Sync each phone number
    const updatedPhones = [];
    for (const phone of account.phoneNumbers) {
      try {
        const res = await axios.get(`${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}`, {
          params: {
            fields:
              'display_phone_number,verified_name,status,quality_rating,messaging_limit_tier,code_verification_status,is_on_biz_app,name_status',
          },
          headers: { Authorization: `Bearer ${decryptedToken}` },
          timeout: 8000,
        });

        const data = res.data;
        const isCoexist = Boolean(data.is_on_biz_app || phone.isCoexistence);
        const updated = await this.prisma.phoneNumber.update({
          where: { id: phone.id },
          data: {
            displayPhoneNumber: data.display_phone_number || phone.displayPhoneNumber,
            verifiedName: data.verified_name || phone.verifiedName,
            qualityRating: this.mapQualityRating(data.quality_rating),
            messagingLimitTier: this.mapMessagingTier(data.messaging_limit_tier),
            isCoexistence: isCoexist,
            codeVerificationStatus: this.resolveVerificationStatus(data, isCoexist),
            lastSyncedAt: new Date(),
          },
        });
        updatedPhones.push(updated);
      } catch (err: any) {
        this.logger.warn(`Failed to sync phone ${phone.phoneNumberId}: ${err.message}`);
        updatedPhones.push(phone);
      }
    }

    return {
      accountId: account.id,
      status: account.status,
      lastSyncedAt: new Date(),
      phoneNumbers: updatedPhones,
    };
  }

  /**
   * Disconnect WhatsApp account
   */
  async disconnectAccount(organizationId: string, accountId: string) {
    const account = await this.prisma.whatsAppAccount.findFirst({
      where: { id: accountId, organizationId },
    });

    if (!account) {
      throw new NotFoundException('WhatsApp account not found');
    }

    await this.prisma.whatsAppAccount.delete({
      where: { id: accountId },
    });

    return { success: true, message: 'WhatsApp account disconnected successfully' };
  }

  /**
   * Fetch WhatsApp Business Profile (from Meta Graph API when live token exists, merged with stored profile)
   */
  async getBusinessProfile(organizationId: string, phoneId: string) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
      include: { whatsappAccount: { include: { credentials: true } } },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    let profile: any = phone.businessProfile || {
      about: '',
      description: '',
      address: '',
      email: '',
      websites: [],
      vertical: 'OTHER',
      profilePictureUrl: '',
    };

    const encryptedToken = phone.whatsappAccount?.credentials?.encryptedToken;
    const token = encryptedToken ? decryptSecret(encryptedToken) : '';
    if (token && !token.includes('placeholder')) {
      try {
        const res = await axios.get(
          `${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}/whatsapp_business_profile`,
          {
            params: {
              fields:
                'about,address,description,email,profile_picture_url,websites,vertical',
            },
            headers: { Authorization: `Bearer ${token}` },
            timeout: 8000,
          }
        );
        const d = res.data?.data?.[0];
        if (d) {
          profile = {
            about: d.about || profile.about || '',
            description: d.description || profile.description || '',
            address: d.address || profile.address || '',
            email: d.email || profile.email || '',
            websites: d.websites || profile.websites || [],
            vertical: d.vertical || profile.vertical || 'OTHER',
            profilePictureUrl: d.profile_picture_url || '',
          };
          await this.prisma.phoneNumber.update({
            where: { id: phone.id },
            data: { businessProfile: profile },
          });
        }
      } catch (err: any) {
        this.logger.debug(`Business profile fetch fallback: ${err.message}`);
      }
    }

    return {
      phoneId: phone.id,
      phoneNumberId: phone.phoneNumberId,
      displayPhoneNumber: phone.displayPhoneNumber,
      verifiedName: phone.verifiedName,
      isCoexistence: phone.isCoexistence,
      profile,
    };
  }

  /**
   * Update WhatsApp Business Profile on Meta Graph API & persist locally
   */
  async updateBusinessProfile(
    organizationId: string,
    phoneId: string,
    dto: UpdateBusinessProfileDto
  ) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
      include: { whatsappAccount: { include: { credentials: true } } },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    const existing = (phone.businessProfile as any) || {};
    const merged = {
      about: dto.about !== undefined ? dto.about.trim() : existing.about || '',
      description:
        dto.description !== undefined ? dto.description.trim() : existing.description || '',
      address: dto.address !== undefined ? dto.address.trim() : existing.address || '',
      email: dto.email !== undefined ? dto.email.trim() : existing.email || '',
      websites: dto.websites !== undefined ? dto.websites : existing.websites || [],
      vertical: dto.vertical !== undefined ? dto.vertical : existing.vertical || 'OTHER',
    };

    const encryptedToken = phone.whatsappAccount?.credentials?.encryptedToken;
    const token = encryptedToken ? decryptSecret(encryptedToken) : '';
    if (token && !token.includes('placeholder')) {
      try {
        await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}/whatsapp_business_profile`,
          {
            messaging_product: 'whatsapp',
            ...(merged.about ? { about: merged.about.slice(0, 139) } : {}),
            ...(merged.description ? { description: merged.description.slice(0, 512) } : {}),
            ...(merged.address ? { address: merged.address.slice(0, 256) } : {}),
            ...(merged.email ? { email: merged.email } : {}),
            ...(Array.isArray(merged.websites) ? { websites: merged.websites.slice(0, 2) } : {}),
            ...(merged.vertical ? { vertical: merged.vertical } : {}),
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
      } catch (err: any) {
        const msg = err.response?.data?.error?.message || err.message;
        throw new BadRequestException(`Meta Business Profile update failed: ${msg}`);
      }
    }

    await this.prisma.phoneNumber.update({
      where: { id: phone.id },
      data: { businessProfile: merged },
    });

    return {
      phoneId: phone.id,
      phoneNumberId: phone.phoneNumberId,
      profile: merged,
    };
  }

  async getQrCodes(organizationId: string, phoneId: string) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    return this.prisma.qrCodeLink.findMany({
      where: { organizationId, phoneNumberId: phone.phoneNumberId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createQrCode(organizationId: string, phoneId: string, dto: CreateQrCodeDto) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ id: phoneId }, { phoneNumberId: phoneId }],
      },
      include: { whatsappAccount: { include: { credentials: true } } },
    });
    if (!phone) {
      throw new NotFoundException('WhatsApp phone number not found');
    }

    const prefilled = dto.prefilledMessage.trim();
    const digits = phone.displayPhoneNumber.replace(/[^\d]/g, '');
    let code = crypto.randomBytes(4).toString('hex').toUpperCase();
    let deepLinkUrl = `https://wa.me/${digits}?text=${encodeURIComponent(prefilled)}`;
    let qrImageUrl: string | null = null;
    let metaQrCodeId: string | null = null;

    const encryptedToken = phone.whatsappAccount?.credentials?.encryptedToken;
    const token = encryptedToken ? decryptSecret(encryptedToken) : '';
    if (token && !token.includes('placeholder')) {
      try {
        const res = await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${phone.phoneNumberId}/message_qrdls`,
          {
            prefilled_message: prefilled,
            generate_qr_image: 'SVG',
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        if (res.data?.code) {
          code = res.data.code;
          metaQrCodeId = res.data.code;
        }
        if (res.data?.deep_link_url) deepLinkUrl = res.data.deep_link_url;
        if (res.data?.qr_image_url) qrImageUrl = res.data.qr_image_url;
      } catch (err: any) {
        this.logger.debug(`Meta message_qrdls fallback to wa.me deep link: ${err.message}`);
      }
    }

    return this.prisma.qrCodeLink.create({
      data: {
        organizationId,
        phoneNumberId: phone.phoneNumberId,
        metaQrCodeId,
        code,
        prefilledMessage: prefilled,
        deepLinkUrl,
        qrImageUrl,
      },
    });
  }

  async deleteQrCode(organizationId: string, phoneId: string, qrId: string) {
    const existing = await this.prisma.qrCodeLink.findFirst({
      where: { id: qrId, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('QR code not found');
    }
    await this.prisma.qrCodeLink.delete({ where: { id: qrId } });
    return { success: true };
  }

  private mapQualityRating(rating?: string): QualityRating {
    switch (rating?.toUpperCase()) {
      case 'GREEN':
        return QualityRating.GREEN;
      case 'YELLOW':
        return QualityRating.YELLOW;
      case 'RED':
        return QualityRating.RED;
      default:
        return QualityRating.UNKNOWN;
    }
  }

  private mapMessagingTier(tier?: string): MessagingTier {
    switch (tier?.toUpperCase()) {
      case 'TIER_50':
        return MessagingTier.TIER_50;
      case 'TIER_250':
        return MessagingTier.TIER_250;
      case 'TIER_1K':
        return MessagingTier.TIER_1K;
      case 'TIER_10K':
        return MessagingTier.TIER_10K;
      case 'TIER_100K':
        return MessagingTier.TIER_100K;
      case 'TIER_UNLIMITED':
        return MessagingTier.TIER_UNLIMITED;
      default:
        return MessagingTier.TIER_1K;
    }
  }
}


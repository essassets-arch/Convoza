import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { SpamShieldService } from '../../common/services/spam-shield.service';
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  CreateFromLibraryDto,
} from './dto/template.dto';
import { validateTemplateName, validateTemplateComponents } from '@convoza/validation';
import { decryptSecret, META_CONFIG } from '@convoza/configuration';
import {
  TemplateStatus,
  TemplateCategory,
  MetaLibraryTemplatePreset,
} from '@convoza/shared-types';

const CURATED_META_LIBRARY_PRESETS: MetaLibraryTemplatePreset[] = [
  {
    name: 'order_confirmation_utility_v1',
    topic: 'ORDER_MANAGEMENT',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Order Confirmed',
    body: 'Hi {{1}}, thank you for shopping with us! Your order {{2}} for ₹{{3}} is confirmed and being prepared for dispatch.',
    buttons: [{ type: 'URL', text: 'View Order', url: 'https://example.com/orders/{{1}}' }],
    useCase: 'Instant e-commerce order receipt',
  },
  {
    name: 'shipment_tracking_alert_v1',
    topic: 'SHIPPING_UPDATE',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Package Out for Delivery',
    body: 'Hello {{1}}, your shipment for order {{2}} has been dispatched via {{3}}. Track live delivery status below.',
    buttons: [{ type: 'URL', text: 'Track Shipment', url: 'https://example.com/track/{{1}}' }],
    useCase: 'Courier dispatch & tracking link',
  },
  {
    name: 'cod_order_verification_v1',
    topic: 'ORDER_MANAGEMENT',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Confirm COD Order',
    body: 'Hello {{1}}, you placed a Cash-on-Delivery order {{2}} worth ₹{{3}}. Please tap Confirm below so we can ship your order today.',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Confirm Order' },
      { type: 'QUICK_REPLY', text: 'Cancel Order' },
    ],
    useCase: 'Reduces D2C Cash-on-Delivery RTO by 34%',
  },
  {
    name: 'gst_invoice_dispatch_v1',
    topic: 'PAYMENTS_BILLING',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Tax Invoice Generated',
    body: 'Dear {{1}}, GST Invoice {{2}} of ₹{{3}} has been generated for your account. Please review the attached invoice or contact accounts for assistance.',
    buttons: [{ type: 'QUICK_REPLY', text: 'Download Copy' }],
    useCase: 'Miracle ERP / Tally automated GST invoice alert',
  },
  {
    name: 'payment_reminder_due_v1',
    topic: 'PAYMENTS_BILLING',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Payment Reminder',
    body: 'Hello {{1}}, this is a friendly reminder that invoice {{2}} for ₹{{3}} is due on {{4}}. Complete payment securely via UPI or card.',
    buttons: [{ type: 'URL', text: 'Pay Now', url: 'https://example.com/pay/{{1}}' }],
    useCase: 'B2B ledger & subscription renewal reminder',
  },
  {
    name: 'appointment_booking_reminder_v1',
    topic: 'APPOINTMENTS',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Appointment Reminder',
    body: 'Hi {{1}}, your appointment with {{2}} is scheduled for {{3}} at {{4}}. Reply below if you need to reschedule.',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Confirm Visit' },
      { type: 'QUICK_REPLY', text: 'Reschedule' },
    ],
    useCase: 'Clinics, salons, real estate site visits & demos',
  },
  {
    name: 'one_time_passcode_auth_v1',
    topic: 'AUTHENTICATION',
    category: TemplateCategory.AUTHENTICATION,
    language: 'en_US',
    body: '{{1}} is your verification code. For your security, do not share this code.',
    buttons: [{ type: 'OTP', text: 'Copy code' }],
    useCase: '1-Tap Autofill login & transaction security OTP',
  },
  {
    name: 'abandoned_cart_nudge_v1',
    topic: 'ECOMMERCE_RECOVERY',
    category: TemplateCategory.MARKETING,
    language: 'en_US',
    header: 'Items Waiting in Your Cart',
    body: 'Hi {{1}}, you left {{2}} in your cart! Complete your order within the next 4 hours using code {{3}} for priority dispatch.',
    buttons: [
      { type: 'URL', text: 'Complete Checkout', url: 'https://example.com/cart/{{1}}' },
      { type: 'QUICK_REPLY', text: 'STOP' },
    ],
    useCase: 'Shopify & WooCommerce abandoned checkout recovery',
  },
  {
    name: 'indiamart_b2b_inquiry_reply_v1',
    topic: 'LEAD_FOLLOWUP',
    category: TemplateCategory.UTILITY,
    language: 'en_US',
    header: 'Quotation & Product Details',
    body: 'Hello {{1}}, thank you for your inquiry regarding {{2}}. Our sales engineer {{3}} has prepared your specification sheet and wholesale price list.',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Share Price List' },
      { type: 'QUICK_REPLY', text: 'Request Call' },
    ],
    useCase: 'Instant IndiaMART & website lead response',
  },
  {
    name: 'festive_flash_offer_v1',
    topic: 'PROMOTIONS',
    category: TemplateCategory.MARKETING,
    language: 'en_US',
    header: 'VIP Early Access Live',
    body: 'Hello {{1}}! Enjoy flat {{2}}% OFF across our new collection until {{3}}. Use code {{4}} at checkout.',
    buttons: [
      { type: 'URL', text: 'Shop Collection', url: 'https://example.com/sale' },
      { type: 'QUICK_REPLY', text: 'STOP' },
    ],
    useCase: 'High-converting seasonal & festive broadcast',
  },
];

@Injectable()
export class TemplatesService {
  private readonly logger = new Logger(TemplatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly spamShield: SpamShieldService
  ) {}

  async getTemplates(
    organizationId: string,
    query: {
      page?: number;
      limit?: number;
      search?: string;
      category?: string;
      status?: string;
      whatsappAccountId?: string;
    }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = { organizationId };

    if (query.whatsappAccountId) {
      where.whatsappAccountId = query.whatsappAccountId;
    }

    if (query.category) {
      where.category = query.category as TemplateCategory;
    }

    if (query.status) {
      where.status = query.status as TemplateStatus;
    }

    if (query.search) {
      where.name = { contains: query.search.toLowerCase() };
    }

    const [total, items] = await Promise.all([
      this.prisma.template.count({ where }),
      this.prisma.template.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          whatsappAccount: {
            select: {
              id: true,
              name: true,
              wabaId: true,
            },
          },
        },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getTemplateById(organizationId: string, id: string) {
    const template = await this.prisma.template.findFirst({
      where: { id, organizationId },
      include: {
        whatsappAccount: {
          select: {
            id: true,
            name: true,
            wabaId: true,
          },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return template;
  }

  async createTemplate(organizationId: string, dto: CreateTemplateDto) {
    // 1. Validate template name
    const nameValidation = validateTemplateName(dto.name);
    if (!nameValidation.isValid) {
      throw new BadRequestException(nameValidation.errors.join(', '));
    }

    // 2. Validate template components (allow CAROUSEL / LIMITED_TIME_OFFER rich components alongside standard components)
    const hasRichComponent = (dto.components || []).some((c: any) =>
      ['CAROUSEL', 'LIMITED_TIME_OFFER'].includes(String(c?.type || '').toUpperCase())
    );
    if (!hasRichComponent) {
      const componentsValidation = validateTemplateComponents(dto.components, dto.category);
      if (!componentsValidation.isValid) {
        throw new BadRequestException(componentsValidation.errors.join(' '));
      }
    }

    // 2b. Anti-Spam Shield scan
    await this.spamShield.assertCleanContent({
      organizationId,
      source: 'TEMPLATE',
      textPayloads: [dto.name, JSON.stringify(dto.components || [])],
    });

    // 3. Verify WhatsApp account exists and belongs to organization (or pick active connected account)
    let account = dto.whatsappAccountId
      ? await this.prisma.whatsAppAccount.findFirst({
          where: { id: dto.whatsappAccountId, organizationId },
        })
      : null;

    if (!account) {
      account = await this.prisma.whatsAppAccount.findFirst({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (!account) {
      throw new NotFoundException('No connected WhatsApp Business Account (WABA) found in this organization. Connect a WABA first.');
    }

    // 4. Check for duplicate template name in this language
    const existing = await this.prisma.template.findFirst({
      where: {
        organizationId,
        name: nameValidation.data!,
        language: dto.language || 'en_US',
      },
    });

    if (existing) {
      throw new ConflictException(
        `Template with name "${nameValidation.data}" and language "${dto.language}" already exists`
      );
    }

    const created = await this.prisma.template.create({
      data: {
        organizationId,
        whatsappAccountId: account.id,
        name: nameValidation.data!,
        language: dto.language || 'en_US',
        category: dto.category,
        status: TemplateStatus.DRAFT,
        components: dto.components as any,
      },
    });

    if (dto.submitImmediately) {
      const submitted = await this.submitToMeta(organizationId, created.id);
      return submitted.template;
    }

    return created;
  }

  async updateTemplate(organizationId: string, id: string, dto: UpdateTemplateDto) {
    const template = await this.prisma.template.findFirst({
      where: { id, organizationId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (template.status === TemplateStatus.APPROVED || template.status === TemplateStatus.PENDING) {
      throw new BadRequestException('Cannot edit a template that is already pending or approved by Meta');
    }

    const nextCategory = dto.category || template.category;
    if (dto.components) {
      const hasRichComponent = dto.components.some((c: any) =>
        ['CAROUSEL', 'LIMITED_TIME_OFFER'].includes(String(c?.type || '').toUpperCase())
      );
      if (!hasRichComponent) {
        const compValidation = validateTemplateComponents(dto.components, nextCategory);
        if (!compValidation.isValid) {
          throw new BadRequestException(compValidation.errors.join(' '));
        }
      }
    }

    const updated = await this.prisma.template.update({
      where: { id },
      data: {
        ...(dto.category && { category: dto.category }),
        ...(dto.components && { components: dto.components as any }),
        status: TemplateStatus.DRAFT,
        rejectionReason: null,
      },
    });

    if (dto.submitImmediately) {
      const submitted = await this.submitToMeta(organizationId, updated.id);
      return submitted.template;
    }

    return updated;
  }

  async deleteTemplate(organizationId: string, id: string) {
    const template = await this.prisma.template.findFirst({
      where: { id, organizationId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.prisma.template.delete({
      where: { id },
    });

    return { success: true, message: 'Template deleted' };
  }

  /**
   * Submit template to Meta Cloud API for official approval
   */
  async submitToMeta(organizationId: string, id: string) {
    const template = await this.prisma.template.findFirst({
      where: { id, organizationId },
      include: {
        whatsappAccount: {
          include: { credentials: true },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (!template.whatsappAccount.credentials) {
      throw new BadRequestException(
        'WhatsApp account access token is missing. Please connect your Meta WABA credentials under WhatsApp Numbers first.'
      );
    }

    const rawComponents = (template.components as any[]) || [];
    const hasRichComponent = rawComponents.some((c: any) =>
      ['CAROUSEL', 'LIMITED_TIME_OFFER'].includes(String(c?.type || '').toUpperCase())
    );
    if (!hasRichComponent) {
      const preCheck = validateTemplateComponents(rawComponents, template.category);
      if (!preCheck.isValid) {
        throw new BadRequestException(preCheck.errors.join(' '));
      }
    }

    const decryptedToken = decryptSecret(template.whatsappAccount.credentials.encryptedToken);
    const metaComponents = this.buildMetaSubmissionComponents(
      template.category,
      rawComponents
    );

    try {
      // Format payload according to Meta WhatsApp Business API v20.0 specification
      const metaPayload = {
        name: template.name,
        category: template.category,
        language: template.language,
        components: metaComponents,
      };

      const res = await axios.post(
        `${META_CONFIG.GRAPH_API_BASE}/${template.whatsappAccount.wabaId}/message_templates`,
        metaPayload,
        {
          headers: {
            Authorization: `Bearer ${decryptedToken}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      );

      const metaTemplateId = res.data?.id;
      const metaStatus = res.data?.status || 'PENDING';

      const updated = await this.prisma.template.update({
        where: { id },
        data: {
          metaTemplateId,
          status: this.mapMetaStatus(metaStatus),
          rejectionReason: null,
        },
      });

      return {
        success: true,
        template: updated,
        metaResponse: res.data,
      };
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.error?.error_user_msg ||
        err.response?.data?.error?.message ||
        err.message;
      this.logger.error(`Meta template submission failed: ${errorMsg}`);

      // Keep template editable with diagnostic reason
      await this.prisma.template.update({
        where: { id },
        data: {
          status: TemplateStatus.REJECTED,
          rejectionReason: errorMsg,
        },
      });

      throw new BadRequestException(`Meta Graph API error: ${errorMsg}`);
    }
  }

  /**
   * Sync all templates under the WABA (or all connected WABAs) from Meta Cloud API
   */
  async syncTemplates(organizationId: string, whatsappAccountId?: string) {
    const accounts = whatsappAccountId
      ? await this.prisma.whatsAppAccount.findMany({
          where: { id: whatsappAccountId, organizationId },
          include: { credentials: true },
        })
      : await this.prisma.whatsAppAccount.findMany({
          where: { organizationId },
          include: { credentials: true },
        });

    const accountsWithCreds = accounts.filter((a) => a.credentials?.encryptedToken);
    if (accountsWithCreds.length === 0) {
      throw new BadRequestException(
        'No WhatsApp Business Account with live Meta credentials found. Connect your WABA in WhatsApp Numbers first.'
      );
    }

    const updatedList = [];

    for (const account of accountsWithCreds) {
      const decryptedToken = decryptSecret(account.credentials!.encryptedToken);

      try {
        let nextUrl: string | null = `${META_CONFIG.GRAPH_API_BASE}/${account.wabaId}/message_templates`;
        let pagesFetched = 0;

        while (nextUrl && pagesFetched < 10) {
          const res: any = await axios.get(nextUrl, {
            headers: { Authorization: `Bearer ${decryptedToken}` },
            params: pagesFetched === 0 ? { limit: 100 } : undefined,
            timeout: 15000,
          });

          const metaTemplates = res.data?.data || [];

          for (const mt of metaTemplates) {
            const localStatus = this.mapMetaStatus(mt.status);
            const mappedCategory = this.mapMetaCategory(mt.category);

            const upserted = await this.prisma.template.upsert({
              where: {
                organizationId_name_language: {
                  organizationId,
                  name: mt.name,
                  language: mt.language,
                },
              },
              create: {
                organizationId,
                whatsappAccountId: account.id,
                name: mt.name,
                language: mt.language,
                category: mappedCategory,
                status: localStatus,
                metaTemplateId: mt.id,
                components: mt.components || [],
                rejectionReason:
                  mt.rejected_reason && mt.rejected_reason !== 'NONE' ? mt.rejected_reason : null,
              },
              update: {
                whatsappAccountId: account.id,
                category: mappedCategory,
                status: localStatus,
                metaTemplateId: mt.id,
                components: mt.components || [],
                rejectionReason:
                  mt.rejected_reason && mt.rejected_reason !== 'NONE' ? mt.rejected_reason : null,
              },
            });
            updatedList.push(upserted);
          }

          nextUrl = typeof res.data?.paging?.next === 'string' ? res.data.paging.next : null;
          pagesFetched++;
        }
      } catch (err: any) {
        const msg = err.response?.data?.error?.message || err.message;
        throw new BadRequestException(`Failed to sync templates from Meta: ${msg}`);
      }
    }

    return {
      syncedCount: updatedList.length,
      templates: updatedList,
    };
  }

  /**
   * Fetch Meta's official Pre-Approved Template Library (GET /message_template_library)
   * merged with WA IGNITE's curated India/UAE B2B & D2C instant-ready presets.
   */
  async getMetaTemplateLibrary(
    organizationId: string,
    query: { search?: string; topic?: string; language?: string }
  ) {
    const search = (query.search || '').trim().toLowerCase();
    const topic = (query.topic || '').trim().toUpperCase();
    const rawLang = (query.language || '').trim();
    // Default to en_US when no language filter is explicitly chosen, unless "ALL" is requested
    const effectiveLanguage =
      rawLang.toUpperCase() === 'ALL' ? '' : rawLang || 'en_US';

    let liveMetaItems: any[] = [];
    const account = await this.prisma.whatsAppAccount.findFirst({
      where: { organizationId },
      include: { credentials: true },
      orderBy: { createdAt: 'desc' },
    });

    if (account?.credentials?.encryptedToken) {
      const token = decryptSecret(account.credentials.encryptedToken);
      if (token && !token.includes('placeholder')) {
        try {
          const isCategoryTopic = ['UTILITY', 'AUTHENTICATION', 'MARKETING'].includes(topic);
          const res = await axios.get(
            `${META_CONFIG.GRAPH_API_BASE}/message_template_library`,
            {
              headers: { Authorization: `Bearer ${token}` },
              params: {
                ...(search ? { name_or_content: search } : {}),
                ...(effectiveLanguage ? { language: effectiveLanguage } : {}),
                ...(topic && topic !== 'ALL' && !isCategoryTopic ? { topic } : {}),
                limit: 40,
              },
              timeout: 8000,
            }
          );
          liveMetaItems = (res.data?.data || [])
            .map((item: any) => ({
              id: item.id,
              name: item.name,
              topic: item.topic || 'UTILITY',
              category: this.mapMetaCategory(item.category || 'UTILITY'),
              language: item.language || effectiveLanguage || 'en_US',
              header: item.header || undefined,
              body: typeof item.body === 'string' ? item.body.trim() : '',
              bodyParams: Array.isArray(item.body_params) ? item.body_params : [],
              buttons: Array.isArray(item.buttons) ? item.buttons : [],
              useCase: item.usecase
                ? String(item.usecase).replace(/_/g, ' ')
                : 'Official Meta Pre-Approved Library Template',
              source: 'META_API' as const,
            }))
            .filter((item: any) => {
              if (
                topic &&
                topic !== 'ALL' &&
                String(item.topic).toUpperCase() !== topic &&
                String(item.category).toUpperCase() !== topic
              ) {
                return false;
              }
              if (
                search &&
                !`${item.name} ${item.header || ''} ${item.body} ${item.useCase} ${item.topic}`
                  .toLowerCase()
                  .includes(search)
              ) {
                return false;
              }
              return true;
            });
        } catch (err: any) {
          this.logger.debug(`Meta Template Library API fallback to presets: ${err.message}`);
        }
      }
    }

    const presets = CURATED_META_LIBRARY_PRESETS.filter((p) => {
      if (topic && topic !== 'ALL' && p.topic !== topic && p.category !== topic) return false;
      if (effectiveLanguage && p.language !== effectiveLanguage) return false;
      if (
        search &&
        !`${p.name} ${p.header || ''} ${p.body} ${p.useCase} ${p.topic}`
          .toLowerCase()
          .includes(search)
      ) {
        return false;
      }
      return true;
    }).map((p) => ({ ...p, source: 'CURATED_PRESET' as const }));

    const seen = new Set<string>();
    const merged = [...liveMetaItems, ...presets].filter((item) => {
      const key = `${item.name}::${item.language}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return {
      items: merged,
    };
  }

  /**
   * Create a template directly from Meta's Official Pre-Approved Library (true Instant Approval
   * via `library_template_name`) or from a curated WA IGNITE ready-to-submit preset.
   */
  async createFromMetaLibrary(organizationId: string, dto: CreateFromLibraryDto) {
    const preset = CURATED_META_LIBRARY_PRESETS.find(
      (p) => p.name === dto.libraryTemplateName
    );
    const isOfficialMetaLibrary = dto.source === 'META_API' || !preset;

    const rawName = (
      dto.customName?.trim() ||
      `${dto.libraryTemplateName}_${Math.floor(100 + Math.random() * 900)}`
    )
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');

    const nameValidation = validateTemplateName(rawName);
    if (!nameValidation.isValid) {
      throw new BadRequestException(nameValidation.errors.join(' '));
    }

    const category = dto.category || preset?.category || TemplateCategory.UTILITY;
    const language = dto.language || preset?.language || 'en_US';

    // Resolve target WABA + encrypted Meta credentials
    let account = dto.whatsappAccountId
      ? await this.prisma.whatsAppAccount.findFirst({
          where: { id: dto.whatsappAccountId, organizationId },
          include: { credentials: true },
        })
      : null;

    if (!account) {
      account = await this.prisma.whatsAppAccount.findFirst({
        where: { organizationId },
        include: { credentials: true },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (!account) {
      throw new NotFoundException(
        'No connected WhatsApp Business Account (WABA) found in this organization. Connect a WhatsApp number first.'
      );
    }

    const existing = await this.prisma.template.findFirst({
      where: {
        organizationId,
        name: nameValidation.data!,
        language,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Template with name "${nameValidation.data}" and language "${language}" already exists.`
      );
    }

    // PATH A: Official Meta Template Library -> use Meta's `library_template_name` Instant Approval API
    if (isOfficialMetaLibrary) {
      if (!account.credentials?.encryptedToken) {
        throw new BadRequestException(
          'WhatsApp account access token is missing. Please reconnect your WhatsApp number first.'
        );
      }

      const decryptedToken = decryptSecret(account.credentials.encryptedToken);
      const rawButtons =
        Array.isArray(dto.buttonInputs) && dto.buttonInputs.length > 0
          ? dto.buttonInputs
          : Array.isArray(dto.buttons)
          ? dto.buttons
          : [];

      const libraryButtonInputs: any[] = [];
      for (const btn of rawButtons) {
        const bType = String(btn?.type || '').toUpperCase();
        if (bType === 'URL') {
          const rawUrl = String(btn?.url || '').trim();
          if (rawUrl) {
            const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
            if (normalizedUrl.includes('{{')) {
              libraryButtonInputs.push({
                type: 'URL',
                url: {
                  base_url: normalizedUrl,
                  url_suffix_example: normalizedUrl.replace(/\{\{\d+\}\}/g, '12345'),
                },
              });
            } else {
              libraryButtonInputs.push({
                type: 'URL',
                url: {
                  base_url: normalizedUrl,
                },
              });
            }
          }
        } else if (bType === 'PHONE_NUMBER') {
          const rawPhone = String(btn?.phoneNumber || btn?.phone_number || '').trim();
          if (rawPhone) {
            libraryButtonInputs.push({
              type: 'PHONE_NUMBER',
              phone_number: rawPhone,
            });
          }
        }
      }

      const metaPayload: Record<string, any> = {
        name: nameValidation.data!,
        category,
        language,
        library_template_name: dto.libraryTemplateName,
      };
      if (libraryButtonInputs.length > 0) {
        metaPayload.library_template_button_inputs = libraryButtonInputs;
      }

      try {
        const res = await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${account.wabaId}/message_templates`,
          metaPayload,
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 15000,
          }
        );

        const metaTemplateId: string | undefined = res.data?.id;
        let metaStatus: string = res.data?.status || 'APPROVED';
        let finalComponents: any[] = [];

        // Fetch exact approved components directly from Meta so preview matches 100%
        if (metaTemplateId) {
          try {
            const detailRes = await axios.get(
              `${META_CONFIG.GRAPH_API_BASE}/${metaTemplateId}`,
              {
                headers: { Authorization: `Bearer ${decryptedToken}` },
                params: { fields: 'id,name,status,category,language,components' },
                timeout: 8000,
              }
            );
            if (Array.isArray(detailRes.data?.components) && detailRes.data.components.length > 0) {
              finalComponents = detailRes.data.components;
            }
            if (detailRes.data?.status) {
              metaStatus = detailRes.data.status;
            }
          } catch (fetchErr: any) {
            this.logger.warn(
              `Created Meta library template ${metaTemplateId} but could not fetch components: ${fetchErr.message}`
            );
          }
        }

        // Fallback to real library template preview fields (NEVER a broken placeholder body)
        if (finalComponents.length === 0) {
          if (dto.headerText?.trim() && category !== TemplateCategory.AUTHENTICATION) {
            finalComponents.push({
              type: 'HEADER',
              format: 'TEXT',
              text: dto.headerText.trim(),
            });
          }
          if (dto.bodyText?.trim()) {
            finalComponents.push({
              type: 'BODY',
              text: dto.bodyText.trim(),
              ...(Array.isArray(dto.bodyParams) && dto.bodyParams.length > 0
                ? { example: { body_text: [dto.bodyParams] } }
                : {}),
            });
          }
          if (rawButtons.length > 0 && category !== TemplateCategory.AUTHENTICATION) {
            finalComponents.push({
              type: 'BUTTONS',
              buttons: rawButtons,
            });
          }
        }

        return this.prisma.template.create({
          data: {
            organizationId,
            whatsappAccountId: account.id,
            name: nameValidation.data!,
            language,
            category,
            status: this.mapMetaStatus(metaStatus),
            metaTemplateId: metaTemplateId || null,
            components: finalComponents as any,
            rejectionReason: null,
          },
        });
      } catch (err: any) {
        const errorMsg =
          err.response?.data?.error?.error_user_msg ||
          err.response?.data?.error?.message ||
          err.message;
        this.logger.error(
          `Meta Library adoption failed for "${dto.libraryTemplateName}": ${errorMsg}`
        );
        throw new BadRequestException(`Meta Template Library error: ${errorMsg}`);
      }
    }

    // PATH B: Curated WA IGNITE Preset -> build real preset components with user button overrides
    const bodyText = dto.bodyText?.trim() || preset!.body;
    const components: any[] = [];
    const headerStr = dto.headerText?.trim() || preset!.header;
    if (headerStr && category !== TemplateCategory.AUTHENTICATION) {
      components.push({ type: 'HEADER', format: 'TEXT', text: headerStr });
    }

    const bodyVars = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
    components.push({
      type: 'BODY',
      text: bodyText,
      ...(bodyVars.length > 0 && Array.isArray(dto.bodyParams) && dto.bodyParams.length > 0
        ? { example: { body_text: [dto.bodyParams.slice(0, bodyVars.length)] } }
        : {}),
    });

    const baseButtons = dto.buttons || preset!.buttons || [];
    const mergedButtons = baseButtons.map((b: any, idx: number) => {
      const override = Array.isArray(dto.buttonInputs) ? dto.buttonInputs[idx] : undefined;
      if (String(b?.type || '').toUpperCase() === 'URL' && override?.url?.trim()) {
        const rawUrl = override.url.trim();
        return {
          ...b,
          url: /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`,
        };
      }
      if (String(b?.type || '').toUpperCase() === 'PHONE_NUMBER' && override?.phoneNumber?.trim()) {
        return {
          ...b,
          phone_number: override.phoneNumber.trim(),
        };
      }
      return b;
    });

    if (mergedButtons.length > 0 && category !== TemplateCategory.AUTHENTICATION) {
      components.push({ type: 'BUTTONS', buttons: mergedButtons });
    }

    return this.createTemplate(organizationId, {
      whatsappAccountId: account.id,
      name: nameValidation.data!,
      language,
      category,
      components,
      submitImmediately: dto.submitImmediately ?? true,
    });
  }

  /**
   * Ensure components conform to Meta Graph API v20.0 submission rules,
   * including AUTHENTICATION preset format and required `example` values for {{1}} variables.
   */
  private buildMetaSubmissionComponents(category: string, rawComponents: any[]): any[] {
    if (category === TemplateCategory.AUTHENTICATION) {
      return [
        {
          type: 'BODY',
          add_security_recommendation: true,
        },
        {
          type: 'FOOTER',
          code_expiration_minutes: 10,
        },
        {
          type: 'BUTTONS',
          buttons: [
            {
              type: 'OTP',
              otp_type: 'COPY_CODE',
              text: 'Copy code',
            },
          ],
        },
      ];
    }

    return rawComponents.map((comp) => {
      const type = (comp.type || '').toUpperCase();

      if (type === 'HEADER') {
        const format = (comp.format || 'TEXT').toUpperCase();
        if (format === 'TEXT' && typeof comp.text === 'string') {
          const vars = comp.text.match(/\{\{(\d+)\}\}/g);
          if (vars && vars.length > 0 && !comp.example?.header_text) {
            return {
              type: 'HEADER',
              format: 'TEXT',
              text: comp.text,
              example: { header_text: ['ORD-1024'] },
            };
          }
          return {
            type: 'HEADER',
            format: 'TEXT',
            text: comp.text,
            ...(comp.example ? { example: comp.example } : {}),
          };
        }
        return comp;
      }

      if (type === 'BODY' && typeof comp.text === 'string') {
        const vars = Array.from(new Set(comp.text.match(/\{\{(\d+)\}\}/g) || []));
        if (vars.length > 0 && !comp.example?.body_text) {
          const sampleRow = vars.map((_, idx) =>
            idx === 0 ? 'Aarav' : idx === 1 ? 'ORD-4820' : `Sample${idx + 1}`
          );
          return {
            type: 'BODY',
            text: comp.text,
            example: { body_text: [sampleRow] },
          };
        }
        return {
          type: 'BODY',
          text: comp.text,
          ...(comp.example ? { example: comp.example } : {}),
        };
      }

      if (type === 'FOOTER' && typeof comp.text === 'string') {
        return { type: 'FOOTER', text: comp.text };
      }

      if (type === 'BUTTONS' && Array.isArray(comp.buttons)) {
        const formattedButtons = comp.buttons.map((b: any) => {
          const bType = (b.type || '').toUpperCase();
          if (bType === 'URL' && typeof b.url === 'string') {
            if (b.url.includes('{{') && !b.example) {
              return {
                type: 'URL',
                text: b.text,
                url: b.url,
                example: [b.url.replace(/\{\{\d+\}\}/g, 'track123')],
              };
            }
            return {
              type: 'URL',
              text: b.text,
              url: b.url,
              ...(b.example ? { example: b.example } : {}),
            };
          }
          if (bType === 'PHONE_NUMBER') {
            return {
              type: 'PHONE_NUMBER',
              text: b.text,
              phone_number: b.phoneNumber || b.phone_number,
            };
          }
          if (bType === 'COPY_CODE') {
            return {
              type: 'COPY_CODE',
              example: b.example || 'SAVE20',
            };
          }
          if (bType === 'OTP') {
            return {
              type: 'OTP',
              otp_type: b.otp_type || 'COPY_CODE',
              text: b.text || 'Copy code',
            };
          }
          return { type: 'QUICK_REPLY', text: b.text };
        });
        return { type: 'BUTTONS', buttons: formattedButtons };
      }

      if (type === 'LIMITED_TIME_OFFER') {
        return {
          type: 'LIMITED_TIME_OFFER',
          limited_time_offer: {
            text: (comp.text || 'Limited time offer!').slice(0, 16),
            has_expiration: true,
          },
        };
      }

      if (type === 'CAROUSEL' && Array.isArray(comp.cards)) {
        return {
          type: 'CAROUSEL',
          cards: comp.cards,
        };
      }

      return comp;
    });
  }

  private mapMetaStatus(status?: string): TemplateStatus {
    switch (status?.toUpperCase()) {
      case 'APPROVED':
        return TemplateStatus.APPROVED;
      case 'REJECTED':
        return TemplateStatus.REJECTED;
      case 'PENDING':
        return TemplateStatus.PENDING;
      case 'PAUSED':
        return TemplateStatus.PAUSED;
      case 'DISABLED':
        return TemplateStatus.DISABLED;
      default:
        return TemplateStatus.PENDING;
    }
  }

  private mapMetaCategory(category?: string): TemplateCategory {
    switch (category?.toUpperCase()) {
      case 'UTILITY':
        return TemplateCategory.UTILITY;
      case 'AUTHENTICATION':
        return TemplateCategory.AUTHENTICATION;
      case 'MARKETING':
      default:
        return TemplateCategory.MARKETING;
    }
  }
}


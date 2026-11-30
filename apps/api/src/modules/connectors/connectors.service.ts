import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { InboxGateway } from '../inbox/inbox.gateway';
import {
  CreateConnectorDto,
  UpdateConnectorDto,
  TestConnectorDto,
} from './dto/connectors.dto';
import {
  encryptSecret,
  decryptSecret,
  verifyShopifySignature,
  verifyRazorpaySignature,
  META_CONFIG,
  buildMetaMessagePayload,
} from '@convoza/configuration';
import { normalizeE164 } from '@convoza/validation';
import {
  ConnectorProvider,
  MessageDirection,
  MessageStatus,
  MessageType,
  ConversationStatus,
} from '@convoza/shared-types';

@Injectable()
export class ConnectorsService {
  private readonly logger = new Logger(ConnectorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inboxGateway: InboxGateway
  ) {}

  private buildWebhookUrl(token: string) {
    const base = (
      process.env.PUBLIC_API_URL ||
      process.env.DASHBOARD_URL ||
      'https://convoza.emperorsmartsolutions.com'
    ).replace(/\/$/, '');
    return `${base}/api/v1/webhooks/connectors/${token}`;
  }

  async getConnectors(organizationId: string) {
    const list = await this.prisma.integrationConnector.findMany({
      where: { organizationId },
      include: {
        phoneNumber: {
          select: { id: true, phoneNumberId: true, displayPhoneNumber: true, verifiedName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return list.map((c) => ({
      id: c.id,
      organizationId: c.organizationId,
      phoneNumberId: c.phoneNumberId,
      phoneNumber: c.phoneNumber,
      provider: c.provider,
      name: c.name,
      webhookToken: c.webhookToken,
      webhookUrl: this.buildWebhookUrl(c.webhookToken),
      hasSecret: Boolean(c.encryptedSecret),
      templateId: c.templateId,
      config: c.config,
      isActive: c.isActive,
      eventsCount: c.eventsCount,
      lastTriggeredAt: c.lastTriggeredAt,
      lastError: c.lastError,
      createdAt: c.createdAt,
    }));
  }

  async createConnector(organizationId: string, dto: CreateConnectorDto) {
    const phone = await this.prisma.phoneNumber.findFirst({
      where: {
        organizationId,
        OR: [{ phoneNumberId: dto.phoneNumberId }, { id: dto.phoneNumberId }],
      },
    });
    if (!phone) {
      throw new BadRequestException('Selected WhatsApp phone number does not belong to this workspace');
    }

    const webhookToken = `cvz_wh_${crypto.randomBytes(16).toString('hex')}`;
    const created = await this.prisma.integrationConnector.create({
      data: {
        organizationId,
        phoneNumberId: phone.phoneNumberId,
        provider: dto.provider,
        name: dto.name.trim(),
        webhookToken,
        encryptedSecret: dto.secret?.trim() ? encryptSecret(dto.secret.trim()) : null,
        templateId: dto.templateId || null,
        config: (dto.config || {}) as any,
      },
    });

    return {
      ...created,
      encryptedSecret: undefined,
      hasSecret: Boolean(created.encryptedSecret),
      webhookUrl: this.buildWebhookUrl(created.webhookToken),
    };
  }

  async updateConnector(organizationId: string, id: string, dto: UpdateConnectorDto) {
    const existing = await this.prisma.integrationConnector.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Connector not found');
    }

    const updated = await this.prisma.integrationConnector.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.templateId !== undefined && { templateId: dto.templateId || null }),
        ...(dto.config !== undefined && { config: dto.config as any }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.secret !== undefined && {
          encryptedSecret: dto.secret.trim() ? encryptSecret(dto.secret.trim()) : null,
        }),
      },
    });

    return {
      ...updated,
      encryptedSecret: undefined,
      hasSecret: Boolean(updated.encryptedSecret),
      webhookUrl: this.buildWebhookUrl(updated.webhookToken),
    };
  }

  async deleteConnector(organizationId: string, id: string) {
    const existing = await this.prisma.integrationConnector.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException('Connector not found');
    }
    await this.prisma.integrationConnector.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Extract normalized customer phone, name, order/invoice details from provider-specific JSON
   */
  extractEventDetails(provider: string, payload: any) {
    const p = String(provider).toUpperCase();

    if (p === ConnectorProvider.SHOPIFY) {
      const rawPhone =
        payload?.phone ||
        payload?.customer?.phone ||
        payload?.shipping_address?.phone ||
        payload?.billing_address?.phone ||
        '';
      const customerName =
        [payload?.customer?.first_name, payload?.customer?.last_name].filter(Boolean).join(' ') ||
        payload?.shipping_address?.name ||
        'Customer';
      const isCod =
        String(payload?.gateway || payload?.payment_gateway_names?.[0] || '')
          .toLowerCase()
          .includes('cod') ||
        String(payload?.financial_status || '').toLowerCase() === 'pending';
      const isAbandonedCart = Boolean(payload?.abandoned_checkout_url);
      return {
        rawPhone,
        customerName,
        referenceId: String(payload?.name || payload?.order_number || payload?.id || 'ORD-1001'),
        amount: String(payload?.total_price || '0'),
        actionUrl: payload?.abandoned_checkout_url || payload?.order_status_url || '',
        eventKind: isAbandonedCart
          ? 'ABANDONED_CART'
          : isCod
            ? 'COD_CONFIRMATION'
            : 'ORDER_CONFIRMATION',
      };
    }

    if (p === ConnectorProvider.WOOCOMMERCE) {
      const rawPhone = payload?.billing?.phone || payload?.shipping?.phone || '';
      const customerName =
        [payload?.billing?.first_name, payload?.billing?.last_name].filter(Boolean).join(' ') ||
        'Customer';
      const isCod = String(payload?.payment_method || '').toLowerCase() === 'cod';
      return {
        rawPhone,
        customerName,
        referenceId: `#${payload?.number || payload?.id || '1001'}`,
        amount: String(payload?.total || '0'),
        actionUrl: '',
        eventKind: isCod ? 'COD_CONFIRMATION' : 'ORDER_CONFIRMATION',
      };
    }

    if (p === ConnectorProvider.MIRACLE_ERP) {
      return {
        rawPhone: payload?.partyPhone || payload?.mobile || payload?.phone || '',
        customerName: payload?.partyName || payload?.customerName || 'Valued Partner',
        referenceId: String(payload?.voucherNo || payload?.invoiceNo || 'INV-2026'),
        amount: String(payload?.netAmount || payload?.amount || '0'),
        mediaPdfUrl: payload?.invoicePdfUrl || payload?.pdfUrl || '',
        eventKind: 'ERP_GST_INVOICE',
      };
    }

    if (p === ConnectorProvider.INDIAMART) {
      return {
        rawPhone: payload?.SENDER_MOBILE || payload?.mobile || payload?.phone || '',
        customerName: payload?.SENDER_NAME || payload?.name || 'Buyer',
        referenceId: String(payload?.UNIQUE_QUERY_ID || payload?.queryId || 'IM-LEAD'),
        productInquiry:
          payload?.QUERY_PRODUCT_NAME || payload?.SUBJECT || payload?.product || 'your inquiry',
        city: payload?.SENDER_CITY || '',
        eventKind: 'INDIAMART_LEAD',
      };
    }

    if (p === ConnectorProvider.RAZORPAY) {
      const entity = payload?.payload?.payment?.entity || payload;
      return {
        rawPhone: entity?.contact || payload?.phone || '',
        customerName: entity?.notes?.customer_name || payload?.name || 'Customer',
        referenceId: String(entity?.id || payload?.orderId || 'PAY-1001'),
        amount: entity?.amount ? (Number(entity.amount) / 100).toFixed(2) : String(payload?.amount || '0'),
        eventKind: 'PAYMENT_RECEIPT',
      };
    }

    return {
      rawPhone: payload?.phone || payload?.mobile || payload?.recipientPhone || '',
      customerName: payload?.name || payload?.customerName || 'Customer',
      referenceId: String(payload?.referenceId || payload?.orderId || 'REF-1'),
      amount: String(payload?.amount || ''),
      mediaPdfUrl: payload?.mediaUrl || '',
      customMessage: payload?.message || '',
      eventKind: payload?.eventKind || 'CUSTOM_EVENT',
    };
  }

  /**
   * Public webhook ingestion endpoint for Store & ERP Connectors
   */
  async ingestWebhook(
    webhookToken: string,
    payload: any,
    headers: Record<string, string | undefined>,
    rawBody?: Buffer
  ) {
    const connector = await this.prisma.integrationConnector.findUnique({
      where: { webhookToken },
      include: {
        organization: { select: { id: true, name: true, isSuspended: true } },
        phoneNumber: {
          include: { whatsappAccount: { include: { credentials: true } } },
        },
      },
    });

    if (!connector || !connector.isActive || connector.organization.isSuspended) {
      throw new NotFoundException('Active connector endpoint not found');
    }

    // Cryptographic signature / secret verification when secret is configured
    if (connector.encryptedSecret) {
      const secret = decryptSecret(connector.encryptedSecret);
      if (secret) {
        if (connector.provider === ConnectorProvider.SHOPIFY && rawBody) {
          const valid = verifyShopifySignature(
            rawBody,
            headers['x-shopify-hmac-sha256'],
            secret
          );
          if (!valid) throw new UnauthorizedException('Invalid Shopify HMAC signature');
        } else if (connector.provider === ConnectorProvider.RAZORPAY && rawBody) {
          const valid = verifyRazorpaySignature(
            rawBody.toString('utf8'),
            headers['x-razorpay-signature'] || '',
            secret
          );
          if (!valid) throw new UnauthorizedException('Invalid Razorpay webhook signature');
        } else {
          const provided = headers['x-connector-secret'] || headers['x-webhook-secret'] || '';
          if (provided !== secret) {
            throw new UnauthorizedException('Invalid X-Connector-Secret header');
          }
        }
      }
    }

    const details = this.extractEventDetails(connector.provider, payload);
    const norm = normalizeE164(details.rawPhone || '');
    if (!norm.isValid) {
      await this.prisma.integrationConnector.update({
        where: { id: connector.id },
        data: { lastError: `Missing or invalid phone number in payload: "${details.rawPhone}"` },
      });
      return { received: true, skipped: true, reason: 'Invalid or missing customer phone' };
    }

    const phone = norm.normalized;
    const orgId = connector.organizationId;

    const contact = await this.prisma.contact.upsert({
      where: { organizationId_phone: { organizationId: orgId, phone } },
      create: {
        organizationId: orgId,
        phone,
        name: details.customerName,
        consentStatus: 'OPTED_IN',
        consentSource: 'API',
      },
      update: {
        ...(details.customerName ? { name: details.customerName } : {}),
      },
    });

    const tagName =
      details.eventKind === 'INDIAMART_LEAD'
        ? 'IndiaMART-Lead'
        : details.eventKind === 'COD_CONFIRMATION'
          ? 'COD-Pending'
          : details.eventKind === 'ABANDONED_CART'
            ? 'Abandoned-Cart'
            : `${connector.provider}-Sync`;

    const tag = await this.prisma.tag.upsert({
      where: { organizationId_name: { organizationId: orgId, name: tagName } },
      create: { organizationId: orgId, name: tagName },
      update: {},
    });
    await this.prisma.contactTag.upsert({
      where: { contactId_tagId: { contactId: contact.id, tagId: tag.id } },
      create: { contactId: contact.id, tagId: tag.id },
      update: {},
    });

    const conversation = await this.prisma.conversation.upsert({
      where: {
        organizationId_phoneNumberId_contactId: {
          organizationId: orgId,
          phoneNumberId: connector.phoneNumberId,
          contactId: contact.id,
        },
      },
      create: {
        organizationId: orgId,
        phoneNumberId: connector.phoneNumberId,
        contactId: contact.id,
        status: ConversationStatus.OPEN,
        lastMessageAt: new Date(),
      },
      update: {
        status: ConversationStatus.OPEN,
        lastMessageAt: new Date(),
      },
    });

    // Compose automated message / interactive COD confirmation / template
    let bodyText = '';
    let msgType = MessageType.TEXT;
    let interactivePayload: any = undefined;

    if (details.eventKind === 'COD_CONFIRMATION') {
      msgType = MessageType.INTERACTIVE;
      bodyText = `Hi ${details.customerName}, we received your Cash-on-Delivery order ${details.referenceId} (₹${details.amount}). Please confirm below so we can dispatch your parcel immediately:`;
      interactivePayload = {
        kind: 'REPLY_BUTTONS',
        headerText: 'Confirm COD Order',
        bodyText,
        footerText: connector.organization.name,
        buttons: [
          { id: `cod_confirm_${details.referenceId}`, title: 'Confirm Order' },
          { id: `cod_cancel_${details.referenceId}`, title: 'Cancel Order' },
        ],
      };
    } else if (details.eventKind === 'ABANDONED_CART') {
      bodyText = `Hi ${details.customerName}! Items in your cart (${details.referenceId}) are reserved for you. Complete checkout here: ${details.actionUrl || ''}`.trim();
    } else if (details.eventKind === 'ERP_GST_INVOICE') {
      bodyText = `Dear ${details.customerName}, GST Invoice ${details.referenceId} for ₹${details.amount} has been generated by ${connector.organization.name}.`;
      if ((details as any).mediaPdfUrl) {
        msgType = MessageType.DOCUMENT;
      }
    } else if (details.eventKind === 'INDIAMART_LEAD') {
      bodyText = `Hello ${details.customerName}! Thank you for your IndiaMART inquiry regarding "${(details as any).productInquiry}". A specialist from ${connector.organization.name} is sharing quotation details right here.`;
    } else if (details.eventKind === 'PAYMENT_RECEIPT') {
      bodyText = `Hi ${details.customerName}, payment of ₹${details.amount} (Ref: ${details.referenceId}) has been received. Thank you for choosing ${connector.organization.name}!`;
    } else {
      bodyText =
        (details as any).customMessage ||
        `Hi ${details.customerName}, update regarding ${details.referenceId} from ${connector.organization.name}.`;
    }

    const encryptedToken = connector.phoneNumber.whatsappAccount?.credentials?.encryptedToken;
    const decryptedToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    const hasLiveToken =
      Boolean(decryptedToken) &&
      !decryptedToken.includes('placeholder') &&
      !decryptedToken.includes('MetaPermanentToken');

    let liveWamid: string | undefined;
    if (hasLiveToken) {
      let metaPayload: Record<string, any>;
      if (connector.templateId) {
        const tpl = await this.prisma.template.findFirst({
          where: { id: connector.templateId, organizationId: orgId, status: 'APPROVED' },
        });
        if (tpl) {
          msgType = MessageType.TEMPLATE;
          metaPayload = buildMetaMessagePayload({
            recipientPhone: phone,
            type: MessageType.TEMPLATE,
            mediaUrl: (details as any).mediaPdfUrl || undefined,
            templateName: tpl.name,
            templateLanguage: tpl.language,
            templateCategory: tpl.category,
            templateComponents: (tpl.components as any[]) || [],
            templateParameters: {
              '1': details.customerName,
              '2': details.referenceId,
              '3': details.amount || '',
            },
          });
        } else {
          metaPayload = buildMetaMessagePayload({
            recipientPhone: phone,
            type: msgType,
            body: bodyText,
            mediaUrl: (details as any).mediaPdfUrl,
            interactive: interactivePayload,
          });
        }
      } else {
        metaPayload = buildMetaMessagePayload({
          recipientPhone: phone,
          type: msgType,
          body: bodyText,
          mediaUrl: (details as any).mediaPdfUrl,
          interactive: interactivePayload,
        });
      }

      try {
        const res = await axios.post(
          `${META_CONFIG.GRAPH_API_BASE}/${connector.phoneNumberId}/messages`,
          metaPayload,
          {
            headers: {
              Authorization: `Bearer ${decryptedToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        liveWamid = res.data?.messages?.[0]?.id;
      } catch (err: any) {
        await this.prisma.integrationConnector.update({
          where: { id: connector.id },
          data: { lastError: err.response?.data?.error?.message || err.message },
        });
      }
    }

    const message = await this.prisma.message.create({
      data: {
        organizationId: orgId,
        phoneNumberId: connector.phoneNumberId,
        contactId: contact.id,
        conversationId: conversation.id,
        direction: MessageDirection.OUTBOUND,
        type: msgType,
        status: liveWamid ? MessageStatus.SENT : MessageStatus.QUEUED,
        wamid: liveWamid,
        sentAt: liveWamid ? new Date() : undefined,
        body: bodyText,
        mediaUrl: (details as any).mediaPdfUrl || null,
        billingCategory: msgType === MessageType.TEMPLATE ? 'UTILITY' : 'SERVICE',
        isBillable: msgType === MessageType.TEMPLATE,
      },
    });

    await Promise.all([
      this.prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: new Date(),
          lastMessagePreview: bodyText.slice(0, 140),
        },
      }),
      this.prisma.integrationConnector.update({
        where: { id: connector.id },
        data: {
          eventsCount: { increment: 1 },
          lastTriggeredAt: new Date(),
          lastError: null,
        },
      }),
    ]);

    this.inboxGateway.broadcastNewMessage(orgId, message);

    return {
      success: true,
      eventKind: details.eventKind,
      contactPhone: phone,
      messageId: message.id,
    };
  }

  async testConnector(organizationId: string, id: string, dto: TestConnectorDto) {
    const connector = await this.prisma.integrationConnector.findFirst({
      where: { id, organizationId },
    });
    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    const samplePhone = dto.testPhone?.trim() || '+919876543210';
    const samplePayloads: Record<string, any> = {
      SHOPIFY: {
        id: 88901,
        name: '#SHP-4920',
        gateway: 'Cash on Delivery (COD)',
        total_price: '2499.00',
        customer: { first_name: 'Aarav', last_name: 'Patel', phone: samplePhone },
      },
      WOOCOMMERCE: {
        id: 5521,
        number: '5521',
        payment_method: 'cod',
        total: '1899.00',
        billing: { first_name: 'Priya', last_name: 'Shah', phone: samplePhone },
      },
      MIRACLE_ERP: {
        partyName: 'Shreeji Enterprise',
        partyPhone: samplePhone,
        invoiceNo: 'GST/26-27/0841',
        netAmount: '48,500',
      },
      INDIAMART: {
        SENDER_NAME: 'Rohan Mehta',
        SENDER_MOBILE: samplePhone,
        UNIQUE_QUERY_ID: 'IM-992014',
        QUERY_PRODUCT_NAME: 'Industrial Packaging Rolls',
      },
      RAZORPAY: {
        id: 'pay_P99xYz102',
        amount: 499900,
        contact: samplePhone,
        notes: { customer_name: 'Neha Desai' },
      },
      CUSTOM_WEBHOOK: {
        name: 'Test Customer',
        phone: samplePhone,
        referenceId: 'TEST-1001',
        message: 'Sample automated event triggered from CONVOZA Connector Test.',
      },
    };

    const secret = connector.encryptedSecret ? decryptSecret(connector.encryptedSecret) : undefined;
    return this.ingestWebhook(
      connector.webhookToken,
      samplePayloads[connector.provider] || samplePayloads.CUSTOM_WEBHOOK,
      secret ? { 'x-connector-secret': secret } : {}
    );
  }
}

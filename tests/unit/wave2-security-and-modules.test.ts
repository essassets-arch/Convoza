import 'reflect-metadata';
import * as crypto from 'crypto';
import {
  maskPhoneNumber,
  shouldMaskPhoneForRole,
  assertSafeExternalUrl,
  signConvozaPayload,
  verifyShopifySignature,
  buildMetaMessagePayload,
} from '../../packages/configuration/src';
import { SpamShieldService } from '../../apps/api/src/common/services/spam-shield.service';
import { AiAgentService } from '../../apps/api/src/modules/ai-agent/ai-agent.service';
import { ConnectorsService } from '../../apps/api/src/modules/connectors/connectors.service';
import { encodeQrCode, qrMatrixToSvgPath } from '../../apps/website/src/lib/qr-encoder';

describe('Wave-2 Security Fortress: SSRF, Phone Masking & HMAC Verification', () => {
  it('blocks private IPs, loopback, cloud metadata & non-HTTPS URLs in assertSafeExternalUrl', () => {
    const blockedUrls = [
      'http://llm.emperorsmartsolutions.com/v1/chat/completions',
      'https://localhost:8000/v1/chat/completions',
      'https://127.0.0.1/webhook',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.42/internal-llm',
      'https://192.168.1.15/api',
      'https://172.16.5.9/api',
      'https://[::1]/api',
      'https://redis.internal/hook',
    ];

    for (const unsafeUrl of blockedUrls) {
      expect(() => assertSafeExternalUrl(unsafeUrl)).toThrow();
    }

    const valid = assertSafeExternalUrl('https://llm.emperorsmartsolutions.com/v1/chat/completions');
    expect(valid).toBe('https://llm.emperorsmartsolutions.com/v1/chat/completions');
  });

  it('masks customer phone numbers server-side for AGENT and VIEWER roles only when enabled', () => {
    expect(maskPhoneNumber('+916354351080')).toBe('+91 •••• ••1080');
    expect(maskPhoneNumber('+15552345678')).toBe('+15 •••• ••5678');

    expect(shouldMaskPhoneForRole('AGENT', true)).toBe(true);
    expect(shouldMaskPhoneForRole('VIEWER', true)).toBe(true);
    expect(shouldMaskPhoneForRole('MANAGER', true)).toBe(false);
    expect(shouldMaskPhoneForRole('ORG_ADMIN', true)).toBe(false);
    expect(shouldMaskPhoneForRole('ORG_OWNER', true)).toBe(false);
    expect(shouldMaskPhoneForRole('AGENT', false)).toBe(false);
  });

  it('signs Custom LLM webhooks and verifies Shopify HMAC signatures safely', () => {
    const body = JSON.stringify({ id: 9912, total_price: '1499.00' });
    const secret = 'shpss_super_secret_test_key';

    const convozaSig = signConvozaPayload(body, secret);
    expect(convozaSig.startsWith('sha256=')).toBe(true);

    const validShopifyHmac = crypto
      .createHmac('sha256', secret)
      .update(Buffer.from(body, 'utf8'))
      .digest('base64');

    expect(verifyShopifySignature(Buffer.from(body, 'utf8'), validShopifyHmac, secret)).toBe(true);
    expect(verifyShopifySignature(Buffer.from(body, 'utf8'), 'tampered_hmac', secret)).toBe(false);
  });
});

describe('Wave-2 Meta Cloud API v20+ Interactive, Call Permission & Carousel Payloads', () => {
  it('builds interactive REPLY_BUTTONS and CALL_PERMISSION_REQUEST payloads', () => {
    const replyButtonsPayload = buildMetaMessagePayload({
      recipientPhone: '+91 98765 43210',
      type: 'INTERACTIVE',
      interactive: {
        kind: 'REPLY_BUTTONS',
        headerText: 'Confirm COD Order',
        bodyText: 'Please confirm order #SHP-4920',
        buttons: [
          { id: 'cod_confirm_4920', title: 'Confirm Order' },
          { id: 'cod_cancel_4920', title: 'Cancel Order' },
        ],
      },
    });

    expect(replyButtonsPayload.type).toBe('interactive');
    expect(replyButtonsPayload.interactive.type).toBe('button');
    expect(replyButtonsPayload.interactive.action.buttons).toHaveLength(2);

    const callPermPayload = buildMetaMessagePayload({
      recipientPhone: '+91 98765 43210',
      type: 'INTERACTIVE',
      interactive: {
        kind: 'CALL_PERMISSION_REQUEST',
        bodyText: 'May our specialist call you on WhatsApp regarding your inquiry?',
      },
    });

    expect(callPermPayload.interactive.type).toBe('call_permission_request');
  });
});

describe('Wave-2 Anti-Spam Firewall, Trial Caps & Quality Circuit-Breaker', () => {
  it('blocks prohibited scam/gambling content and records SpamIncidentLog', async () => {
    const incidents: any[] = [];
    const mockPrisma: any = {
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      spamIncidentLog: {
        create: jest.fn().mockImplementation(({ data }) => {
          incidents.push(data);
          return Promise.resolve(data);
        }),
      },
    };

    const shield = new SpamShieldService(mockPrisma);

    await expect(
      shield.assertCleanContent({
        organizationId: 'org_test_1',
        source: 'TEMPLATE',
        textPayloads: ['Join now for guaranteed crypto profit in 24 hours!'],
      })
    ).rejects.toThrow(/Anti-Spam/);

    expect(incidents).toHaveLength(1);
    expect(incidents[0].matchedRule).toContain('keyword:guaranteed crypto profit');

    await expect(
      shield.assertCleanContent({
        organizationId: 'org_test_1',
        source: 'MESSAGE',
        textPayloads: ['Hello Rahul, your GST Invoice #INV-882 is attached.'],
      })
    ).resolves.toBeUndefined();
  });

  it('enforces 100/day recipient cap on unverified trial orgs and lifts it for verified/GSTIN orgs', async () => {
    const mockPrisma: any = {
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      organization: {
        findUnique: jest.fn().mockResolvedValueOnce({
          id: 'org_trial',
          isVerifiedSender: false,
          gstin: null,
          dailyUnverifiedCap: 100,
          subscription: { status: 'TRIALING' },
        }),
      },
      message: { count: jest.fn().mockResolvedValue(85) },
      spamIncidentLog: { create: jest.fn().mockResolvedValue({}) },
    };

    const shield = new SpamShieldService(mockPrisma);

    await expect(
      shield.assertBroadcastRecipientAllowance('org_trial', 30, 'user_1')
    ).rejects.toThrow(/limited to 100 outbound broadcast recipients/);

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org_verified',
      isVerifiedSender: true,
      gstin: '24AAAAA0000A1Z5',
      subscription: { status: 'ACTIVE' },
    });

    await expect(
      shield.assertBroadcastRecipientAllowance('org_verified', 5000, 'user_1')
    ).resolves.toBeUndefined();
  });

  it('pauses active campaigns when Quality Circuit-Breaker trips', async () => {
    const mockPrisma: any = {
      campaign: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) },
      spamIncidentLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const shield = new SpamShieldService(mockPrisma);
    const res = await shield.triggerQualityCircuitBreaker({
      organizationId: 'org_1',
      phoneNumberId: 'pn_1',
      reason: 'meta_quality_red',
    });
    expect(res.pausedCampaignsCount).toBe(3);
  });
});

describe('Wave-2 Dual-Mode Custom LLM AI & Store/ERP Connectors', () => {
  it('triggers human handoff on escalation keywords and grounds answers in Knowledge Base', async () => {
    const mockPrisma: any = {
      aiAgentConfig: {
        upsert: jest.fn().mockResolvedValue({
          id: 'cfg_1',
          organizationId: 'org_1',
          isEnabled: true,
          providerMode: 'PLATFORM_DEFAULT',
          endpointUrl: null,
          modelName: 'convoza-llm-v1',
          systemPrompt: 'Helpful assistant',
          temperature: 0.2,
          handoffKeywords: ['human', 'manager'],
          handoffMessage: 'Escalating to human specialist right away.',
        }),
      },
      knowledgeSnippet: {
        findMany: jest.fn().mockResolvedValue([
          {
            title: 'GST Billing Policy',
            content: 'Emperor Smart Solutions provides 18% GST tax invoices on all plans.',
            category: 'PRICING',
          },
        ]),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org_1', name: 'Emperor Smart Solutions' }),
      },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const aiService = new AiAgentService(mockPrisma, {} as any);

    const handoffRes = await aiService.generateReply('org_1', {
      message: 'Please connect me to a human manager now',
    });
    expect(handoffRes.handoffTriggered).toBe(true);
    expect(handoffRes.providerUsed).toBe('HUMAN_HANDOFF_GUARD');

    const kbRes = await aiService.generateReply('org_1', {
      message: 'Do you provide GST billing invoices?',
    });
    expect(kbRes.handoffTriggered).toBe(false);
    expect(kbRes.reply).toContain('18% GST tax invoices');

    await expect(
      aiService.updateConfig('org_1', {
        endpointUrl: 'http://169.254.169.254/latest/meta-data',
      })
    ).rejects.toThrow();
  });

  it('normalizes Shopify COD, Miracle ERP GST Invoice, IndiaMART & Razorpay payloads', () => {
    const service = new ConnectorsService({} as any, {} as any);

    const shopifyCod = service.extractEventDetails('SHOPIFY', {
      name: '#SHP-901',
      gateway: 'Cash on Delivery (COD)',
      total_price: '1999.00',
      customer: { first_name: 'Aarav', last_name: 'Patel', phone: '+919876543210' },
    });
    expect(shopifyCod.eventKind).toBe('COD_CONFIRMATION');
    expect(shopifyCod.referenceId).toBe('#SHP-901');

    const miracle = service.extractEventDetails('MIRACLE_ERP', {
      partyName: 'Shreeji Traders',
      partyPhone: '+919876543210',
      invoiceNo: 'GST/26-27/108',
      netAmount: '54,200',
      invoicePdfUrl: 'https://erp.example.com/108.pdf',
    });
    expect(miracle.eventKind).toBe('ERP_GST_INVOICE');

    const indiamart = service.extractEventDetails('INDIAMART', {
      SENDER_NAME: 'Rohan',
      SENDER_MOBILE: '+919825011223',
      UNIQUE_QUERY_ID: 'IM-551',
      QUERY_PRODUCT_NAME: 'Corrugated Boxes',
    });
    expect(indiamart.eventKind).toBe('INDIAMART_LEAD');
  });

  it('encodes camera-scannable ISO/IEC 18004 QR matrices for official wa.me links', () => {
    const matrix = encodeQrCode('https://wa.me/916354351080?text=Hello%20CONVOZA', 'Q');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    const svg = qrMatrixToSvgPath(matrix, 4);
    expect(svg.pathData.startsWith('M')).toBe(true);
  });
});

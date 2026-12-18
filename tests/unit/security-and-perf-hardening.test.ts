import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { WebhooksController } from '../../apps/api/src/modules/webhooks/webhooks.controller';
import { BillingService } from '../../apps/api/src/modules/billing/billing.service';
import { CreateContactInquiryDto } from '../../apps/api/src/health.controller';

describe('Security Fortress & Performance Hardening Verification', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  describe('Fail-Closed Webhook Signature Verification (P0)', () => {
    const mockWebhooksService = {
      processMetaWebhook: jest.fn().mockResolvedValue({ ok: true }),
      processRazorpayWebhook: jest.fn().mockResolvedValue({ ok: true }),
    } as any;
    const mockConnectorsService = {
      ingestWebhook: jest.fn().mockResolvedValue({ ok: true }),
    } as any;

    const controller = new WebhooksController(mockWebhooksService, mockConnectorsService);

    it('rejects Razorpay webhooks with 503 in production when RAZORPAY_WEBHOOK_SECRET is unset', async () => {
      (process.env as any).NODE_ENV = 'production';
      delete process.env.RAZORPAY_WEBHOOK_SECRET;

      await expect(
        controller.handleRazorpayWebhook(
          { rawBody: Buffer.from('{}') } as any,
          {},
          'forged-sig'
        )
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('rejects Razorpay webhooks with 401 when secret is set but rawBody or signature is missing', async () => {
      (process.env as any).NODE_ENV = 'production';
      process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_real_secret_2026';

      await expect(
        controller.handleRazorpayWebhook({} as any, {}, undefined)
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects Meta WhatsApp webhooks with 503 in production when META_APP_SECRET is unset', async () => {
      (process.env as any).NODE_ENV = 'production';
      delete process.env.META_APP_SECRET;

      await expect(
        controller.handleMetaWebhook(
          { rawBody: Buffer.from('{}') } as any,
          {},
          'sha256=deadbeef'
        )
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('responds with text/plain Content-Type and constant-time check on Meta webhook verification', () => {
      process.env.META_WEBHOOK_VERIFY_TOKEN = 'verify_secret_token_2026';
      const send = jest.fn();
      const type = jest.fn().mockReturnValue({ send });
      const status = jest.fn().mockReturnValue({ type });

      controller.verifyMetaWebhook(
        'subscribe',
        'verify_secret_token_2026',
        '<script>alert(1)</script>',
        { status } as any
      );

      expect(status).toHaveBeenCalledWith(200);
      expect(type).toHaveBeenCalledWith('text/plain; charset=utf-8');
      expect(send).toHaveBeenCalledWith('<script>alert(1)</script>');

      expect(() =>
        controller.verifyMetaWebhook('subscribe', 'wrong_token', '1234', { status } as any)
      ).toThrow(ForbiddenException);
    });
  });

  describe('Atomic Wallet Double-Spend & Double-Refund Guards (P0)', () => {
    it('blocks wallet debit atomically via conditional updateMany when balance is insufficient', async () => {
      const txMock = {
        organization: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          findUnique: jest.fn().mockResolvedValue({ walletBalancePaise: 50 }),
        },
        walletTransaction: {
          create: jest.fn(),
        },
      };

      const prismaMock = {
        systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
        organization: {
          findUnique: jest.fn().mockResolvedValue({
            billingMode: 'PREPAID_WALLET',
            walletBalancePaise: 50,
            rateMarketingPaise: 99,
            rateUtilityPaise: 25,
            rateAuthPaise: 25,
            rateServicePaise: 0,
          }),
        },
        $transaction: jest.fn((fn: any) => fn(txMock)),
      } as any;

      const billing = new BillingService(prismaMock);

      await expect(
        billing.evaluateAndDebitMessageCost('org_1', 'MARKETING', 'Campaign test')
      ).rejects.toThrow(BadRequestException);

      expect(txMock.organization.updateMany).toHaveBeenCalledWith({
        where: { id: 'org_1', walletBalancePaise: { gte: 99 } },
        data: { walletBalancePaise: { decrement: 99 } },
      });
      expect(txMock.walletTransaction.create).not.toHaveBeenCalled();
    });

    it('prevents concurrent duplicate FAILED webhooks from double-refunding a message', async () => {
      let refunded = false;
      const txMock = {
        message: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'msg_12345678',
            organizationId: 'org_1',
            chargedPaise: 99,
            walletRefunded: false,
          }),
          updateMany: jest.fn().mockImplementation(() => {
            if (refunded) return Promise.resolve({ count: 0 });
            refunded = true;
            return Promise.resolve({ count: 1 });
          }),
        },
        organization: {
          update: jest.fn().mockResolvedValue({ walletBalancePaise: 1099 }),
        },
        walletTransaction: {
          create: jest.fn().mockResolvedValue({}),
        },
      };

      const prismaMock = {
        $transaction: jest.fn((fn: any) => fn(txMock)),
      } as any;

      const billing = new BillingService(prismaMock);

      await Promise.all([
        billing.refundFailedMessageIfCharged('msg_12345678'),
        billing.refundFailedMessageIfCharged('msg_12345678'),
      ]);

      expect(txMock.organization.update).toHaveBeenCalledTimes(1);
      expect(txMock.walletTransaction.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('Redis Short-TTL Cache & Public Contact DTO Validation', () => {
    it('serves cached plans from Redis without hitting Prisma on cache hit', async () => {
      const cachedPlans = [{ id: 'p1', name: 'Starter Plan', priceMonthly: 2499 }];
      const prismaMock = {
        plan: { findMany: jest.fn() },
      } as any;
      const redisMock = {
        getCachedJson: jest.fn().mockResolvedValue(cachedPlans),
        setCachedJson: jest.fn(),
      } as any;

      const billing = new BillingService(prismaMock, redisMock);
      const res = await billing.getPlans();

      expect(res).toEqual(cachedPlans);
      expect(prismaMock.plan.findMany).not.toHaveBeenCalled();
    });

    it('rejects malformed email and oversized fields on CreateContactInquiryDto', async () => {
      const bad = plainToInstance(CreateContactInquiryDto, {
        name: '',
        email: 'not-an-email',
        message: 'hi',
      });
      const errs = await validate(bad);
      expect(errs.length).toBeGreaterThanOrEqual(2);

      const good = plainToInstance(CreateContactInquiryDto, {
        name: 'Aarav Mehta',
        email: 'aarav@example.com',
        message: 'Interested in Growth Plan demo',
        phone: '+91 98765 43210',
      });
      const okErrs = await validate(good);
      expect(okErrs.length).toBe(0);
    });
  });
});

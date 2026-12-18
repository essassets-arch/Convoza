import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Headers,
  Req,
  HttpCode,
  HttpStatus,
  ForbiddenException,
  UnauthorizedException,
  ServiceUnavailableException,
  Res,
  RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { Request, Response } from 'express';
import { WebhooksService } from './webhooks.service';
import { ConnectorsService } from '../connectors/connectors.service';
import {
  META_CONFIG,
  verifyMetaWebhookSignature,
  verifyRazorpaySignature,
} from '@convoza/configuration';

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

@ApiTags('Webhooks Ingestion')
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly connectorsService: ConnectorsService
  ) {}

  @Get('meta/whatsapp')
  @ApiOperation({ summary: 'Meta WhatsApp Webhook Verification Challenge endpoint' })
  verifyMetaWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response
  ) {
    const expectedToken = (
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      META_CONFIG.WEBHOOK_VERIFY_TOKEN ||
      ''
    ).trim();
    if (
      mode === 'subscribe' &&
      expectedToken &&
      typeof token === 'string' &&
      safeTimingEqual(token, expectedToken)
    ) {
      return res
        .status(HttpStatus.OK)
        .type('text/plain; charset=utf-8')
        .send(String(challenge || ''));
    }
    throw new ForbiddenException('Meta webhook challenge verification failed: token mismatch');
  }

  @Post('meta/whatsapp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive live WhatsApp status receipts, messages, calls, and quality updates' })
  async handleMetaWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Body() payload: any,
    @Headers('x-hub-signature-256') signature?: string
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    const appSecret = (process.env.META_APP_SECRET || '').trim();
    const secretConfigured = Boolean(appSecret && !appSecret.includes('placeholder'));

    // Fail-closed in production (and whenever META_APP_SECRET is configured)
    if (isProd && !secretConfigured) {
      throw new ServiceUnavailableException(
        'Meta webhook verification secret is not configured in production.'
      );
    }

    if (secretConfigured) {
      if (!req.rawBody || !signature) {
        throw new UnauthorizedException('Missing raw body or X-Hub-Signature-256 header');
      }
      const valid = verifyMetaWebhookSignature(req.rawBody, signature, appSecret);
      if (!valid) {
        throw new UnauthorizedException('Invalid X-Hub-Signature-256 Meta webhook signature');
      }
    }
    return this.webhooksService.processMetaWebhook(payload);
  }

  @Post('razorpay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive Razorpay payment and subscription webhooks' })
  async handleRazorpayWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Body() payload: any,
    @Headers('x-razorpay-signature') signature?: string
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    const secretConfigured = Boolean(webhookSecret && !webhookSecret.includes('placeholder'));

    // Fail-closed on payment webhooks in production (and whenever RAZORPAY_WEBHOOK_SECRET is configured)
    if (isProd && !secretConfigured) {
      throw new ServiceUnavailableException(
        'Razorpay webhook secret is not configured in production.'
      );
    }

    if (secretConfigured) {
      if (!req.rawBody || !signature) {
        throw new UnauthorizedException('Missing raw body or X-Razorpay-Signature header');
      }
      const valid = verifyRazorpaySignature(
        req.rawBody.toString('utf8'),
        signature,
        webhookSecret
      );
      if (!valid) {
        throw new UnauthorizedException('Invalid X-Razorpay-Signature');
      }
    }
    return this.webhooksService.processRazorpayWebhook(payload);
  }

  @Post('connectors/:webhookToken')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Public Store & ERP Connector webhook ingestion (Shopify, WooCommerce, Miracle ERP, IndiaMART, Razorpay)',
  })
  async handleConnectorWebhook(
    @Param('webhookToken') webhookToken: string,
    @Req() req: RawBodyRequest<Request>,
    @Body() payload: any,
    @Headers() headers: Record<string, string | undefined>
  ) {
    return this.connectorsService.ingestWebhook(webhookToken, payload, headers, req.rawBody);
  }
}

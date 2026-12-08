import { Controller, Get, Post, Body, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { META_CONFIG } from '@convoza/configuration';
import { PrismaService } from './prisma/prisma.service';
import { RedisSecurityService } from './common/security/redis-security.service';
import { BotShieldService } from './common/security/bot-shield.service';

@ApiTags('Platform Health & Public Endpoints')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisSecurity: RedisSecurityService,
    private readonly botShield: BotShieldService
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'Liveness and readiness check for Docker and Nginx load balancers' })
  check() {
    return {
      status: 'healthy',
      service: 'convoza-api',
      metaGraphApiVersion: META_CONFIG.GRAPH_API_VERSION,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('public/contact-inquiries')
  @ApiOperation({ summary: 'Submit a public sales or support inquiry from the marketing website' })
  async createContactInquiry(@Body() body: any, @Req() req: Request) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    await this.botShield.verifyHumanOrThrow({
      action: 'contact',
      clientIp,
      turnstileToken: body?.cfTurnstileResponse,
      powSolution: body?.powSolution,
    });

    const name = String(body?.name || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 180);
    const message = String(body?.message || '').trim().slice(0, 4000);

    if (!name || !email || !message) {
      throw new BadRequestException('Name, email, and message are required');
    }

    const inquiry = await this.prisma.contactInquiry.create({
      data: {
        name,
        email,
        phone: body?.phone ? String(body.phone).trim().slice(0, 32) : null,
        company: body?.company ? String(body.company).trim().slice(0, 160) : null,
        topic: body?.topic ? String(body.topic).trim().slice(0, 120) : 'General Inquiry',
        message,
      },
    });

    return {
      id: inquiry.id,
      received: true,
    };
  }
}

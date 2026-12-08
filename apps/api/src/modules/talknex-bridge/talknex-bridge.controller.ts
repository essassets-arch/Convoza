import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentOrg, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';
import { TalkNexBridgeService } from './talknex-bridge.service';
import {
  TriggerTalkNexAiCallDto,
  UpsertTalkNexBridgeDto,
} from './dto/talknex-bridge.dto';

@ApiTags('TalkNex AI Voice Bridge')
@Controller('talknex')
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class TalkNexBridgeController {
  constructor(private readonly talknexBridge: TalkNexBridgeService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get TalkNex AI Voice Bridge settings for this workspace' })
  async getConfig(@CurrentOrg() org: any) {
    return this.talknexBridge.getConfig(org.id);
  }

  @Put('config')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Configure & encrypt TalkNex AI Voice Bridge credentials' })
  async upsertConfig(@CurrentOrg() org: any, @Body() dto: UpsertTalkNexBridgeDto) {
    return this.talknexBridge.upsertConfig(org.id, dto);
  }

  @Post('test')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Verify signed handshake with TalkNex and load available AI Voice Agents' })
  async testConnection(@CurrentOrg() org: any) {
    return this.talknexBridge.testConnectionAndListAgents(org.id);
  }

  @Get('agents')
  @ApiOperation({ summary: 'List active TalkNex AI Voice Agents for the paired workspace' })
  async listAgents(@CurrentOrg() org: any) {
    return this.talknexBridge.testConnectionAndListAgents(org.id);
  }

  @Post('trigger-call')
  @ApiOperation({ summary: 'Trigger an outbound TalkNex AI Voice Call for a contact or inbox conversation' })
  async triggerCall(
    @CurrentOrg() org: any,
    @CurrentUser() user: any,
    @Body() dto: TriggerTalkNexAiCallDto
  ) {
    return this.talknexBridge.triggerAiCall(org.id, user.id, dto);
  }
}

@ApiTags('TalkNex Inbound Signed Bridge Webhook')
@Controller('webhooks/talknex')
export class TalkNexWebhookController {
  constructor(private readonly talknexBridge: TalkNexBridgeService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive HMAC-SHA256 signed post-call summaries and WhatsApp brochure requests from TalkNex' })
  async receiveSignedEvent(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-ess-bridge-org') targetOrgId: string | undefined,
    @Headers('x-ess-timestamp') timestamp: string | undefined,
    @Headers('x-ess-nonce') nonce: string | undefined,
    @Headers('x-ess-bridge-signature') signature: string | undefined,
    @Body() body: Record<string, any>
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body || {});
    const cfg = await this.talknexBridge.verifyInboundBridgeRequest({
      targetOrgId: targetOrgId || String(body?.convozaOrgId || ''),
      timestamp,
      nonce,
      signature,
      rawBody,
    });
    return this.talknexBridge.handleInboundTalkNexEvent(cfg.organizationId, cfg, body || {});
  }
}

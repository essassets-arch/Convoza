import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Query,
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

  @Post('auto-provision')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Automatically create and pair an isolated TalkNex AI Brain for this workspace in 1 click',
  })
  async autoProvision(@CurrentOrg() org: any, @CurrentUser() user: any) {
    return this.talknexBridge.autoProvisionTalkNex(org.id, user?.email);
  }

  @Put('default-agent')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Switch the default TalkNex AI Assistant used for WhatsApp Chat & Voice Calls' })
  async switchDefaultAgent(@CurrentOrg() org: any, @Body() body: { agentId?: string }) {
    return this.talknexBridge.switchDefaultAgent(org.id, body?.agentId || '');
  }

  @Get('agents')
  @ApiOperation({ summary: 'List active TalkNex AI Voice Agents for the paired workspace' })
  async listAgents(@CurrentOrg() org: any) {
    return this.talknexBridge.testConnectionAndListAgents(org.id);
  }

  @Get('agent-studio')
  @ApiOperation({ summary: 'Load paired TalkNex AI Voice Agent pitch/speed/prompt settings and training docs' })
  async getAgentStudio(
    @CurrentOrg() org: any,
    @Query('agentId') agentId?: string
  ) {
    return this.talknexBridge.getAgentStudio(org.id, agentId);
  }

  @Put('agent-studio')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update paired TalkNex AI Voice Agent pitch, speed, mic comfort, greeting, and prompt' })
  async updateAgentStudio(
    @CurrentOrg() org: any,
    @Body() body: Record<string, any>
  ) {
    return this.talknexBridge.updateAgentStudio(org.id, body || {});
  }

  @Post('agent-studio/knowledge')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Add a training document/FAQ to the paired TalkNex AI Voice Agent' })
  async addAgentTrainingDoc(
    @CurrentOrg() org: any,
    @Body() body: Record<string, any>
  ) {
    return this.talknexBridge.addAgentTrainingDoc(org.id, body || {});
  }

  @Delete('agent-studio/knowledge/:docId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete a training document from the paired TalkNex AI Voice Agent' })
  async deleteAgentTrainingDoc(
    @CurrentOrg() org: any,
    @Param('docId') docId: string
  ) {
    return this.talknexBridge.deleteAgentTrainingDoc(org.id, docId);
  }

  @Get('agent-studio/tools')
  @ApiOperation({ summary: 'List live external lookup tools managed in TalkNex for this workspace' })
  async listAgentLookupTools(@CurrentOrg() org: any) {
    return this.talknexBridge.listAgentLookupTools(org.id);
  }

  @Post('agent-studio/tools')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a Shopify, WooCommerce, or Custom REST live lookup tool in TalkNex' })
  async createAgentLookupTool(@CurrentOrg() org: any, @Body() body: Record<string, any>) {
    return this.talknexBridge.createAgentLookupTool(org.id, body || {});
  }

  @Put('agent-studio/tools/:toolId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update a live lookup tool in TalkNex' })
  async updateAgentLookupTool(
    @CurrentOrg() org: any,
    @Param('toolId') toolId: string,
    @Body() body: Record<string, any>
  ) {
    return this.talknexBridge.updateAgentLookupTool(org.id, toolId, body || {});
  }

  @Delete('agent-studio/tools/:toolId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete a live lookup tool in TalkNex' })
  async deleteAgentLookupTool(@CurrentOrg() org: any, @Param('toolId') toolId: string) {
    return this.talknexBridge.deleteAgentLookupTool(org.id, toolId);
  }

  @Post('agent-studio/tools/:toolId/test')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Test a live lookup tool in TalkNex with sample order/phone inputs' })
  async testAgentLookupTool(
    @CurrentOrg() org: any,
    @Param('toolId') toolId: string,
    @Body() body: Record<string, any>
  ) {
    return this.talknexBridge.testAgentLookupTool(org.id, toolId, body || {});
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

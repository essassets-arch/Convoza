import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Wave3GrowthService } from './wave3-growth.service';
import {
  CreateChatPaymentLinkDto,
  CreateChatbotFlowDto,
  CreateDripSequenceDto,
  CreateQuickReplyDto,
  CreateRetargetCampaignDto,
  CreateSavedSegmentDto,
  EnrollDripContactsDto,
  SegmentFilterDto,
  UpdateChatbotFlowDto,
  UpdateDripSequenceDto,
  UpdateQuickReplyDto,
} from './dto/wave3-growth.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentMembership, CurrentOrg, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';

@ApiTags('Wave-3 Growth, Bot Flows, Drip & Chat Payments')
@Controller()
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class Wave3GrowthController {
  constructor(private readonly wave3Service: Wave3GrowthService) {}

  // 1. Drip Sequences & Smart Broadcast Retargeting
  @Get('sequences')
  @ApiOperation({ summary: 'List multi-step WhatsApp drip sequences' })
  listSequences(@CurrentOrg() org: any) {
    return this.wave3Service.listDripSequences(org.id);
  }

  @Post('sequences')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a multi-step drip sequence' })
  createSequence(@CurrentOrg() org: any, @Body() dto: CreateDripSequenceDto) {
    return this.wave3Service.createDripSequence(org.id, dto);
  }

  @Patch('sequences/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  updateSequence(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: UpdateDripSequenceDto
  ) {
    return this.wave3Service.updateDripSequence(org.id, id, dto);
  }

  @Delete('sequences/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  deleteSequence(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.wave3Service.deleteDripSequence(org.id, id);
  }

  @Post('sequences/:id/enroll')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  enrollSequence(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: EnrollDripContactsDto
  ) {
    return this.wave3Service.enrollContactsInSequence(org.id, id, dto);
  }

  @Post('campaigns/retarget')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a 1-click smart retargeting campaign from a past broadcast' })
  createRetargetCampaign(@CurrentOrg() org: any, @Body() dto: CreateRetargetCampaignDto) {
    return this.wave3Service.createRetargetCampaign(org.id, dto);
  }

  // 2. Multi-Step Interactive Chatbot Flows
  @Get('bot-flows')
  @ApiOperation({ summary: 'List multi-step interactive chatbot flows' })
  listBotFlows(@CurrentOrg() org: any) {
    return this.wave3Service.listBotFlows(org.id);
  }

  @Post('bot-flows')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  createBotFlow(@CurrentOrg() org: any, @Body() dto: CreateChatbotFlowDto) {
    return this.wave3Service.createBotFlow(org.id, dto);
  }

  @Patch('bot-flows/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  updateBotFlow(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: UpdateChatbotFlowDto
  ) {
    return this.wave3Service.updateBotFlow(org.id, id, dto);
  }

  @Delete('bot-flows/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  deleteBotFlow(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.wave3Service.deleteBotFlow(org.id, id);
  }

  // 3. Canned Quick Replies (/shortcuts)
  @Get('inbox/quick-replies')
  @ApiOperation({ summary: 'List quick-reply slash snippets for Shared Inbox' })
  listQuickReplies(@CurrentOrg() org: any) {
    return this.wave3Service.listQuickReplies(org.id);
  }

  @Post('inbox/quick-replies')
  createQuickReply(@CurrentOrg() org: any, @Body() dto: CreateQuickReplyDto) {
    return this.wave3Service.createQuickReply(org.id, dto);
  }

  @Patch('inbox/quick-replies/:id')
  updateQuickReply(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: UpdateQuickReplyDto
  ) {
    return this.wave3Service.updateQuickReply(org.id, id, dto);
  }

  @Delete('inbox/quick-replies/:id')
  deleteQuickReply(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.wave3Service.deleteQuickReply(org.id, id);
  }

  // 4. In-Chat Razorpay Payment Links
  @Get('inbox/payment-links')
  listPaymentLinks(
    @CurrentOrg() org: any,
    @Query('conversationId') conversationId?: string
  ) {
    return this.wave3Service.listChatPaymentLinks(org.id, conversationId);
  }

  @Post('inbox/payment-links')
  @ApiOperation({ summary: 'Generate and send a Razorpay UPI/Card payment link inside chat' })
  createPaymentLink(@CurrentOrg() org: any, @Body() dto: CreateChatPaymentLinkDto) {
    return this.wave3Service.createAndSendChatPaymentLink(org.id, dto);
  }

  // 5. Custom Contact Attribute Smart Segments
  @Get('contacts/segments')
  listSegments(@CurrentOrg() org: any) {
    return this.wave3Service.listSavedSegments(org.id);
  }

  @Post('contacts/segments')
  createSegment(@CurrentOrg() org: any, @Body() dto: CreateSavedSegmentDto) {
    return this.wave3Service.createSavedSegment(org.id, dto);
  }

  @Post('contacts/segments/preview')
  previewSegment(
    @CurrentOrg() org: any,
    @CurrentMembership() membership: any,
    @Body() filters: SegmentFilterDto
  ) {
    return this.wave3Service.previewSegment(org.id, filters, {
      userRole: membership?.role,
      maskAgentPhones: org.maskAgentPhones,
    });
  }

  @Delete('contacts/segments/:id')
  deleteSegment(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.wave3Service.deleteSavedSegment(org.id, id);
  }
}

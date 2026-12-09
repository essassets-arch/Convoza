import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CallsService } from './calls.service';
import {
  RequestCallPermissionDto,
  InitiateOutboundCallDto,
  AnswerCallDto,
  UpdateCallRoutingDto,
} from './dto/calls.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentOrg, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';

@ApiTags('WhatsApp Voice Calling API')
@Controller('calls')
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Get()
  @ApiOperation({ summary: 'List WhatsApp VoIP call history, lead summaries, and call metrics' })
  async getCalls(
    @CurrentOrg() org: any,
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('direction') direction?: string,
    @Query('leadTemperature') leadTemperature?: string,
    @Query('conversationId') conversationId?: string,
    @Query('search') search?: string
  ) {
    return this.callsService.getCalls(org.id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
      status,
      direction,
      leadTemperature,
      conversationId,
      search,
      userRole: req.membership?.role,
      maskAgentPhones: org.maskAgentPhones,
    });
  }

  @Get('export')
  @ApiOperation({ summary: 'Export filtered WhatsApp voice calls and AI summaries as CSV' })
  async exportCalls(
    @CurrentOrg() org: any,
    @Req() req: any,
    @Res() res: Response,
    @Query('status') status?: string,
    @Query('direction') direction?: string,
    @Query('leadTemperature') leadTemperature?: string,
    @Query('search') search?: string
  ) {
    const csv = await this.callsService.exportCallsCsv(org.id, {
      status,
      direction,
      leadTemperature,
      search,
      userRole: req.membership?.role,
      maskAgentPhones: org.maskAgentPhones,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="convoza-voice-calls.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  }

  @Get('routing/:phoneId')
  @ApiOperation({ summary: 'Get Calling, SIP trunk, and Off-Hours Voice-AI routing settings' })
  async getRouting(@CurrentOrg() org: any, @Param('phoneId') phoneId: string) {
    return this.callsService.getRoutingConfig(org.id, phoneId);
  }

  @Put('routing/:phoneId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update Calling, SIP trunk, and Off-Hours Voice-AI routing settings' })
  async updateRouting(
    @CurrentOrg() org: any,
    @Param('phoneId') phoneId: string,
    @Body() dto: UpdateCallRoutingDto
  ) {
    return this.callsService.updateRoutingConfig(org.id, phoneId, dto);
  }

  @Get('readiness/:conversationId')
  @ApiOperation({ summary: 'Check programmatic WhatsApp Calling & TalkNex AI eligibility for a conversation' })
  async getCallingReadiness(
    @CurrentOrg() org: any,
    @Param('conversationId') conversationId: string
  ) {
    return this.callsService.getCallingReadiness(org.id, conversationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get full details, extracted client fields, and transcript for a single call' })
  async getCallDetail(
    @CurrentOrg() org: any,
    @Req() req: any,
    @Param('id') id: string
  ) {
    return this.callsService.getCallDetail(org.id, id, {
      userRole: req.membership?.role,
      maskAgentPhones: org.maskAgentPhones,
    });
  }

  @Post('request-permission')
  @ApiOperation({ summary: 'Send official 1-tap WhatsApp Call Permission Request in chat' })
  async requestPermission(
    @CurrentOrg() org: any,
    @Body() dto: RequestCallPermissionDto
  ) {
    return this.callsService.requestCallPermission(org.id, dto);
  }

  @Post('initiate')
  @ApiOperation({ summary: 'Initiate an outbound WebRTC WhatsApp call to an opted-in contact' })
  async initiateCall(
    @CurrentOrg() org: any,
    @CurrentUser() user: any,
    @Body() dto: InitiateOutboundCallDto
  ) {
    return this.callsService.initiateOutboundCall(org.id, user.id, dto);
  }

  @Post(':id/answer')
  @ApiOperation({ summary: 'Accept an incoming WhatsApp call with WebRTC SDP answer' })
  async answerCall(
    @CurrentOrg() org: any,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: AnswerCallDto
  ) {
    return this.callsService.answerIncomingCall(org.id, id, user.id, dto);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Decline a ringing WhatsApp call' })
  async rejectCall(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.callsService.rejectOrHangupCall(org.id, id, 'reject');
  }

  @Post(':id/hangup')
  @ApiOperation({ summary: 'Terminate an active WhatsApp call' })
  async hangupCall(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.callsService.rejectOrHangupCall(org.id, id, 'terminate');
  }
}

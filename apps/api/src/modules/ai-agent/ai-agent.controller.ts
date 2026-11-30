import {
  Controller,
  Get,
  Put,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AiAgentService } from './ai-agent.service';
import {
  UpdateAiAgentConfigDto,
  TestAiReplyDto,
  CreateKnowledgeSnippetDto,
  UpdateKnowledgeSnippetDto,
} from './dto/ai-agent.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentOrg, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';

@ApiTags('AI Chatbot & Custom LLM Engine')
@Controller('ai-agent')
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class AiAgentController {
  constructor(private readonly aiAgentService: AiAgentService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get workspace AI Chatbot & Custom LLM configuration' })
  async getConfig(@CurrentOrg() org: any) {
    return this.aiAgentService.getConfig(org.id);
  }

  @Put('config')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update Dual-Mode Custom LLM / OpenAI-compatible AI Chatbot settings' })
  async updateConfig(@CurrentOrg() org: any, @Body() dto: UpdateAiAgentConfigDto) {
    return this.aiAgentService.updateConfig(org.id, dto);
  }

  @Post('test-reply')
  @ApiOperation({ summary: 'Test AI Chatbot reply generation in sandbox mode' })
  async testReply(@CurrentOrg() org: any, @Body() dto: TestAiReplyDto) {
    return this.aiAgentService.testReply(org.id, dto);
  }

  @Get('knowledge')
  @ApiOperation({ summary: 'List workspace Knowledge Base / FAQ snippets' })
  async getKnowledge(@CurrentOrg() org: any) {
    return this.aiAgentService.getKnowledgeSnippets(org.id);
  }

  @Post('knowledge')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Add a Knowledge Base / FAQ snippet for AI grounding' })
  async createKnowledge(@CurrentOrg() org: any, @Body() dto: CreateKnowledgeSnippetDto) {
    return this.aiAgentService.createKnowledgeSnippet(org.id, dto);
  }

  @Patch('knowledge/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update or toggle a Knowledge Base snippet' })
  async updateKnowledge(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: UpdateKnowledgeSnippetDto
  ) {
    return this.aiAgentService.updateKnowledgeSnippet(org.id, id, dto);
  }

  @Delete('knowledge/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete a Knowledge Base snippet' })
  async deleteKnowledge(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.aiAgentService.deleteKnowledgeSnippet(org.id, id);
  }
}

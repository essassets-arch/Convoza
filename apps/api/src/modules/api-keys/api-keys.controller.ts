import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { ApiKeysService } from './api-keys.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RedisSecurityService } from '../../common/security/redis-security.service';
import { CurrentOrg, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';
import { CreateScopedApiKeyDto } from '../auth/dto/auth.dto';

@ApiTags('Developer API Keys')
@Controller('api-keys')
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class ApiKeysController {
  constructor(
    private readonly apiKeysService: ApiKeysService,
    private readonly redisSecurity: RedisSecurityService
  ) {}

  @Get()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.ORG_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'List API keys configured for this organization' })
  async getKeys(@CurrentOrg() org: any) {
    return this.apiKeysService.getApiKeys(org.id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.ORG_OWNER)
  @ApiOperation({ summary: 'Generate a new scoped API key (full secret returned only once)' })
  async createKey(
    @CurrentOrg() org: any,
    @CurrentUser() user: any,
    @Body() dto: CreateScopedApiKeyDto,
    @Req() req: Request
  ) {
    return this.apiKeysService.createApiKey(
      org.id,
      dto,
      user?.id,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.ORG_OWNER)
  @ApiOperation({ summary: 'Revoke and delete an API key' })
  async revokeKey(
    @CurrentOrg() org: any,
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Req() req: Request
  ) {
    return this.apiKeysService.revokeApiKey(
      org.id,
      id,
      user?.id,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }
}

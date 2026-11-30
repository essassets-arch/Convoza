import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ConnectorsService } from './connectors.service';
import {
  CreateConnectorDto,
  UpdateConnectorDto,
  TestConnectorDto,
} from './dto/connectors.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentOrg, Roles } from '../../common/decorators';
import { UserRole } from '@convoza/shared-types';

@ApiTags('Store & ERP Connectors')
@Controller('connectors')
@UseGuards(JwtAuthGuard, TenantGuard)
@ApiBearerAuth()
export class ConnectorsController {
  constructor(private readonly connectorsService: ConnectorsService) {}

  @Get()
  @ApiOperation({ summary: 'List configured Shopify, WooCommerce, Miracle ERP, IndiaMART & Razorpay connectors' })
  async getConnectors(@CurrentOrg() org: any) {
    return this.connectorsService.getConnectors(org.id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a 1-click Store or ERP webhook connector' })
  async createConnector(@CurrentOrg() org: any, @Body() dto: CreateConnectorDto) {
    return this.connectorsService.createConnector(org.id, dto);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update or toggle an integration connector' })
  async updateConnector(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: UpdateConnectorDto
  ) {
    return this.connectorsService.updateConnector(org.id, id, dto);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete an integration connector' })
  async deleteConnector(@CurrentOrg() org: any, @Param('id') id: string) {
    return this.connectorsService.deleteConnector(org.id, id);
  }

  @Post(':id/test')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ORG_OWNER, UserRole.ORG_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Simulate or dispatch a live test event through the connector' })
  async testConnector(
    @CurrentOrg() org: any,
    @Param('id') id: string,
    @Body() dto: TestConnectorDto
  ) {
    return this.connectorsService.testConnector(org.id, id, dto);
  }
}

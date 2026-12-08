import {
  IsNotEmpty,
  IsString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsObject,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@convoza/shared-types';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Emperor Smart Solutions' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional({ example: 'Emperor Smart Solutions' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'support@emperorsmartsolutions.com' })
  @IsOptional()
  @IsString()
  supportEmail?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ example: '24AAAAA0000A1Z5' })
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingAddress?: string;

  @ApiPropertyOptional({ description: 'Mask customer phone numbers (+91 •••• ••1080) for Agent & Viewer seats' })
  @IsOptional()
  @IsBoolean()
  maskAgentPhones?: boolean;

  @ApiPropertyOptional({ description: 'Meta Pixel / Dataset ID for Click-to-WhatsApp Conversions API' })
  @IsOptional()
  @IsString()
  metaPixelId?: string;

  @ApiPropertyOptional({ description: 'Meta Conversions API (CAPI) Access Token' })
  @IsOptional()
  @IsString()
  metaCapiToken?: string;

  @ApiPropertyOptional({ description: 'Require two-step authenticator verification for all workspace members' })
  @IsOptional()
  @IsBoolean()
  requireTwoFactor?: boolean;

  @ApiPropertyOptional({ description: 'Shared Inbox assignment mode: MANUAL, ROUND_ROBIN, LEAST_BUSY' })
  @IsOptional()
  @IsString()
  inboxAssignmentMode?: string;

  @ApiPropertyOptional({ description: 'Business hours & out-of-office auto-reply schedule' })
  @IsOptional()
  @IsObject()
  businessHoursConfig?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Send CSAT rating prompt on ticket resolution' })
  @IsOptional()
  @IsBoolean()
  csatEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Custom CSAT rating question text' })
  @IsOptional()
  @IsString()
  csatPromptText?: string;
}

export class InviteMemberDto {
  @ApiProperty({ example: 'agent@emperorsmartsolutions.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: UserRole, default: UserRole.AGENT })
  @IsEnum(UserRole)
  role!: UserRole;
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole)
  role!: UserRole;
}

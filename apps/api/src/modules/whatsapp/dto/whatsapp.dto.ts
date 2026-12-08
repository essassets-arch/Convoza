import { IsNotEmpty, IsString, IsOptional, IsBoolean, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ManualConnectDto {
  @ApiProperty({ example: 'My Retail WhatsApp' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: '109283746591029' })
  @IsString()
  @IsNotEmpty()
  wabaId!: string;

  @ApiProperty({ example: '102938475610293' })
  @IsString()
  @IsNotEmpty()
  phoneNumberId!: string;

  @ApiProperty({ example: 'EAAG...MetaPermanentToken' })
  @IsString()
  @IsNotEmpty()
  accessToken!: string;

  @ApiPropertyOptional({ description: 'Keep mobile WhatsApp Business App active alongside Cloud API' })
  @IsOptional()
  @IsBoolean()
  isCoexistence?: boolean;
}

export class ValidateManualCredentialsDto {
  @ApiProperty({ example: '102938475610293' })
  @IsString()
  @IsNotEmpty()
  phoneNumberId!: string;

  @ApiProperty({ example: 'EAAG...MetaPermanentToken' })
  @IsString()
  @IsNotEmpty()
  accessToken!: string;
}

export class EmbeddedSignupCallbackDto {
  @ApiProperty({ description: 'OAuth exchange code or access token from Meta Embedded Signup' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiPropertyOptional({ description: 'WABA ID returned by Embedded Signup dialog' })
  @IsOptional()
  @IsString()
  wabaId?: string;

  @ApiPropertyOptional({ description: 'Phone Number ID returned by Embedded Signup dialog' })
  @IsOptional()
  @IsString()
  phoneNumberId?: string;

  @ApiPropertyOptional({ description: 'Enable WhatsApp Coexistence (Mobile Business App + Cloud API)' })
  @IsOptional()
  @IsBoolean()
  isCoexistence?: boolean;
}

export class EmbeddedSignupSessionDto {
  @IsOptional()
  @IsBoolean()
  isCoexistence?: boolean;
}

export class UpdateBusinessProfileDto {
  @IsOptional()
  @IsString()
  about?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsArray()
  websites?: string[];

  @IsOptional()
  @IsString()
  vertical?: string;
}

export class CreateQrCodeDto {
  @IsString()
  @IsNotEmpty()
  prefilledMessage!: string;
}


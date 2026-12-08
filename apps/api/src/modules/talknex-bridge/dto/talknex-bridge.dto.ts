import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpsertTalkNexBridgeDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsUrl({ require_tld: false, protocols: ['https', 'http'] })
  @MaxLength(300)
  talknexBaseUrl?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  talknexOrgId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultAgentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultAgentName?: string;

  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  bridgeSecret?: string;

  @IsOptional()
  @IsBoolean()
  autoSyncSummaries?: boolean;

  @IsOptional()
  @IsBoolean()
  autoSendMissedCallTemplate?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  missedCallTemplateName?: string;

  @IsOptional()
  @IsBoolean()
  allowInCallBrochureSend?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  defaultPhoneNumberId?: string;
}

export class TriggerTalkNexAiCallDto {
  @IsOptional()
  @IsString()
  conversationId?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  agentId?: string;

  @IsOptional()
  @IsIn(['PSTN_SIP', 'WHATSAPP'])
  channel?: 'PSTN_SIP' | 'WHATSAPP';

  @IsOptional()
  @IsString()
  @MaxLength(600)
  reason?: string;
}

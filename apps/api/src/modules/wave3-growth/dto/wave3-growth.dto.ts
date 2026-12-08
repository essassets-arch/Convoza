import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DripStepInputDto {
  @IsInt()
  @Min(1)
  stepOrder!: number;

  @IsInt()
  @Min(1)
  @Max(43200)
  delayMinutes!: number;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsString()
  messageBody?: string;

  @IsOptional()
  @IsObject()
  variableMapping?: Record<string, string>;
}

export class CreateDripSequenceDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty()
  phoneNumberId!: string;

  @IsString()
  @IsNotEmpty()
  triggerType!: string;

  @IsOptional()
  @IsString()
  triggerValue?: string;

  @IsOptional()
  @IsBoolean()
  stopOnReply?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DripStepInputDto)
  steps!: DripStepInputDto[];
}

export class UpdateDripSequenceDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  stopOnReply?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DripStepInputDto)
  steps?: DripStepInputDto[];
}

export class EnrollDripContactsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  contactIds?: string[];

  @IsOptional()
  @IsString()
  segmentId?: string;
}

export class CreateRetargetCampaignDto {
  @IsString()
  @IsNotEmpty()
  parentCampaignId!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  retargetFilter!: string; // DELIVERED_NOT_READ, READ_NOT_REPLIED, CLICKED_BUTTON, FAILED_RETRYABLE

  @IsString()
  @IsNotEmpty()
  templateId!: string;

  @IsOptional()
  @IsString()
  phoneNumberId?: string;

  @IsOptional()
  @IsObject()
  variableMapping?: Record<string, string>;
}

export class CreateChatbotFlowDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  triggerKeywords!: string[];

  @IsOptional()
  @IsString()
  matchMode?: string; // EXACT, CONTAINS, ANY_INBOUND

  @IsString()
  @IsNotEmpty()
  entryNodeId!: string;

  @IsArray()
  nodes!: any[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateChatbotFlowDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  triggerKeywords?: string[];

  @IsOptional()
  @IsString()
  matchMode?: string;

  @IsOptional()
  @IsString()
  entryNodeId?: string;

  @IsOptional()
  @IsArray()
  nodes?: any[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateQuickReplyDto {
  @IsString()
  @IsNotEmpty()
  shortcut!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  body!: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;
}

export class UpdateQuickReplyDto {
  @IsOptional()
  @IsString()
  shortcut?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;
}

export class CreateChatPaymentLinkDto {
  @IsString()
  @IsNotEmpty()
  conversationId!: string;

  @IsNumber()
  @Min(1)
  @Max(1000000)
  amountInr!: number;

  @IsString()
  @IsNotEmpty()
  description!: string;
}

export class SegmentFilterDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagIds?: string[];

  @IsOptional()
  @IsString()
  consentStatus?: string;

  @IsOptional()
  @IsString()
  customFieldKey?: string;

  @IsOptional()
  @IsString()
  customFieldValue?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  activeWithinDays?: number;

  @IsOptional()
  @IsBoolean()
  ctwaOnly?: boolean;
}

export class CreateSavedSegmentDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @ValidateNested()
  @Type(() => SegmentFilterDto)
  filters!: SegmentFilterDto;
}

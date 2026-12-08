import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class RequestCallPermissionDto {
  @IsString()
  @IsNotEmpty()
  conversationId!: string;

  @IsOptional()
  @IsString()
  bodyText?: string;
}

export class InitiateOutboundCallDto {
  @IsString()
  @IsNotEmpty()
  conversationId!: string;

  @IsString()
  @IsNotEmpty()
  sdpOffer!: string;
}

export class AnswerCallDto {
  @IsString()
  @IsNotEmpty()
  sdpAnswer!: string;
}

export class UpdateCallRoutingDto {
  @IsOptional()
  @IsBoolean()
  callingEnabled?: boolean;

  @IsOptional()
  @IsIn(['AI_INSTANT', 'HUMAN_THEN_AI_15S', 'HUMAN_ONLY'])
  inboundCallMode?: 'AI_INSTANT' | 'HUMAN_THEN_AI_15S' | 'HUMAN_ONLY';

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(45)
  inboundAiFallbackSeconds?: number;

  @IsOptional()
  @IsObject()
  sipConfig?: {
    enabled?: boolean;
    sipUri?: string;
    transport?: string;
  };

  @IsOptional()
  @IsString()
  offHoursVoiceWebhookUrl?: string;

  @IsOptional()
  @IsString()
  missedCallAutoReply?: string;
}

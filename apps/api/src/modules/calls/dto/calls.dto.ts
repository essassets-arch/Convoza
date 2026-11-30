import {
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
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

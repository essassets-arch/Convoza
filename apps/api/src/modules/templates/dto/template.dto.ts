import { IsNotEmpty, IsString, IsEnum, IsArray, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TemplateCategory, TemplateComponent } from '@convoza/shared-types';

export class CreateTemplateDto {
  @ApiPropertyOptional({ example: 'whatsapp_account_uuid' })
  @IsString()
  @IsOptional()
  whatsappAccountId?: string;

  @ApiPropertyOptional({ description: 'Automatically submit to Meta Graph API right after creation' })
  @IsOptional()
  submitImmediately?: boolean;

  @ApiProperty({ example: 'seasonal_sale_announcement' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'en_US', default: 'en_US' })
  @IsString()
  @IsOptional()
  language: string = 'en_US';

  @ApiProperty({ enum: TemplateCategory, default: TemplateCategory.MARKETING })
  @IsEnum(TemplateCategory)
  category!: TemplateCategory;

  @ApiProperty({
    description: 'Components array containing HEADER, BODY, FOOTER, BUTTONS',
    example: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: 'Exclusive Offer for {{1}}',
      },
      {
        type: 'BODY',
        text: 'Hi {{1}}, get 30% off on your next purchase using code {{2}}. Valid until Sunday!',
      },
      {
        type: 'FOOTER',
        text: 'Reply STOP to unsubscribe',
      },
      {
        type: 'BUTTONS',
        buttons: [
          {
            type: 'URL',
            text: 'Shop Now',
            url: 'https://convoza.io/shop?ref={{1}}',
          },
          {
            type: 'QUICK_REPLY',
            text: 'Talk to an Agent',
          },
        ],
      },
    ],
  })
  @IsArray()
  components!: TemplateComponent[];
}

export class UpdateTemplateDto {
  @ApiPropertyOptional({ enum: TemplateCategory })
  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  components?: TemplateComponent[];

  @ApiPropertyOptional({ description: 'Submit updated template to Meta immediately after saving' })
  @IsOptional()
  @IsBoolean()
  submitImmediately?: boolean;
}

export class CreateFromLibraryDto {
  @IsString()
  @IsNotEmpty()
  libraryTemplateName!: string;

  @IsOptional()
  @IsString()
  source?: 'META_API' | 'CURATED_PRESET';

  @IsOptional()
  @IsString()
  customName?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @IsOptional()
  @IsString()
  whatsappAccountId?: string;

  @IsOptional()
  @IsString()
  headerText?: string;

  @IsOptional()
  @IsString()
  bodyText?: string;

  @IsOptional()
  @IsArray()
  bodyParams?: string[];

  @IsOptional()
  @IsArray()
  buttons?: any[];

  @IsOptional()
  @IsArray()
  buttonInputs?: Array<{
    type: 'URL' | 'PHONE_NUMBER' | 'QUICK_REPLY';
    url?: string;
    phoneNumber?: string;
    text?: string;
  }>;

  @IsOptional()
  @IsBoolean()
  submitImmediately?: boolean;
}


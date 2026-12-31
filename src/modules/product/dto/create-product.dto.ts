import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ description: 'Product name', example: 'Widget Pro' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Enter the product name' })
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    description: 'Product description',
    example: 'A great widget',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    description: 'Whether the product is active',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  active?: boolean = true;

  @ApiProperty({
    description: 'Stock Keeping Unit - unique product identifier',
    example: 'WIDGET-001',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Enter the SKU / code' })
  @MaxLength(100)
  sku: string;

  @ApiPropertyOptional({ description: 'Rating page, or empty for none' })
  @IsOptional()
  @ValidateIf((dto) => dto.ratingUrl !== '')
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Enter a full rating link, like https://example.com/rate' },
  )
  @MaxLength(2000)
  ratingUrl?: string;

  @ApiPropertyOptional({
    description: 'From POST /upload/file?kind=product, or empty for none',
  })
  @IsOptional()
  @IsString()
  imageUrl?: string;
}

function trim({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

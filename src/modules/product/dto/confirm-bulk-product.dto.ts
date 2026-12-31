import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateProductDto } from './create-product.dto';

/** Linked images are downloaded during the request, so it can't be many. */
export const MAX_CONFIRM_ROWS = 20;

export class BulkProductDto extends CreateProductDto {
  @ApiProperty({ description: 'Row in the Excel file' })
  @IsInt()
  @Min(2)
  row: number;

  @ApiPropertyOptional({ description: 'Public link the image is copied from' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  imageLink?: string;
}

export class ConfirmBulkProductDto {
  @ApiProperty({
    description: `Validated rows from the review step, at most ${MAX_CONFIRM_ROWS} at a time`,
    type: [BulkProductDto],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_CONFIRM_ROWS)
  @ValidateNested({ each: true })
  @Type(() => BulkProductDto)
  products: BulkProductDto[];
}

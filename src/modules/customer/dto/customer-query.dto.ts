import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { DateRangeDTO } from 'src/common/dto/date-range.dto';

export const CUSTOMER_SORTS = [
  'name',
  'city',
  'campaign',
  'firstScanAt',
  'lastScanAt',
  'scans',
  'transactions',
  'scannedValue',
  'amountPaid',
] as const;

export class CustomerQueryDTO extends DateRangeDTO {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ description: 'Campaign (order) id' })
  @IsOptional()
  @IsMongoId()
  campaign?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minScans?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxScans?: number;

  @ApiPropertyOptional({ description: 'Amount paid' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minAmount?: number;

  @ApiPropertyOptional({ description: 'Amount paid' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxAmount?: number;

  @ApiPropertyOptional({ enum: CUSTOMER_SORTS })
  @IsOptional()
  @IsIn(CUSTOMER_SORTS)
  sortBy: (typeof CUSTOMER_SORTS)[number] = 'lastScanAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir: 'asc' | 'desc' = 'desc';
}

export class CustomerHistoryQueryDTO {
  @ApiPropertyOptional({ description: 'Only scans in this campaign (order) id' })
  @IsOptional()
  @IsMongoId()
  campaign?: string;
}

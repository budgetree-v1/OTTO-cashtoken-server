import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { DateRangeDTO } from 'src/common/dto/date-range.dto';
import { UNKNOWN_LOCATION } from 'src/modules/stastics/constants/indian-city-boundaries';

export const TRANSACTION_SORTS = [
  'createdAt',
  'transactionID',
  'campaignCode',
  'name',
  'city',
  'mode',
  'amount',
  'status',
  'beforeWalletBalance',
  'afterWalletBalance',
] as const;

export class TransactionQueryDTO extends DateRangeDTO {
  @ApiPropertyOptional({ enum: ['paid', 'pending', 'failed'] })
  @IsOptional()
  @IsIn(['paid', 'pending', 'failed'])
  status?: 'paid' | 'pending' | 'failed';

  @ApiPropertyOptional({ enum: ['imps', 'upi'] })
  @IsOptional()
  @IsIn(['imps', 'upi'])
  mode?: 'imps' | 'upi';

  @ApiPropertyOptional({ description: `City name, or ${UNKNOWN_LOCATION}` })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ description: 'Campaign (order) id' })
  @IsOptional()
  @IsMongoId()
  campaign?: string;

  @ApiPropertyOptional({ enum: TRANSACTION_SORTS })
  @IsOptional()
  @IsIn(TRANSACTION_SORTS)
  sortBy: (typeof TRANSACTION_SORTS)[number] = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir: 'asc' | 'desc' = 'desc';
}

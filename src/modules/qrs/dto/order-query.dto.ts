import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { DateRangeDTO } from 'src/common/dto/date-range.dto';

export const ORDER_SORTS = [
  'createdAt',
  'orderId',
  'productName',
  'baseAmount',
  'quantity',
  'qrAmount',
  'totalCharge',
] as const;

export class OrderQueryDTO extends DateRangeDTO {
  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({ enum: ['fixed', 'random'] })
  @IsOptional()
  @IsIn(['fixed', 'random'])
  rewardType?: 'fixed' | 'random';

  @ApiPropertyOptional({ enum: ORDER_SORTS })
  @IsOptional()
  @IsIn(ORDER_SORTS)
  sortBy: (typeof ORDER_SORTS)[number] = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir: 'asc' | 'desc' = 'desc';
}

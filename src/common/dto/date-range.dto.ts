import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import { PaginationDTO } from './pagination.dto';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class DateRangeDTO extends PaginationDTO {
  @ApiPropertyOptional({ description: 'First day, YYYY-MM-DD in IST' })
  @IsOptional()
  @Matches(DAY, { message: 'from must be a date like 2026-12-31' })
  from?: string;

  @ApiPropertyOptional({
    description: 'Last day (included), YYYY-MM-DD in IST',
  })
  @IsOptional()
  @Matches(DAY, { message: 'to must be a date like 2026-12-31' })
  to?: string;
}

/** The first and last moment of Indian days, as a Mongo condition. */
export function dayRange({ from, to }: { from?: string; to?: string }) {
  if (!from && !to) return null;
  return {
    ...(from ? { $gte: new Date(`${from}T00:00:00+05:30`) } : {}),
    ...(to ? { $lte: new Date(`${to}T23:59:59.999+05:30`) } : {}),
  };
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DateRangeDTO } from 'src/common/dto/date-range.dto';
import { INTERVALS, Interval, Outcome, OUTCOMES } from '../report-data';
import { REPORT_GROUPS, ReportKey, REPORTS } from '../report-tables';

/** Filters shared by every chart, table and file. */
export class ReportFilterDTO extends DateRangeDTO {
  @ApiPropertyOptional({ description: 'Campaign id' })
  @IsOptional()
  @IsMongoId()
  campaign?: string;

  @ApiPropertyOptional({ description: 'Product name' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  product?: string;

  @ApiPropertyOptional({ enum: ['fixed', 'random'] })
  @IsOptional()
  @IsIn(['fixed', 'random'])
  rewardType?: 'fixed' | 'random';

  @ApiPropertyOptional({ description: 'City name, or N/A when unknown' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @ApiPropertyOptional({ enum: ['Metro', 'Tier 1', 'Tier 2/3'] })
  @IsOptional()
  @IsIn(['Metro', 'Tier 1', 'Tier 2/3'])
  region?: string;

  @ApiPropertyOptional({ enum: OUTCOMES })
  @IsOptional()
  @IsIn(OUTCOMES)
  status?: Outcome;

  @ApiPropertyOptional({ enum: ['imps', 'upi'] })
  @IsOptional()
  @IsIn(['imps', 'upi'])
  mode?: 'imps' | 'upi';

  @ApiPropertyOptional({ enum: INTERVALS })
  @IsOptional()
  @IsIn(INTERVALS)
  interval?: Interval;
}

/** The records behind one figure or chart mark. */
export class ReportRecordsDTO extends ReportFilterDTO {
  @ApiProperty({ enum: Object.keys(REPORTS) })
  @IsIn(Object.keys(REPORTS))
  report: ReportKey;

  @ApiPropertyOptional({ description: '0 is Monday' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number;

  @ApiPropertyOptional({ description: 'Hour of the day in IST' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(23)
  hour?: number;

  @ApiPropertyOptional({ description: 'Only QR codes in this state' })
  @IsOptional()
  @IsIn([
    'Scanned',
    'Unscanned',
    'Disabled',
    'On hold',
    'Hold expired',
    'Available',
  ])
  qrState?: string;

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  active?: 'active' | 'inactive';

  @ApiPropertyOptional({ enum: ['repeat', 'once'] })
  @IsOptional()
  @IsIn(['repeat', 'once'])
  visits?: 'repeat' | 'once';
}

export class ReportExportDTO extends ReportFilterDTO {
  @ApiProperty({
    description: 'One report, a group of reports, or "all"',
    enum: [...Object.keys(REPORTS), ...Object.keys(REPORT_GROUPS), 'all'],
  })
  @IsIn([...Object.keys(REPORTS), ...Object.keys(REPORT_GROUPS), 'all'])
  report: string;

  @ApiProperty({ enum: ['xlsx', 'csv', 'pdf'] })
  @IsIn(['xlsx', 'csv', 'pdf'])
  format: 'xlsx' | 'csv' | 'pdf';
}

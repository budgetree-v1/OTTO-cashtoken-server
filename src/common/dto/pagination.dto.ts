import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginationDTO {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(10000)
  limit: number = 10;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  page: number = 1;

  @ApiPropertyOptional({ default: '' })
  @IsOptional()
  @Type(() => String)
  @IsString()
  search: string = '';

  @ApiPropertyOptional({ description: 'Filter transactions by QR code ID' })
  @IsOptional()
  @Type(() => String)
  @IsString()
  qrID?: string;
}

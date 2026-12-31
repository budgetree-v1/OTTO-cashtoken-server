import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateBaseAmountDTO {
  @ApiPropertyOptional({
    description:
      'The new base amount for the order. Ignored for random campaigns, whose codes already have their rewards.',
    example: 100,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseAmount?: number;

  @ApiPropertyOptional({ description: 'From POST /upload/file?kind=banner' })
  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @ApiPropertyOptional({ description: 'From POST /upload/file?kind=logo' })
  @IsOptional()
  @IsString()
  logoUrl?: string;
}

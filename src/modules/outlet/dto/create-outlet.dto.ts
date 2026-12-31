import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateOutletDto {
  @ApiProperty({ description: 'Outlet name', example: 'Downtown Store' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ description: 'Outlet location/address', example: '123 Main St, City' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({ description: 'Latitude (-90 to 90)', example: 28.6139 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  @Type(() => Number)
  latitude: number;

  @ApiProperty({ description: 'Longitude (-180 to 180)', example: 77.209 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  @Type(() => Number)
  longitude: number;
}

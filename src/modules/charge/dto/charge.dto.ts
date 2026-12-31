import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Min,
} from 'class-validator';

export class ChargesDTO {
  @ApiProperty({
    description: 'QR Code charge amount',
    example: 0,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  qrCharge: number;

  @ApiProperty({
    description: 'GST percentage',
    example: 18,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  gst: number;

  @ApiProperty({
    description: 'Flat transaction charge amount',
    example: 0,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  transactionChargeFlatUPI: number;

  @ApiProperty({
    description: 'Flat transaction charge amount',
    example: 0,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  transactionChargeFlatIMPS: number;

  @ApiProperty({
    description: 'Transaction charge percentage',
    example: 0,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  transactionChargePercentageUPI: number;

 
}

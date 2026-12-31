import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateQrStatusBySerialRangeDTO {
  @ApiProperty({
    description: 'Order ID that contains the QRs',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  @IsNotEmpty()
  orderId: string;

  @ApiProperty({
    description: 'Start of serial ID range (inclusive)',
    example: 1,
  })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  fromSerialID: number;

  @ApiProperty({
    description: 'End of serial ID range (inclusive)',
    example: 100,
  })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  toSerialID: number;

  @ApiProperty({
    description: 'true to activate QRs, false to deactivate',
    example: true,
  })
  @IsBoolean()
  @Type(() => Boolean)
  isActive: boolean;
}

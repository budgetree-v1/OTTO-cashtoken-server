import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class SetOrderQrsStatusDTO {
  @ApiProperty({
    description: 'true to activate all QRs of the order, false to deactivate',
    example: true,
  })
  @IsBoolean()
  @Type(() => Boolean)
  isActive: boolean;
}

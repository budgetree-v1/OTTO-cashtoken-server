import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, ValidateNested } from 'class-validator';
import { CreateOutletDto } from './create-outlet.dto';

export class ConfirmBulkOutletDto {
  @ApiProperty({
    description: 'Validated outlets to onboard (from the review step)',
    type: [CreateOutletDto],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateOutletDto)
  outlets: CreateOutletDto[];
}

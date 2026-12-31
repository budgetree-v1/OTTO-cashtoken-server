import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';

export class GetQRCodes extends PaginationDTO {
  @ApiProperty({ default: '' })
  @IsString()
  @IsNotEmpty()
  orderId: string;
}

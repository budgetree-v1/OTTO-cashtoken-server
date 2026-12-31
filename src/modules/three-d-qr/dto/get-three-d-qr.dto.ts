import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';

export class GetThreeDQRPaginationDto extends PaginationDTO {
  @ApiPropertyOptional({ description: 'Filter by product MongoDB _id' })
  @IsOptional()
  @IsMongoId()
  product_id?: string;
}

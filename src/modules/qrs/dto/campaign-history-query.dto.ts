import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';

export class CampaignHistoryQueryDTO extends PaginationDTO {
  @ApiPropertyOptional({ enum: ['scanned', 'unscanned'] })
  @IsOptional()
  @IsIn(['scanned', 'unscanned'])
  show?: 'scanned' | 'unscanned';
}

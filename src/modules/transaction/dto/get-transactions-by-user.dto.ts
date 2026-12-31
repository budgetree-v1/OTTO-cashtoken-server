import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';

export class GetTransactionsByUserDto extends PaginationDTO {
  @ApiPropertyOptional({
    description: 'User name (matches transaction payer name)',
    example: 'Rajat Verma',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'User email (matches transaction payer email)',
    example: 'rajat@example.com',
  })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({
    description: 'User phone number (matches transaction payer phone)',
    example: '9876543210',
  })
  @IsOptional()
  @IsString()
  phone?: string;
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { UserRole } from '../enum/user-role.enum';

export class UserQueryDTO extends PaginationDTO {
  @ApiPropertyOptional({ enum: [UserRole.ADMIN, UserRole.USER] })
  @IsOptional()
  @IsIn([UserRole.ADMIN, UserRole.USER])
  role?: UserRole;
}

import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { UserRole } from '../enum/user-role.enum';
import { CreateUserDto } from './user.dto';

export class UpdateUserDTO extends OmitType(CreateUserDto, [
  'password',
  'role',
] as const) {
  // No default: an update that leaves the role out must not change it.
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}

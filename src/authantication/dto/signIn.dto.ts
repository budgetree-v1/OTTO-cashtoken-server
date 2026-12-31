import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsPhoneNumber,
  IsStrongPassword,
  IsString,
  MaxLength,
} from 'class-validator';

export class SignInDTO {
  @ApiProperty({
    example: 'user@example.com',
    required: true,
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: '<your-password>',
    required: true,
  })
  // @IsStrongPassword()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128) // bcrypt only uses 72 bytes; cap to avoid CPU abuse
  password: string;
}

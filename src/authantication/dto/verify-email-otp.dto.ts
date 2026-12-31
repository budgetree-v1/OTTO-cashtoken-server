import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { normalizeEmail } from 'src/core/security/security.utils';

export class VerifyEmailOTPDTO {
  @ApiProperty({
    example: 'user@example.com',
    required: true,
  })
  @Transform(({ value }) => (value == null ? value : normalizeEmail(value)))
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: '000000',
    required: true,
    description: 'It takes 6 digit OTP',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8)
  otp: string;

  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    required: true,
    description: 'OTP token received from sign-in endpoint',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  token: string;
}


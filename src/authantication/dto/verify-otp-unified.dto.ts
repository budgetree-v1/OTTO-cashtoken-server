import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizeEmail } from 'src/core/security/security.utils';

export class VerifyOTPUnifiedDTO {
  @ApiProperty({
    example: 'user@example.com',
    required: false,
    description: 'User email (provide either email or phoneNumber)',
  })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : normalizeEmail(value)))
  @IsEmail({}, { message: 'Email must be a valid email address' })
  email?: string;

  @ApiProperty({
    example: '1234567890',
    required: false,
    description: 'User phone number (provide either email or phoneNumber)',
  })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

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
    description: 'OTP token received from send-otp endpoint',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  token: string;
}


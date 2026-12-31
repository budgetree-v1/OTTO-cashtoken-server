import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  BANK_ACCOUNT_REGEX,
  IFSC_REGEX,
  VPA_REGEX,
} from 'src/core/security/security.utils';
import { PAYMENT_METHOD } from '../enum/payment.enum';

export class SinglePayoutDTO {
  @ApiProperty({ enum: PAYMENT_METHOD })
  @IsEnum(PAYMENT_METHOD, { message: 'paymentMode must be one of: bank, upi,' })
  @IsNotEmpty()
  paymentMode: PAYMENT_METHOD;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(64)
  qrID?: string;

  @ApiProperty({
    description: 'claimToken returned by GET /auth/verify-otp for this mobile number',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(1024)
  claimToken: string;

  @ApiPropertyOptional({
    description: 'Ignored: the payout amount always comes from the QR code',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  amount?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMode === 'bank')
  @IsNotEmpty()
  @IsString()
  @Matches(BANK_ACCOUNT_REGEX, { message: 'Invalid bank account number' })
  beneAcc?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMode === 'bank')
  @IsNotEmpty()
  @IsString()
  @Matches(IFSC_REGEX, { message: 'Invalid IFSC code' })
  beneIfsc?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMode === 'bank')
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  beneName?: string;

  // Bank fields

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  userSelfie?: string;


  // UPI fields
  @ApiPropertyOptional({ description: 'Required if paymentMethod is upi' })
  @ValidateIf((o) => o.paymentMode === 'upi')
  @IsNotEmpty()
  @IsString()
  @Matches(VPA_REGEX, { message: 'Invalid UPI ID' })
  vpa?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(15)
  mobileNumber?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiProperty()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  lattitude?: string;

  @ApiProperty()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  longitude?: string;
}

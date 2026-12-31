import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPhoneNumber,
  IsString,
  ValidateIf,
} from 'class-validator';
import { PAYMENT_METHOD } from '../enum/payment.enum';

export class BulkPayoutDTO {
  @ApiProperty({ enum: PAYMENT_METHOD })
  @IsEnum(PAYMENT_METHOD, { message: 'paymentMode must be one of: bank, upi,' })
  @IsNotEmpty()
  paymentMode: PAYMENT_METHOD;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  sessionId?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  userId?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  amount?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMethod === 'bank')
  @IsNotEmpty()
  @IsString()
  beneAcc?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMethod === 'bank')
  @IsNotEmpty()
  @IsString()
  beneIfsc?: string;

  @ApiPropertyOptional({ description: 'Required if paymentMethod is bank' })
  @ValidateIf((o) => o.paymentMethod === 'bank')
  @IsNotEmpty()
  @IsString()
  beneName?: string;

  // Bank fields

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  // UPI fields
  @ApiPropertyOptional({ description: 'Required if paymentMethod is upi' })
  @ValidateIf((o) => o.paymentMethod === 'upi')
  @IsNotEmpty()
  @IsString()
  vpa?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  mobileNumber?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty()
  @IsOptional()
  @IsString()
  lattitude?: string;

  @ApiProperty()
  @IsOptional()
  @IsString()
  longitude?: string;
}

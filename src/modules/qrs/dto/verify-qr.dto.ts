import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDate,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { PAYMENT_METHOD, PAYMENT_TYPE } from '../enum/payment.enum';

export class VerifyQRDTO {
  @ApiProperty()
  @IsNotEmpty()
  qrId: string;

  @ApiProperty()
  @IsString()
  fullName: string;

  @ApiProperty()
  @IsString()
  phoneNumber: string;

  @ApiProperty()
  @IsString()
  lattitude: string;

  @ApiProperty()
  @IsString()
  longitude: string;
}

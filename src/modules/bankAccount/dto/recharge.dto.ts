import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  isNumber,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RechargeDTO {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  bankAccountId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{1,8}(\.\d{1,2})?$/, { message: 'amount must be a positive number' })
  amount: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  attachment: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  contactNumber: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  remarks: string;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { FundRequestStatus, PaymentMethod } from './fund-request.entity';

/** Sent as a form together with the receipt, so every field is text. */
export class CreateFundRequestDTO {
  @ApiProperty({ example: '5000' })
  @Matches(/^\d{1,8}(\.\d{1,2})?$/, {
    message: 'Enter a valid amount, with at most two decimals',
  })
  amount: string;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod, { message: 'Select the payment method' })
  method: PaymentMethod;

  @ApiProperty({ example: '2026-12-30' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
    message: 'Enter the payment date',
  })
  paymentDate: string;

  @ApiProperty({ description: 'UTR, UPI or bank reference number' })
  @IsString()
  @MaxLength(60)
  utr: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class FundRequestQueryDTO extends PaginationDTO {
  @ApiPropertyOptional({ enum: FundRequestStatus })
  @IsOptional()
  @IsEnum(FundRequestStatus)
  status?: FundRequestStatus;
}

export class ApproveFundRequestDTO {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class RejectFundRequestDTO {
  @ApiProperty({ description: 'Why the request is rejected' })
  @IsString()
  @IsNotEmpty({ message: 'Enter a reason' })
  @MaxLength(500)
  remarks: string;
}

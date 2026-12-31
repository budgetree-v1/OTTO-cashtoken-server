import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RewardType } from '../reward-plan';

const MAX_REWARD = 100_000;
const isRandom = (dto: CampaignCostDTO) => dto.rewardType === RewardType.RANDOM;

export class RewardShareDTO {
  @ApiProperty({ description: 'Whole rupees' })
  @IsInt({ message: 'Rewards must be whole rupees' })
  @Min(1)
  @Max(MAX_REWARD)
  min: number;

  @ApiProperty({ description: 'Same as min for one fixed value' })
  @IsInt({ message: 'Rewards must be whole rupees' })
  @Min(1)
  @Max(MAX_REWARD)
  max: number;

  @ApiProperty({ description: 'Share of the QR codes. 0 for none' })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Percentages can have at most two decimals' },
  )
  @Min(0)
  @Max(100)
  percentage: number;
}

/** What a campaign costs depends on these fields only. */
export class CampaignCostDTO {
  @ApiProperty()
  @IsInt({ message: 'Quantity must be a whole number' })
  @Min(1)
  @Max(100000)
  quantity: number = 1;

  @ApiPropertyOptional({ enum: RewardType, default: RewardType.FIXED })
  @IsOptional()
  @IsEnum(RewardType)
  rewardType?: RewardType;

  @ApiPropertyOptional({ description: 'Fixed: reward on every QR code' })
  @ValidateIf((dto) => !isRandom(dto))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(MAX_REWARD)
  amount?: number;

  @ApiPropertyOptional({ description: 'Random: most a single QR code can pay' })
  @ValidateIf(isRandom)
  @IsInt({ message: 'Maximum per QR must be whole rupees' })
  @Min(1)
  @Max(MAX_REWARD)
  maxPerQr?: number;

  @ApiPropertyOptional({ description: 'Random: most all rewards can come to' })
  @ValidateIf(isRandom)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  rewardBudget?: number;

  @ApiPropertyOptional({ type: [RewardShareDTO] })
  @ValidateIf(isRandom)
  @IsArray()
  @ArrayNotEmpty({ message: 'Add at least one reward' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RewardShareDTO)
  shares?: RewardShareDTO[];
}

export class GenerateQRDTO extends CampaignCostDTO {
  @ApiProperty()
  @IsMongoId({ message: 'Select a product' })
  productId: string;

  @ApiProperty({ description: 'From POST /upload/file?kind=banner' })
  @IsString({ message: 'Upload a banner' })
  @IsNotEmpty({ message: 'Upload a banner' })
  bannerUrl: string;

  @ApiProperty({ description: 'From POST /upload/file?kind=logo' })
  @IsString({ message: 'Upload a logo' })
  @IsNotEmpty({ message: 'Upload a logo' })
  logoUrl: string;

  @ApiPropertyOptional({ description: 'No longer asked for in the portal' })
  @IsOptional()
  @IsString()
  outletName?: string;
}

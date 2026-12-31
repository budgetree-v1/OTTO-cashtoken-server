import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty, IsNumber, Max, Min } from 'class-validator';

export class GenerateThreeDQRDto {
  @ApiProperty({ description: 'MongoDB Product _id' })
  @IsMongoId()
  @IsNotEmpty()
  product_id: string;

  @ApiProperty({ default: 1, description: 'Number of labeled QR codes to generate' })
  @IsNumber()
  @Min(1)
  @Max(1000)
  quantity: number = 1;
}

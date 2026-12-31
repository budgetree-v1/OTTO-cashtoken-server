import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty } from 'class-validator';
import { Multer } from 'multer';

export class UploadFileDTO {
  @ApiProperty()
  @IsNotEmpty()
  file: Multer.File;
}

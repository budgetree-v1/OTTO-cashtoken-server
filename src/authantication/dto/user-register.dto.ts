import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsPhoneNumber, IsString } from 'class-validator';

export class RegisterUserDTO {
  @ApiProperty({
    example: '+91 00000-00000',
    required: true,
  })
  @IsPhoneNumber()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiProperty({
    example: 'someone@example.com',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: 'BSPXXXXL',
    required: true,
    description: 'It takes your pan card',
  })
  @IsString()
  @IsNotEmpty()
  panNumber: string;

  @ApiProperty({
    example: 'John Doe',
    required: true,
    description: 'It takes your name which register in PAN',
  })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({
    example: 'Someone123@#',
    required: true,
    description: 'It takes as Strong',
  })
  @IsString()
  @IsNotEmpty()
  password: string;
}

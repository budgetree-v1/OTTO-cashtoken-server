import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
import { CustomHttpException } from 'src/core/exceptions';
import { GenerateThreeDQRDto } from './dto/generate-three-d-qr.dto';
import { GetThreeDQRPaginationDto } from './dto/get-three-d-qr.dto';
import { ThreeDQRService } from './three-d-qr.service';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('3D QR')
@Controller('three-d-qr')
export class ThreeDQRController {
  constructor(private readonly threeDQRService: ThreeDQRService) {}

  @ApiOperation({ summary: 'Get all 3D QR codes with pagination' })
  @HttpCode(HttpStatus.OK)
  @Get()
  async findAll(@Query() paginationDTO: GetThreeDQRPaginationDto) {
    try {
      const data = await this.threeDQRService.findAll(paginationDTO);
      return {
        message: '3D QR codes fetched successfully',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Generate labeled 3D QR codes for a product' })
  @HttpCode(HttpStatus.CREATED)
  @Post('generate')
  async generate(@Body() generateThreeDQRDto: GenerateThreeDQRDto) {
    try {
      const data = await this.threeDQRService.generate(
        generateThreeDQRDto.product_id,
        generateThreeDQRDto.quantity,
      );

      return {
        message: '3D QR generated successfully',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }
}

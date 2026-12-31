import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ChargeService } from './charge.service';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CustomHttpException } from 'src/core/exceptions';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { ChargesDTO } from './dto/charge.dto';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { query } from 'express';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from '../user/enum/user-role.enum';

@UseGuards(AuthanticationGuard, RolesGuard)
@ApiTags('charge')
@Controller('charge')
export class ChargeController {
  constructor(private readonly chargeService: ChargeService) {}

  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Create Charge!',
    description: '',
  })
  @HttpCode(HttpStatus.CREATED)
  @Post()
  setCharges(@Body() chargesDTO: ChargesDTO) {
    try {
      return this.chargeService.setCharges(chargesDTO);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }

  // @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Get Charges!',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get()
  getCharges(@Query() paginationDTO: PaginationDTO) {
    try {
      return this.chargeService.getCharges(paginationDTO);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }

  // @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get Charges By ID',
    description: '',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'The ID of the charge',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get(':id')
  getChargeById(@Param('id') id: string) {
    try {
      return this.chargeService.getChargeById(id);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }

  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Delete Charge!',
    description: '',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'The ID of the charge',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Delete(':id')
  deleteChargeHard(@Param('id') id: string) {
    try {
      return this.chargeService.deleteChargeHard(id);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }

  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Update Status!',
    description: '',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'The ID of the charge',
    example: '',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        status: {
          type: 'boolean',
          example: true,
          description: 'Set to true to enable or false to disable the charge',
        },
      },
      required: ['status'],
    },
  })
  @HttpCode(HttpStatus.OK)
  @Patch('/status/:id')
  changeStatus(@Param('id') id: string, @Body('status') status: boolean) {
    try {
      return this.chargeService.changeStatus(id, status);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }

  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Update Charges!',
    description: '',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'The ID of the charge',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch(':id')
  updateCharge(@Param('id') id: string, @Body() chargesDTO: ChargesDTO) {
    try {
      return this.chargeService.updateCharges(id, chargesDTO);
    } catch (error) {
      throw new CustomHttpException(error.status, error.message);
    }
  }
}

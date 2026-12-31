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
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiParam,
} from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
import { CustomHttpException } from 'src/core/exceptions';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { TransactionService } from '../transaction/transaction.service';
import { UserService } from '../user/user.service';
import { QrsService } from '../qrs/qrs.service';
import { StaticsService } from './stastics.service';
import { Public } from 'src/core/decorator';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Stastics')
@Controller('statics')
export class StaticsCotroller {
  constructor(
    private readonly transactionService: TransactionService,
    private readonly userService: UserService,
    private readonly qrService: QrsService,
    private readonly staticsService: StaticsService,
  ) {}

  @ApiOperation({
    summary: 'Get Statictics!',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('')
  async getData(@Request() { user }: any): Promise<any> {
    try {
      return {
        message: 'Statistics retrieved successfully',
        data: await this.staticsService.getReportsData(),
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Get Reports Data!',
    description: 'Get comprehensive reports data for dashboard',
  })
  @HttpCode(HttpStatus.OK)
  @Get('reports')
  async getReports(@Request() { user }: any): Promise<any> {
    try {
      const data = await this.staticsService.getReportsData();
      return {
        message: 'Reports data retrieved successfully',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Get QR Statistics!',
    description: 'Get comprehensive QR code statistics including total, active, inactive, scanned, and unscanned QRs',
  })
  @HttpCode(HttpStatus.OK)
  @Get('qr-statistics')
  async getQRStatistics(@Request() { user }: any): Promise<any> {
    try {
      const qrStats = await this.qrService.getQRStatistics();
      return {
        message: 'QR statistics retrieved successfully',
        data: qrStats,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Get Charge Statistics!',
    description: 'Get comprehensive charge statistics including total charges, future charges, and projected deductions when all QRs are scanned',
  })
  @HttpCode(HttpStatus.OK)
  @Get('charge-statistics')
  async getChargeStatistics(@Request() { user }: any): Promise<any> {
    try {
      const chargeStats = await this.staticsService.getChargeStatistics();
      return {
        message: 'Charge statistics retrieved successfully',
        data: chargeStats,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }


  @ApiOperation({
    summary: 'Get Scan Locations (last 30 days)',
    description:
      'Scans by location with top performing cities for the last 30 days using transaction latitude/longitude',
  })
  @HttpCode(HttpStatus.OK)
  @Get('scan-locations')
  async getScanLocations(@Request() { user }: any): Promise<any> {
    try {
      const scanStats = await this.staticsService.getScanLocationStats();
      return {
        message: 'Scan location statistics retrieved successfully',
        data: scanStats,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }


  @ApiOperation({
    summary: 'Get Scan Mix by Region',
    description:
      'Get region distribution showing share of scans by region type (Metro, Tier 1, Tier 2/3) for the last 30 days',
  })
  @HttpCode(HttpStatus.OK)
  @Get('scan-mix')
  async getScanMix(@Request() { user }: any): Promise<any> {
    try {
      const scanMix = await this.staticsService.getScanMixByRegion();
      return {
        message: 'Scan mix by region retrieved successfully',
        data: scanMix,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }




}
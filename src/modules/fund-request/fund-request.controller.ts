import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Request,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from '../user/enum/user-role.enum';
import {
  ApproveFundRequestDTO,
  CreateFundRequestDTO,
  FundRequestQueryDTO,
  RejectFundRequestDTO,
} from './fund-request.dto';
import { FundRequestService } from './fund-request.service';

/**
 * Admins only until it is decided whether regular users may ask for funds. To
 * allow that, open getBankDetails and create to UserRole.USER; the list and
 * the receipts then need to be limited to a user's own requests.
 */
@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
@ApiTags('Fund requests')
@Controller('fund-requests')
export class FundRequestController {
  constructor(private readonly fundRequestService: FundRequestService) {}

  @ApiOperation({ summary: 'Bank account to pay into (null when not set up)' })
  @Get('bank-details')
  getBankDetails() {
    return {
      message: 'Bank details fetched successfully',
      data: this.fundRequestService.getBankDetails(),
    };
  }

  @ApiOperation({
    summary: 'UPI QR code and bank account to pay (null when not set up)',
  })
  @Get('payment-options')
  async getPaymentOptions() {
    return {
      message: 'Payment options fetched successfully',
      data: await this.fundRequestService.getPaymentOptions(),
    };
  }

  @ApiOperation({ summary: 'Fund requests, newest first' })
  @Get('')
  async list(@Request() { user }: any, @Query() query: FundRequestQueryDTO) {
    return {
      message: 'Fund requests fetched successfully',
      data: await this.fundRequestService.list(query, user),
    };
  }

  @ApiOperation({
    summary: 'Ask for a UPI or bank payment to be added to the wallet',
  })
  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('receipt', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10 },
    }),
  )
  @Post('')
  async create(
    @Request() { user }: any,
    @Body() dto: CreateFundRequestDTO,
    @UploadedFile() receipt?: { buffer: Buffer },
  ) {
    return {
      message: 'Fund request submitted for approval',
      data: await this.fundRequestService.create(user, dto, receipt?.buffer),
    };
  }

  @ApiOperation({ summary: 'Payment receipt of a request' })
  @Get(':requestId/receipt')
  async getReceipt(@Param('requestId') requestId: string) {
    const { file, type } = await this.fundRequestService.getReceipt(requestId);
    return new StreamableFile(file, { type, disposition: 'inline' });
  }

  @ApiOperation({
    summary: 'Confirm the payment arrived and credit the wallet',
    description: 'Nobody can approve their own request.',
  })
  @HttpCode(HttpStatus.OK)
  @Post(':requestId/approve')
  async approve(
    @Request() { user }: any,
    @Param('requestId') requestId: string,
    @Body() { remarks }: ApproveFundRequestDTO,
  ) {
    return {
      message: 'Request approved and wallet credited',
      data: await this.fundRequestService.approve(requestId, user, remarks),
    };
  }

  @ApiOperation({ summary: 'Reject a request, with a reason' })
  @HttpCode(HttpStatus.OK)
  @Post(':requestId/reject')
  async reject(
    @Request() { user }: any,
    @Param('requestId') requestId: string,
    @Body() { remarks }: RejectFundRequestDTO,
  ) {
    return {
      message: 'Request rejected',
      data: await this.fundRequestService.reject(requestId, user, remarks),
    };
  }
}

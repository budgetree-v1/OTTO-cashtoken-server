import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { QrsService } from './qrs.service';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CustomHttpException } from 'src/core/exceptions';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { CampaignHistoryService } from './campaign-history.service';
import { CampaignService } from './campaign.service';
import { CampaignHistoryQueryDTO } from './dto/campaign-history-query.dto';
import { CampaignCostDTO, GenerateQRDTO } from './dto/generate-qr.dto';
import { OrderQueryDTO } from './dto/order-query.dto';
import { VerifyQRDTO } from './dto/verify-qr.dto';
import { UpdateBaseAmountDTO } from './dto/update-base-amount.dto';
import { UpdateQrStatusBySerialRangeDTO } from './dto/update-qr-status-by-serial-range.dto';
import { SetOrderQrsStatusDTO } from './dto/set-order-qrs-status.dto';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { Response } from 'express';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { GetQRCodes } from './dto/get-qr.dto';
import { WalletService } from '../wallet/wallet.service';
import { Public, Roles } from 'src/core/decorator';
import { QrSessionService } from './qr-session.service';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { isAdmin, UserRole } from '../user/enum/user-role.enum';
import { Throttle } from '@nestjs/throttler';
import { LogExport } from 'src/modules/export-log/export-log';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Generate QRs')
@Controller('qr')
export class QrsController {
  private readonly QR_BASE_URL: string;
  constructor(
    private readonly qrsService: QrsService,
    private readonly cashfreeService: CashfreeService,
    private readonly walletService: WalletService,
    private readonly qrSessionService: QrSessionService,
    private readonly campaignService: CampaignService,
    private readonly historyService: CampaignHistoryService,
  ) {
    this.QR_BASE_URL = 'https://budgetree.in';
  }

  @ApiOperation({
    summary: 'Reward allocation and charges of a campaign, before creating it',
  })
  @HttpCode(HttpStatus.OK)
  @Post('preview')
  async previewCampaign(@Body() dto: CampaignCostDTO) {
    const wallet = await this.walletService.getAvailableBalance('');
    return {
      message: 'Campaign preview',
      data: {
        ...(await this.campaignService.preview(dto)),
        walletBalance: wallet?.currentBalance ?? 0,
      },
    };
  }

  // Two paths for the same thing: both have been in use
  @ApiOperation({ summary: 'Create a campaign and generate its QR codes' })
  @HttpCode(HttpStatus.OK)
  @Post(['generate-qr-with-status', 'generate-qr'])
  async createQROrder(
    @Request() { user }: any,
    @Body() generateQRDTO: GenerateQRDTO,
  ): Promise<any> {
    const order = await this.campaignService.create(user.id, generateQRDTO);
    return {
      message: `QR code generated ${order.quantity > 1 ? 'Pending' : 'successfully'} `,
      orderId: order.orderId,
    };
  }

  @ApiOperation({
    summary: 'Callback URL for QR',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('callback')
  async callBackURL(
    @Query('token') token: string,
    @Res() res: Response,
  ): Promise<any> {
    try {
      // CLIENT_URL may be a comma list (also used for CORS); redirect to the first.
      const clientUrl = (process.env.CLIENT_URL || '').split(',')[0].trim().replace(/\/+$/, '');
      const qrDetail = await this.qrsService.verifyQR(token);

      if (!qrDetail) {
        const redirectURL = `${clientUrl}/unauthorized-qr-code`;
        return res.redirect(redirectURL); // 🔥 Redirect to frontend
      }

      if(qrDetail.isUsed){
        const redirectURL = `${clientUrl}/already-used-qr-code`;
        return res.redirect(redirectURL); 
      }

      const orderDetail = await this.qrsService.getOrderByID(qrDetail?.order);
      if (!orderDetail || !orderDetail.isActive) {
        const redirectURL = `${clientUrl}/unauthorized-qr-code`;
        return res.redirect(redirectURL); // 🔥 Redirect to frontend
      }

      const redirectURL = `${clientUrl}/qr-verify?token=${encodeURIComponent(token)}`;
      return res.redirect(redirectURL); // 🔥 Redirect to frontend
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Verify Your QR Code',
    description: '',
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('verify-qr')
  async verifyQR(
    @Request() { user }: any,
    // @Res() res: Response,
    @Body() verifyQRDTO: VerifyQRDTO,
  ): Promise<any> {
    try {
      const { fullName, phoneNumber, qrId, lattitude, longitude } = verifyQRDTO;

      const qrDetail = await this.qrsService.verifyQR(qrId);
      if (!qrDetail) {
        throw new CustomHttpException(
          'Unable to verify QR code',
          HttpStatus.FORBIDDEN,
        );
      }

      const orderDetail = await this.qrsService.getOrderByID(qrDetail?.order);

      if (!orderDetail || !orderDetail.isActive) {
        throw new CustomHttpException(
          'Unable to verify QR code',
          HttpStatus.FORBIDDEN,
        );
      }
      // const token = await this.cashfreeService.authorize();
      // const payoutLink = await this.cashfreeService.createCashgram({
      //   userID: user.id,
      //   token: token,
      //   cashgramId: generateUUID(),
      //   amount: orderDetail?.amount,
      //   name: fullName,
      //   email: '',
      //   phone: phoneNumber,
      //   linkExpiry: getNextDay(),
      //   remarks: '',
      //   notifyCustomer: 1,
      //   lattitude,
      //   longitude,
      // });
      // const redirectURL = payoutLink.data.cashgramLink;
      return {
        message: 'Verified Succesfully',
        // redirectURL,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Status & get Assets Of QR Code',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('status/:token')
  async getQRStatus(
    @Request() { user }: any,
    @Param('token') token: string,
  ): Promise<any> {
    try {
      const qrCode = await this.qrsService.verifyQR(token);
      if (!qrCode?.isActive || !qrCode) {
        throw new CustomHttpException(
          'Deactivate or Already used',
          HttpStatus.FORBIDDEN,
        );
      }

      const orderDetail = await this.qrsService.getOrderByID(qrCode?.order);
      if (!orderDetail || !orderDetail.isActive) {
        throw new CustomHttpException(
          'Deactivate or Already used',
          HttpStatus.FORBIDDEN,
        );
      }

      return await this.qrsService.getOrderByID(qrCode.order);
    } catch (error) {
      console.log('error in getQRStatus', error);
      throw new CustomHttpException(
        error.message,
        error?.statusCode,
        error.code,
      );
    }
  }

  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Deactivate Your QR Code',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Post('deactivate-qr')
  async deactivateQRCode(
    @Request() { user }: any,
    @Query('cashgramID') cashgramId: string,
  ): Promise<any> {
    try {
      const token = await this.cashfreeService.authorize();
      await this.cashfreeService.deactivateCashgram({ cashgramId, token });
      return {
        message: 'QR code Deactivate successfully',
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get QR Orders',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('orders')
  async getQROrdersBySuperAdmin(
    @Request() { user }: any,
    @Query() query: OrderQueryDTO,
  ): Promise<any> {
    try {
      const orders = await this.qrsService.getOrdersBySuperAdmin(query);
      return {
        message: 'Order fetched Successfully!',
        orders,
      };
    } catch (error) {
      console.error('er', error);
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Every campaign matching the filters, for the Excel export',
  })
  @HttpCode(HttpStatus.OK)
  @LogExport('Campaigns')
  @Get('orders/export')
  async exportQROrders(@Query() query: OrderQueryDTO): Promise<any> {
    const rows = await this.qrsService.exportOrders(query);
    return {
      message: 'Campaigns exported successfully',
      data: { total: rows.length, rows },
    };
  }

  @ApiOperation({
    summary: 'Totals of one campaign, with every QR code and transaction',
  })
  @Get('orders/:orderId/history')
  async getCampaignHistory(
    @Request() { user }: any,
    @Param('orderId') orderId: string,
    @Query() query: CampaignHistoryQueryDTO,
  ) {
    return {
      message: 'Campaign history fetched successfully',
      data: await this.historyService.getHistory(orderId, query, isAdmin(user)),
    };
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({ summary: 'Every matching history row, for the Excel export' })
  @LogExport('Campaign history')
  @Get('orders/:orderId/history/export')
  async exportCampaignHistory(
    @Param('orderId') orderId: string,
    @Query() query: CampaignHistoryQueryDTO,
  ) {
    const rows = await this.historyService.exportHistory(orderId, query);
    return {
      message: 'Campaign history exported successfully',
      data: { total: rows.length, rows },
    };
  }

  @Roles(UserRole.ADMIN, UserRole.USER)
  @ApiOperation({
    summary: 'Get QR Orders',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('orders')
  async getQROrders(
    @Request() { user }: any,
    @Query() paginationDTO: PaginationDTO,
  ): Promise<any> {
    try {
      console.log('click');
      const orders = await this.qrsService.getOrders(user?.id, paginationDTO);

      return {
        message: 'Order fetched Successfully!',
        orders,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Get QR Orders By a Order',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get(':orderId')
  async getQRCode(
    @Request() { user }: any,
    @Query() getQRCodes: GetQRCodes,
  ): Promise<any> {
    try {
      console.log('click');
      const qrs = await this.qrsService.getQRCodes(getQRCodes, isAdmin(user));

      return {
        message: 'QR code fetched successfully',
        qrs,
      };
    } catch (error) {
      console.error('er', error);
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Activate or deactivate QRs by serial ID range',
    description:
      'Set isActive to true/false for all QRs in an order whose serialID falls between fromSerialID and toSerialID (inclusive).',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('status-by-serial-range')
  async updateQrStatusBySerialRange(
    @Request() { user }: any,
    @Body() dto: UpdateQrStatusBySerialRangeDTO,
  ): Promise<any> {
    try {
      const { orderId, fromSerialID, toSerialID, isActive } = dto;
      const result = await this.qrsService.updateQrStatusBySerialRange(
        user?.id,
        orderId,
        fromSerialID,
        toSerialID,
        isActive,
      );
      return {
        message: `${result.modifiedCount} QR(s) ${isActive ? 'activated' : 'deactivated'} successfully (${result.matchedCount} in range)`,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Disable QR Code By QrID',
    description: '',
  })
  @ApiParam({
    name: 'qrID',
    type: String,
    description: 'The ID of the QR Code',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('qr:qrID')
  async disableQRCode(
    @Request() { user }: any,
    @Param('qrID') qrID: string,
  ): Promise<any> {
    try {
      const qrs = await this.qrsService.disableQrCode(user?.id, qrID);
      console.log('qr Id', qrID);
      return {
        message: `QR code ${qrs?.isActive ? 'Enabled' : 'Disabled'}  successfully`,
        qrs: { _id: qrs?._id, isActive: qrs?.isActive },
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Activate or deactivate all QRs of an order',
    description:
      'Set isActive to true/false for all QR codes belonging to the given order.',
  })
  @ApiParam({
    name: 'orderId',
    type: String,
    description: 'The ID of the order',
    example: '507f1f77bcf86cd799439011',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('order/:orderId/qrs-status')
  async setOrderQrsStatus(
    @Request() { user }: any,
    @Param('orderId') orderId: string,
    @Body() dto: SetOrderQrsStatusDTO,
  ): Promise<any> {
    try {
      const { isActive } = dto;
      const result = await this.qrsService.setOrderQrsActiveStatus(
        user?.id,
        orderId,
        isActive,
      );
      return {
        message: `${result.modifiedCount} QR(s) ${isActive ? 'activated' : 'deactivated'} successfully`,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Disable QRs By Order Id',
    description: '',
  })
  @ApiParam({
    name: 'orderId',
    type: String,
    description: 'The ID of the Order Id',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('order:orderId')
  async disableQROrder(
    @Request() { user }: any,
    @Param('orderId') orderId: string,
  ): Promise<any> {
    try {
      const qrs = await this.qrsService.disableQrsOrder(user?.id, orderId);
      console.log('isC', qrs);
      return {
        message: `QR Orders ${qrs?.isActive ? 'Enabled' : 'Disabled'} Successfully`,
        qrs,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @ApiOperation({
    summary: 'Update Base Amount, Banner and Logo of an Order',
    description:
      'Update the baseAmount, bannerUrl and logoUrl fields of an order by orderId',
  })
  @ApiParam({
    name: 'orderId',
    type: String,
    description: 'The ID of the Order',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('order/:orderId/base-amount')
  async updateBaseAmount(
    @Request() { user }: any,
    @Param('orderId') orderId: string,
    @Body() updateBaseAmountDTO: UpdateBaseAmountDTO,
  ): Promise<any> {
    try {
      const order = await this.qrsService.updateBaseAmount(
        orderId,
        updateBaseAmountDTO,
      );
      return {
        message: 'Order updated successfully',
        order,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  //SCAN QR CODE

  @Public()
  @ApiOperation({
    summary: 'Scan QR code for Get Status & Balance.',
    description: '',
  })
  @ApiQuery({
    name: 'userId',
    type: String,
    description: 'The ID of the Anonymous User',
    example: '',
  })
  @ApiQuery({
    name: 'qrId',
    type: String,
    description: 'The ID of the QR Code',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Patch('scan-qr')
  async scanQRCode(
    @Query() { qrId, userId }: { qrId: string; userId: string },
  ): Promise<any> {
    try {
      if (typeof userId !== 'string' || !userId || userId.length > 100) {
        throw new CustomHttpException('Invalid userId', HttpStatus.BAD_REQUEST);
      }
      const qrDetail = await this.qrsService.verifyQR(qrId);

      if (!qrDetail) {
        throw new CustomHttpException(
          'QR code not found or invalid',
          HttpStatus.NOT_FOUND,
        );
      }

      if (!qrDetail.isActive || qrDetail.isUsed) {
        throw new CustomHttpException(
          'QR code is inactive or already used',
          HttpStatus.FORBIDDEN,
        );
      }

      const session = await this.qrSessionService.createSession(
        userId,
        qrDetail,
      );

      return {
        message: `QR code scanned successfully`,
        amount: qrDetail.amount,
        id: session,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get Financial Statistics',
    description:
      'Get comprehensive financial statistics including scanned/unscanned QRs and their amounts from finance entity',
  })
  @HttpCode(HttpStatus.OK)
  @Get('financial-statistics')
  async getFinancialStatistics(@Request() { user }: any): Promise<any> {
    try {
      const financialStats = await this.qrsService.getFinancialStatistics();

      return {
        message: 'Financial statistics retrieved successfully',
        data: financialStats,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  // Admins only: the files hold every redeemable code of the campaign.
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Export all QRs of an order to Excel and email',
    description:
      'Generates Excel files for all QRs in an order (splits into up to 3 attachments for large orders, e.g., 10,000 QRs) and emails them.',
  })
  @ApiQuery({
    name: 'orderId',
    type: String,
    required: true,
    description: 'The order ID whose QRs need to be exported',
  })
  @HttpCode(HttpStatus.OK)
  @LogExport('QR codes by email')
  @Post('/export-order-qrs')
  async exportOrderQrs(
    @Request() { user }: any,
    @Query('orderId') orderId: string,
  ): Promise<any> {
    try {
      const recipient = user?.email;
      console.log('hit');
      if (!recipient) {
        throw new CustomHttpException(
          'Recipient email is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const result = await this.qrsService.exportOrderQrsExcel(
        orderId,
        recipient,
      );

      return {
        message: `QR Excel generated and sent to ${recipient}`,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }
}

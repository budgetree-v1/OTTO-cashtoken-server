import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PayoutService } from './payout.service';
import { SinglePayoutDTO } from './dto/single-payout.dto';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { CustomHttpException } from 'src/core/exceptions';
import { TransactionService } from '../transaction/transaction.service';
import { PayoutStatus } from '../transaction/enum/transaction.enum';
import { QrsService } from '../qrs/qrs.service';
import { generateTransactionId } from 'src/utils/helper';
import { WalletService } from '../wallet/wallet.service';
import { ChargeService } from '../charge/charge.service';
import { OtpService } from 'src/providers/otp/otp.service';
import { normalizeIndianMobile } from 'src/core/security/security.utils';

const ONE_MINUTE = 60_000;

/**
 * Public endpoints used by the QR redemption page (cash-token-claim.tsx).
 * Callers are anonymous, so every value that decides money comes from the
 * server: the amount from the QR, the phone from the OTP claim token.
 */
@ApiTags('Payout')
@Controller('payout')
export class PayoutController {
  private readonly logger = new Logger(PayoutController.name);

  constructor(
    private readonly payoutService: PayoutService,
    private readonly qrsService: QrsService,
    private readonly transactionService: TransactionService,
    private readonly cashfreeService: CashfreeService,
    private readonly walletService: WalletService,
    private readonly chargeService: ChargeService,
    private readonly otpService: OtpService,
  ) {}

  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('')
  async generateQRCode(@Body() dto: SinglePayoutDTO): Promise<any> {
    const {
      paymentMode,
      beneAcc,
      beneIfsc,
      email,
      fullName,
      lattitude,
      longitude,
      mobileNumber,
      remarks,
      vpa,
      beneName = '',
      qrID,
      userSelfie,
      claimToken,
    } = dto;

    // 1. The caller must have passed SMS OTP for this mobile number.
    const claim = this.otpService.verifyClaimToken(claimToken);
    const phone = normalizeIndianMobile(mobileNumber);
    if (!claim || claim.phone !== phone) {
      throw new CustomHttpException(
        'Mobile verification expired. Please verify OTP again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // 2. Lock the QR atomically: a second concurrent request gets null here.
    const qr = await this.qrsService.claimQr(qrID);
    if (!qr) {
      throw new CustomHttpException(
        'QR code is invalid, inactive or already used',
        HttpStatus.CONFLICT,
      );
    }

    const releaseQr = async () => {
      try {
        await this.qrsService.unUseQrCode(qrID);
      } catch (e) {
        this.logger.error(`Failed to release QR ${qrID}: ${e?.message}`);
      }
    };

    const order = await this.qrsService.getOrderByID(qr.order);
    if (!order || !order.isActive) {
      await releaseQr();
      throw new CustomHttpException('QR code is not active', HttpStatus.FORBIDDEN);
    }

    // 3. Amount always comes from the QR, never from the request body.
    const amount = Number(qr.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      await releaseQr();
      throw new CustomHttpException('Invalid QR amount', HttpStatus.BAD_REQUEST);
    }

    const transactionCharge = Number(
      await this.chargeService.calculateTransactionCharges(amount, paymentMode),
    );
    const totalDebit = amount + transactionCharge;

    // 4. Debit the wallet atomically before paying anyone.
    const walletAfter = await this.walletService.tryDebit(totalDebit);
    if (!walletAfter) {
      await releaseQr();
      throw new CustomHttpException('Insufficient balance', HttpStatus.FORBIDDEN);
    }
    const afterWalletBalance = walletAfter.currentBalance;
    const beforeWalletBalance = afterWalletBalance + totalDebit;

    const mode = paymentMode === 'bank' ? 'imps' : 'upi';
    const txnId = generateTransactionId('TXN', 30);

    // 5. Record the transaction BEFORE calling the provider, so a payout
    //    can never happen without a record the cron job can reconcile.
    try {
      await this.transactionService.createTransaction({
        transactionID: txnId,
        amount,
        name: fullName,
        email,
        phone,
        remarks,
        lattitude,
        longitude,
        beneAcc: mode === 'imps' ? beneAcc : undefined,
        beneIfsc: mode === 'imps' ? beneIfsc?.toUpperCase() : undefined,
        beneName,
        vpa: mode === 'upi' ? vpa : undefined,
        mode,
        qrID,
        transactionCharge,
        beforeWalletBalance,
        afterWalletBalance,
        userSelfie,
        provider: 'cashfree',
      });
    } catch (error) {
      await this.walletService.addAmount(totalDebit);
      await releaseQr();
      throw new CustomHttpException(
        'Could not start the payout. Please try again.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // 6. Count it before paying. rollbackFailedPayout() always reverses this
    //    entry, so every recorded payout must have made it exactly once.
    try {
      await this.qrsService.updateFinance({
        orderId: qr.order,
        amount,
        quantity: 1,
        transactionCharge,
      });
    } catch (error) {
      this.logger.error(`Finance update failed for ${txnId}: ${error?.message}`);
      // Nothing was counted or paid: undo the rest without reverting finance.
      const settled = await this.transactionService.settlePendingTransaction(
        txnId,
        PayoutStatus.REJECTED,
        'Could not be started. No payment was sent',
      );
      if (settled) {
        await this.walletService.addAmount(totalDebit);
        await releaseQr();
      }
      throw new CustomHttpException(
        'Could not start the payout. Please try again.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // 7. Pay.
    try {
      await this.cashfreeService.singlePayout({
        mode,
        amount: String(amount),
        txnId,
        beneAcc: beneAcc || '',
        beneIfsc: beneIfsc?.toUpperCase() || '',
        vpa: vpa || '',
        beneName,
        fullName,
      });
    } catch (error) {
      const providerStatus = Number(error?.status || error?.getStatus?.());
      // A 4xx from the provider is a definite rejection: undo everything.
      // Anything else (timeout, 5xx) may still have gone through, so leave
      // it PENDING for the cron job to reconcile with the provider.
      if (providerStatus >= 400 && providerStatus < 500) {
        const settled = await this.transactionService.settlePendingTransaction(
          txnId,
          PayoutStatus.REJECTED,
          error?.message,
        );
        if (settled) await this.payoutService.rollbackFailedPayout(settled);
        throw new CustomHttpException(
          'Payout was rejected. Please check your payment details.',
          HttpStatus.BAD_REQUEST,
        );
      }
      this.logger.error(`Payout ${txnId} outcome unknown: ${error?.message}`);
      return {
        message: 'Transaction Pending ...',
        status: true,
        transactionID: txnId,
      };
    }

    return {
      message: 'Transaction Pending ...',
      status: true,
      transactionID: txnId,
    };
  }

  @Throttle({ default: { limit: 30, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Get('status/:transactionId')
  async verify(@Param('transactionId') transactionId: string): Promise<any> {
    if (!/^TXN_[A-Za-z0-9_]{1,60}$/.test(String(transactionId))) {
      throw new CustomHttpException('Transaction not found', 404);
    }

    const transaction =
      await this.transactionService.findTransactionByTransactionID(
        transactionId,
      );
    if (!transaction) {
      throw new CustomHttpException('Transaction not found', 404);
    }

    const status = await this.payoutService.reconcile(transaction);

    if (status === PayoutStatus.SUCCESS) {
      return { message: 'Payment Successfully', status: true };
    }
    if (status === PayoutStatus.REJECTED) {
      throw new CustomHttpException(
        'Payment Failed',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return { message: 'Payment Pending', status: true };
  }

  /**
   * Provider callback. The body is NOT trusted: we only use it to find the
   * transaction, then ask the provider for the real status.
   */
  @Throttle({ default: { limit: 120, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('webhook')
  async webhook(@Body() bodyData: any): Promise<any> {
    const transferId =
      bodyData?.transfer_id ?? bodyData?.data?.transfer_id ?? bodyData?.transferId;

    if (typeof transferId === 'string' && transferId.length <= 64) {
      const transaction =
        await this.transactionService.findTransactionByTransactionID(transferId);
      if (transaction) {
        await this.payoutService.reconcile(transaction);
      }
    }

    // Same answer for known and unknown IDs.
    return { message: 'Successfully', status: true };
  }
}

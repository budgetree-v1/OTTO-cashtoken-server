import { Injectable, Logger } from '@nestjs/common';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { BudgetreeService } from 'src/providers/budgetree/budgetree.service';
import { TransactionService } from '../transaction/transaction.service';
import { QrsService } from '../qrs/qrs.service';
import { WalletService } from '../wallet/wallet.service';
import { PayoutStatus } from '../transaction/enum/transaction.enum';

export type ProviderStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

/** Cashfree v2 transfer statuses that mean the money did not (or will not) arrive. */
const CASHFREE_FAILED = new Set([
  'FAILED',
  'REJECTED',
  'REVERSED',
  'CANCELLED',
  'MANUALLY_REJECTED',
]);

@Injectable()
export class PayoutService {
  private readonly logger = new Logger(PayoutService.name);

  constructor(
    private readonly transactionService: TransactionService,
    private readonly qrsService: QrsService,
    private readonly walletService: WalletService,
    private readonly cashfreeService: CashfreeService,
    private readonly budgetreeService: BudgetreeService,
  ) {}

  /** Asks the payout provider for the real status, and why if it failed. */
  async fetchProviderStatus(
    transaction: any,
  ): Promise<{ status: ProviderStatus; reason?: string }> {
    if (transaction.payoutId) {
      const result = await this.budgetreeService.verifyPayout(
        transaction.payoutId,
      );
      const payout = result.raw?.data?.payout ?? result.raw?.data;
      const reason =
        payout?.failure_reason ?? payout?.status_description ?? result.rawStatus;
      return { status: result.status, reason };
    }

    const ck = await this.cashfreeService.verifyPayout({
      transfer_id: transaction.transactionID,
    });
    if (!ck?.success || !ck.data) return { status: 'PENDING' };
    const status = String(ck.data.status || '').toUpperCase();
    if (status === 'SUCCESS') return { status };
    if (
      CASHFREE_FAILED.has(status) ||
      String(ck.data.transfer_status || '').toUpperCase() === 'FAILED'
    ) {
      const reason = ck.data.status_description ?? ck.data.status_code ?? status;
      return { status: 'FAILED', reason };
    }
    return { status: 'PENDING' };
  }

  /**
   * Puts the QR, finance counters and wallet back after a failed payout.
   * Call only after settlePendingTransaction() returned a document, so it runs once.
   */
  async rollbackFailedPayout(transaction: any) {
    const qr = await this.qrsService.unUseQrCode(transaction.qrID);
    if (qr?.order) {
      await this.qrsService.revertFinance({
        orderId: qr.order,
        amount: Number(transaction.amount),
        quantity: 1,
        transactionCharge: Number(transaction.transactionCharge || 0),
      });
    }
    // Refund exactly what was debited: payout amount + transaction charge.
    await this.walletService.addAmount(
      Number(transaction.amount) + Number(transaction.transactionCharge || 0),
    );
  }

  /**
   * Single place that settles a pending transaction from the provider's
   * answer. Used by the status endpoint, the webhook and the cron job.
   * Never trusts a status sent by a client or webhook body.
   */
  async reconcile(transaction: any): Promise<PayoutStatus> {
    if (!transaction) return PayoutStatus.PENDING;
    if (transaction.payoutStatus !== PayoutStatus.PENDING) {
      return transaction.payoutStatus;
    }

    let status: ProviderStatus;
    let reason: string | undefined;
    try {
      ({ status, reason } = await this.fetchProviderStatus(transaction));
    } catch (error) {
      this.logger.warn(
        `Could not fetch provider status for ${transaction.transactionID}: ${error?.message}`,
      );
      return PayoutStatus.PENDING;
    }

    if (status === 'SUCCESS') {
      await this.transactionService.settlePendingTransaction(
        transaction.transactionID,
        PayoutStatus.SUCCESS,
      );
      return PayoutStatus.SUCCESS;
    }

    if (status === 'FAILED') {
      const settled = await this.transactionService.settlePendingTransaction(
        transaction.transactionID,
        PayoutStatus.REJECTED,
        reason && String(reason),
      );
      if (settled) {
        await this.rollbackFailedPayout(settled);
        this.logger.log(
          `Transaction ${transaction.transactionID} failed and was rolled back`,
        );
      }
      return PayoutStatus.REJECTED;
    }

    return PayoutStatus.PENDING;
  }
}

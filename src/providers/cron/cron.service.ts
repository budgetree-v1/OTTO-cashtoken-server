import { HttpStatus, Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { CustomHttpException } from 'src/core/exceptions';
import { PayoutService } from 'src/modules/payout/payout.service';
import { PayoutStatus } from 'src/modules/transaction/enum/transaction.enum';
import { TransactionService } from 'src/modules/transaction/transaction.service';
import { CashfreeService } from '../cashfree/cashfree.service';
import { BudgetreeService } from '../budgetree/budgetree.service';
import { QrsService } from 'src/modules/qrs/qrs.service';
import { WalletService } from 'src/modules/wallet/wallet.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class CronService implements OnModuleInit, OnModuleDestroy {
  private pendingTransactionsInterval: NodeJS.Timeout;
  private fiveMinutesInterval: NodeJS.Timeout;
  private lowBalanceInterval: NodeJS.Timeout;

  constructor(
    private readonly payoutService: PayoutService,
    private readonly transactionService: TransactionService,
    private readonly cashfreeService: CashfreeService,
    private readonly budgetreeService: BudgetreeService,
    private readonly qrsService: QrsService,
    private readonly walletService: WalletService,
    private readonly mailService: MailService,
  ) {}
  private readonly logger = new Logger(CronService.name);

  onModuleInit() {
    this.logger.log('Starting cron jobs...');
    
    // Start pending transactions processing every 5 minutes
    this.pendingTransactionsInterval = setInterval(() => {
      this.handlePendingTransactions().catch(error => {
        this.logger.error('Error in pending transactions cron:', error);
      });
    }, 300000); // 5 minutes (300000 ms)

    // Start five minutes interval
    this.fiveMinutesInterval = setInterval(() => {
      this.handleEveryFiveMinutes();
    }, 300000); // 5 minutes

    // Start low balance alert every 6 hours
    this.lowBalanceInterval = setInterval(() => {
      this.handleLowBalanceAlert().catch((error) => {
        this.logger.error('Error in low balance alert cron:', error);
      });
    }, 6 * 60 * 60 * 1000); // 6 hours

    // Run initial balance check immediately
    this.handleLowBalanceAlert().catch((error) => {
      this.logger.error('Error in initial low balance alert check:', error);
    });

    this.logger.log('Cron jobs started successfully');
  }

  onModuleDestroy() {
    this.logger.log('Stopping cron jobs...');
    
    if (this.pendingTransactionsInterval) {
      clearInterval(this.pendingTransactionsInterval);
    }
    
    if (this.fiveMinutesInterval) {
      clearInterval(this.fiveMinutesInterval);
    }

    if (this.lowBalanceInterval) {
      clearInterval(this.lowBalanceInterval);
    }
    
    this.logger.log('Cron jobs stopped');
  }

  // Process pending transactions every 5 minutes (can be called manually or by external scheduler)
  async handlePendingTransactions() {
    this.logger.debug('Processing pending transactions');

    try {
      const transactions =
        await this.transactionService.getPendingTransactions();

      if (transactions.length === 0) {
        this.logger.debug('No pending transactions found');
        return;
      }

      this.logger.log(`Found ${transactions.length} pending transactions`);

      // Process transactions in parallel with proper error handling
      const results = await Promise.allSettled(
        transactions.map((transaction) => this.processTransaction(transaction)),
      );

      // Log results
      const successful = results.filter(
        (result) => result.status === 'fulfilled',
      ).length;
      const failed = results.filter(
        (result) => result.status === 'rejected',
      ).length;

      this.logger.log(
        `Processed ${successful} transactions successfully, ${failed} failed`,
      );
    } catch (error) {
      this.logger.error('Error in handlePendingTransactions:', error);
      // Don't throw here to prevent cron job from stopping
    }
  }

  /**
   * Process individual transaction with proper error handling
   */
  private async processTransaction(transaction: any): Promise<void> {
    try {
      // Shared with the status endpoint and webhook; settles each
      // transaction at most once, so rollbacks can't run twice.
      const status = await this.payoutService.reconcile(transaction);
      this.logger.debug(`Transaction ${transaction.transactionID}: ${status}`);
    } catch (error) {
      this.logger.error(
        `Error processing transaction ${transaction.transactionID}: ${error?.message}`,
      );
      // Don't rethrow to prevent affecting other transactions
    }
  }

  // Example: Run every 5 minutes (can be called manually or by external scheduler)
  handleEveryFiveMinutes() {
    this.logger.debug('Called every 5 minutes');
  }

  /**
   * Check wallet balance and notify when it drops below the defined threshold.
   */
  private async handleLowBalanceAlert() {
    const threshold = 500000; // 5 lakh
    const recipient = process.env.LOW_BALANCE_ALERT_EMAIL;
    if (!recipient) {
      this.logger.warn('LOW_BALANCE_ALERT_EMAIL is not set; skipping low-balance alert');
      return;
    }

    try {
      const balanceInfo = await this.walletService.getAvailableBalance('');
      const currentBalance = balanceInfo?.currentBalance ?? 0;

      if (currentBalance >= threshold) {
        return;
      }

      const formattedBalance = currentBalance.toLocaleString('en-IN', {
        maximumFractionDigits: 2,
      });
      const formattedThreshold = threshold.toLocaleString('en-IN');

      const html = `
        <p>Hi Team,</p>
        <p>The wallet balance has dropped below the configured threshold.</p>
        <ul>
          <li>Current Balance: ₹${formattedBalance}</li>
          <li>Threshold: ₹${formattedThreshold}</li>
        </ul>
        <p>Please take the necessary action to top up the wallet.</p>
        <p>Cash Token Alerts</p>
      `;

      await this.mailService.sendMail(
        recipient,
        'Wallet balance low',
        html,
      );

      this.logger.warn(
        `Wallet balance low alert sent. Current balance: ₹${formattedBalance}`,
      );
    } catch (error) {
      this.logger.error('Error checking wallet balance:', error);
    }
  }
}

import { Module } from '@nestjs/common';
import { CronService } from './cron.service';
import { PayoutModule } from 'src/modules/payout/payout.module';
import { TransactionModule } from 'src/modules/transaction/transaction.module';
import { QRsModule } from 'src/modules/qrs/qrs.module';
import { WalletModule } from 'src/modules/wallet/wallet.module';
import { CashfreeModule } from '../cashfree/cashfree.module';
import { CashfreeService } from '../cashfree/cashfree.service';
import { BudgetreeModule } from '../budgetree/budgetree.module';
import { HttpModule, HttpService } from '@nestjs/axios';
import { MailService } from '../mail/mail.service';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [
    PayoutModule,
    TransactionModule,
    QRsModule,
    WalletModule,
    CashfreeModule,
    BudgetreeModule,
    HttpModule,
    MailModule
  ],
  providers: [CronService,CashfreeService],
  exports: [CronService],
})
export class CronModule {}

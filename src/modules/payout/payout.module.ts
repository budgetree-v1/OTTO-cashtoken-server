import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PayoutController } from './payout.controller';
import { PayoutService } from './payout.service';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { HttpModule } from '@nestjs/axios';
import { CashfreeModule } from 'src/providers/cashfree/cashfree.module';
import { BudgetreeModule } from 'src/providers/budgetree/budgetree.module';
import { TransactionService } from '../transaction/transaction.service';
import { QrsService } from '../qrs/qrs.service';
import { QRsModule } from '../qrs/qrs.module';
import { SmsService } from 'src/providers/sms/sms.service';
import { QrSessionService } from '../qrs/qr-session.service';
import { ChargeService } from '../charge/charge.service';
import { ChargeModule } from '../charge/charge.module';

@Global()
@Module({
  imports: [HttpModule, CashfreeModule, BudgetreeModule, QRsModule, ChargeModule],
  controllers: [PayoutController],
  providers: [
    PayoutService,
    CashfreeService,
    TransactionService,
    SmsService,
    // QrsService,
    QrSessionService,
    ChargeService
  ],
  exports: [PayoutService],
})
export class PayoutModule {}

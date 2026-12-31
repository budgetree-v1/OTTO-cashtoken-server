import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  RECHARGE_MODEL,
  RechargeSchema,
} from '../bankAccount/entity/recharge.entity';
import {
  FUND_REQUEST_MODEL,
  FundRequestSchema,
} from '../fund-request/fund-request.entity';
import { ORDER_MODEL, OrderSchema } from '../qrs/entity/order.entity';
import { QR_MODEL, QRSchema } from '../qrs/entity/qr.entity';
import {
  TRANSACTION_MODEL,
  TransactionSchema,
} from '../transaction/entity/transaction.entity';
import { WALLET_MODEL, WalletSchema } from '../wallet/entity/wallet.entity';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TRANSACTION_MODEL, schema: TransactionSchema },
      { name: QR_MODEL, schema: QRSchema },
      { name: ORDER_MODEL, schema: OrderSchema },
      { name: RECHARGE_MODEL, schema: RechargeSchema },
      { name: FUND_REQUEST_MODEL, schema: FundRequestSchema },
      { name: WALLET_MODEL, schema: WalletSchema },
    ]),
  ],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}

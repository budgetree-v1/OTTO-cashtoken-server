import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { StaticsCotroller } from './stastics.controller';
import { StaticsService } from './stastics.service';
import { UserModule } from '../user/user.module';
import { QRsModule } from '../qrs/qrs.module';
import { CustomerModule } from '../customer/customer.module';
import { TransactionModule } from '../transaction/transaction.module';
import { ChargeModule } from '../charge/charge.module';
import { TRANSACTION_MODEL, TransactionSchema } from '../transaction/entity/transaction.entity';
import { USER_MODEL, UserSchema } from '../user/entitiy/user.entity';
import { ORDER_MODEL, OrderSchema } from '../qrs/entity/order.entity';
import { QR_MODEL, QRSchema } from '../qrs/entity/qr.entity';
import { FINANCE_MODEL, FinanceSchema } from '../qrs/entity/finance.entity';
import { CHARGE_MODEL, ChargeSchema } from '../charge/entity/charge.entity';
import { TransactionService } from '../transaction/transaction.service';

@Module({
  imports: [
    UserModule, 
    QRsModule, 
    TransactionModule,
    ChargeModule,
    CustomerModule,
    MongooseModule.forFeature([
      { name: TRANSACTION_MODEL, schema: TransactionSchema },
      { name: USER_MODEL, schema: UserSchema },
      { name: ORDER_MODEL, schema: OrderSchema },
      { name: QR_MODEL, schema: QRSchema },
      { name: FINANCE_MODEL, schema: FinanceSchema },
      { name: CHARGE_MODEL, schema: ChargeSchema },
    ])
  ],
  controllers: [StaticsCotroller],
  providers: [StaticsService,TransactionService],
  exports: [StaticsService],
})
export class StaticsModule {}

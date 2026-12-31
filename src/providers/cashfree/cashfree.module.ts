import { Module } from '@nestjs/common';
import { CashfreeService } from './cashfree.service';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Transaction,
  TransactionSchema,
} from 'src/modules/transaction/entity/transaction.entity';
import { QRsModule } from 'src/modules/qrs/qrs.module';

@Module({
  imports: [
    HttpModule,
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionSchema },
    ]),
    QRsModule,
    CashfreeModule,

  ],
  controllers: [],
  providers: [CashfreeService],
  exports: [CashfreeService],
})
export class CashfreeModule {}

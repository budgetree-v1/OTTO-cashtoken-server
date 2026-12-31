import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Transaction, TransactionSchema } from './entity/transaction.entity';
import { ORDER_MODEL, OrderSchema } from '../qrs/entity/order.entity';
import { QR_MODEL, QRSchema } from '../qrs/entity/qr.entity';
import { TransactionService } from './transaction.service';
import { TransactionController } from './transaction.controller';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionSchema },
      { name: QR_MODEL, schema: QRSchema },
      { name: ORDER_MODEL, schema: OrderSchema },
    ]),
  ],
  controllers: [TransactionController],
  providers: [TransactionService],
  exports: [MongooseModule,TransactionService],
})
export class TransactionModule {}

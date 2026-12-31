import { Module } from '@nestjs/common';
import { ChargeController } from './charge.controller';
import { ChargeService } from './charge.service';
import { MongooseModule } from '@nestjs/mongoose';
import { CHARGE_MODEL, ChargeSchema } from './entity/charge.entity';
import { TransactionModule } from '../transaction/transaction.module';
import { TransactionService } from '../transaction/transaction.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CHARGE_MODEL, schema: ChargeSchema }]),
    TransactionModule,
  ],
  controllers: [ChargeController],
  providers: [ChargeService,TransactionService],
  exports: [ChargeService, MongooseModule],
})
export class ChargeModule {}

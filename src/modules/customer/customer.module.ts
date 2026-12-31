import { Module } from '@nestjs/common';
import { QRsModule } from '../qrs/qrs.module';
import { TransactionModule } from '../transaction/transaction.module';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';

@Module({
  imports: [TransactionModule, QRsModule],
  controllers: [CustomerController],
  providers: [CustomerService],
  exports: [CustomerService],
})
export class CustomerModule {}

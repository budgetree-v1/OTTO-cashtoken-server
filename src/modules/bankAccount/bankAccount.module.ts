import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BankAccount, BankAccountSchema } from './entity/bankAccount.entity';
import { RechargeSchema, RechargeWallet } from './entity/recharge.entity';
import { BankAccountController } from './bankAccount.controler';
import { BankAccountService } from './bankAccount.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: BankAccount.name, schema: BankAccountSchema },
      { name: RechargeWallet.name, schema: RechargeSchema },
    ]),
  ],
  controllers: [BankAccountController],
  providers: [BankAccountService],
  exports: [],
})
export class BankAccountModule {}

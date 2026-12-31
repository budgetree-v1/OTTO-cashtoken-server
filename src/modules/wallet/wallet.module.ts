import { Global, Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { CashfreeModule } from 'src/providers/cashfree/cashfree.module';
import { HttpModule } from '@nestjs/axios';
import { MongooseModule } from '@nestjs/mongoose';
import { Wallet, WalletSchema } from './entity/wallet.entity';

@Global()

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Wallet.name, schema: WalletSchema }]),
    CashfreeModule,
    HttpModule,
  ],
  controllers: [WalletController],
  providers: [WalletService],
  exports: [MongooseModule, WalletService],
})
export class WalletModule {}

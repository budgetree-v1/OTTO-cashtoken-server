import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { WalletModule } from './wallet/wallet.module';
import { QRsModule } from './qrs/qrs.module';
import { TransactionModule } from './transaction/transaction.module';
import { UploadModule } from './upload/upload.module';
import { BankAccountModule } from './bankAccount/bankAccount.module';
import { PayoutModule } from './payout/payout.module';
import { StaticsModule } from './stastics/stastics.module';
import { ProductModule } from './product/product.module';
import { OutletModule } from './outlet/outlet.module';
import { CustomerModule } from './customer/customer.module';
import { ExportLogModule } from './export-log/export-log';
import { FundRequestModule } from './fund-request/fund-request.module';
import { NotificationModule } from './notification/notification.module';
import { ReportModule } from './report/report.module';
import { ThreeDQRModule } from './three-d-qr/three-d-qr.module';

@Module({
  imports: [
    UserModule,
    QRsModule,
    TransactionModule,
    WalletModule,
    UploadModule,
    BankAccountModule,
    PayoutModule,
    StaticsModule,
    ProductModule,
    OutletModule,
    ThreeDQRModule,
    NotificationModule,
    CustomerModule,
    FundRequestModule,
    ReportModule,
    ExportLogModule,
  ],
})
export class ModulesModule {}

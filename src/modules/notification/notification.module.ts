import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { QRsModule } from '../qrs/qrs.module';
import { TransactionModule } from '../transaction/transaction.module';
import {
  NOTIFICATION_READ_MODEL,
  NotificationReadSchema,
} from './notification-read.entity';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

@Module({
  imports: [
    QRsModule,
    TransactionModule,
    MongooseModule.forFeature([
      { name: NOTIFICATION_READ_MODEL, schema: NotificationReadSchema },
    ]),
  ],
  controllers: [NotificationController],
  providers: [NotificationService],
})
export class NotificationModule {}

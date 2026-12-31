// queue.module.ts
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QRProcessor } from './qr.processor';
import { MongooseModule } from '@nestjs/mongoose';
import { QR_MODEL, QRSchema } from 'src/modules/qrs/entity/qr.entity';
import { RedisService } from '../redis/redis.service';
import { QrsService } from 'src/modules/qrs/qrs.service';
import { MailService } from '../mail/mail.service';
import { ExcelService } from '../excel/excel.service';
import { ORDER_MODEL, OrderSchema } from 'src/modules/qrs/entity/order.entity';
import {
  FINANCE_MODEL,
  FinanceSchema,
} from 'src/modules/qrs/entity/finance.entity';
import { redisConnectionOptions } from '../redis/redis.config';
import { Counter, COUNTER_MODEL, CounterSchema } from './entity/counter.entity';

@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({ connection: redisConnectionOptions() }),
    }),
    BullModule.registerQueue({
      name: 'qr-code', // ✅ must match @InjectQueue('qr-code')
    }),
    MongooseModule.forFeature([{ name: QR_MODEL, schema: QRSchema }]),
    MongooseModule.forFeature([{ name: ORDER_MODEL, schema: OrderSchema }]),
    MongooseModule.forFeature([{ name: FINANCE_MODEL, schema: FinanceSchema }]),
    MongooseModule.forFeature([{ name: COUNTER_MODEL, schema: CounterSchema }]),
  ],
  exports: [BullModule],
  // ✅ Must export to share with other modules
  providers: [QRProcessor, RedisService, QrsService, MailService, ExcelService],
})
export class QueueModule {}

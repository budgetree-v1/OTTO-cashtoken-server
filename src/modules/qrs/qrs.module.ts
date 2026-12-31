import { Module } from '@nestjs/common';
import { QrsController } from './qrs.controller';
import { QrsService } from './qrs.service';
import { MongooseModule } from '@nestjs/mongoose';
import { QR_MODEL, QRSchema } from './entity/qr.entity';
import { QueueModule } from 'src/providers/queue/queue.module';
import { QRProcessor } from 'src/providers/queue/qr.processor';
import { CampaignHistoryService } from './campaign-history.service';
import { CampaignService } from './campaign.service';
import { ProductModule } from '../product/product.module';
import { SseController } from './qr-sse.controller';
import { MailService } from 'src/providers/mail/mail.service';
import { ExcelService } from 'src/providers/excel/excel.service';
import { RedisService } from 'src/providers/redis/redis.service';
import { ORDER_MODEL, OrderSchema } from './entity/order.entity';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { HttpModule } from '@nestjs/axios';
import { ChargeService } from '../charge/charge.service';
import { ChargeModule } from '../charge/charge.module';
import { QrSessionService } from './qr-session.service';
import { QRSESSION_MODEL, QRSessionSchema } from './entity/qr-session.entity';
import { FINANCE_MODEL, FinanceSchema } from './entity/finance.entity';
import {
  COUNTER_MODEL,
  CounterSchema,
} from 'src/providers/queue/entity/counter.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: QR_MODEL, schema: QRSchema },
      { name: ORDER_MODEL, schema: OrderSchema },
      { name: QRSESSION_MODEL, schema: QRSessionSchema },
      { name: FINANCE_MODEL, schema: FinanceSchema },
      { name: COUNTER_MODEL, schema: CounterSchema },
    ]),
    QueueModule,
    HttpModule,
    ChargeModule,
    ProductModule,
  ],
  controllers: [QrsController, SseController],
  providers: [
    QrsService,
    CampaignService,
    CampaignHistoryService,
    QRProcessor,
    MailService,
    ExcelService,
    RedisService,
    CashfreeService,
    ChargeService,
    QrSessionService,
  ],
  exports: [QrsService, MongooseModule],
})
export class QRsModule {}

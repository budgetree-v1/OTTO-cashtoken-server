import { Module } from '@nestjs/common';
import { DiscordModule } from './discord/discord.module';
import { MailModule } from './mail/mail.module';
import { CashfreeModule } from './cashfree/cashfree.module';
import { QueueModule } from './queue/queue.module';
import { ExcelModule } from './excel/excel.module';
import { RedisModule } from './redis/redis.module';
import { SmsModule } from './sms/sms.module';
import { CronModule } from './cron/cron.module';

@Module({
  imports: [
    DiscordModule,
    MailModule,
    CashfreeModule,
    QueueModule,
    ExcelModule,
    RedisModule,
    SmsModule,
    CronModule,
  ],
  controllers: [],
  providers: [],
})
export class ProvidersModule {}

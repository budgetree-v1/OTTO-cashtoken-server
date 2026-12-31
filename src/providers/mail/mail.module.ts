import { Module } from '@nestjs/common';
import { MailerModule, MailerOptions } from '@nestjs-modules/mailer';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';
import { LoggerService } from '../logger/logger.service';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) =>
        ({
          transport: {
            host: process.env.MAIL_HOST,
            port: Number(process.env.MAIL_PORT) || 587,
            // 465 speaks TLS from the first byte; the others switch to it
            secure: Number(process.env.MAIL_PORT) === 465,
            // Signing in to the mail server takes seconds: keep connections open
            // so that a login code does not wait for it
            pool: true,
            maxConnections: 5,
            // A login waits for its email: don't hang for minutes
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            auth: {
              user: process.env.MAIL_USER,
              pass: process.env.MAIL_PASS,
            },
          },
          defaults: {
            from: `"DigitalCashToken" ${process.env.MAIL_USER}`,
          },
          template: {
            dir: process.cwd() + '/src/utils/templates/',
            adapter: new HandlebarsAdapter(),
            options: {
              strict: false,
            },
          },
        }) as MailerOptions,
    }),
  ],
  providers: [MailService, LoggerService],
  exports: [MailService],
})
export class MailModule {}

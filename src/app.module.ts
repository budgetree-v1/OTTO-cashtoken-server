import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { LoggerModule } from './providers/logger/logger.module';
import { AuthModule } from './authantication/auth.module';
import { DatabaseModule } from './database/mongoose/mongoose.module';
import { ModulesModule } from './modules/modules.module';
import { ProvidersModule } from './providers/providers.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { ChargeModule } from './modules/charge/charge.module';
import { SmsService } from './providers/sms/sms.service';
import { CashfreeService } from './providers/cashfree/cashfree.service';
import { CashfreeModule } from './providers/cashfree/cashfree.module';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { OtpModule } from './providers/otp/otp.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath:
        process.env.NODE_ENV == 'development'
          ? '.development.env'
          : '.production.env',
      cache: true,
      expandVariables: true,
      load: configuration,
    }),
    // Global rate limit per client IP; stricter limits are set per route with @Throttle.
    // In-memory storage: if you run several instances, switch to a Redis store.
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 120 },
    ]),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads', // URL prefix
      serveStaticOptions: {
        index: false,
        dotfiles: 'deny',
        fallthrough: false,
        setHeaders: (res) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        },
      },
    }),
    OtpModule,
    LoggerModule,
    AuthModule,
    DatabaseModule,
    ModulesModule,
    ProvidersModule,
    ModulesModule,
    ChargeModule,
    CashfreeModule
  ],
  controllers: [AppController],
  providers: [
    AppService,
    SmsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LocalStrategy } from './strategy/local.strategy';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategy/jwt.strategy';
import { UserService } from 'src/modules/user/user.service';
import { UserModule } from 'src/modules/user/user.module';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { SmsService } from 'src/providers/sms/sms.service';
import { MailModule } from 'src/providers/mail/mail.module';

@Module({
  imports: [
    ConfigModule,
    UserModule,
    MailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) {
          throw new Error('JWT_SECRET must be set and at least 32 characters long');
        }
        return {
          secret,
          signOptions: {
            algorithm: 'HS256',
            expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '24h',
          },
          verifyOptions: { algorithms: ['HS256'] },
        } as any;
      },
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy, JwtStrategy, SmsService],
  exports: [AuthService],
})
export class AuthModule {}

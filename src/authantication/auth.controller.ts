import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Logger,
  Post,
  Query,
  Request,
  Response,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CustomHttpException } from 'src/core/exceptions';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { SignInDTO } from './dto/signIn.dto';
import { SmsService } from 'src/providers/sms/sms.service';
import { MailService } from 'src/providers/mail/mail.service';
import { VerifyEmailOTPDTO } from './dto/verify-email-otp.dto';
import { VerifyOTPUnifiedDTO } from './dto/verify-otp-unified.dto';
import { UserService } from 'src/modules/user/user.service';
import { OtpService } from 'src/providers/otp/otp.service';
import {
  INDIAN_MOBILE_REGEX,
  normalizeEmail,
  normalizeIndianMobile,
} from 'src/core/security/security.utils';

const ONE_MINUTE = 60_000;
const ACCESS_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000; // 24 hours

@ApiTags('User')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private authService: AuthService,
    private smsService: SmsService,
    private mailService: MailService,
    private userService: UserService,
    private otpService: OtpService,
  ) {}

  private setAuthCookie(res: any, accessToken: string) {
    res.cookie('access-token', accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: ACCESS_COOKIE_MAX_AGE,
    });
  }

  @ApiCookieAuth('access-token')
  @ApiOperation({
    summary: 'Validate User Login',
    description:
      'Checks the password, then sends a 6-digit OTP by SMS (Kaleyra) to the mobile number registered on the account',
  })
  @ApiResponse({ status: 200, description: 'OTP sent by SMS.' })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('signIn')
  @UseGuards(LocalAuthGuard)
  async validateUserForLogin(
    @Request() { user }: any,
    @Body() _signInDTO: SignInDTO,
    @Ip() ip: string,
    @Response() res: any,
  ): Promise<void> {
    // The password has already been checked by LocalAuthGuard.
    const mobile = normalizeIndianMobile(user.phoneNumber);
    if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      throw new CustomHttpException(
        'No valid mobile number is registered on this account. Please contact support.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Redis-backed per-phone, per-IP and global SMS limits (throws 429).
    await this.smsService.assertCanSend(mobile, ip);

    // The challenge is bound to the email, so verify-email-otp keeps working.
    const { challengeId, otp } = await this.otpService.createChallenge(
      user.email,
      'login',
    );
    await this.smsService.sendSMS(mobile, otp);

    res.status(200).json({
      message: `OTP sent to your registered mobile number ${SmsService.maskMobile(mobile)}`,
      token: challengeId,
    });
  }

  @ApiOperation({
    summary: 'Send OTP',
    description:
      'Sends a login OTP to the account: by SMS when a phone number is given, by email when an email is given.',
  })
  @ApiResponse({ status: 200, description: 'OTP sent successfully.' })
  @ApiQuery({ name: 'phoneNumber', required: false, type: String })
  @ApiQuery({ name: 'email', required: false, type: String })
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Get('send-otp')
  async sendOTP(@Query() query: any, @Ip() ip: string): Promise<any> {
    const phoneNumber =
      typeof query?.phoneNumber === 'string' ? query.phoneNumber.trim() : '';
    const email = normalizeEmail(
      typeof query?.email === 'string' ? query.email : '',
    );

    if (!phoneNumber && !email) {
      throw new CustomHttpException(
        'Please provide either phoneNumber or email',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      phoneNumber &&
      (phoneNumber.length > 20 ||
        !INDIAN_MOBILE_REGEX.test(normalizeIndianMobile(phoneNumber)))
    ) {
      throw new CustomHttpException(
        'Please enter a valid 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      email &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      throw new CustomHttpException(
        'Please enter a valid email or 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }

    const identifier = phoneNumber ? normalizeIndianMobile(phoneNumber) : email;
    if (
      await this.otpService.hitLimit(
        `send-otp:${identifier}`,
        5,
        3600,
      )
    ) {
      throw new CustomHttpException(
        'Too many OTP requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Every limit is checked before the lookup: a 429 here is the same for known
    // and unknown accounts, and nobody is told "sent" when nothing was sent.
    if (phoneNumber) await this.smsService.assertCanRequestSms(identifier, ip);
    else await this.smsService.assertCanRequest(identifier, ip);

    const user = phoneNumber
      ? await this.userService.findUserByPhoneNumber(identifier)
      : await this.userService.findUser(email);

    // Word for word the same when there is no such account (no user enumeration).
    const genericResponse = (token: string) => ({
      message: `OTP has been sent to your registered ${phoneNumber ? 'mobile number' : 'email address'}`,
      token,
    });

    if (!user) {
      this.logger.warn('Login OTP not sent: no matching account');
      return genericResponse(this.otpService.createDecoyChallenge());
    }

    // The code goes where the person signs in: email here, SMS below.
    if (!phoneNumber) {
      const { challengeId, otp } = await this.otpService.createChallenge(
        identifier,
        'login',
      );
      await this.mailService.sendLoginOtp(user.email, otp);
      return genericResponse(challengeId);
    }

    // The account was found by this number, so it is the registered one.
    const mobile = identifier;
    await this.smsService.countGlobalSend(mobile);

    const { challengeId, otp } = await this.otpService.createChallenge(
      identifier,
      'login',
    );
    await this.smsService.sendSMS(mobile, otp);

    return genericResponse(challengeId);
  }

  @ApiOperation({ summary: 'Send OTP by SMS for QR redemption' })
  @Throttle({ default: { limit: 3, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Get('send-otp-qr')
  async sendOTPForQR(@Query() query: any, @Ip() ip: string): Promise<any> {
    const phoneNumber = normalizeIndianMobile(query?.phoneNumber);
    if (!INDIAN_MOBILE_REGEX.test(phoneNumber)) {
      throw new CustomHttpException(
        'Please enter a valid 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Redis-backed per-phone, per-IP and global SMS limits (throws 429).
    await this.smsService.assertCanSend(phoneNumber, ip);

    const { challengeId, otp } = await this.otpService.createChallenge(
      phoneNumber,
      'qr-claim',
    );
    await this.smsService.sendSMS(phoneNumber, otp);

    return {
      message: 'OTP sent successfully via SMS',
      token: challengeId,
    };
  }

  @ApiOperation({
    summary: 'Verify QR redemption OTP',
    description:
      'Verifies the SMS OTP and returns a short-lived claimToken that POST /payout requires.',
  })
  @ApiQuery({ name: 'otp', required: true, type: String })
  @ApiQuery({ name: 'token', required: true, type: String })
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Get('verify-otp')
  async verifyOTP(@Query() query: any): Promise<any> {
    const phone = await this.otpService.verifyChallenge(
      query?.token,
      query?.otp,
      'qr-claim',
    );
    if (!phone) {
      throw new CustomHttpException(
        'Invalid OTP or Expire',
        HttpStatus.BAD_REQUEST,
      );
    }

    return {
      message: 'OTP verified successfully',
      claimToken: this.otpService.issueClaimToken(phone),
    };
  }

  @ApiOperation({
    summary: 'Verify Email OTP and Login',
    description: 'Verifies the email OTP and logs the user in if valid.',
  })
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-email-otp')
  async verifyEmailOTP(
    @Body() verifyEmailOTPDTO: VerifyEmailOTPDTO,
    @Response() res: any,
  ): Promise<void> {
    const { email, otp, token } = verifyEmailOTPDTO;
    const normalizedEmail = normalizeEmail(email);

    const ok = await this.otpService.verifyChallenge(
      token,
      otp,
      'login',
      normalizedEmail,
    );
    if (!ok) {
      throw new CustomHttpException(
        'Invalid or expired OTP',
        HttpStatus.BAD_REQUEST,
      );
    }

    const user = await this.authService.validateUser(normalizedEmail);
    const data = await this.authService.login(user);
    this.setAuthCookie(res, data.access_token);

    res.status(200).json({
      message: 'OTP verified successfully. User logged in!',
      access_token: data.access_token,
      data: this.authService.toPublicUser(user),
    });
  }

  @ApiOperation({
    summary: 'Verify OTP and Login (Unified)',
    description:
      'Verifies the OTP sent for an email or phone number and logs the user in if valid.',
  })
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-otp-login')
  async verifyOTPAndLogin(
    @Body() verifyOTPUnifiedDTO: VerifyOTPUnifiedDTO,
    @Response() res: any,
  ): Promise<void> {
    const { email, phoneNumber, otp, token } = verifyOTPUnifiedDTO;

    if (!email && !phoneNumber) {
      throw new BadRequestException(
        'Please provide either email or phoneNumber',
      );
    }

    const identifier = email
      ? normalizeEmail(email)
      : normalizeIndianMobile(phoneNumber);
    const ok = await this.otpService.verifyChallenge(
      token,
      otp,
      'login',
      identifier,
    );
    if (!ok) {
      throw new CustomHttpException(
        'Invalid or expired OTP',
        HttpStatus.BAD_REQUEST,
      );
    }

    const user = email
      ? await this.authService.validateUser(identifier)
      : await this.userService.findUserByPhoneNumber(identifier);
    if (!user) {
      throw new CustomHttpException(
        'Invalid or expired OTP',
        HttpStatus.BAD_REQUEST,
      );
    }

    const data = await this.authService.login(user);
    this.setAuthCookie(res, data.access_token);

    res.status(200).json({
      message: 'OTP verified successfully. User logged in!',
      access_token: data.access_token,
      data: this.authService.toPublicUser(user),
    });
  }
}

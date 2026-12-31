import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { OtpService } from 'src/providers/otp/otp.service';

const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_WINDOW_SECONDS = 15 * 60;

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(
    private authService: AuthService,
    private otpService: OtpService,
  ) {
    super({
      usernameField: 'email',
    });
  }

  async validate(email: string, password: string): Promise<any> {
    // Per-account lockout on top of the per-IP throttle, so a password can't
    // be brute-forced from many IPs. Counts every attempt in the window.
    const key = `login-attempt:${String(email ?? '')
      .trim()
      .toLowerCase()}`;
    if (
      await this.otpService.hitLimit(
        key,
        MAX_FAILED_LOGINS,
        FAILED_LOGIN_WINDOW_SECONDS,
      )
    ) {
      throw new UnauthorizedException(
        'Too many login attempts. Please try again later.',
      );
    }

    try {
      const user = await this.authService.validateUser(email);
      const isMatch =
        !!user?.password &&
        (await this.authService.compare(password, user.password));
      if (!isMatch) {
        throw new UnauthorizedException('Invalid email or password');
      }
      // const isActive = user?.status;
      // if (!isActive) {
      //   throw new UnauthorizedException(
      //     'User have not Permission to login Portal!',
      //   );
      // }
      return {
        _id: user?._id,
        name: user?.fullName,
        phoneNumber: user?.phoneNumber,
        email: user?.email,
        role: user?.role,
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid email or password');
    }
  }
}

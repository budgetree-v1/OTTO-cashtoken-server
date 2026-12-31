import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt, JwtFromRequestFunction } from 'passport-jwt';

import { AuthService } from '../auth.service';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
// import { UserService } from 'src/modules/user/user.service';

const extractJwtFromCookie: JwtFromRequestFunction = (req: any) => {
  if (req.cookies && 'access-token' in req.cookies) {
    return req.cookies['access-token'];
  }
  return null;
};

// Portals without a token send "Bearer undefined" or "Bearer null": those are
// not tokens, so the cookie is used instead.
const extractJwtFromHeader: JwtFromRequestFunction = (req: any) => {
  const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
  return token?.split('.').length === 3 ? token : null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly authService: AuthService,
    // private readonly userService: UserService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // The token first: the browser may still send the cookie of an earlier
        // login, and the request would then run as that other account.
        extractJwtFromHeader,
        extractJwtFromCookie,
      ]),
      secretOrKey: process.env.JWT_SECRET,
      algorithms: ['HS256'],
      ignoreExpiration: false,
      passReqToCallback: false,
    });
  }

  async validate(payload: any): Promise<any> {
    try {
      if (!payload) {
        throw new BadRequestException('Invalid jwt token');
      }
      // Super-admin tokens are issued by the super-admin backend with the same
      // shared secret and have no user record here.
      if (payload.role == UserRole.SUPERADMIN) {
        return {
          ...payload,
        };
      }
      const user = await this.authService.validateSession(payload?.id);
      if (!user) throw new BadRequestException('Invalid jwt token');
      // Role and id always come from the database, never from the token
      return {
        ...payload,
        id: String(user._id),
        email: user.email,
        role: user.role,
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}

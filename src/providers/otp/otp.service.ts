import { Inject, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import Redis from 'ioredis';
import { requireEnv } from 'src/core/security/security.utils';

export type OtpPurpose = 'login' | 'qr-claim';

const OTP_TTL_SECONDS = 5 * 60;
const MAX_VERIFY_ATTEMPTS = 5;
const CLAIM_TOKEN_TTL = '15m';

interface StoredChallenge {
  identifier: string;
  purpose: OtpPurpose;
  otpHash: string;
}

/**
 * Server-side OTP challenges.
 *
 * The OTP itself is never sent back to the client: the client only gets an
 * opaque random challenge id. The hash of the OTP lives in Redis with a TTL,
 * a capped number of attempts, and is deleted after one successful use.
 */
@Injectable()
export class OtpService {
  private readonly secret: string;

  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {
    this.secret = requireEnv('OTP_TOKEN_SECRET');
  }

  generateOtp(length = 6): string {
    let otp = '';
    for (let i = 0; i < length; i++) otp += crypto.randomInt(0, 10).toString();
    return otp;
  }

  private hash(challengeId: string, otp: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(`${challengeId}:${otp}`)
      .digest('hex');
  }

  /** Creates a challenge and returns { challengeId, otp }. Only send the OTP over SMS/email. */
  async createChallenge(
    identifier: string,
    purpose: OtpPurpose,
  ): Promise<{ challengeId: string; otp: string }> {
    const challengeId = crypto.randomBytes(32).toString('hex');
    const otp = this.generateOtp(6);
    const value: StoredChallenge = {
      identifier: identifier.toLowerCase(),
      purpose,
      otpHash: this.hash(challengeId, otp),
    };
    await this.redis.set(
      `otp:ch:${challengeId}`,
      JSON.stringify(value),
      'EX',
      OTP_TTL_SECONDS,
    );
    return { challengeId, otp };
  }

  /**
   * A challenge that can never succeed, so responses look the same whether or
   * not an account exists (prevents user enumeration).
   */
  createDecoyChallenge(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Verifies an OTP. Returns the identifier it was issued to, or null.
   * Deletes the challenge on success and after too many failed attempts.
   */
  async verifyChallenge(
    challengeId: string,
    otp: string,
    purpose: OtpPurpose,
    expectedIdentifier?: string,
  ): Promise<string | null> {
    if (
      typeof challengeId !== 'string' ||
      !/^[a-f0-9]{64}$/.test(challengeId) ||
      typeof otp !== 'string' ||
      !/^\d{4,8}$/.test(otp)
    ) {
      return null;
    }

    const key = `otp:ch:${challengeId}`;
    const raw = await this.redis.get(key);
    if (!raw) return null;

    const attemptsKey = `${key}:attempts`;
    const attempts = await this.redis.incr(attemptsKey);
    if (attempts === 1) await this.redis.expire(attemptsKey, OTP_TTL_SECONDS);
    if (attempts > MAX_VERIFY_ATTEMPTS) {
      await this.redis.del(key, attemptsKey);
      return null;
    }

    const stored: StoredChallenge = JSON.parse(raw);
    if (stored.purpose !== purpose) return null;
    if (
      expectedIdentifier !== undefined &&
      stored.identifier !== expectedIdentifier.toLowerCase()
    ) {
      return null;
    }

    const a = Buffer.from(stored.otpHash, 'hex');
    const b = Buffer.from(this.hash(challengeId, otp), 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    // Single use: only the first concurrent caller to delete the key wins.
    const deleted = await this.redis.del(key);
    await this.redis.del(attemptsKey);
    if (deleted !== 1) return null;

    return stored.identifier;
  }

  /**
   * Simple per-key sliding limit (e.g. per phone number) on top of the IP
   * rate limiter, so one phone can't be spammed with SMS from many IPs.
   */
  async hitLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
    const k = `rl:${key}`;
    const count = await this.redis.incr(k);
    if (count === 1) await this.redis.expire(k, windowSeconds);
    return count > max;
  }

  /** Short-lived proof that a phone number passed OTP; required by POST /payout. */
  issueClaimToken(phone: string): string {
    return jwt.sign({ purpose: 'qr-claim', phone }, this.secret, {
      algorithm: 'HS256',
      expiresIn: CLAIM_TOKEN_TTL,
    });
  }

  verifyClaimToken(token: unknown): { phone: string } | null {
    if (typeof token !== 'string' || !token) return null;
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      }) as any;
      if (decoded?.purpose !== 'qr-claim' || typeof decoded.phone !== 'string') {
        return null;
      }
      return { phone: decoded.phone };
    } catch {
      return null;
    }
  }
}

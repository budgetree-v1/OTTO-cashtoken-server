import { OtpService } from './otp.service';

/** Minimal in-memory stand-in for the ioredis calls OtpService uses. */
class FakeRedis {
  store = new Map<string, string>();
  async set(k: string, v: string) { this.store.set(k, v); return 'OK'; }
  async get(k: string) { return this.store.get(k) ?? null; }
  async incr(k: string) {
    const n = Number(this.store.get(k) ?? 0) + 1;
    this.store.set(k, String(n));
    return n;
  }
  async expire() { return 1; }
  async del(...keys: string[]) {
    let n = 0;
    for (const k of keys) if (this.store.delete(k)) n++;
    return n;
  }
}

describe('OtpService', () => {
  let redis: FakeRedis;
  let otp: OtpService;

  beforeEach(() => {
    process.env.OTP_TOKEN_SECRET = 'test-secret-that-is-long-enough-123456';
    redis = new FakeRedis();
    otp = new OtpService(redis as any);
  });

  it('does not expose the OTP in the challenge id', async () => {
    const { challengeId, otp: code } = await otp.createChallenge('a@b.com', 'login');
    expect(challengeId).toMatch(/^[a-f0-9]{64}$/);
    expect(challengeId).not.toContain(code);
    expect([...redis.store.values()].join()).not.toContain(`"${code}"`);
  });

  it('verifies once, then the challenge is gone', async () => {
    const { challengeId, otp: code } = await otp.createChallenge('a@b.com', 'login');
    expect(await otp.verifyChallenge(challengeId, code, 'login', 'A@B.com')).toBe('a@b.com');
    expect(await otp.verifyChallenge(challengeId, code, 'login')).toBeNull();
  });

  it('rejects wrong identifier and wrong purpose', async () => {
    const { challengeId, otp: code } = await otp.createChallenge('9876543210', 'qr-claim');
    expect(await otp.verifyChallenge(challengeId, code, 'login')).toBeNull();
    expect(await otp.verifyChallenge(challengeId, code, 'qr-claim', '9999999999')).toBeNull();
  });

  it('locks the challenge after 5 wrong attempts', async () => {
    const { challengeId, otp: code } = await otp.createChallenge('x@y.com', 'login');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect(await otp.verifyChallenge(challengeId, wrong, 'login')).toBeNull();
    }
    expect(await otp.verifyChallenge(challengeId, code, 'login')).toBeNull();
  });

  it('claim tokens are bound to a phone and cannot be forged', () => {
    const token = otp.issueClaimToken('9876543210');
    expect(otp.verifyClaimToken(token)).toEqual({ phone: '9876543210' });
    expect(otp.verifyClaimToken(token + 'x')).toBeNull();
    expect(otp.verifyClaimToken(undefined)).toBeNull();
  });
});

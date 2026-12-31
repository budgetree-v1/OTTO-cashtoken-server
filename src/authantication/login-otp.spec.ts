process.env.OTP_TOKEN_SECRET = 'test-secret-that-is-long-enough-123456';
process.env.KALEYRA_ACCOUNT_ID = 'acc';
process.env.KALEYRA_TEMPLATE_ID = 'tpl';
process.env.KALEYRA_API_KEY = 'key';
process.env.KALEYRA_SENDER = 'SENDER';
process.env.MAIL_HOST = 'mail.test';
process.env.MAIL_USER = 'portal@example.com';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import * as request from 'supertest';
import { UserService } from 'src/modules/user/user.service';
import { MailService } from 'src/providers/mail/mail.service';
import { OtpService } from 'src/providers/otp/otp.service';
import { SmsService } from 'src/providers/sms/sms.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/** In-memory Redis: only what OtpService and SmsService call. */
class FakeRedis {
  store = new Map<string, string>();
  async set(k: string, v: string) {
    this.store.set(k, v);
  }
  async get(k: string) {
    return this.store.get(k) ?? null;
  }
  async mget(...keys: string[]) {
    return keys.map((k) => this.store.get(k) ?? null);
  }
  async incr(k: string) {
    const n = Number(this.store.get(k) ?? 0) + 1;
    this.store.set(k, String(n));
    return n;
  }
  async expire() {
    return 1;
  }
  async del(...keys: string[]) {
    return keys.filter((k) => this.store.delete(k)).length;
  }
  multi() {
    const ops: (() => Promise<number>)[] = [];
    const chain = {
      incr: (k: string) => (ops.push(() => this.incr(k)), chain),
      expire: () => (ops.push(async () => 1), chain),
      exec: async () => {
        const out: [null, number][] = [];
        for (const op of ops) out.push([null, await op()]);
        return out;
      },
    };
    return chain;
  }
  /** Lets the limit windows elapse but keeps the OTP challenges. */
  clearLimits() {
    for (const k of [...this.store.keys()])
      if (!k.startsWith('otp:')) this.store.delete(k);
  }
}

/** Fake Mongoose model: supports exact, regex and case-insensitive find. */
const fakeUserModel = (users: any[]) => ({
  find: (q: any) => {
    const [field, value] = Object.entries<any>(q)[0];
    let ignoreCase = false;
    const chain = {
      collation: () => ((ignoreCase = true), chain),
      sort: () => chain, // the fixtures are already in _id order
      limit: async (n: number) =>
        users
          .filter((u) =>
            value instanceof RegExp
              ? value.test(u[field])
              : ignoreCase
                ? u[field].toLowerCase() === value.toLowerCase()
                : u[field] === value,
          )
          .slice(0, n),
    };
    return chain;
  },
  init: async () => undefined,
});

const users = [
  { _id: '1', email: 'user@example.com', phoneNumber: '9876543210' },
  { _id: '2', email: 'Legacy@Example.com', phoneNumber: '+91 98765-43211' },
  { _id: '3', email: 'Twin@example.com', phoneNumber: '9876543212' },
  { _id: '4', email: 'TWIN@example.com', phoneNumber: '9876543213' },
];

describe('Login by OTP', () => {
  let app: INestApplication;
  let redis: FakeRedis;
  let post: jest.SpyInstance;
  let sendMail: jest.Mock;

  beforeEach(async () => {
    redis = new FakeRedis();
    post = jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { id: 'msg-1', error: {} } });
    sendMail = jest.fn().mockResolvedValue({});
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: JwtService, useValue: { sign: (p: any) => `jwt-${p.id}` } },
        { provide: OtpService, useValue: new OtpService(redis as any) },
        { provide: SmsService, useValue: new SmsService(redis as any) },
        {
          provide: MailService,
          useValue: new MailService({ sendMail } as any, null as any),
        },
        {
          provide: UserService,
          useValue: new UserService(
            null as any,
            fakeUserModel(users) as any,
            null as any,
          ),
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, stopAtFirstError: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  const send = (query: any) =>
    request(app.getHttpServer()).get('/auth/send-otp').query(query);
  const verify = (body: any, path = 'verify-otp-login') =>
    request(app.getHttpServer()).post(`/auth/${path}`).send(body);
  const lastSms = () => post.mock.calls[post.mock.calls.length - 1][1] as URLSearchParams;
  const lastOtp = () => lastSms().get('body').slice(0, 6);
  const lastMail = () => sendMail.mock.calls[sendMail.mock.calls.length - 1][0];
  const mailOtp = () => lastMail().text.slice(0, 6);

  it.each([
    'user@example.com',
    'USER@EXAMPLE.COM',
    '  UsEr@ Example.com ',
  ])(
    'sends and verifies an OTP for %s',
    async (email) => {
      const { body } = await send({ email }).expect(200);
      expect(lastMail().to).toBe('user@example.com');
      expect(post).not.toHaveBeenCalled();
      const res = await verify({
        email,
        otp: mailOtp(),
        token: body.token,
      }).expect(200);
      expect(res.body.access_token).toBe('jwt-1');
    },
  );

  it('verify-email-otp also ignores case', async () => {
    const { body } = await send({ email: 'USER@example.com' }).expect(200);
    await verify(
      { email: 'user@EXAMPLE.com', otp: mailOtp(), token: body.token },
      'verify-email-otp',
    ).expect(200);
  });

  it('finds an account that was saved with a mixed-case email', async () => {
    const { body } = await send({ email: 'legacy@example.com' }).expect(200);
    expect(lastMail().to).toBe('Legacy@Example.com');
    const res = await verify({
      email: 'LEGACY@example.com',
      otp: mailOtp(),
      token: body.token,
    }).expect(200);
    expect(res.body.access_token).toBe('jwt-2');
  });

  it('old duplicate accounts always resolve to the oldest one', async () => {
    const { body } = await send({ email: 'TWIN@example.com' }).expect(200);
    expect(lastMail().to).toBe('Twin@example.com');
    const res = await verify({
      email: 'twin@example.com',
      otp: mailOtp(),
      token: body.token,
    }).expect(200);
    expect(res.body.access_token).toBe('jwt-3');
  });

  it.each([
    ['9876543210', 'jwt-1'],
    ['919876543210', 'jwt-1'],
    ['+91 98765 43210', 'jwt-1'],
    ['9876543211', 'jwt-2'], // stored as "+91 98765-43211"
  ])('logs in by phone number %s', async (phoneNumber, jwt) => {
    const { body } = await send({ phoneNumber }).expect(200);
    expect(sendMail).not.toHaveBeenCalled();
    expect(body.message).toContain('mobile number');
    const res = await verify({
      phoneNumber,
      otp: lastOtp(),
      token: body.token,
    }).expect(200);
    expect(res.body.access_token).toBe(jwt);
  });

  it('rejects incorrect and expired OTPs', async () => {
    const email = 'user@example.com';
    const { body } = await send({ email }).expect(200);
    const otp = mailOtp();
    const wrong = otp === '000000' ? '111111' : '000000';
    const bad = await verify({ email, otp: wrong, token: body.token });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toBe('Invalid or expired OTP');

    await redis.del(`otp:ch:${body.token}`); // what the Redis TTL does
    const expired = await verify({ email, otp, token: body.token });
    expect(expired.status).toBe(400);
    expect(expired.body.message).toBe('Invalid or expired OTP');
  });

  it('resend: too early is a visible 429, later sends a working OTP', async () => {
    const email = 'user@example.com';
    await send({ email }).expect(200);
    await send({ email: 'USER@example.com' }).expect(429);
    // Unknown accounts behave the same, so nothing is revealed.
    await send({ email: 'nobody@example.com' }).expect(200);
    await send({ email: 'nobody@example.com' }).expect(429);
    expect(sendMail).toHaveBeenCalledTimes(1);

    redis.clearLimits();
    const { body } = await send({ email }).expect(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
    await verify({ email, otp: mailOtp(), token: body.token }).expect(200);
  });

  it('mobile login: resend works, wrong and expired codes are refused', async () => {
    const phoneNumber = '9876543210';
    await send({ phoneNumber }).expect(200);
    expect(lastSms().get('to')).toBe('919876543210');
    await send({ phoneNumber }).expect(429);
    expect(post).toHaveBeenCalledTimes(1);

    redis.clearLimits();
    const { body } = await send({ phoneNumber }).expect(200);
    expect(post).toHaveBeenCalledTimes(2);
    const otp = lastOtp();
    const wrong = otp === '000000' ? '111111' : '000000';
    const bad = await verify({ phoneNumber, otp: wrong, token: body.token });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toBe('Invalid or expired OTP');
    await verify({ phoneNumber, otp, token: body.token }).expect(200);

    redis.clearLimits();
    const next = await send({ phoneNumber }).expect(200);
    await redis.del(`otp:ch:${next.body.token}`); // what the Redis TTL does
    await verify({
      phoneNumber,
      otp: lastOtp(),
      token: next.body.token,
    }).expect(400);
  });

  it('never says "sent" when a limit stops the SMS', async () => {
    // A QR claim just used this number's 30 seconds
    await request(app.getHttpServer())
      .get('/auth/send-otp-qr')
      .query({ phoneNumber: '9876543210' })
      .expect(200);
    await send({ phoneNumber: '9876543210' }).expect(429);

    // Global cap: the same answer for a known and an unknown number
    redis.clearLimits();
    await redis.set('sms:global:1h', '300');
    await send({ phoneNumber: '9876543210' }).expect(429);
    await send({ phoneNumber: '9999999999' }).expect(429);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('unknown numbers do not use up the global SMS cap', async () => {
    await send({ phoneNumber: '9999999999' }).expect(200);
    expect(post).not.toHaveBeenCalled();
    expect(await redis.get('sms:global:1h')).toBeNull();
    await send({ phoneNumber: '9876543210' }).expect(200);
    expect(await redis.get('sms:global:1h')).toBe('1');
  });

  it('returns 503 when Kaleyra accepts the call but gives no message id', async () => {
    post.mockResolvedValue({ data: {} });
    await send({ phoneNumber: '9876543210' }).expect(503);
  });

  it('returns 503 when Kaleyra reports an error in a 2xx body', async () => {
    post.mockResolvedValue({
      data: { error: { to: 'invalid template' } },
    });
    await send({ phoneNumber: '9876543210' }).expect(503);
  });

  it('returns 503 when the Kaleyra call fails', async () => {
    post.mockRejectedValue(new Error('timeout'));
    await send({ phoneNumber: '9876543210' }).expect(503);
  });

  it('returns 503 when the email cannot be sent', async () => {
    sendMail.mockRejectedValue(new Error('timeout'));
    await send({ email: 'user@example.com' }).expect(503);
  });

  it('a code for one login method does not work for the other', async () => {
    const { body } = await send({ email: 'user@example.com' }).expect(200);
    await verify({
      phoneNumber: '9876543210',
      otp: mailOtp(),
      token: body.token,
    }).expect(400);
  });

  it('does not say whether an email has an account', async () => {
    const known = await send({ email: 'user@example.com' }).expect(200);
    const unknown = await send({ email: 'nobody@example.com' }).expect(200);
    expect(unknown.body.message).toBe(known.body.message);
    expect(known.body.message).toBe(
      'OTP has been sent to your registered email address',
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});

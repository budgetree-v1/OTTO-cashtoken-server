import axios from 'axios';
import { buildOtpSmsBody, SmsService } from './sms.service';

/** In-memory stand-in for the ioredis multi()/incr/expire calls SmsService uses. */
class FakeRedis {
  counts = new Map<string, number>();
  multi() {
    const ops: string[] = [];
    const chain = {
      incr: (k: string) => {
        ops.push(k);
        return chain;
      },
      expire: () => {
        ops.push('');
        return chain;
      },
      exec: async () =>
        ops.map((k) => {
          if (!k) return [null, 1];
          const n = (this.counts.get(k) ?? 0) + 1;
          this.counts.set(k, n);
          return [null, n];
        }),
    };
    return chain;
  }
}

describe('SmsService rate limits', () => {
  let redis: FakeRedis;
  let sms: SmsService;

  beforeEach(() => {
    redis = new FakeRedis();
    sms = new SmsService(redis as any);
  });

  it('allows one SMS per phone per 30 seconds', async () => {
    await expect(
      sms.assertCanSend('9876543210', '1.1.1.1'),
    ).resolves.toBeUndefined();
    await expect(
      sms.assertCanSend('9876543210', '1.1.1.1'),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('limits one IP cycling through many phone numbers', async () => {
    for (let i = 0; i < 10; i++) {
      await sms.assertCanSend(
        `98765432${String(i).padStart(2, '0')}`,
        '2.2.2.2',
      );
    }
    await expect(
      sms.assertCanSend('9876543299', '2.2.2.2'),
    ).rejects.toMatchObject({ status: 429 });
    // A different IP is unaffected
    await expect(
      sms.assertCanSend('9876543288', '3.3.3.3'),
    ).resolves.toBeUndefined();
  });

  it('enforces the global hourly cap', async () => {
    process.env.SMS_GLOBAL_HOURLY_LIMIT = '3';
    for (let i = 0; i < 3; i++)
      await sms.assertCanSend(`900000000${i}`, `10.0.0.${i}`);
    await expect(
      sms.assertCanSend('9000000009', '10.0.0.9'),
    ).rejects.toMatchObject({ status: 429 });
    delete process.env.SMS_GLOBAL_HOURLY_LIMIT;
  });

  it('rejects non-Indian or malformed numbers before counting', async () => {
    await expect(sms.assertCanSend('+447700900123')).rejects.toMatchObject({
      status: 400,
    });
    expect(redis.counts.size).toBe(0);
  });
});

describe('SmsService.sendSMS', () => {
  it('fails loudly (503) when Kaleyra is not configured, so login never silently drops the OTP', async () => {
    const sms = new SmsService(new FakeRedis() as any);
    await expect(sms.sendSMS('9876543210', '123456')).rejects.toMatchObject({
      status: 503,
    });
  });

  it('masks all but the last four digits', () => {
    expect(SmsService.maskMobile('9876543210')).toBe('******3210');
  });
});

describe('Kaleyra requests', () => {
  const env = {
    KALEYRA_ACCOUNT_ID: 'acc',
    KALEYRA_API_KEY: 'key',
    KALEYRA_TEMPLATE_ID: 'tpl',
    KALEYRA_SENDER: 'SENDER',
  };
  const before = { ...process.env };
  let sms: SmsService;
  beforeEach(() => {
    Object.assign(process.env, env);
    delete process.env.KALEYRA_API_URL;
    sms = new SmsService(new FakeRedis() as any);
  });
  afterEach(() => {
    process.env = { ...before };
    jest.restoreAllMocks();
  });

  it('posts form fields to Kaleyra India by default', async () => {
    const post = jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { id: 'm1', error: {} } });
    await sms.sendSMS('9876543210', '482913');
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe('https://api.in.kaleyra.io/v1/acc/messages');
    expect(Object.fromEntries(body as URLSearchParams)).toEqual({
      to: '919876543210',
      type: 'OTP',
      sender: 'SENDER',
      body: buildOtpSmsBody('482913'),
      template_id: 'tpl',
    });
    expect(config.headers['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
  });

  it('uses KALEYRA_API_URL when it is set', async () => {
    process.env.KALEYRA_API_URL = 'https://api.eu.kaleyra.io/';
    const post = jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { id: 'm1', error: {} } });
    await new SmsService(new FakeRedis() as any).sendSMS('9876543210', '482913');
    expect(post.mock.calls[0][0]).toBe(
      'https://api.eu.kaleyra.io/v1/acc/messages',
    );
  });

  it('logs an SMS that was accepted but not delivered', async () => {
    const warn = jest
      .spyOn((sms as any).logger, 'warn')
      .mockImplementation(() => undefined);
    const get = jest.spyOn(axios, 'get').mockResolvedValue({
      data: { data: [{ status: 'Undelivered', status_details: 'DLT' }] },
    });
    await sms.logDelivery('9876543210', 'm1:1');
    expect(get.mock.calls[0][1].params).toEqual({ message_ids: 'm1:1' });
    expect(warn).toHaveBeenCalledWith(
      'OTP SMS m1:1 to ******3210 is not delivered yet: Undelivered (DLT)',
    );
  });
});

describe('buildOtpSmsBody', () => {
  const before = { ...process.env };
  beforeEach(() => {
    for (let n = 2; n <= 8; n++) delete process.env[`KALEYRA_OTP_VAR_${n}`];
  });
  afterEach(() => {
    process.env = { ...before };
  });

  it('sends the agreed text by default', () => {
    expect(buildOtpSmsBody('482913')).toBe(
      '482913 is OTP for online usage of Cashtoken-Budgetree. ' +
        'This can be used once time. ' +
        'DO NOT SHARE OTP AND CARD OTP DETAILS WITH ANYONE Thanks -BUDGETREE',
    );
  });

  it('fills the 2nd to the 8th variable from the environment, in order', () => {
    for (let n = 2; n <= 8; n++) process.env[`KALEYRA_OTP_VAR_${n}`] = `<${n}>`;
    expect(buildOtpSmsBody('482913')).toBe(
      '482913 is OTP for online usage of <2><3>. This can be used once <4>. ' +
        'DO NOT SHARE OTP AND CARD <5><6> DETAILS WITH ANYONE <7><8> -BUDGETREE',
    );
  });

  it('fits in one SMS', () => {
    expect(buildOtpSmsBody('482913').length).toBeLessThanOrEqual(160);
  });

  it('reports a variable that is too long for DLT at start-up', () => {
    process.env.KALEYRA_OTP_VAR_3 = 'x'.repeat(31);
    const sms = new SmsService(new FakeRedis() as any);
    const error = jest
      .spyOn((sms as any).logger, 'error')
      .mockImplementation(() => undefined);
    sms.onModuleInit();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('KALEYRA_OTP_VAR_3 is over 30 characters'),
    );
  });
});

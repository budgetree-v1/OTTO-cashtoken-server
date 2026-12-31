import { HttpStatus, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import axios from 'axios';
import Redis from 'ioredis';
import { CustomHttpException } from 'src/core/exceptions';
import { INDIAN_MOBILE_REGEX } from 'src/core/security/security.utils';

interface SmsLimit {
  key: string;
  max: number;
  windowSeconds: number;
  message: string;
}

const envInt = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * Kaleyra serves each region from its own host, and our account is in
 * India. Set KALEYRA_API_URL only if the account moves to another region.
 */
const DEFAULT_API_URL = 'https://api.in.kaleyra.io';

/** How long after a send its delivery status is looked up. */
const DELIVERY_CHECK_MS = 30_000;

const TOO_MANY = 'Too many OTP requests. Please wait before trying again.';

/**
 * The OTP text registered on DLT for KALEYRA_TEMPLATE_ID. Operators drop an SMS
 * whose fixed text differs, so change it only together with the registration.
 */
export const OTP_SMS_TEMPLATE =
  '{#var#} is OTP for online usage of {#var#}{#var#}. This can be used once {#var#}. ' +
  'DO NOT SHARE OTP AND CARD {#var#}{#var#} DETAILS WITH ANYONE {#var#}{#var#} -BUDGETREE';

/** DLT allows this many characters in each {#var#}. */
const MAX_VARIABLE_LENGTH = 30;

/** Values used when KALEYRA_OTP_VAR_<n> is not set. The others stay empty. */
const DEFAULT_VARIABLES: Record<number, string> = {
  2: 'Cashtoken-Budgetree',
  4: 'time',
  5: 'OTP',
  7: 'Thanks',
};

/** The value of the n-th {#var#}. The first one is always the OTP. */
const otpSmsVariable = (n: number) =>
  process.env[`KALEYRA_OTP_VAR_${n}`] || DEFAULT_VARIABLES[n] || '';

export function buildOtpSmsBody(otp: string): string {
  let n = 0;
  return OTP_SMS_TEMPLATE.replace(/\{#var#\}/g, () =>
    ++n === 1 ? otp : otpSmsVariable(n),
  );
}

/**
 * Sends SMS through Kaleyra. Every send goes through Redis-backed limits so
 * they hold across server restarts and multiple instances:
 *   - per phone: 1 per 30 s, 6 per hour, 10 per day (stops SMS bombing a user)
 *   - per client IP: 10 per hour (stops one attacker cycling phone numbers)
 *   - global: per hour and per day caps (stops SMS-pumping fraud running up the bill)
 */
@Injectable()
export class SmsService implements OnModuleInit {
  private readonly logger = new Logger(SmsService.name);

  // Kaleyra credentials come from the environment only
  private readonly KALERA_ACCOUNT_ID = process.env.KALEYRA_ACCOUNT_ID;
  private readonly KALERA_TEMPLATE_ID = process.env.KALEYRA_TEMPLATE_ID;
  private readonly KALERA_API_KEY = process.env.KALEYRA_API_KEY;
  private readonly sender = process.env.KALEYRA_SENDER;
  private readonly apiUrl = (
    process.env.KALEYRA_API_URL?.trim() || DEFAULT_API_URL
  ).replace(/\/+$/, '');

  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  /** Says at start-up why OTPs won't arrive, instead of at the first login. */
  onModuleInit() {
    const missing = ['ACCOUNT_ID', 'API_KEY', 'TEMPLATE_ID', 'SENDER']
      .map((name) => `KALEYRA_${name}`)
      .filter((name) => !process.env[name]?.trim());
    if (missing.length) {
      this.logger.error(`SMS OTPs can't be sent. Not set: ${missing.join(', ')}`);
    }
    for (let n = 2; n <= OTP_SMS_TEMPLATE.split('{#var#}').length - 1; n++) {
      if (otpSmsVariable(n).length > MAX_VARIABLE_LENGTH) {
        this.logger.error(
          `KALEYRA_OTP_VAR_${n} is over ${MAX_VARIABLE_LENGTH} characters: operators may drop the SMS`,
        );
      }
    }
  }

  private limitsFor(mobile: string, ip?: string): SmsLimit[] {
    const limits: SmsLimit[] = [
      {
        key: `sms:phone:30s:${mobile}`,
        max: 1,
        windowSeconds: 30,
        message: TOO_MANY,
      },
      {
        key: `sms:phone:1h:${mobile}`,
        max: envInt('SMS_PHONE_HOURLY_LIMIT', 6),
        windowSeconds: 3600,
        message: TOO_MANY,
      },
      {
        key: `sms:phone:1d:${mobile}`,
        max: envInt('SMS_PHONE_DAILY_LIMIT', 10),
        windowSeconds: 86400,
        message: TOO_MANY,
      },
      {
        key: 'sms:global:1h',
        max: envInt('SMS_GLOBAL_HOURLY_LIMIT', 300),
        windowSeconds: 3600,
        message: 'OTP service is busy. Please try again later.',
      },
      {
        key: 'sms:global:1d',
        max: envInt('SMS_GLOBAL_DAILY_LIMIT', 2000),
        windowSeconds: 86400,
        message: 'OTP service is busy. Please try again later.',
      },
    ];
    if (ip) {
      limits.push({
        key: `sms:ip:1h:${ip}`,
        max: envInt('SMS_IP_HOURLY_LIMIT', 10),
        windowSeconds: 3600,
        message: TOO_MANY,
      });
    }
    return limits;
  }

  /**
   * Limits OTP requests by what the caller typed and by IP. It runs before the
   * account lookup, so a 429 is the same for known and unknown accounts and the
   * user is told to wait instead of being shown a false "OTP sent".
   */
  async assertCanRequest(identifier: string, ip?: string): Promise<void> {
    // Same limits as per phone, keyed by identifier. The global caps are only
    // counted for real sends, in assertCanSend.
    const limits = this.limitsFor(identifier, ip)
      .filter((l) => !l.key.startsWith('sms:global'))
      .map((l) => ({ ...l, key: l.key.replace('sms:phone:', 'sms:request:') }));
    await this.enforce(limits);
  }

  /**
   * The same for a login by mobile, where the code goes out by SMS. It counts
   * against the limits of the number itself, which QR claims share, and refuses
   * when the global cap is used up. Without this the SMS would be dropped after
   * the lookup while the user is told that it was sent.
   */
  async assertCanRequestSms(mobile: string, ip?: string): Promise<void> {
    const limits = this.limitsFor(mobile, ip);
    const isGlobal = (l: SmsLimit) => l.key.startsWith('sms:global');
    const globals = limits.filter(isGlobal);
    // Only read here: an unknown number sends nothing, so it costs nothing.
    const used = await this.redis.mget(...globals.map((l) => l.key));
    globals.forEach((l, i) => {
      if (Number(used[i] ?? 0) >= l.max) this.reject(l);
    });
    await this.enforce(limits.filter((l) => !isGlobal(l)));
  }

  /** Counts a real send that assertCanRequestSms let through. */
  async countGlobalSend(mobile: string): Promise<void> {
    await this.enforce(
      this.limitsFor(mobile).filter((l) => l.key.startsWith('sms:global')),
    );
  }

  /**
   * Counts this send against every limit and throws 429 if any is exceeded.
   * Call it before creating the OTP, so a blocked request costs nothing.
   */
  async assertCanSend(mobile: string, ip?: string): Promise<void> {
    if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      throw new CustomHttpException(
        'Please enter a valid 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.enforce(this.limitsFor(mobile, ip));
  }

  private async enforce(limits: SmsLimit[]): Promise<void> {
    // INCR + EXPIRE NX in one round trip; atomic per key.
    const pipeline = this.redis.multi();
    for (const l of limits) {
      pipeline.incr(l.key);
      pipeline.expire(l.key, l.windowSeconds, 'NX');
    }
    const results = await pipeline.exec();

    for (let i = 0; i < limits.length; i++) {
      const count = Number(results?.[i * 2]?.[1] ?? 0);
      if (count > limits[i].max) {
        this.reject(limits[i]);
      }
    }
  }

  private reject(limit: SmsLimit): never {
    if (limit.key.startsWith('sms:global')) {
      this.logger.warn(`Global SMS limit reached (${limit.key})`);
    }
    throw new CustomHttpException(limit.message, HttpStatus.TOO_MANY_REQUESTS);
  }

  async sendSMS(mobile: string, otp: string) {
    // Indian numbers only: blocks SMS pumping to premium international numbers.
    if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      throw new CustomHttpException(
        'Please enter a valid 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      !this.KALERA_ACCOUNT_ID ||
      !this.KALERA_API_KEY ||
      !this.KALERA_TEMPLATE_ID ||
      !this.sender
    ) {
      this.logger.error(
        'SMS not sent: KALEYRA_* environment variables are not set',
      );
      throw new CustomHttpException(
        'Unable to send OTP right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    // Kaleyra documents form fields for this endpoint, not JSON.
    const payload = new URLSearchParams({
      to: `91${mobile}`,
      type: 'OTP',
      sender: this.sender,
      body: buildOtpSmsBody(otp),
      template_id: this.KALERA_TEMPLATE_ID,
    });

    try {
      const response = await axios.post(
        `${this.apiUrl}/v1/${this.KALERA_ACCOUNT_ID}/messages`,
        payload,
        {
          headers: {
            'api-key': this.KALERA_API_KEY,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          timeout: 10_000,
        },
      );
      // Kaleyra can accept the HTTP request but still report an error in the body.
      const { data } = response;
      const providerError = data?.error;
      if (
        providerError &&
        (typeof providerError !== 'object' ||
          Object.keys(providerError).length > 0)
      ) {
        throw new Error(
          `Kaleyra rejected the message: ${SmsService.describeError(data)}`,
        );
      }
      // An accepted message always has an id; anything else was not queued.
      if (!data?.id) {
        throw new Error(
          `Kaleyra returned no message id: ${SmsService.describeError(data)}`,
        );
      }
      // The id lets support trace delivery in the Kaleyra SMS logs.
      this.logger.log(
        `OTP SMS accepted for ${SmsService.maskMobile(mobile)}, id ${data.id}`,
      );
      this.checkDeliveryLater(
        mobile,
        data.data?.[0]?.message_id ?? `${data.id}:1`,
      );
      return data;
    } catch (error: any) {
      // Never log the message body: it contains the OTP
      this.logger.error(
        `Failed to send SMS to ${SmsService.maskMobile(mobile)}: ${
          error.response
            ? `${error.response.status} ${SmsService.describeError(error.response.data)}`
            : error.message
        }`,
      );
      throw new CustomHttpException(
        'Unable to send OTP right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * "Accepted" is not "delivered": an operator can still drop the SMS, for
   * example when the text does not match the DLT template. Log what happened.
   */
  private checkDeliveryLater(mobile: string, messageId: string) {
    setTimeout(
      () => void this.logDelivery(mobile, messageId),
      DELIVERY_CHECK_MS,
    ).unref();
  }

  async logDelivery(mobile: string, messageId: string): Promise<void> {
    const sms = `OTP SMS ${messageId} to ${SmsService.maskMobile(mobile)}`;
    try {
      const { data } = await axios.get(
        `${this.apiUrl}/v1/${this.KALERA_ACCOUNT_ID}/messages/status`,
        {
          params: { message_ids: messageId },
          headers: { 'api-key': this.KALERA_API_KEY },
          timeout: 10_000,
        },
      );
      const { status, status_details } = data?.data?.[0] ?? {};
      if (String(status).toLowerCase() === 'delivered') {
        this.logger.log(`${sms} was delivered`);
      } else {
        this.logger.warn(
          `${sms} is not delivered yet: ${status ?? 'no status'} (${status_details ?? 'no details'})`,
        );
      }
    } catch (error: any) {
      this.logger.warn(
        `${sms}: delivery status unavailable (${error.response?.status ?? error.message})`,
      );
    }
  }

  /** Provider error code and text only, with digit runs hidden (OTP, numbers). */
  private static describeError(data: any): string {
    const { code, message, error } = data ?? {};
    return JSON.stringify({ code, message, error })
      .replace(/\d{6,}/g, '******')
      .slice(0, 300);
  }

  /** "******3210": safe to show the user which number the OTP went to. */
  static maskMobile(mobile: string): string {
    return `******${String(mobile).slice(-4)}`;
  }
}

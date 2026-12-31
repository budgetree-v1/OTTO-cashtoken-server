import { Types } from 'mongoose';
import { CustomHttpException } from '../exceptions';

/** Read a required environment variable; throws at startup when it is missing. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** Escape user input before using it inside a MongoDB $regex (prevents ReDoS / regex injection). */
export function escapeRegex(input: unknown, maxLength = 100): string {
  return String(input ?? '')
    .slice(0, maxLength)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Escape text before interpolating it into an HTML email. */
export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Parse a Mongo ObjectId from user input, or reject the request with 400. */
export function toObjectId(id: unknown, field = 'id'): Types.ObjectId {
  if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) {
    throw new CustomHttpException(`Invalid ${field}`, 400);
  }
  return new Types.ObjectId(id);
}

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/i;
export const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;
export const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/;

/** Canonical form of an email. Use it for every lookup, OTP and stored value. */
export function normalizeEmail(email: unknown): string {
  // An email address holds no spaces: any that are there were typed by mistake
  return String(email ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/** Strip a leading +91 / 91 / 0 and any separators from an Indian mobile number. */
export function normalizeIndianMobile(phone: unknown): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/** Matches a ten-digit mobile however it was stored: 98..., +91 98..., 091-98... */
export function mobileRegex(mobile: string): RegExp {
  if (!INDIAN_MOBILE_REGEX.test(mobile)) throw new Error('Not a mobile number');
  return new RegExp(
    `^\\D*(?:91|0)?\\D*${mobile.split('').join('\\D*')}\\D*$`,
  );
}

/** 9876543210 -> 98765***10. Short values are hidden completely. */
export function maskMobile(value: unknown): string {
  const text = String(value ?? '');
  if (!text) return '';
  if (text.length < 10) return '*'.repeat(text.length);
  return `${text.slice(0, 5)}${'*'.repeat(text.length - 7)}${text.slice(-2)}`;
}

/** Banking details: at most the last four characters, never more than a third. */
export function maskBanking(value: unknown): string {
  const text = String(value ?? '');
  if (!text) return '';
  const shown = Math.min(4, Math.floor(text.length / 3));
  return '*'.repeat(text.length - shown) + (shown ? text.slice(-shown) : '');
}

/** An unscanned QR ID can be redeemed for money, so only admins see it whole. */
export function maskQrId(value: unknown): string {
  return String(value ?? '')
    .split('')
    .map((ch, i) => (i < 4 || ch === '-' ? ch : '*'))
    .join('');
}

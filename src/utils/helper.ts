import * as crypto from 'crypto';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

export function generateSignature(
  clientId: string,
  publicKeyPath: string = './keys/cashfree.pem',
): string {
  const timestamp = Math.floor(Date.now() / 1000); // Current Unix timestamp
  const data = `${clientId}.${timestamp}`;

  // Read the public key
  const publicKey = fs.readFileSync(publicKeyPath, 'utf8');

  // Encrypt the data using the public key
  const encrypted = crypto.publicEncrypt(publicKey, Buffer.from(data));

  // Return the base64 encoded encrypted string
  return encrypted.toString('base64');
}
export function getNextDay() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toISOString().split('T')[0];
}

export function generateUUID(): string {
  return uuidv4();
}

export function generateTransactionId(
  prefix: string = 'TXN',
  length: number = 40,
): string {
  const allowedChars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_';
  let randomPart = '';

  for (let i = 0; i < length - prefix.length - 1; i++) {
    // Reserve space for underscore. crypto.randomInt: IDs must not be guessable.
    randomPart += allowedChars[crypto.randomInt(0, allowedChars.length)];
  }

  return `${prefix}_${randomPart}`;
}



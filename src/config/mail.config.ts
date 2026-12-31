import { registerAs } from '@nestjs/config';

export const MAIL_CONFIG = registerAs('MAIL', () => {
  return {
    PORT: process.env['MAIL_PORT'],
    HOST: process.env['MAIL_HOST'],
    USER: process.env['MAIL_USER'],
    PASS: process.env['MAIL_PASS'],
  };
});

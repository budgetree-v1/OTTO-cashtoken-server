import { requireEnv } from 'src/core/security/security.utils';

/** Redis connection settings, shared by ioredis and BullMQ. Never hardcode credentials here. */
export function redisConnectionOptions() {
  return {
    host: requireEnv('REDIS_HOST'),
    port: Number(process.env.REDIS_PORT || 6379),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    tls: process.env.REDIS_TLS === 'true' ? {} : undefined,
  };
}

// some.service.ts
import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService {
  constructor(@Inject('REDIS_CLIENT') private readonly redisClient: Redis) {}

  async getValue(key: string): Promise<string | null> {
    return await this.redisClient.get(key);
  }

  async setValue(key: string, value: string | number): Promise<void> {
    const result = await this.redisClient.set(key, value);
  }
  async increment(key: string): Promise<number> {
    return await this.redisClient.incr(key);
  }

  async decrement(key: string): Promise<number> {
    return await this.redisClient.decr(key);
  }
}

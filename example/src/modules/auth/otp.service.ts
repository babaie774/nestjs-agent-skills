import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { Env } from '../../config/env.validation';
import { TooManyRequestsError, UnauthorizedError } from '../../common/errors/domain.error';
import { REDIS_CLIENT } from '../../infra/redis/redis.constants';

const MAX_REQUESTS_PER_WINDOW = 3;
const REQUEST_WINDOW_SECONDS = 600;
const MAX_VERIFY_ATTEMPTS = 5;

/**
 * One-time codes live only in Redis, hashed, with a TTL.
 * - Max 3 codes per email per 10 minutes.
 * - Max 5 wrong attempts, then the code is burned.
 * - A code works once.
 */
@Injectable()
export class OtpService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async issue(email: string): Promise<string> {
    const rateKey = `shop:v1:otp:rate:${email}`;
    const count = await this.redis.incr(rateKey);
    if (count === 1) await this.redis.expire(rateKey, REQUEST_WINDOW_SECONDS);
    if (count > MAX_REQUESTS_PER_WINDOW) {
      throw new TooManyRequestsError('Too many codes requested. Try again later.');
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const ttl = this.config.get('OTP_TTL_SECONDS', { infer: true });
    await this.redis
      .multi()
      .set(this.codeKey(email), hash(code), 'EX', ttl)
      .del(this.attemptsKey(email))
      .exec();
    return code;
  }

  async verify(email: string, code: string): Promise<void> {
    const stored = await this.redis.get(this.codeKey(email));
    if (!stored) throw new UnauthorizedError('Code is invalid or expired');

    const attempts = await this.redis.incr(this.attemptsKey(email));
    if (attempts === 1) await this.redis.expire(this.attemptsKey(email), this.config.get('OTP_TTL_SECONDS', { infer: true }));
    if (attempts > MAX_VERIFY_ATTEMPTS) {
      await this.redis.del(this.codeKey(email));
      throw new TooManyRequestsError('Too many wrong attempts. Request a new code.');
    }

    if (!safeEqual(stored, hash(code))) throw new UnauthorizedError('Code is invalid or expired');

    // Single use: only the caller that deletes the key wins.
    const deleted = await this.redis.del(this.codeKey(email));
    if (deleted !== 1) throw new UnauthorizedError('Code is invalid or expired');
    await this.redis.del(this.attemptsKey(email));
  }

  private codeKey(email: string): string {
    return `shop:v1:otp:code:${email}`;
  }

  private attemptsKey(email: string): string {
    return `shop:v1:otp:attempts:${email}`;
  }
}

function hash(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

/**
 * Cache-aside helper.
 * - Keys are built with `key()` so every key has the app prefix and a version.
 * - Lists are invalidated by bumping a namespace version (no SCAN/KEYS in hot paths).
 * - Redis errors never break the request: we log and fall back to the loader.
 */
@Injectable()
export class CacheService {
  private static readonly PREFIX = 'shop:v1';
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  key(...parts: Array<string | number>): string {
    return [CacheService.PREFIX, ...parts].join(':');
  }

  async getOrSet<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = await this.safe(() => this.redis.get(key));
    if (cached !== null && cached !== undefined) {
      return JSON.parse(cached) as T;
    }
    const value = await loader();
    // Small random jitter so many keys do not expire at the same second.
    const ttl = ttlSeconds + Math.floor(Math.random() * Math.max(1, ttlSeconds * 0.1));
    await this.safe(() => this.redis.set(key, JSON.stringify(value), 'EX', ttl));
    return value;
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.safe(() => this.redis.del(...keys));
  }

  /** Current version of a namespace. Put it inside list keys. */
  async namespaceVersion(namespace: string): Promise<number> {
    const raw = await this.safe(() => this.redis.get(this.key('ns', namespace)));
    return raw ? Number(raw) : 0;
  }

  /** Invalidate every key that includes this namespace version. */
  async bumpNamespace(namespace: string): Promise<void> {
    await this.safe(() => this.redis.incr(this.key('ns', namespace)));
  }

  private async safe<T>(fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (err) {
      this.logger.warn({ err }, 'Redis call failed, continuing without cache');
      return null;
    }
  }
}

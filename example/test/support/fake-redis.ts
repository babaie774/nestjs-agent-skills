/**
 * Small in-memory stand-in for the ioredis commands our services use.
 * Good for unit tests. E2E tests use a real Redis.
 */
export class FakeRedis {
  private readonly store = new Map<string, { value: string; expiresAt?: number }>();

  get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return Promise.resolve(null);
    if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return Promise.resolve(null);
    }
    return Promise.resolve(entry.value);
  }

  set(key: string, value: string, mode?: 'EX', seconds?: number): Promise<'OK'> {
    this.store.set(key, { value, expiresAt: mode === 'EX' && seconds ? Date.now() + seconds * 1000 : undefined });
    return Promise.resolve('OK');
  }

  async incr(key: string): Promise<number> {
    const next = Number((await this.get(key)) ?? '0') + 1;
    const entry = this.store.get(key);
    this.store.set(key, { value: String(next), expiresAt: entry?.expiresAt });
    return next;
  }

  expire(key: string, seconds: number): Promise<number> {
    const entry = this.store.get(key);
    if (!entry) return Promise.resolve(0);
    entry.expiresAt = Date.now() + seconds * 1000;
    return Promise.resolve(1);
  }

  del(...keys: string[]): Promise<number> {
    let count = 0;
    for (const key of keys) if (this.store.delete(key)) count++;
    return Promise.resolve(count);
  }

  multi(): { set: FakeMulti['set']; del: FakeMulti['del']; exec: FakeMulti['exec'] } {
    return new FakeMulti(this);
  }
}

class FakeMulti {
  private readonly ops: Array<() => Promise<unknown>> = [];

  constructor(private readonly redis: FakeRedis) {}

  set(key: string, value: string, mode?: 'EX', seconds?: number): this {
    this.ops.push(() => this.redis.set(key, value, mode, seconds));
    return this;
  }

  del(...keys: string[]): this {
    this.ops.push(() => this.redis.del(...keys));
    return this;
  }

  async exec(): Promise<Array<[null, unknown]>> {
    const results: Array<[null, unknown]> = [];
    for (const op of this.ops) results.push([null, await op()]);
    return results;
  }
}

import type Redis from 'ioredis';
import { FakeRedis } from '../../../test/support/fake-redis';
import { CacheService } from './cache.service';

describe('CacheService', () => {
  it('calls the loader once and then serves from cache', async () => {
    const cache = new CacheService(new FakeRedis() as unknown as Redis);
    const loader = jest.fn().mockResolvedValue({ value: 1 });

    await cache.getOrSet('k', 60, loader);
    const second = await cache.getOrSet('k', 60, loader);

    expect(second).toEqual({ value: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('falls back to the loader when Redis is down', async () => {
    const broken = { get: jest.fn().mockRejectedValue(new Error('down')), set: jest.fn().mockRejectedValue(new Error('down')) };
    const cache = new CacheService(broken as unknown as Redis);

    await expect(cache.getOrSet('k', 60, () => Promise.resolve('fresh'))).resolves.toBe('fresh');
  });

  it('changes list keys when a namespace is bumped', async () => {
    const cache = new CacheService(new FakeRedis() as unknown as Redis);

    const before = await cache.namespaceVersion('products');
    await cache.bumpNamespace('products');

    expect(await cache.namespaceVersion('products')).toBe(before + 1);
  });

  it('prefixes every key', () => {
    const cache = new CacheService(new FakeRedis() as unknown as Redis);
    expect(cache.key('products', 'item', 'abc')).toBe('shop:v1:products:item:abc');
  });
});

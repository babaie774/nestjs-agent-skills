import type Redis from 'ioredis';
import type { Repository } from 'typeorm';
import { FakeRedis } from '../../../test/support/fake-redis';
import { NotFoundError } from '../../common/errors/domain.error';
import { PaginationQueryDto } from '../../common/pagination/pagination.dto';
import { CacheService } from '../../infra/redis/cache.service';
import type { Product } from './product.entity';
import { ProductsService } from './products.service';

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: '7d0b6f36-3f1b-4d2c-9f55-0a7f3d6a1c11',
    sku: 'MUG-001',
    name: 'Coffee mug',
    priceCents: 1299,
    stock: 10,
    isActive: true,
    version: 1,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('ProductsService', () => {
  let repo: jest.Mocked<Pick<Repository<Product>, 'findAndCount' | 'findOneBy' | 'save' | 'create' | 'merge'>>;
  let service: ProductsService;

  beforeEach(() => {
    repo = {
      findAndCount: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
      create: jest.fn((dto) => dto as Product),
      merge: jest.fn((target: Product, patch: Partial<Product>) => Object.assign(target, patch)),
    } as never;
    const cache = new CacheService(new FakeRedis() as unknown as Redis);
    service = new ProductsService(repo as unknown as Repository<Product>, cache);
  });

  it('caches list pages', async () => {
    repo.findAndCount.mockResolvedValue([[product()], 1]);
    const query = Object.assign(new PaginationQueryDto(), { page: 1, limit: 20 });

    const first = await service.list(query);
    const second = await service.list(query);

    expect(first).toEqual(second);
    expect(first.total).toBe(1);
    expect(repo.findAndCount).toHaveBeenCalledTimes(1);
  });

  it('invalidates list pages after an update', async () => {
    const p = product();
    repo.findAndCount.mockResolvedValue([[p], 1]);
    repo.findOneBy.mockResolvedValue(p);
    repo.save.mockImplementation((entity) => Promise.resolve(entity as Product));
    const query = new PaginationQueryDto();

    await service.list(query);
    await service.update(p.id, { name: 'Tea mug' });
    await service.list(query);

    expect(repo.findAndCount).toHaveBeenCalledTimes(2);
  });

  it('throws NotFoundError for a missing product', async () => {
    repo.findOneBy.mockResolvedValue(null);

    await expect(service.get('3c7a3b0e-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('does not return internal columns', async () => {
    repo.findOneBy.mockResolvedValue(product());

    const result = await service.get(product().id);

    expect(result).not.toHaveProperty('version');
  });
});

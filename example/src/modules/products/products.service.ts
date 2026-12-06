import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/errors/db-errors';
import { ConflictError, NotFoundError } from '../../common/errors/domain.error';
import { paginate, type Paginated, PaginationQueryDto } from '../../common/pagination/pagination.dto';
import { CacheService } from '../../infra/redis/cache.service';
import { CreateProductDto, ProductResponseDto, UpdateProductDto } from './dto/product.dto';
import { Product } from './product.entity';

const LIST_TTL_SECONDS = 60;
const ITEM_TTL_SECONDS = 300;
const NAMESPACE = 'products';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly cache: CacheService,
  ) {}

  async list(query: PaginationQueryDto): Promise<Paginated<ProductResponseDto>> {
    const version = await this.cache.namespaceVersion(NAMESPACE);
    const key = this.cache.key(NAMESPACE, 'list', `v${version}`, `p${query.page}`, `l${query.limit}`);
    return this.cache.getOrSet(key, LIST_TTL_SECONDS, async () => {
      const [rows, total] = await this.products.findAndCount({
        where: { isActive: true },
        order: { createdAt: 'DESC', id: 'ASC' },
        skip: query.offset,
        take: query.limit,
      });
      return paginate(rows.map((p) => ProductResponseDto.from(p)), total, query);
    });
  }

  async get(id: string): Promise<ProductResponseDto> {
    return this.cache.getOrSet(this.itemKey(id), ITEM_TTL_SECONDS, async () => {
      const product = await this.products.findOneBy({ id });
      if (!product) throw new NotFoundError('Product', id);
      return ProductResponseDto.from(product);
    });
  }

  async create(dto: CreateProductDto): Promise<ProductResponseDto> {
    try {
      const saved = await this.products.save(this.products.create(dto));
      await this.cache.bumpNamespace(NAMESPACE);
      return ProductResponseDto.from(saved);
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictError(`SKU ${dto.sku} already exists`);
      throw err;
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductResponseDto> {
    const product = await this.products.findOneBy({ id });
    if (!product) throw new NotFoundError('Product', id);
    try {
      const saved = await this.products.save(this.products.merge(product, dto));
      // Write first, then invalidate. Both the item and every list page.
      await this.cache.del(this.itemKey(id));
      await this.cache.bumpNamespace(NAMESPACE);
      return ProductResponseDto.from(saved);
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictError(`SKU ${dto.sku ?? ''} already exists`);
      throw err;
    }
  }

  /** Call after anything else changes product rows (for example, stock after an order). */
  async invalidate(ids: string[]): Promise<void> {
    await this.cache.del(...ids.map((id) => this.itemKey(id)));
    await this.cache.bumpNamespace(NAMESPACE);
  }

  private itemKey(id: string): string {
    return this.cache.key(NAMESPACE, 'item', id);
  }
}

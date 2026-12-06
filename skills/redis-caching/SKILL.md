---
name: redis-caching
description: Use when adding caching, rate limiting, counters, locks or other Redis-backed features to a NestJS app, or when a read endpoint is slow. Covers key design, TTLs, invalidation and failure handling.
---

# Redis caching

Default pattern: **cache-aside** through one `CacheService`. Redis is an optimization, so
**a Redis failure must never fail the request**.

## Key design

- Format: `<app>:<schemaVersion>:<namespace>:<kind>:<id/params>`
  e.g. `shop:v1:products:item:<uuid>`, `shop:v1:products:list:v7:p1:l20`.
- Build keys with one helper (`cache.key(...)`). No string keys scattered in code.
- Put every input that changes the result in the key (page, limit, filters, locale, user id
  for per-user data). Normalize them first (sort filter keys, lowercase).
- Bump `v1` → `v2` when the cached shape changes, so old values are ignored after a deploy.

## TTL

- Every key has a TTL. No exceptions.
- Add small random **jitter** (for example +0–10%) so many keys do not expire at once.
- Short TTL for lists (30–120 s), longer for single items (5–15 min), tuned to how often data changes.

## Invalidation

1. **Write to the database first, then invalidate.** Never the other way around.
2. Single items: delete the item key after update/delete.
3. Lists: use a **namespace version**. List keys include `v<version>`. On any change, `INCR`
   the version. Old list keys die by TTL. No `KEYS`/`SCAN` + delete in request paths.
4. Remember side writes: an order that changes product stock must also invalidate products.

```ts
async list(q: PaginationQueryDto) {
  const v = await this.cache.namespaceVersion('products');
  const key = this.cache.key('products', 'list', `v${v}`, `p${q.page}`, `l${q.limit}`);
  return this.cache.getOrSet(key, 60, () => this.loadPage(q));
}

async update(id: string, dto: UpdateProductDto) {
  const saved = await this.repo.save(/* ... */);
  await this.cache.del(this.cache.key('products', 'item', id));
  await this.cache.bumpNamespace('products');
  return ProductResponseDto.from(saved);
}
```

## What to cache

- Cache **response DTOs**, not entities (entities have Dates and internal columns).
- Do not cache per-user private data under a shared key.
- Do not cache errors ("not found") unless you add a short negative TTL on purpose.

## Failure handling

```ts
private async safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try { return await fn(); }
  catch (err) { this.logger.warn({ err }, 'Redis call failed, continuing without cache'); return null; }
}
```

Set `maxRetriesPerRequest` low (for example 3) so a Redis outage does not hang requests.

## Other Redis uses

- **Rate limits / counters**: `INCR` then `EXPIRE` when the value is 1.
- **Locks**: `SET key token NX PX 30000`, release only if the value is still your token (Lua).
  Prefer database constraints or conditional updates when they can do the job.
- **One-time codes**: hashed value with TTL (see `nestjs-auth-jwt-otp-rbac`).

## Testing

- Unit: an in-memory fake Redis. Test "second call is served from cache", "update invalidates
  list", and "Redis down still returns data".
- E2E: real Redis on a separate DB index, `flushdb()` before the suite.

## Done checklist

- [ ] Every key built with the key helper and has a TTL
- [ ] Every write path that changes cached data invalidates it (item + list version)
- [ ] Tests cover cache hit, invalidation and Redis failure

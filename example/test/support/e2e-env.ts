// E2E tests use a real PostgreSQL and Redis (see docker-compose.yml).
// Defaults point at a separate test database and Redis DB 1.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgres://shop:shop@localhost:5432/shop_test';
process.env.REDIS_URL ??= 'redis://localhost:6379/1';
process.env.JWT_SECRET ??= 'test-secret-that-is-at-least-32-characters';
process.env.LOG_LEVEL = 'silent';
process.env.OTEL_ENABLED = 'false';

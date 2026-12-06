import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from './snake-naming.strategy';

export function buildDataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: [join(__dirname, '../../modules/**/*.entity.{ts,js}')],
    migrations: [join(__dirname, '../../migrations/*.{ts,js}')],
    namingStrategy: new SnakeNamingStrategy(),
    // gen_random_uuid() is built into PostgreSQL 13+, no extension needed.
    uuidExtension: 'pgcrypto',
    // Never let TypeORM change the schema at runtime. Use migrations.
    synchronize: false,
    migrationsRun: false,
  };
}

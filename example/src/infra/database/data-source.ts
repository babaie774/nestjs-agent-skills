import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './data-source.options';

// Used only by the TypeORM CLI (migration:generate / run / revert).
const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is required to run migrations');
}

export default new DataSource(buildDataSourceOptions(url));

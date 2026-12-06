import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';
import { REDIS_CLIENT } from '../../src/infra/redis/redis.constants';
import { OTP_SENDER, type OtpSender } from '../../src/modules/auth/auth.types';
import { Role } from '../../src/modules/users/user.entity';

/** Captures codes instead of sending them, so tests can log in. */
export class CapturingOtpSender implements OtpSender {
  readonly codes = new Map<string, string>();

  send(email: string, code: string): Promise<void> {
    this.codes.set(email, code);
    return Promise.resolve();
  }
}

export interface TestContext {
  app: INestApplication<App>;
  http: () => ReturnType<typeof request>;
  dataSource: DataSource;
  redis: Redis;
  otp: CapturingOtpSender;
  login: (email: string, role?: Role) => Promise<string>;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestContext> {
  const otp = new CapturingOtpSender();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OTP_SENDER)
    .useValue(otp)
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();

  const dataSource = app.get(DataSource);
  const redis = app.get<Redis>(REDIS_CLIENT);
  await resetState(dataSource, redis);

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());

  const login = async (email: string, role: Role = Role.Customer): Promise<string> => {
    await http().post('/auth/otp/request').send({ email }).expect(202);
    if (role !== Role.Customer) {
      await dataSource.query(`INSERT INTO users (email, role) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET role = $2`, [email, role]);
    }
    const res = await http().post('/auth/otp/verify').send({ email, code: otp.codes.get(email) }).expect(200);
    return (res.body as { accessToken: string }).accessToken;
  };

  return { app, http, dataSource, redis, otp, login, close: () => app.close() };
}

/** Fresh schema from migrations (the same path production uses) and an empty Redis DB. */
async function resetState(dataSource: DataSource, redis: Redis): Promise<void> {
  await dataSource.dropDatabase();
  await dataSource.runMigrations();
  await redis.flushdb();
}

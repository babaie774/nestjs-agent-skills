import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { FakeRedis } from '../../../test/support/fake-redis';
import { TooManyRequestsError, UnauthorizedError } from '../../common/errors/domain.error';
import { OtpService } from './otp.service';

describe('OtpService', () => {
  let redis: FakeRedis;
  let service: OtpService;
  const email = 'jane@example.com';

  beforeEach(() => {
    redis = new FakeRedis();
    const config = { get: () => 300 } as unknown as ConfigService;
    service = new OtpService(redis as unknown as Redis, config as never);
  });

  it('issues a 6-digit code and stores only its hash', async () => {
    const code = await service.issue(email);

    expect(code).toMatch(/^\d{6}$/);
    const stored = await redis.get(`shop:v1:otp:code:${email}`);
    expect(stored).not.toBe(code);
    expect(stored).toHaveLength(64);
  });

  it('accepts the right code once', async () => {
    const code = await service.issue(email);

    await expect(service.verify(email, code)).resolves.toBeUndefined();
    await expect(service.verify(email, code)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects a wrong code', async () => {
    const code = await service.issue(email);
    const wrong = code === '000000' ? '111111' : '000000';

    await expect(service.verify(email, wrong)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('burns the code after 5 wrong attempts', async () => {
    const code = await service.issue(email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await expect(service.verify(email, wrong)).rejects.toBeInstanceOf(UnauthorizedError);
    }

    await expect(service.verify(email, wrong)).rejects.toBeInstanceOf(TooManyRequestsError);
    await expect(service.verify(email, code)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('limits code requests to 3 per window', async () => {
    await service.issue(email);
    await service.issue(email);
    await service.issue(email);

    await expect(service.issue(email)).rejects.toBeInstanceOf(TooManyRequestsError);
  });
});

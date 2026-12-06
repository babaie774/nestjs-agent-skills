import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../../../common/errors/domain.error';
import { Role } from '../../users/user.entity';
import { JwtAuthGuard } from './jwt-auth.guard';

const SECRET = 'unit-test-secret-that-is-long-enough-123';

function contextFor(req: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: SECRET });
  const reflector = new Reflector();
  const guard = new JwtAuthGuard(jwt, reflector);

  afterEach(() => jest.restoreAllMocks());

  it('lets @Public() routes through without a token', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    await expect(guard.canActivate(contextFor({ headers: {} }))).resolves.toBe(true);
  });

  it('puts the user on the request for a valid token', async () => {
    const token = await jwt.signAsync({ sub: 'user-1', role: Role.Admin });
    const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'user-1', role: Role.Admin });
  });

  it('rejects a missing token', async () => {
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await new JwtService({ secret: 'another-secret-another-secret-123' }).signAsync({ sub: 'x', role: Role.Admin });
    await expect(guard.canActivate(contextFor({ headers: { authorization: `Bearer ${token}` } }))).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});

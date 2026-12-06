import { ArgumentsHost, BadRequestException } from '@nestjs/common';
import { NotFoundError } from '../errors/domain.error';
import { AllExceptionsFilter } from './all-exceptions.filter';

function hostWith(res: { status: jest.Mock; json: jest.Mock }): ArgumentsHost {
  return {
    switchToHttp: () => ({ getRequest: () => ({ url: '/x', id: 'req-1' }), getResponse: () => res }),
  } as unknown as ArgumentsHost;
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  let res: { status: jest.Mock; json: jest.Mock };

  beforeEach(() => {
    res = { status: jest.fn(), json: jest.fn() };
    res.status.mockReturnValue(res);
  });

  it('maps domain errors to their status and code', () => {
    filter.catch(new NotFoundError('Order', 'o1'), hostWith(res));

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_FOUND', requestId: 'req-1', path: '/x' }));
  });

  it('maps validation errors to VALIDATION_FAILED with details', () => {
    filter.catch(new BadRequestException(['email must be an email']), hostWith(res));

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, code: 'VALIDATION_FAILED', details: ['email must be an email'] }),
    );
  });

  it('hides internal error messages', () => {
    filter.catch(new Error('password=hunter2 leaked'), hostWith(res));

    expect(res.status).toHaveBeenCalledWith(500);
    const body = res.json.mock.calls[0][0] as { message: string };
    expect(body.message).toBe('Something went wrong');
  });
});

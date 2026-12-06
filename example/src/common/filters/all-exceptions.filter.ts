import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError } from '../errors/domain.error';

export interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
  path: string;
  requestId?: string;
  timestamp: string;
}

/**
 * One error shape for every HTTP response. Unknown errors become a 500
 * without leaking stack traces or internal messages to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();

    const body = this.toBody(exception);
    const full: ErrorBody = {
      ...body,
      path: req.url,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    };

    if (full.statusCode >= 500) {
      this.logger.error({ err: exception, requestId: req.id }, 'Unhandled error');
    }

    res.status(full.statusCode).json(full);
  }

  private toBody(exception: unknown): Pick<ErrorBody, 'statusCode' | 'code' | 'message' | 'details'> {
    if (exception instanceof DomainError) {
      return { statusCode: exception.status, code: exception.code, message: exception.message, details: exception.details };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'object' && response !== null && 'message' in response) {
        const message: unknown = response.message;
        if (Array.isArray(message)) {
          return { statusCode: status, code: 'VALIDATION_FAILED', message: 'Request validation failed', details: message };
        }
        return { statusCode: status, code: HttpStatus[status] ?? 'HTTP_ERROR', message: String(message) };
      }
      return { statusCode: status, code: HttpStatus[status] ?? 'HTTP_ERROR', message: exception.message };
    }

    return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' };
  }
}

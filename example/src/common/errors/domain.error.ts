import { HttpStatus } from '@nestjs/common';

/**
 * Base class for business errors. Services throw these; the global filter
 * maps them to HTTP responses. Services never import HttpException.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly status: HttpStatus;

  constructor(
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
  readonly status = HttpStatus.NOT_FOUND;

  constructor(resource: string, id: string) {
    super(`${resource} ${id} was not found`, { resource, id });
  }
}

export class ConflictError extends DomainError {
  readonly code = 'CONFLICT';
  readonly status = HttpStatus.CONFLICT;
}

export class BusinessRuleError extends DomainError {
  readonly code = 'BUSINESS_RULE_VIOLATION';
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
}

export class UnauthorizedError extends DomainError {
  readonly code = 'UNAUTHORIZED';
  readonly status = HttpStatus.UNAUTHORIZED;
}

export class TooManyRequestsError extends DomainError {
  readonly code = 'TOO_MANY_REQUESTS';
  readonly status = HttpStatus.TOO_MANY_REQUESTS;
}

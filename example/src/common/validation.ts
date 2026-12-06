import { ValidationPipe } from '@nestjs/common';

/** Shared by main.ts and e2e tests so both validate the same way. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  });
}

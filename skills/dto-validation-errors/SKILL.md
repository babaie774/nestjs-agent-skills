---
name: dto-validation-errors
description: Use when writing request or response DTOs, validating input (body, query, params, headers, env), or designing error responses and exception handling in a NestJS API.
---

# DTO validation and error handling

## Global setup (main.ts and e2e tests share it)

```ts
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,              // strip unknown fields
  forbidNonWhitelisted: true,   // ...and reject them with 400
  transform: true,              // give handlers real DTO instances
  transformOptions: { enableImplicitConversion: false },
}));
app.useGlobalFilters(new AllExceptionsFilter());
```

Put this in one `setupApp(app)` function and call it from `main.ts` **and** the e2e test
setup, so tests validate exactly like production.

## DTO rules

1. Every `@Body()`, `@Query()` and `@Param()` uses a DTO class or a built-in pipe
   (`ParseUUIDPipe`, `ParseIntPipe`). Never `@Body() body: any`.
2. Every field has validators. Strings get a length limit. Numbers get `@Min`/`@Max`.
   Arrays get `@ArrayMaxSize`. Nested objects get `@ValidateNested` + `@Type(() => X)`.
3. Query numbers need `@Type(() => Number)` (query values are strings).
4. **Fields with a default must have an explicit type**: `page: number = 1`, not `page = 1`.
   Without it, decorator metadata is `Object` and conversion silently fails.
5. Normalize in the DTO with `@Transform` (trim strings, lowercase emails).
6. Booleans from strings (env, query) need an explicit transform:
   `@Transform(({ value }) => value === true || value === 'true')`. `"false"` is truthy.
7. Update DTOs use `PartialType(CreateDto)` from `@nestjs/mapped-types` (or `@nestjs/swagger`).
8. **Response DTOs** map from entities with a static `from()`. Never return entities.
9. Validate environment variables at startup with a class + `validateSync`
   (`ConfigModule.forRoot({ validate })`). The app must not start with bad config.

```ts
export class PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit: number = 20;
}
```

## Errors

- Services throw **domain errors** (`NotFoundError`, `ConflictError`, `BusinessRuleError`,
  `UnauthorizedError`, `TooManyRequestsError`), each with a stable `code` and HTTP `status`.
- One global filter turns everything into **one shape**:

```json
{ "statusCode": 422, "code": "BUSINESS_RULE_VIOLATION", "message": "Not enough stock for MUG-1",
  "details": { "productId": "...", "available": 1 }, "path": "/orders",
  "requestId": "6f1c...", "timestamp": "2026-12-06T19:00:00.000Z" }
```

- Validation errors become `code: "VALIDATION_FAILED"` with the messages in `details`.
- Unknown errors become 500 `INTERNAL_ERROR` with a generic message. Log the real error with
  the request id. **Never** send stack traces or SQL errors to clients.
- Map database errors at the edge of the service: unique violation (`23505`) → `ConflictError`.
- Pick status codes on purpose: 400 bad input, 401 no/invalid auth, 403 no permission,
  404 not found (also for other users' resources), 409 conflict, 422 business rule, 429 rate limit.

## Anti-patterns

- `try { ... } catch (e) { throw new BadRequestException(e.message) }` (leaks internals).
- `catch {}` that swallows errors.
- Different error shapes from different controllers.
- Validation in services that DTOs could do.

## Done checklist

- [ ] Every input is a validated DTO; unknown fields are rejected
- [ ] Every response is a response DTO
- [ ] New error cases use domain errors with stable codes
- [ ] E2E tests assert `statusCode` and `code` for the main error paths

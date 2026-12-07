---
name: nestjs-auth-jwt-otp-rbac
description: Use when adding or changing authentication, login, one-time codes (OTP), JWT tokens, roles, permissions or route protection in a NestJS app.
---

# Auth: JWT + OTP + RBAC

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

Secure by default: **every route needs a valid JWT** unless it is marked `@Public()`.
Roles are checked by a second global guard.

## Building blocks

```ts
// auth.module.ts: order matters, authenticate first, then check roles
providers: [
  { provide: APP_GUARD, useClass: JwtAuthGuard },
  { provide: APP_GUARD, useClass: RolesGuard },
]
```

```ts
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<{ user: AuthUser }>().user);
```

```ts
@Roles(Role.Admin)
@Post()
create(@Body() dto: CreateProductDto) { ... }

@Public()
@Get()
list(@Query() q: PaginationQueryDto) { ... }
```

`JwtAuthGuard` reads `getAllAndOverride(IS_PUBLIC, [handler, class])`, verifies the token
with `jwt.verifyAsync`, and sets `req.user = { id: payload.sub, role: payload.role }`.

## Making a route public is a decision, not a fix

The most common shortcut: a new route gets `@Public()` so its e2e test passes without a token.
It compiles, the test is green, and the diff looks small. Do not do this.

1. A new route is protected unless the task says it is public. If a test fails with 401,
   log in through the test helper and send the token. Do not remove the auth.
2. Every `@Public()` gets a reason comment right above it:

   ```ts
   // public: guests can browse the catalog
   @Public()
   @Get()
   list(...) { ... }
   ```
3. Never put `@Public()` on a whole controller unless every route in it must be public
   (login, health).
4. Check the change before you finish:

   ```bash
   node <skills-dir>/nestjs-auth-jwt-otp-rbac/scripts/check-public-routes.mjs .            # uncommitted changes
   node <skills-dir>/nestjs-auth-jwt-otp-rbac/scripts/check-public-routes.mjs --base origin/main .   # a branch
   ```

   It looks only at lines added in the change. It fails on a skip-auth decorator (`@Public`,
   `@SkipAuth`, `@AllowAnonymous`, `@IsPublic`, or your own with `--decorators`) that has no
   `// public:` reason when it is added next to a new route or on a whole controller. It warns
   when one is added to an existing route.

## OTP rules

1. Generate with `crypto.randomInt(0, 1_000_000)` padded to 6 digits. Never `Math.random`.
2. Store **only a hash** of the code in Redis, with a TTL (for example 300 s).
3. Rate limit requests per identifier (for example 3 codes per 10 minutes).
4. Count wrong attempts; after 5, delete the code. The user must request a new one.
5. Compare with `crypto.timingSafeEqual`.
6. Single use: delete the key on success, and treat "delete returned 0" as failure (race).
7. Return the same error for "wrong code", "expired" and "no code". Do not tell an attacker which one.
8. Sending is behind a port (`OTP_SENDER` token + `OtpSender` interface). The dev adapter may
   log the code; production must bind a real email/SMS adapter. Never log codes in production.
9. Normalize identifiers (`trim().toLowerCase()` for email) in the DTO, before rate-limit keys.

## JWT rules

- Secret from validated config (min 32 chars). Never hard-coded, never a default in code.
- Short access-token lifetime (5–15 min). If you add refresh tokens, store them hashed,
  rotate on use, and revoke the family on reuse.
- Payload is small: `sub` (user id) and `role`. No email, no personal data.
- `JwtModule.registerAsync({ global: true, ... })` once, in `AuthModule`.

## Authorization rules

- **Ownership in the query**, not after it: `findOne({ where: { id, userId } })`.
- Return **404, not 403**, for another user's resource, so ids cannot be probed.
- Never trust ids or roles from the body. The user id comes from `@CurrentUser()` only.
- WebSocket and queue code paths need their own checks (see `nestjs-websocket-gateways`).

## Anti-patterns

- `@UseGuards(AuthGuard)` added route by route (easy to forget one). Use global guards.
- Checking `if (user.role !== 'admin')` inside services or controllers. Use `@Roles`.
- Storing the plain OTP, or putting it in a JWT.
- Different error messages for "user not found" and "wrong code".

## Done checklist

- [ ] New routes are protected by default; every new `@Public()` has a `// public: <reason>` comment
- [ ] `check-public-routes.mjs` passes
- [ ] Admin-only routes have `@Roles(Role.Admin)` and an e2e test that a customer gets 403
- [ ] User-owned resources are filtered by `userId` in the query; e2e test shows 404 for others
- [ ] No secrets or codes in logs (`logging-observability` checker passes)

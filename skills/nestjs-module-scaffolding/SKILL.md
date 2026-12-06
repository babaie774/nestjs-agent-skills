---
name: nestjs-module-scaffolding
description: Use when adding a new feature, resource or domain module to a NestJS app, or when moving code between modules. Covers folder layout, module boundaries, public exports and circular-dependency checks.
---

# NestJS module scaffolding

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

Every business feature lives in its own **domain module** under `src/modules/<feature>/`.
Shared technical code lives in `src/common/` (errors, pagination, helpers) and
`src/infra/` (database, redis, queue, logging, tracing).

## Layout

```
src/modules/orders/
  orders.module.ts        # wiring only
  orders.controller.ts    # HTTP: parse input, call service, return DTO
  orders.service.ts       # business rules, transactions
  orders.processor.ts     # background jobs (optional)
  orders.queue.ts         # queue name, job names, job data types (optional)
  order.entity.ts         # TypeORM entities of this module
  dto/order.dto.ts        # request + response DTOs
  orders.service.spec.ts  # unit tests next to the code
```

Create a new module with the script, then edit it:

```bash
node <skills-dir>/nestjs-module-scaffolding/scripts/new-module.mjs invoices --entity Invoice
```

It never overwrites files. It creates entity, DTOs, service, controller, module and a spec.

## Rules

1. **One module per business concept** (orders, products, users). Not per technical layer
   (no `controllers/` or `services/` folders at the top level).
2. **Controllers are thin.** No repository calls, no business `if`s, no try/catch.
   Validate with DTOs, call one service method, return a response DTO.
3. **Services own the rules.** They throw domain errors (`NotFoundError`, `ConflictError`,
   `BusinessRuleError`) and never import `HttpException` or anything from `express`.
4. **Cross-module access only through public files.** Another module may import your
   `*.module.ts`, `*.service.ts`, `*.entity.ts`, `*.types.ts`, `*.queue.ts`, `dto/*` or
   `decorators.ts`. Never another module's controller, processor, gateway, guard or helper.
5. **Export on purpose.** `exports: [OrdersService]` lists what other modules may inject.
   Do not export repositories.
6. **No circular module imports.** If A needs B and B needs A, move the shared part down
   (to `common/` or a new small module) or use an event/queue. Do not reach for `forwardRef`
   unless you can explain why the cycle is correct.
7. **Responses are DTOs, not entities.** Map with a static `from(entity)` so internal
   columns (`version`, password hashes, internal flags) never leak.
8. **Register the module** in `AppModule.imports`. Global infra modules (`ConfigModule`,
   `RedisModule`) are registered once in `AppModule`, never in feature modules.
9. **Inject config with types**: `ConfigService<Env, true>` and `config.get('KEY', { infer: true })`.
   Never read `process.env` inside services.

## Example: thin controller

```ts
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderResponseDto> {
    return this.orders.getForUser(user.id, id);
  }
}
```

## Anti-patterns

- `@InjectRepository(Product)` inside `OrdersController`.
- `throw new NotFoundException()` inside a service (use `NotFoundError`; the global filter maps it).
- `import { something } from '../products/products.controller'`.
- A `SharedModule` that exports everything.
- Returning `this.repo.find()` directly from a controller.

## Done checklist

- [ ] `node <skills-dir>/nestjs-module-scaffolding/scripts/check-boundaries.mjs src/modules` passes
- [ ] Module is in `AppModule.imports`
- [ ] Every route has a DTO for input and a response DTO for output
- [ ] Every route is either `@Public()` or protected (see `nestjs-auth-jwt-otp-rbac`)
- [ ] A migration exists for new entities (see `typeorm-migrations`)
- [ ] Unit spec for the service exists (see `nestjs-testing`)

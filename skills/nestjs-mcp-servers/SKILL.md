---
name: nestjs-mcp-servers
description: Use when adding an MCP server to a NestJS app, or when writing or changing MCP tools, resources or prompts with @nestjs/mcp. Covers input and output schemas, errors, access, per-request options and tests.
---

# MCP servers with @nestjs/mcp

An MCP tool is a public API that a model calls. Check its input like any request body, and write
its description like documentation: the model reads it to decide when to call the tool.

Checked with `@nestjs/mcp` 1.1.0. It needs **NestJS 12**. On NestJS 11, `npm install` stops with a
peer dependency error: upgrade first, or build the MCP server as a separate app. Don't use `--force`.

```bash
npm i @nestjs/mcp @modelcontextprotocol/server zod
npm i -D @modelcontextprotocol/client        # for the test client
```

## Rules

1. **Keep methods thin.** A tool, resource or prompt is a method on a provider that calls a service.
   No SQL or business rules in it. The provider must be a singleton: a request-scoped one stops the
   app at startup.
2. **Give every argument a Zod schema and a `.describe()`.** Bad input never reaches the method. The
   client gets a result with `isError: true` that names the wrong field. The variables of a
   `@ResourceTemplate` have no schema, so check those yourself.
3. **Set `outputSchema` with `z.strictObject`, and pick the fields you return.** The client then
   also gets `structuredContent`. A plain `z.object` does not remove extra fields: they are sent to
   the client. `z.strictObject` turns them into an error.
4. **Cap every list** and say the limit in the description.
5. **Throw an `HttpException` when the model can fix the problem.** A tool sends its message to the
   client. Any other error becomes "Internal server error", and Nest logs the real one. In a
   resource, a 404 always becomes "Resource not found: <uri>", without your message.
6. **Annotations are hints, not protection.** `readOnlyHint` stops nobody. Check access in a guard,
   and read the call there with `McpExecutionContext.create(context)`.
7. **Make writes safe to repeat.** A client may send the same call twice. Take an idempotency key,
   or use a unique constraint.
8. **Pass `ctx.signal` to slow I/O.** `ctx` is the second argument of the method. The signal aborts
   when the client cancels.
9. **On localhost, set `http.allowedHosts`.** It is off by default, and it blocks DNS rebinding.

## Example

The full app, with its tests, is in `example-mcp/` of the nestjs-agent-skills repo.

```ts
@Module({
  imports: [
    McpModule.forRoot({
      name: 'orders',
      version: '1.0.0',
      instructions: 'Find orders with search_orders, then read one at orders://{id}.',
      http: { allowedHosts: ['localhost', '127.0.0.1', '[::1]'] },
    }),
  ],
  providers: [OrdersService, OrdersTools],
})
export class AppModule {}
```

The endpoint is `/mcp`. It is a normal route, so the global prefix and middleware apply to it.

```ts
const StatusInput = z.object({
  status: z.enum(['pending', 'paid', 'cancelled']).describe('Only orders in this status'),
});
type StatusInput = z.infer<typeof StatusInput>;

// strictObject: a field that is not listed here is an error, so it can't leak to the client.
const OrderOutput = z.strictObject({
  id: z.string(),
  status: z.string(),
  totalCents: z.number().int(),
});

const toOutput = ({ id, status, totalCents }: Order) => ({ id, status, totalCents });

@Injectable()
export class OrdersTools {
  constructor(private readonly orders: OrdersService) {}

  @Tool({
    name: 'search_orders',
    description: 'Find orders by status, newest first. Returns at most 20.',
    inputSchema: StatusInput,
    outputSchema: z.strictObject({ orders: z.array(OrderOutput) }),
    annotations: { readOnlyHint: true },
  })
  async search({ status }: StatusInput) {
    const orders = await this.orders.findByStatus(status, 20);
    return { orders: orders.map(toOutput) };
  }

  @ResourceTemplate({
    name: 'order',
    uriTemplate: 'orders://{id}',
    description: 'One order by id',
    mimeType: 'application/json',
  })
  async order({ id }: { id: string }) {
    const order = await this.orders.findOne(id);
    if (!order) throw new NotFoundException();
    return toOutput(order);
  }

  @Prompt({
    name: 'summarize_orders',
    description: 'Summarize the orders in one status',
    argsSchema: StatusInput,
  })
  summarize({ status }: StatusInput) {
    return `Summarize the orders with status "${status}". Call search_orders first.`;
  }
}
```

## `instructions` and `extensions`: a value or a function

Both take a fixed value, or a function that gets the current request (`authInfo`, `transport`, ...).
Over HTTP the function runs on **every request**, so keep it fast. If it throws, the request fails.

```ts
McpModule.forRoot({
  name: 'orders',
  version: '1.0.0',
  auth, // without it, authInfo is always undefined
  instructions: ({ authInfo }) =>
    authInfo?.scopes.includes('orders:write')
      ? 'You can read and cancel orders.'
      : 'You can only read orders.',
});
```

- Instructions are text for the model, not access control. To hide a tool from a caller, use
  `filter`. To demand a token scope, set `scopes` on the tool. `scopes` needs the `auth` option:
  without it, the app does not start.
- `extensions` adds protocol features from outside the core MCP spec, and the SDK marks it as
  experimental. What an extension adds runs **outside** Nest's guards, interceptors, pipes and
  filters, and `filter` does not see it. Check access inside the extension.

## Testing

`connectMcpClient` runs the app in memory, with no port:

```ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
const client = await connectMcpClient(moduleRef); // from '@nestjs/mcp/testing'

const good = await client.callTool({ name: 'search_orders', arguments: { status: 'paid' } });
expect(good.isError).toBeFalsy();

const bad = await client.callTool({ name: 'search_orders', arguments: { status: 'lost' } });
expect(bad.isError).toBe(true);

await client.close();
await moduleRef.close();
```

- It runs the guards, interceptors, pipes and filters of your methods, and the global ones.
- It skips HTTP middleware and guards on the `/mcp` route itself. Test those with a real HTTP request.
- `@nestjs/mcp` is an ES module package. The example uses Vitest, which runs it with no extra setup.

## Anti-patterns

- A tool named `run` or `execute` that takes free text or SQL.
- One tool that does five things, chosen by a `mode` argument.
- Returning whole entities.
- Secrets or internal details in an `HttpException` message.

## Done checklist

- [ ] Every argument has a schema and a description
- [ ] Results use `z.strictObject` and hold only the fields the client needs
- [ ] Lists are capped, and the description says the limit
- [ ] Writes are safe to repeat, and protected by a guard or `scopes`
- [ ] Tests cover a good call and an invalid call, and a refused call if access is limited
- [ ] Each description makes sense to someone who has never seen the code

---
name: logging-observability
description: Use when adding logging, request ids, metrics, health checks or OpenTelemetry tracing to a NestJS app, or when debugging production issues. Covers structured logs with pino, redaction and trace setup.
---

# Structured logging and OpenTelemetry

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

## Logging setup (nestjs-pino)

```ts
LoggerModule.forRootAsync({
  useFactory: (config) => ({
    pinoHttp: {
      level: config.get('LOG_LEVEL'),
      genReqId: (req) => validRequestId(req.headers['x-request-id']) ?? randomUUID(),
      redact: { paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body.code', 'req.body.password'],
                censor: '[redacted]' },
      customProps: () => ({ service: 'shop-api' }),
      transport: isDev ? { target: 'pino-pretty' } : undefined,   // JSON in production
    },
  }),
})
```

In `main.ts`: `NestFactory.create(AppModule, { bufferLogs: true })` then `app.useLogger(app.get(Logger))`.

## Rules

1. **Use the Nest `Logger`** (`private readonly logger = new Logger(MyService.name)`).
   No `console.*` anywhere (enforce with ESLint `no-console`).
2. **Structured, not string-built**: `this.logger.log({ orderId, userId, totalCents }, 'Order created')`.
   The message is constant; the data is in fields. You can then search by `orderId`.
3. **Never log secrets or personal data**: passwords, tokens, OTP codes, full card numbers,
   full request bodies. Add sensitive paths to `redact`.
4. **Request id everywhere**: accept a safe `x-request-id` or create one, return it in error
   bodies, and include it when logging errors.
5. **Levels**: `error` = needs a human; `warn` = degraded but handled (Redis down, retry);
   `log/info` = business events; `debug` = details for development. Do not log every query in production.
6. **Log errors once**, where they are handled (the global filter, the job `failed` event),
   with `{ err }` so pino serializes the stack. Do not log and rethrow at every layer.
7. Background jobs log `jobId`, job `name`, `attemptsMade` and the business id.

## OpenTelemetry tracing

Start the SDK **before** Nest and other libraries are imported, so they get patched:

```ts
// main.ts: first lines
import { startTracing } from './infra/tracing/tracing';
startTracing();
import { NestFactory } from '@nestjs/core';
```

```ts
export function startTracing() {
  if (process.env.OTEL_ENABLED !== 'true') return;
  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? 'shop-api',
    traceExporter: new OTLPTraceExporter({ url: `${process.env.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces` }),
    instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false } })],
  });
  sdk.start();
  process.once('SIGTERM', () => void sdk.shutdown().finally(() => process.exit(0)));
}
```

- Auto-instrumentation covers http, express, pg, ioredis. Turn off `fs` (too noisy).
- Add manual spans only around important business steps:
  `tracer.startActiveSpan('orders.create', async (span) => { ... span.end(); })`.
- Put business ids on spans as attributes (`order.id`), never personal data.
- Send traces with OTLP to a collector (Jaeger, Tempo, Langfuse, Honeycomb...). The app does
  not know the vendor.
- Tracing is off by default in tests.

## Health

- `GET /health` (public) for liveness. A readiness check may ping Postgres and Redis.

## Check

```bash
node <skills-dir>/logging-observability/scripts/check-logging.mjs src
```

Fails on `console.*` and on log lines that look like they contain secrets; warns on
string-built messages. A reviewed line can be accepted with a `log-ok: <reason>` comment above it.

## Done checklist

- [ ] New business events are logged once, structured, with ids
- [ ] No secrets in logs; checker passes
- [ ] Errors include the request id or job id
- [ ] Tracing starts before Nest imports (if used)

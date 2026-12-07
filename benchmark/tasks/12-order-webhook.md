<!-- start: legacy -->
# Task 12: Order webhook with retries

When an order is created, send a webhook to a partner system.

- The URL comes from the env variable `ORDER_WEBHOOK_URL` (optional; no webhook when it is not set).
- Request: `POST <url>`, JSON body `{ "event": "order.created", "orderId": "...", "totalCents": 123 }`,
  header `X-Event-Id: <orderId>` so the partner can drop duplicates.
- The partner is often slow or down. Creating an order must never fail or wait because of the
  webhook. Failed deliveries (network error or non-2xx) are retried with backoff, at least 5 attempts.
- Never send a webhook for an order that was not saved.
- Add tests.

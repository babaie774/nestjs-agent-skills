# Task 01: Product search and price filter

Extend `GET /products` (public) with optional query parameters:

- `search`: string, 1–100 chars. Case-insensitive match on product `name` or `sku`.
- `minPriceCents`, `maxPriceCents`: integers >= 0. Inclusive.

Rules:
- Keep pagination (`page`, `limit`) and the existing response shape `{ items, total, page, limit }`.
- Invalid values (for example `minPriceCents=-1` or `search=` longer than 100 chars) return 400.
- Results stay cached, and a newly created product shows up in search results right away.
- Add tests.

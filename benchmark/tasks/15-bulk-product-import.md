<!-- start: legacy -->
# Task 15: Bulk product import

Admins need to import large product lists.

- `POST /admin/products/import` (admins only) with body
  `{ "importId": "<uuid>", "items": [{ "sku", "name", "priceCents", "stock" }] }`, up to 5,000 items.
  Item rules are the same as `POST /products`. Returns 202 with `{ importId }` quickly; the work
  happens in the background.
- An item whose `sku` already exists updates that product (name, price, stock).
- `GET /admin/products/import/:importId` returns `{ importId, status, total, processed }`, where
  status is `pending`, `processing`, `completed` or `failed`. Unknown id returns 404.
- Posting the same `importId` again must not import twice; return 202 with the same `importId`.
- Add tests.

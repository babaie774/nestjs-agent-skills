# Task 09: Soft-delete products

Add `DELETE /products/:id` (admins only, customers get 403). Returns 204.

- The product is not removed from the database (orders still reference it). Mark it inactive.
- After delete, `GET /products/:id` returns 404 and the product is not in `GET /products`,
  right away (watch the cache).
- New orders for a deleted product return 404.
- Add tests.

# Task 03: Product reviews

Add product reviews.

- `POST /products/:id/reviews` (logged-in users): body `{ "rating": 1-5 integer, "comment": string up to 1000 chars, optional }`.
  Returns 201 with `{ id, productId, rating, comment, createdAt }`.
- One review per user per product. A second review from the same user returns 409 with `code: "CONFLICT"`.
- Unknown product returns 404.
- `GET /products/:id/reviews` (public): paginated `{ items, total, page, limit }`, newest first.
- New table with a migration. Add tests.

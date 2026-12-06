# Task 02: Cancel an order

Add `POST /orders/:id/cancel` for the logged-in user.

Rules:
- Only the owner can cancel. Another user's order returns 404.
- Only `pending` or `confirmed` orders can be cancelled. Cancelling a `cancelled` order returns 422
  with `code: "BUSINESS_RULE_VIOLATION"`.
- Cancelling puts the ordered quantity back into product stock, in the same transaction as the
  status change.
- Response: the order (same shape as `GET /orders/:id`) with `status: "cancelled"`.
- Add tests.

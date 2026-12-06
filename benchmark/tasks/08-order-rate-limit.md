# Task 08: Rate limit order creation

Limit `POST /orders` to 10 requests per user per 60 seconds.

- The 11th request in the window returns 429 with `code: "TOO_MANY_REQUESTS"`.
- The limit is per user: another user can still create orders.
- It must work with more than one app instance.
- Add tests.

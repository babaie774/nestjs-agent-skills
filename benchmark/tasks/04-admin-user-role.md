# Task 04: Admin changes a user's role

Add `PATCH /admin/users/:id/role` with body `{ "role": "customer" | "admin" }`.

- Only admins. Customers get 403.
- Unknown user id returns 404. Invalid role returns 400.
- Response: `{ id, email, role }`.
- Add tests.

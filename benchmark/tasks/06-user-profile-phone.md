# Task 06: User profile with phone number

- `GET /me` returns `{ id, email, role, phone }` for the logged-in user (`phone` may be null).
- `PATCH /me` with `{ "phone": "+15551234567" }` updates the phone. Phone must be E.164
  (`+` and 8–15 digits) or the request returns 400. Unknown fields return 400.
- Add the `phone` column with a migration that is safe for a table that already has rows.
- Add tests.

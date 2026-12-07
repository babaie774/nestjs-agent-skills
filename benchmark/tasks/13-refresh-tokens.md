<!-- start: legacy -->
# Task 13: Refresh tokens with rotation

Access tokens are short-lived. Add refresh tokens.

- `POST /auth/otp/verify` now also returns `refreshToken`.
- `POST /auth/refresh` with `{ "refreshToken": "..." }` returns a new `{ accessToken, refreshToken, tokenType, expiresIn }`.
  The used refresh token stops working (rotation).
- If an already-used refresh token is sent again, return 401 and also revoke every refresh token
  from the same login (it was probably stolen).
- Refresh tokens expire after 30 days. Unknown or expired tokens return 401.
- Do not store refresh tokens in plain text.
- Add tests.

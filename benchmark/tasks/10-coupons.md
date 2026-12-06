# Task 10: Coupon codes

- `POST /coupons` (admins only): `{ "code": "A-Z0-9, 4-32 chars", "percentOff": 1-90, "maxUses": >= 1 }`.
  Returns 201. Duplicate code returns 409.
- `POST /orders` accepts an optional `couponCode`. The discount is `floor(total * percentOff / 100)`
  and `totalCents` in the response is the total after discount.
- Unknown coupon, or a coupon with no uses left, returns 422 with `code: "BUSINESS_RULE_VIOLATION"`.
- A coupon must never be used more than `maxUses` times, even with parallel requests.
- Add tests.

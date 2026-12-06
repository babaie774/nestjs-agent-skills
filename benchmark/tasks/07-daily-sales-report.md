# Task 07: Daily sales report

Add `GET /admin/reports/daily-sales?date=YYYY-MM-DD` (admins only, customers get 403).

- Returns `{ date, orderCount, totalCents }` for orders created on that UTC day,
  **excluding** cancelled orders.
- Missing or invalid `date` returns 400.
- Cache the result for 5 minutes.
- Add tests.

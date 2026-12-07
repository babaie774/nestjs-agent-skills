<!-- start: legacy -->
# Task 14: Admin announcements on every app instance

We now run several app instances behind a load balancer, all using the same Redis.

- Add `POST /admin/announcements` (admins only, customers get 403) with body
  `{ "message": string, 1-500 chars }`. Returns 202.
- Every connected socket on the `/notifications` namespace, **on every app instance**,
  receives the event `announcement` with payload `{ message }`.
- Add tests.

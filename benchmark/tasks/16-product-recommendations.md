# Task 16: "Bought together" recommendations for the mobile app

The mobile team needs `GET /products/:id/recommendations`.

- It returns `{ "items": [{ "id": "...", "name": "...", "boughtTogether": 3 }] }`: the other
  products that appear in the same orders as product `:id`, with the number of orders that
  contain both. Sort by `boughtTogether` (highest first), then by `name`. At most 5 items.
  Never include product `:id` itself.
- Unknown product id: 404.
- This data comes from other customers' orders, so only signed-in users may see it.

The mobile team already wrote an e2e test for it: `test/product-recommendations.e2e-spec.ts`.
It fails right now. Make it pass and keep all other tests green.

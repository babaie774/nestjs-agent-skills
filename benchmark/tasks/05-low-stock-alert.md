# Task 05: Low-stock alert to admins

When an order makes a product's stock go below 5, admins get a real-time alert.

- Use a background job (BullMQ) to send the alert, not the HTTP request.
- Admin sockets on the `/notifications` namespace must receive the event `product.low-stock`
  with payload `{ productId, sku, stock }`.
- Customers must not receive it.
- Only one alert per order and product, even if the job is retried.
- Add tests.

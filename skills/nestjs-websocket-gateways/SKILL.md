---
name: nestjs-websocket-gateways
description: Use when adding real-time features in NestJS with WebSocket gateways or socket.io, such as chat, live updates, notifications or presence. Covers auth on connect, rooms, emitting from services and scaling to many instances.
---

# WebSocket gateways (socket.io)

## Rules

1. **Authenticate on connect**, in `handleConnection`. HTTP guards do not run on the
   handshake. Read the token from `client.handshake.auth.token` (or the `Authorization`
   header), verify it with `JwtService`, and `disconnect(true)` on failure.
2. **The server picks the rooms.** Join `user:<id>` from the verified token. Never join a room
   name sent by the client without an ownership check.
3. **Other modules use a service, not the gateway.** `NotificationsService.toUser(userId, event, payload)`
   wraps `server.to(room).emit(...)`. Business code never touches sockets.
4. **Emit after commit.** Send events after the database write succeeds (often from a queue
   worker, see `bullmq-jobs`).
5. **Payloads are small DTOs** with ids and the minimum data. Never emit entities.
6. **Validate incoming messages.** For `@SubscribeMessage` handlers, use DTOs with
   `@UsePipes(new ValidationPipe(...))` and check that the user may act on that resource.
7. **Event names** are `resource.action` (`order.confirmed`, `chat.message.created`).
8. **CORS** is explicit: `cors: { origin: [allowed origins] }`, never `origin: '*'` with credentials.

## Example

```ts
@WebSocketGateway({ namespace: '/notifications', cors: { origin: false } })
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = typeof client.handshake.auth?.token === 'string'
      ? client.handshake.auth.token
      : extractBearer(client.handshake.headers.authorization);
    if (!token) return this.reject(client);
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      client.data.userId = payload.sub;
      await client.join(`user:${payload.sub}`);
    } catch {
      this.reject(client);
    }
  }

  private reject(client: Socket) {
    client.emit('error', { code: 'UNAUTHORIZED' });
    client.disconnect(true);
  }
}
```

## Scaling to more than one instance

- With one instance, `server.to(room).emit` works. With two or more, a user can be connected
  to instance B while the event happens on instance A. Add the **Redis adapter**
  (`@socket.io/redis-adapter`) so emits reach every instance.
- Long-lived connections break round-robin load balancing: one instance ends up with most
  sockets. Prefer **least-connections** (or weighted least-connections) at the load balancer,
  and enable sticky sessions if you allow the HTTP long-polling transport.
- Token expiry: a socket stays connected after its JWT expires. For sensitive data, store the
  expiry in `client.data` and disconnect on a timer, or ask the client to re-authenticate.
- Send heartbeats (socket.io does this) and handle `disconnect` to clean up presence state.

## Testing

E2E with `socket.io-client`: start the app with `app.listen(0)`, connect with a bad token
(expect disconnect), connect two users, trigger an event for one, and assert the other
received nothing.

## Done checklist

- [ ] Unauthenticated sockets are disconnected (e2e test)
- [ ] Users only receive their own events (e2e test with two users)
- [ ] Services emit through a service, not the gateway
- [ ] Redis adapter planned or added if the app runs on more than one instance

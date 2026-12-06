import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { extractBearer } from '../../common/http/bearer';
import type { JwtPayload } from '../auth/auth.types';

export const userRoom = (userId: string): string => `user:${userId}`;

/**
 * Clients connect with `auth: { token }` (or an Authorization header).
 * Each socket joins only its own user room. The server never trusts a
 * room name sent by the client.
 */
@WebSocketGateway({ namespace: '/notifications', cors: { origin: false } })
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(NotificationsGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket): Promise<void> {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    const token = typeof auth?.token === 'string' ? auth.token : extractBearer(client.handshake.headers.authorization);
    if (!token) return this.reject(client, 'missing token');

    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      (client.data as { userId?: string }).userId = payload.sub;
      await client.join(userRoom(payload.sub));
    } catch {
      this.reject(client, 'invalid token');
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug({ socketId: client.id }, 'Socket disconnected');
  }

  private reject(client: Socket, reason: string): void {
    this.logger.debug({ socketId: client.id, reason }, 'Socket rejected');
    client.emit('error', { code: 'UNAUTHORIZED' });
    client.disconnect(true);
  }
}

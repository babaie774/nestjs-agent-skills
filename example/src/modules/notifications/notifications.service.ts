import { Injectable } from '@nestjs/common';
import { NotificationsGateway, userRoom } from './notifications.gateway';

/**
 * Other modules depend on this service, not on the gateway.
 * For more than one app instance, add the socket.io Redis adapter so
 * `to(room).emit` reaches sockets on every instance.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly gateway: NotificationsGateway) {}

  toUser(userId: string, event: string, payload: Record<string, unknown>): void {
    this.gateway.server?.to(userRoom(userId)).emit(event, payload);
  }
}

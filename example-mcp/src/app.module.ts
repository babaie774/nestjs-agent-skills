import { Module } from '@nestjs/common';
import { McpModule } from '@nestjs/mcp';
import { OrdersService } from './orders.service.js';
import { OrdersTools } from './orders.tools.js';

@Module({
  imports: [
    McpModule.forRoot({
      name: 'orders',
      version: '1.0.0',
      instructions: 'Find orders with search_orders, then read one at orders://{id}.',
      http: { allowedHosts: ['localhost', '127.0.0.1', '[::1]'] },
    }),
  ],
  providers: [OrdersService, OrdersTools],
})
export class AppModule {}

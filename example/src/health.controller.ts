import { Controller, Get } from '@nestjs/common';
import { Public } from './modules/auth/decorators';

// public: load balancers check liveness without a token
@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}

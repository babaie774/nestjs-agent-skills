import { Controller, Get } from '@nestjs/common';
import { Public } from './modules/auth/decorators';

@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}

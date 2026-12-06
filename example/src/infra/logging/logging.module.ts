import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { type Env, NodeEnv } from '../../config/env.validation';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          genReqId: (req: IncomingMessage) => {
            const header = req.headers['x-request-id'];
            return typeof header === 'string' && header.length <= 128 ? header : randomUUID();
          },
          redact: {
            paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body.code', 'req.body.password'],
            censor: '[redacted]',
          },
          customProps: () => ({ service: 'shop-api' }),
          transport: config.get('NODE_ENV', { infer: true }) === NodeEnv.Development ? { target: 'pino-pretty' } : undefined,
        },
      }),
    }),
  ],
})
export class LoggingModule {}

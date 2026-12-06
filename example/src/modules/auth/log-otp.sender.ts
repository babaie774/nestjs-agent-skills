import { Injectable, Logger } from '@nestjs/common';
import type { OtpSender } from './auth.types';

/**
 * Development-only sender: writes the code to the log so you can log in
 * locally. In production, bind OTP_SENDER to a real email/SMS adapter.
 * This class never logs the code when NODE_ENV=production.
 */
@Injectable()
export class LogOtpSender implements OtpSender {
  private readonly logger = new Logger(LogOtpSender.name);

  send(email: string, code: string): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      this.logger.warn('No OTP sender configured for production. Code was not delivered.');
    } else {
      // log-ok: development only, guarded by NODE_ENV above
      this.logger.log(`[dev] OTP for ${email}: ${code}`);
    }
    return Promise.resolve();
  }
}

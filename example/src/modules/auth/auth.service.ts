import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../../config/env.validation';
import { UsersService } from '../users/users.service';
import { OTP_SENDER, type JwtPayload, type OtpSender } from './auth.types';
import type { TokenResponseDto } from './dto/otp.dto';
import { OtpService } from './otp.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly otp: OtpService,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    @Inject(OTP_SENDER) private readonly sender: OtpSender,
  ) {}

  async requestOtp(email: string): Promise<void> {
    const code = await this.otp.issue(email);
    await this.sender.send(email, code);
  }

  async verifyOtp(email: string, code: string): Promise<TokenResponseDto> {
    await this.otp.verify(email, code);
    const user = await this.users.findOrCreateByEmail(email);
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_EXPIRES_IN_SECONDS', { infer: true }),
    };
  }
}

import type { Role } from '../users/user.entity';

export interface JwtPayload {
  sub: string;
  role: Role;
}

export interface AuthUser {
  id: string;
  role: Role;
}

export interface OtpSender {
  send(email: string, code: string): Promise<void>;
}

export const OTP_SENDER = Symbol('OTP_SENDER');

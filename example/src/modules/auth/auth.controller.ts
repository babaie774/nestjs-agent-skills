import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from './decorators';
import { RequestOtpDto, TokenResponseDto, VerifyOtpDto } from './dto/otp.dto';

// public: these routes are how a user gets a token
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('otp/request')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestOtp(@Body() dto: RequestOtpDto): Promise<{ status: 'sent' }> {
    await this.auth.requestOtp(dto.email);
    return { status: 'sent' };
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  verifyOtp(@Body() dto: VerifyOtpDto): Promise<TokenResponseDto> {
    return this.auth.verifyOtp(dto.email, dto.code);
  }
}

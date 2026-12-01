import { Body, Controller, Get, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, AuthResult, LoginResult, RefreshResult } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyTwoFactorDto } from './dto/verify-two-factor.dto.js';
import { ResendTwoFactorDto } from './dto/resend-two-factor.dto.js';
import { ToggleTwoFactorDto } from './dto/toggle-two-factor.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ auth: { limit: 40, ttl: 60000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    return this.authService.register(dto, res);
  }

  @Throttle({ auth: { limit: 40, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResult> {
    return this.authService.login(dto, res);
  }

  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  @Post('verify-2fa')
  async verifyTwoFactor(
    @Body() dto: VerifyTwoFactorDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    return this.authService.verifyTwoFactor(dto, res);
  }

  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @Post('resend-2fa')
  async resendTwoFactor(@Body() dto: ResendTwoFactorDto): Promise<{ message: string }> {
    return this.authService.resendTwoFactor(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('two-factor')
  async toggleTwoFactor(
    @CurrentUser('userId') userId: string,
    @Body() dto: ToggleTwoFactorDto,
  ): Promise<{ isTwoFactorEnabled: boolean }> {
    return this.authService.toggleTwoFactor(userId, dto.enabled);
  }

  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ message: string }> {
    return this.authService.verifyEmail(dto);
  }

  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @Post('resend-verification')
  async resendVerification(@Body() dto: ResendVerificationDto): Promise<{ message: string }> {
    return this.authService.resendVerification(dto);
  }

  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ message: string }> {
    return this.authService.requestPasswordReset(dto);
  }

  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ message: string }> {
    return this.authService.resetPassword(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('authenticated')
  getAuthenticated(): { authenticated: boolean } {
    return { authenticated: true };
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RefreshResult> {
    const rawRefreshToken = req.cookies?.['refresh_token'];
    return this.authService.refresh(rawRefreshToken, res);
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ auth: { limit: 40, ttl: 60000 } })
  @Patch('change-password')
  async changePassword(
    @CurrentUser('userId') userId: string,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RefreshResult> {
    return this.authService.changePassword(userId, dto, res);
  }

  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean }> {
    const rawRefreshToken = req.cookies?.['refresh_token'];
    return this.authService.logout(rawRefreshToken, res);
  }
}



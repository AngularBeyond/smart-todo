import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from '@node-rs/argon2';
import { randomBytes, createHash } from 'crypto';
import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyTwoFactorDto } from './dto/verify-two-factor.dto.js';
import { ResendTwoFactorDto } from './dto/resend-two-factor.dto.js';
import { EmailService } from '../email/email.service.js';
import { VerificationTokenRepository } from './verification-token.repository.js';
import { PasswordResetTokenRepository } from './password-reset-token.repository.js';
import { PendingRegistrationRepository } from './pending-registration.repository.js';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { TwoFactorService } from './two-factor.service.js';

export interface RegisterResult {
  message: string;
  email: string;
}

export interface UserResponse {
  id: string;
  name: string;
  lastName: string;
  email: string;
  isEmailVerified: boolean;
  isTwoFactorEnabled?: boolean;
}

export interface AuthResult {
  accessToken: string;
  user: UserResponse;
}

export interface TwoFactorRequiredResult {
  requiresTwoFactor: true;
  preAuthToken: string;
}

export interface AuthSuccessResult {
  requiresTwoFactor?: false;
  accessToken: string;
  user: UserResponse;
}

export type LoginResult = TwoFactorRequiredResult | AuthSuccessResult;

export interface RefreshResult {
  accessToken: string;
}

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_DURATION_MINUTES = 30;
export const ACCOUNT_LOCKOUT_DURATION_MS = ACCOUNT_LOCKOUT_DURATION_MINUTES * 60 * 1000;

export const VERIFICATION_MAX_ATTEMPTS = 3;
export const VERIFICATION_COOLDOWN_MINUTES = 5;
export const VERIFICATION_COOLDOWN_MS = VERIFICATION_COOLDOWN_MINUTES * 60 * 1000;
export const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly passwordResetTokenRepo: PasswordResetTokenRepository,
    private readonly pendingRegistrationRepo: PendingRegistrationRepository,
    private readonly twoFactorCodeRepo: TwoFactorCodeRepository,
    private readonly twoFactorService: TwoFactorService,
  ) {}

  private buildVerificationUrl(rawToken: string): string {
    const frontendUrls = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:4200';
    const primaryFrontendUrl = frontendUrls.split(',')[0].trim().replace(/\/+$/, '');
    return `${primaryFrontendUrl}/verify-email?token=${rawToken}`;
  }

  private resolveVerificationAttempts(
    existing: { attempts: number; cooldownUntil: Date | null } | null,
  ): { attempts: number; cooldownUntil: Date | null } {
    if (!existing) {
      return { attempts: 1, cooldownUntil: null };
    }

    const now = Date.now();
    if (existing.cooldownUntil && existing.cooldownUntil.getTime() > now) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((existing.cooldownUntil.getTime() - now) / 60000),
      );
      throw new HttpException(
        `Too many verification requests. Please wait ${remainingMinutes} minute${remainingMinutes === 1 ? '' : 's'} before trying again.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Reset counter once a previous cooldown window has elapsed
    const nextAttempts =
      existing.cooldownUntil && existing.cooldownUntil.getTime() <= now
        ? 1
        : existing.attempts + 1;

    const cooldownUntil =
      nextAttempts >= VERIFICATION_MAX_ATTEMPTS
        ? new Date(now + VERIFICATION_COOLDOWN_MS)
        : null;

    return { attempts: nextAttempts, cooldownUntil };
  }

  async register(dto: RegisterDto): Promise<RegisterResult> {
    const email = dto.email.toLowerCase().trim();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists.');
    }

    const existingPending = await this.pendingRegistrationRepo.findByEmail(email);
    const { attempts, cooldownUntil } = this.resolveVerificationAttempts(existingPending);

    const passwordHash = await argon2.hash(dto.password);
    const rawVerificationToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawVerificationToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.pendingRegistrationRepo.upsertPending({
      name: dto.name,
      lastName: dto.lastName,
      email,
      passwordHash,
      tokenHash,
      expiresAt,
      attempts,
      cooldownUntil,
    });

    const verifyUrl = this.buildVerificationUrl(rawVerificationToken);

    try {
      await this.emailService.sendVerificationEmail(email, dto.name, verifyUrl, 24);
    } catch (emailError) {
      this.logger.error(
        `Failed to dispatch registration verification email to ${email}: ${(emailError as Error).message}`,
        (emailError as Error).stack,
      );
    }

    return {
      message: 'Verification email sent. Please check your inbox to activate your account.',
      email,
    };
  }

  private assertAccountNotLocked(user: { lockedUntil?: Date | null }): void {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000),
      );
      throw new HttpException(
        `Account is temporarily locked due to too many failed attempts. Please try again in ${remainingMinutes} minute${remainingMinutes === 1 ? '' : 's'}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async lockAccount(userId: string): Promise<Date> {
    const lockedUntil = new Date(Date.now() + ACCOUNT_LOCKOUT_DURATION_MS);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil,
      },
    });
    return lockedUntil;
  }

  async login(dto: LoginDto, res: Response): Promise<LoginResult> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      const pending = await this.pendingRegistrationRepo.findByEmail(normalizedEmail);
      if (pending) {
        const isPendingPasswordValid = await argon2.verify(pending.passwordHash, dto.password);
        if (isPendingPasswordValid) {
          throw new ForbiddenException({
            message: 'Please verify your email address before signing in.',
            errorCode: 'EMAIL_NOT_VERIFIED',
          });
        }
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    this.assertAccountNotLocked(user);

    const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isPasswordValid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        await this.lockAccount(user.id);
        throw new HttpException(
          {
            message: `Account is temporarily locked due to too many failed attempts. Please try again in ${ACCOUNT_LOCKOUT_DURATION_MINUTES} minutes.`,
            attemptsRemaining: 0,
            maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: nextAttempts },
      });

      const attemptsRemaining = MAX_FAILED_LOGIN_ATTEMPTS - nextAttempts;
      throw new UnauthorizedException({
        message: 'Invalid email or password.',
        attemptsRemaining,
        maxAttempts: MAX_FAILED_LOGIN_ATTEMPTS,
      });
    }

    if (user.isTwoFactorEnabled) {
      if ((user.failedLoginAttempts ?? 0) > 0 || user.lockedUntil) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { failedLoginAttempts: 0, lockedUntil: null },
        });
      }

      const preAuthToken = await this.jwtService.signAsync(
        { sub: user.id, email: user.email, type: 'pre_auth' },
        { expiresIn: '10m' },
      );

      await this.twoFactorService.generateAndSendOtp({
        id: user.id,
        email: user.email,
        name: user.name,
      });

      return {
        requiresTwoFactor: true,
        preAuthToken,
      };
    }

    const rawRefreshToken = randomBytes(40).toString('hex');
    const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    this.setRefreshTokenCookie(res, rawRefreshToken);

    const payload = { sub: user.id, email: user.email };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      requiresTwoFactor: false,
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        lastName: user.lastName,
        email: user.email,
        isEmailVerified: user.isEmailVerified,
        isTwoFactorEnabled: user.isTwoFactorEnabled,
      },
    };
  }

  private async verifyPreAuthToken(preAuthToken: string): Promise<{ sub: string; email: string }> {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        type?: string;
      }>(preAuthToken);

      if (payload.type !== 'pre_auth') {
        throw new UnauthorizedException('Invalid pre-authentication session.');
      }

      return { sub: payload.sub, email: payload.email };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid or expired pre-authentication session.');
    }
  }

  async verifyTwoFactor(dto: VerifyTwoFactorDto, res: Response): Promise<AuthResult> {
    const { sub: userId } = await this.verifyPreAuthToken(dto.preAuthToken);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    this.assertAccountNotLocked(user);

    const verificationResult = await this.twoFactorService.verifyOtp(user.id, dto.otp);

    if (!verificationResult.success) {
      if (verificationResult.reason === 'MAX_ATTEMPTS_EXCEEDED') {
        await this.lockAccount(user.id);
        throw new HttpException(
          `Too many invalid attempts. Your account has been locked for ${ACCOUNT_LOCKOUT_DURATION_MINUTES} minutes.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (verificationResult.reason === 'EXPIRED_OR_NOT_FOUND') {
        throw new BadRequestException('Verification code has expired. Please request a new one.');
      }
      throw new BadRequestException(
        `Invalid verification code. ${verificationResult.attemptsRemaining} attempt(s) remaining.`,
      );
    }

    const rawRefreshToken = randomBytes(40).toString('hex');
    const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    this.setRefreshTokenCookie(res, rawRefreshToken);

    const payload = { sub: user.id, email: user.email };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        lastName: user.lastName,
        email: user.email,
        isEmailVerified: user.isEmailVerified,
        isTwoFactorEnabled: user.isTwoFactorEnabled,
      },
    };
  }

  async resendTwoFactor(dto: ResendTwoFactorDto): Promise<{ message: string }> {
    const { sub: userId } = await this.verifyPreAuthToken(dto.preAuthToken);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    this.assertAccountNotLocked(user);

    const activeCode = await this.twoFactorCodeRepo.findActiveCodeByUserId(user.id);
    if (activeCode) {
      const elapsedSeconds = Math.floor((Date.now() - activeCode.createdAt.getTime()) / 1000);
      const COOLDOWN_SECONDS = 60;
      if (elapsedSeconds < COOLDOWN_SECONDS) {
        const remaining = COOLDOWN_SECONDS - elapsedSeconds;
        throw new HttpException(
          `Please wait ${remaining} second${remaining === 1 ? '' : 's'} before requesting a new code.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    await this.twoFactorService.generateAndSendOtp({
      id: user.id,
      email: user.email,
      name: user.name,
    });

    return { message: 'Verification code resent successfully.' };
  }

  async toggleTwoFactor(userId: string, enabled: boolean): Promise<{ isTwoFactorEnabled: boolean }> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isTwoFactorEnabled: enabled },
      select: { isTwoFactorEnabled: true },
    });
    return updated;
  }

  async refresh(rawRefreshToken: string | undefined, res: Response): Promise<RefreshResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }

    const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
      this.clearRefreshTokenCookie(res);
      throw new UnauthorizedException('Refresh token is invalid or expired.');
    }

    const newRawRefreshToken = randomBytes(40).toString('hex');
    const newTokenHash = createHash('sha256').update(newRawRefreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: new Date() },
      });

      await tx.refreshToken.create({
        data: {
          userId: storedToken.userId,
          tokenHash: newTokenHash,
          expiresAt,
        },
      });

      await tx.user.update({
        where: { id: storedToken.userId },
        data: { lastLoginAt: new Date() },
      });
    });

    this.setRefreshTokenCookie(res, newRawRefreshToken);

    const payload = { sub: storedToken.user.id, email: storedToken.user.email };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    res: Response,
  ): Promise<RefreshResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    this.assertAccountNotLocked(user);

    const isCurrentValid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!isCurrentValid) {
      const nextAttempts = (user.failedLoginAttempts ?? 0) + 1;
      if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        await this.lockAccount(user.id);
        throw new HttpException(
          `Account is temporarily locked due to too many failed attempts. Please try again in ${ACCOUNT_LOCKOUT_DURATION_MINUTES} minutes.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: nextAttempts },
      });

      const attemptsRemaining = MAX_FAILED_LOGIN_ATTEMPTS - nextAttempts;
      throw new BadRequestException(
        `Current password is incorrect. ${attemptsRemaining} attempt(s) remaining.`,
      );
    }

    const newPasswordHash = await argon2.hash(dto.newPassword);
    const newRawRefreshToken = randomBytes(40).toString('hex');
    const newTokenHash = createHash('sha256').update(newRawRefreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.refreshToken.create({
        data: {
          userId,
          tokenHash: newTokenHash,
          expiresAt,
        },
      });
    });

    this.setRefreshTokenCookie(res, newRawRefreshToken);

    const payload = { sub: user.id, email: user.email };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken };
  }

  async logout(rawRefreshToken: string | undefined, res: Response): Promise<{ success: boolean }> {
    if (rawRefreshToken) {
      const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    this.clearRefreshTokenCookie(res);
    return { success: true };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ message: string }> {
    const rawToken = dto.token.trim();
    if (!rawToken) {
      throw new BadRequestException('Verification token is required.');
    }

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const pending = await this.pendingRegistrationRepo.findValidByTokenHash(tokenHash);

    if (!pending) {
      throw new BadRequestException('Invalid or expired verification token.');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: pending.email },
    });

    if (existingUser) {
      await this.pendingRegistrationRepo.deleteById(pending.id);
      return { message: 'Email verified successfully. You can now sign in.' };
    }

    await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: pending.name,
          lastName: pending.lastName,
          email: pending.email,
          passwordHash: pending.passwordHash,
          isEmailVerified: true,
          emailVerifiedAt: new Date(),
          isTwoFactorEnabled: true,
          lastLoginAt: new Date(),
        },
      });

      const defaultList = await tx.todoList.create({
        data: {
          userId: newUser.id,
          name: 'My Tasks',
          isStarred: false,
          order: 1000,
        },
      });

      await tx.todoItem.createMany({
        data: [
          {
            listId: defaultList.id,
            userId: newUser.id,
            text: 'Welcome! Click or tap on any task text to edit it inline.',
            isCompleted: false,
            order: 1000,
          },
          {
            listId: defaultList.id,
            userId: newUser.id,
            text: 'Use the drag handle on the left to reorder your active tasks.',
            isCompleted: false,
            order: 2000,
          },
          {
            listId: defaultList.id,
            userId: newUser.id,
            text: 'Create a new list in the sidebar or star your favorite list to pin it to the top.',
            isCompleted: false,
            order: 3000,
          },
          {
            listId: defaultList.id,
            userId: newUser.id,
            text: 'Click the list title at the top of this page to rename or delete the list.',
            isCompleted: false,
            order: 4000,
          },
          {
            listId: defaultList.id,
            userId: newUser.id,
            text: 'Create your Smart TODO account.',
            isCompleted: true,
            order: 5000,
          },
        ],
      });

      await tx.pendingRegistration.delete({
        where: { id: pending.id },
      });
    });

    return { message: 'Email verified successfully. You can now sign in.' };
  }

  async resendVerification(dto: ResendVerificationDto): Promise<{ message: string }> {
    const email = dto.email.toLowerCase().trim();
    const successMessage =
      'If an unverified account exists with that email, a new verification link has been sent.';

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    // Defend against account enumeration: return generic success if already verified
    if (existingUser) {
      return { message: successMessage };
    }

    const pending = await this.pendingRegistrationRepo.findByEmail(email);
    if (!pending) {
      return { message: successMessage };
    }

    const { attempts, cooldownUntil } = this.resolveVerificationAttempts(pending);

    const rawVerificationToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawVerificationToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.pendingRegistrationRepo.updateTokenAndCooldown(pending.id, {
      tokenHash,
      expiresAt,
      attempts,
      cooldownUntil,
    });

    const verifyUrl = this.buildVerificationUrl(rawVerificationToken);

    try {
      await this.emailService.sendVerificationEmail(pending.email, pending.name, verifyUrl, 24);
    } catch (emailError) {
      this.logger.error(
        `Failed to resend verification email to ${pending.email}: ${(emailError as Error).message}`,
        (emailError as Error).stack,
      );
    }

    return { message: successMessage };
  }

  async requestPasswordReset(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const genericMessage =
      'If an account exists with that email address, a password reset link has been sent.';

    const normalizedEmail = (dto.email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      // Timing-attack mitigation: simulate constant-time cryptographic computation
      const dummyBuffer = randomBytes(32).toString('hex');
      createHash('sha256').update(dummyBuffer).digest('hex');
      return { message: genericMessage };
    }

    // Invalidate existing reset tokens for this user
    await this.passwordResetTokenRepo.deleteTokensByUserId(user.id);

    // Generate new 32-byte cryptographically secure random token and SHA-256 hash
    const rawResetToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawResetToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour TTL

    await this.passwordResetTokenRepo.createToken(
      user.id,
      tokenHash,
      expiresAt,
    );

    // Build URL and send password reset email
    const frontendUrls = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:4200';
    const primaryFrontendUrl = frontendUrls.split(',')[0].trim().replace(/\/+$/, '');
    const resetUrl = `${primaryFrontendUrl}/reset-password?token=${rawResetToken}`;

    try {
      await this.emailService.sendPasswordResetEmail(
        user.email,
        user.name,
        resetUrl,
        1,
      );
    } catch (emailError) {
      this.logger.error(
        `Failed to send password reset email to ${user.email}: ${(emailError as Error).message}`,
        (emailError as Error).stack,
      );
    }

    return { message: genericMessage };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const rawToken = (dto.token || '').trim();
    if (!rawToken) {
      throw new BadRequestException('Reset token is required.');
    }

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const tokenRecord = await this.passwordResetTokenRepo.findValidToken(tokenHash);

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    const newPasswordHash = await argon2.hash(dto.newPassword);

    await this.passwordResetTokenRepo.resetUserPasswordAndRevokeSessions(
      tokenRecord.userId,
      tokenRecord.id,
      newPasswordHash,
    );

    this.logger.log(`Password reset successfully for user ${tokenRecord.user.email}`);

    return {
      message: 'Your password has been successfully reset. Please sign in with your new password.',
    };
  }

  private setRefreshTokenCookie(res: Response, rawRefreshToken: string): void {
    const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    res.cookie('refresh_token', rawRefreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshTokenCookie(res: Response): void {
    const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    res.clearCookie('refresh_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/api/v1/auth',
    });
  }
}

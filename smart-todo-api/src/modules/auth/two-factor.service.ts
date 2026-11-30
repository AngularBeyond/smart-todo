import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import * as argon2 from '@node-rs/argon2';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { EmailService } from '../email/email.service.js';

export type TwoFactorFailureReason =
  | 'EXPIRED_OR_NOT_FOUND'
  | 'MAX_ATTEMPTS_EXCEEDED'
  | 'INVALID_CODE';

export interface TwoFactorVerificationResult {
  success: boolean;
  reason?: TwoFactorFailureReason;
  attemptsRemaining: number;
}

export const MAX_2FA_ATTEMPTS = 5;
export const OTP_TTL_MINUTES = 10;

@Injectable()
export class TwoFactorService {
  private readonly logger = new Logger(TwoFactorService.name);

  constructor(
    private readonly twoFactorCodeRepo: TwoFactorCodeRepository,
    private readonly emailService: EmailService,
  ) {}

  /**
   * Generates a cryptographically random 6-digit numeric OTP (100000 - 999999).
   */
  generateOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Hashes the 6-digit OTP using Argon2id for secure persistence.
   */
  async hashOtp(otp: string): Promise<string> {
    return argon2.hash(otp);
  }

  /**
   * Verifies an OTP candidate against its stored hash.
   */
  async verifyOtpHash(hash: string, otp: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, otp);
    } catch {
      return false;
    }
  }

  /**
   * Generates, hashes, stores, and dispatches a single-use 6-digit OTP to the user's email.
   */
  async generateAndSendOtp(user: {
    id: string;
    email: string;
    name: string;
  }): Promise<{ expiresAt: Date }> {
    const otp = this.generateOtp();
    const codeHash = await this.hashOtp(otp);
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

    await this.twoFactorCodeRepo.createCode(user.id, codeHash, expiresAt);

    try {
      await this.emailService.sendOtpEmail(user.email, user.name, otp, OTP_TTL_MINUTES);
    } catch (error) {
      this.logger.error(
        `Failed to send 2FA OTP email to ${user.email}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return { expiresAt };
  }

  /**
   * Verifies the provided OTP against the active code record for the specified user,
   * enforcing a 5-attempt brute-force protection ceiling.
   */
  async verifyOtp(userId: string, otp: string): Promise<TwoFactorVerificationResult> {
    const activeCode = await this.twoFactorCodeRepo.findActiveCodeByUserId(userId);

    if (!activeCode) {
      return {
        success: false,
        reason: 'EXPIRED_OR_NOT_FOUND',
        attemptsRemaining: 0,
      };
    }

    if (activeCode.attempts >= MAX_2FA_ATTEMPTS) {
      await this.twoFactorCodeRepo.deleteCodeById(activeCode.id);
      return {
        success: false,
        reason: 'MAX_ATTEMPTS_EXCEEDED',
        attemptsRemaining: 0,
      };
    }

    const isValid = await this.verifyOtpHash(activeCode.codeHash, otp.trim());

    if (!isValid) {
      const updated = await this.twoFactorCodeRepo.incrementAttempts(activeCode.id);
      const attemptsRemaining = Math.max(0, MAX_2FA_ATTEMPTS - updated.attempts);

      if (attemptsRemaining === 0) {
        await this.twoFactorCodeRepo.deleteCodeById(activeCode.id);
        return {
          success: false,
          reason: 'MAX_ATTEMPTS_EXCEEDED',
          attemptsRemaining: 0,
        };
      }

      return {
        success: false,
        reason: 'INVALID_CODE',
        attemptsRemaining,
      };
    }

    // Single-use code: delete upon successful consumption
    await this.twoFactorCodeRepo.deleteCodeById(activeCode.id);

    return {
      success: true,
      attemptsRemaining: MAX_2FA_ATTEMPTS,
    };
  }
}

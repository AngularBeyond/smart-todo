import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as argon2 from '@node-rs/argon2';
import { TwoFactorService, MAX_2FA_ATTEMPTS } from './two-factor.service.js';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { EmailService } from '../email/email.service.js';

describe('TwoFactorService', () => {
  let service: TwoFactorService;
  let repoMock: {
    createCode: ReturnType<typeof vi.fn>;
    findActiveCodeByUserId: ReturnType<typeof vi.fn>;
    incrementAttempts: ReturnType<typeof vi.fn>;
    deleteCodeById: ReturnType<typeof vi.fn>;
    deleteCodesByUserId: ReturnType<typeof vi.fn>;
  };
  let emailServiceMock: {
    sendOtpEmail: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    repoMock = {
      createCode: vi.fn(),
      findActiveCodeByUserId: vi.fn(),
      incrementAttempts: vi.fn(),
      deleteCodeById: vi.fn(),
      deleteCodesByUserId: vi.fn(),
    };

    emailServiceMock = {
      sendOtpEmail: vi.fn().mockResolvedValue({ success: true, messageId: 'msg-123' }),
    };

    service = new TwoFactorService(
      repoMock as unknown as TwoFactorCodeRepository,
      emailServiceMock as unknown as EmailService,
    );
  });

  describe('generateOtp (Entropy & Format)', () => {
    it('should generate a 6-digit numeric string within 100000 - 999999', () => {
      const otp = service.generateOtp();
      expect(otp).toHaveLength(6);
      expect(/^\d{6}$/.test(otp)).toBe(true);
      const num = parseInt(otp, 10);
      expect(num).toBeGreaterThanOrEqual(100000);
      expect(num).toBeLessThanOrEqual(999999);
    });

    it('should demonstrate high entropy across multiple samples', () => {
      const samples = new Set<string>();
      for (let i = 0; i < 100; i++) {
        const code = service.generateOtp();
        expect(code).toHaveLength(6);
        samples.add(code);
      }
      // With 100 samples from 900,000 combinations, duplicates should be virtually zero
      expect(samples.size).toBeGreaterThanOrEqual(98);
    });
  });

  describe('hashOtp and verifyOtpHash', () => {
    it('should correctly hash and verify OTP', async () => {
      const otp = '654321';
      const hash = await service.hashOtp(otp);

      expect(hash).toContain('$argon2');

      const isValid = await service.verifyOtpHash(hash, otp);
      expect(isValid).toBe(true);

      const isInvalid = await service.verifyOtpHash(hash, '123456');
      expect(isInvalid).toBe(false);
    });

    it('should handle malformed hash safely and return false', async () => {
      const isValid = await service.verifyOtpHash('not-a-valid-argon2-hash', '123456');
      expect(isValid).toBe(false);
    });
  });

  describe('generateAndSendOtp', () => {
    it('should generate, hash, persist code and send email', async () => {
      repoMock.createCode.mockResolvedValue({ id: 'code-1' });

      const user = { id: 'u1', email: 'test@example.com', name: 'Jordan' };
      const result = await service.generateAndSendOtp(user);

      expect(repoMock.createCode).toHaveBeenCalledWith(
        'u1',
        expect.stringContaining('$argon2'),
        expect.any(Date),
      );

      expect(emailServiceMock.sendOtpEmail).toHaveBeenCalledWith(
        'test@example.com',
        'Jordan',
        expect.stringMatching(/^\d{6}$/),
        10,
      );

      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('should handle email send error gracefully without throwing', async () => {
      repoMock.createCode.mockResolvedValue({ id: 'code-1' });
      emailServiceMock.sendOtpEmail.mockRejectedValue(new Error('SES Timeout'));

      const user = { id: 'u1', email: 'test@example.com', name: 'Jordan' };
      await expect(service.generateAndSendOtp(user)).resolves.toBeDefined();
    });
  });

  describe('verifyOtp', () => {
    it('should return EXPIRED_OR_NOT_FOUND when no active code exists', async () => {
      repoMock.findActiveCodeByUserId.mockResolvedValue(null);

      const result = await service.verifyOtp('u1', '123456');

      expect(result).toEqual({
        success: false,
        reason: 'EXPIRED_OR_NOT_FOUND',
        attemptsRemaining: 0,
      });
    });

    it('should return MAX_ATTEMPTS_EXCEEDED and delete code if code already reached max attempts', async () => {
      repoMock.findActiveCodeByUserId.mockResolvedValue({
        id: 'c1',
        userId: 'u1',
        attempts: 5,
        codeHash: 'hash',
      });

      const result = await service.verifyOtp('u1', '123456');

      expect(repoMock.deleteCodeById).toHaveBeenCalledWith('c1');
      expect(result).toEqual({
        success: false,
        reason: 'MAX_ATTEMPTS_EXCEEDED',
        attemptsRemaining: 0,
      });
    });

    it('should increment attempts and return INVALID_CODE on mismatch', async () => {
      const realOtp = '654321';
      const hash = await argon2.hash(realOtp);

      repoMock.findActiveCodeByUserId.mockResolvedValue({
        id: 'c1',
        userId: 'u1',
        attempts: 0,
        codeHash: hash,
      });

      repoMock.incrementAttempts.mockResolvedValue({
        id: 'c1',
        attempts: 1,
      });

      const result = await service.verifyOtp('u1', '000000');

      expect(repoMock.incrementAttempts).toHaveBeenCalledWith('c1');
      expect(result).toEqual({
        success: false,
        reason: 'INVALID_CODE',
        attemptsRemaining: 4,
      });
      expect(repoMock.deleteCodeById).not.toHaveBeenCalled();
    });

    it('should lockout and delete code when attempts reach the 5th attempt limit', async () => {
      const realOtp = '654321';
      const hash = await argon2.hash(realOtp);

      repoMock.findActiveCodeByUserId.mockResolvedValue({
        id: 'c1',
        userId: 'u1',
        attempts: 4,
        codeHash: hash,
      });

      repoMock.incrementAttempts.mockResolvedValue({
        id: 'c1',
        attempts: 5,
      });

      const result = await service.verifyOtp('u1', '000000');

      expect(repoMock.incrementAttempts).toHaveBeenCalledWith('c1');
      expect(repoMock.deleteCodeById).toHaveBeenCalledWith('c1');
      expect(result).toEqual({
        success: false,
        reason: 'MAX_ATTEMPTS_EXCEEDED',
        attemptsRemaining: 0,
      });
    });

    it('should successfully verify valid OTP, delete code, and return success', async () => {
      const realOtp = '789123';
      const hash = await argon2.hash(realOtp);

      repoMock.findActiveCodeByUserId.mockResolvedValue({
        id: 'c1',
        userId: 'u1',
        attempts: 1,
        codeHash: hash,
      });

      const result = await service.verifyOtp('u1', '789123');

      expect(repoMock.deleteCodeById).toHaveBeenCalledWith('c1');
      expect(result).toEqual({
        success: true,
        attemptsRemaining: MAX_2FA_ATTEMPTS,
      });
    });
  });
});

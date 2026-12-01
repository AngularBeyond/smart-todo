import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { EmailService } from '../email/email.service.js';
import { VerificationTokenRepository } from './verification-token.repository.js';
import { PasswordResetTokenRepository } from './password-reset-token.repository.js';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { TwoFactorService } from './two-factor.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: any;
  let jwtMock: any;
  let configMock: any;
  let emailServiceMock: any;
  let verificationTokenRepoMock: any;
  let passwordResetTokenRepoMock: any;
  let twoFactorCodeRepoMock: any;
  let twoFactorServiceMock: any;

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    };

    jwtMock = {
      signAsync: vi.fn().mockResolvedValue('mock-access-token'),
      verifyAsync: vi.fn().mockResolvedValue({ sub: 'user-1', email: 'test@example.com', type: 'pre_auth' }),
    };

    configMock = {
      get: vi.fn().mockImplementation((key: string) => {
        if (key === 'FRONTEND_URL') return 'http://localhost:4200';
        return 'development';
      }),
    };

    emailServiceMock = {
      sendVerificationEmail: vi.fn().mockResolvedValue({ success: true, messageId: 'msg-1' }),
      sendPasswordResetEmail: vi.fn().mockResolvedValue({ success: true, messageId: 'msg-reset-1' }),
    };

    verificationTokenRepoMock = {
      createToken: vi.fn(),
      findValidToken: vi.fn(),
      deleteTokensByUserId: vi.fn(),
      deleteTokenById: vi.fn(),
      verifyUserEmail: vi.fn(),
    };

    passwordResetTokenRepoMock = {
      createToken: vi.fn(),
      findValidToken: vi.fn(),
      deleteTokensByUserId: vi.fn(),
      deleteTokenById: vi.fn(),
      deleteExpiredTokens: vi.fn(),
      resetUserPasswordAndRevokeSessions: vi.fn(),
    };

    twoFactorCodeRepoMock = {
      createCode: vi.fn(),
      findActiveCodeByUserId: vi.fn(),
      incrementAttempts: vi.fn(),
      deleteCodeById: vi.fn(),
      deleteCodesByUserId: vi.fn(),
    };

    twoFactorServiceMock = {
      generateOtp: vi.fn().mockReturnValue('123456'),
      hashOtp: vi.fn().mockResolvedValue('hash-123'),
      verifyOtpHash: vi.fn().mockResolvedValue(true),
      generateAndSendOtp: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 600000) }),
      verifyOtp: vi.fn().mockResolvedValue({ success: true, attemptsRemaining: 5 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
        { provide: ConfigService, useValue: configMock },
        { provide: EmailService, useValue: emailServiceMock },
        { provide: VerificationTokenRepository, useValue: verificationTokenRepoMock },
        { provide: PasswordResetTokenRepository, useValue: passwordResetTokenRepoMock },
        { provide: TwoFactorCodeRepository, useValue: twoFactorCodeRepoMock },
        { provide: TwoFactorService, useValue: twoFactorServiceMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should throw ConflictException if email is already taken', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'existing-id' });
    const resMock: any = { cookie: vi.fn() };

    await expect(
      service.register(
        {
          name: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          password: 'password123',
        },
        resMock,
      ),
    ).rejects.toThrow(ConflictException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('should register a new user, create verification token, send verification email and return tokens', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const mockUser = {
      id: 'new-user-id',
      name: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      isEmailVerified: false,
    };

    const tokenCreateSpy = vi.fn().mockResolvedValue({ id: 'evt-1' });

    prismaMock.$transaction.mockImplementation(async (callback: any) => {
      const txMock = {
        user: { create: vi.fn().mockResolvedValue(mockUser) },
        todoList: { create: vi.fn().mockResolvedValue({ id: 'list-1', name: 'My Tasks' }) },
        todoItem: { createMany: vi.fn().mockResolvedValue({ count: 5 }) },
        refreshToken: { create: vi.fn().mockResolvedValue({ id: 'rt-1' }) },
        emailVerificationToken: { create: tokenCreateSpy },
      };
      return callback(txMock);
    });

    const cookieSpy = vi.fn();
    const resMock: any = { cookie: cookieSpy };

    const result = await service.register(
      {
        name: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        password: 'password123',
      },
      resMock,
    );

    expect(result.accessToken).toBe('mock-access-token');
    expect(result.user).toEqual({
      id: 'new-user-id',
      name: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      isEmailVerified: false,
    });
    expect(tokenCreateSpy).toHaveBeenCalledWith({
      data: {
        userId: 'new-user-id',
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      },
    });
    expect(emailServiceMock.sendVerificationEmail).toHaveBeenCalledWith(
      'jane@example.com',
      'Jane',
      expect.stringMatching(/^http:\/\/localhost:4200\/verify-email\?token=[a-f0-9]{64}$/),
      24,
    );
    expect(cookieSpy).toHaveBeenCalledWith(
      'refresh_token',
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        path: '/api/v1/auth',
      }),
    );
  });

  it('should register successfully even if verification email sending fails', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const mockUser = {
      id: 'new-user-id-2',
      name: 'Bob',
      lastName: 'Smith',
      email: 'bob@example.com',
      isEmailVerified: false,
    };

    prismaMock.$transaction.mockImplementation(async (callback: any) => {
      const txMock = {
        user: { create: vi.fn().mockResolvedValue(mockUser) },
        todoList: { create: vi.fn().mockResolvedValue({ id: 'list-2', name: 'My Tasks' }) },
        todoItem: { createMany: vi.fn().mockResolvedValue({ count: 5 }) },
        refreshToken: { create: vi.fn().mockResolvedValue({ id: 'rt-2' }) },
        emailVerificationToken: { create: vi.fn().mockResolvedValue({ id: 'evt-2' }) },
      };
      return callback(txMock);
    });

    emailServiceMock.sendVerificationEmail.mockRejectedValue(new Error('SES Connection Timeout'));

    const resMock: any = { cookie: vi.fn() };

    const result = await service.register(
      {
        name: 'Bob',
        lastName: 'Smith',
        email: 'bob@example.com',
        password: 'password123',
      },
      resMock,
    );

    expect(result.accessToken).toBe('mock-access-token');
    expect(result.user.id).toBe('new-user-id-2');
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      const resMock: any = { cookie: vi.fn() };

      await expect(
        service.login({ email: 'unknown@example.com', password: 'password123' }, resMock),
      ).rejects.toThrow();
    });

    it('should login user, update lastLoginAt, set cookie and return tokens', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('password123'));
      const mockUser = {
        id: 'user-1',
        name: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        passwordHash: mockPasswordHash,
      };
      prismaMock.user.findUnique.mockResolvedValue(mockUser);
      prismaMock.$transaction.mockImplementation(async (callback: any) => {
        const txMock = {
          user: { update: vi.fn().mockResolvedValue(mockUser) },
          refreshToken: { create: vi.fn().mockResolvedValue({ id: 'rt-2' }) },
        };
        return callback(txMock);
      });

      const cookieSpy = vi.fn();
      const resMock: any = { cookie: cookieSpy };

      const result = await service.login(
        { email: 'jane@example.com', password: 'password123' },
        resMock,
      );

      if ('accessToken' in result) {
        expect(result.accessToken).toBe('mock-access-token');
        expect(result.user.email).toBe('jane@example.com');
      } else {
        expect.unreachable();
      }
      expect(cookieSpy).toHaveBeenCalledWith('refresh_token', expect.any(String), expect.any(Object));
    });

    it('should increment failedLoginAttempts on invalid password', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('correctpass'));
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'jane@example.com',
        passwordHash: mockPasswordHash,
        failedLoginAttempts: 2,
        lockedUntil: null,
      });
      prismaMock.user.update.mockResolvedValue({});

      const resMock: any = { cookie: vi.fn() };
      let caughtError: any;
      try {
        await service.login({ email: 'jane@example.com', password: 'wrongpassword' }, resMock);
      } catch (err) {
        caughtError = err;
      }

      expect(caughtError?.getResponse()).toEqual({
        message: 'Invalid email or password.',
        attemptsRemaining: 2,
        maxAttempts: 5,
      });

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { failedLoginAttempts: 3 },
      });
    });

    it('should lock account for 30 minutes on 5th consecutive failed password attempt', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('correctpass'));
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'jane@example.com',
        passwordHash: mockPasswordHash,
        failedLoginAttempts: 4,
        lockedUntil: null,
      });
      prismaMock.user.update.mockResolvedValue({});

      const resMock: any = { cookie: vi.fn() };
      await expect(
        service.login({ email: 'jane@example.com', password: 'wrongpassword' }, resMock),
      ).rejects.toThrow('Account is temporarily locked due to too many failed attempts. Please try again in 30 minutes.');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: expect.any(Date),
        },
      });
    });

    it('should reject login while account lockedUntil is in the future', async () => {
      const lockedUntil = new Date(Date.now() + 18 * 60 * 1000);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'jane@example.com',
        passwordHash: 'hash',
        failedLoginAttempts: 0,
        lockedUntil,
      });

      const resMock: any = { cookie: vi.fn() };
      await expect(
        service.login({ email: 'jane@example.com', password: 'password123' }, resMock),
      ).rejects.toThrow(/Account is temporarily locked.*18 minutes/);
    });
  });

  describe('refresh', () => {
    it('should throw UnauthorizedException if refresh token is missing', async () => {
      const resMock: any = { cookie: vi.fn(), clearCookie: vi.fn() };
      await expect(service.refresh(undefined, resMock)).rejects.toThrow();
    });

    it('should rotate refresh token and return new access token', async () => {
      const storedToken = {
        id: 'stored-rt-id',
        userId: 'user-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 100000),
        user: { id: 'user-1', email: 'jane@example.com' },
      };
      prismaMock.refreshToken = {
        findUnique: vi.fn().mockResolvedValue(storedToken),
      };
      prismaMock.$transaction.mockImplementation(async (callback: any) => {
        const txMock = {
          refreshToken: {
            update: vi.fn().mockResolvedValue({}),
            create: vi.fn().mockResolvedValue({}),
          },
          user: {
            update: vi.fn().mockResolvedValue({}),
          },
        };
        return callback(txMock);
      });

      const cookieSpy = vi.fn();
      const resMock: any = { cookie: cookieSpy };

      const result = await service.refresh('raw-token-string', resMock);
      expect(result.accessToken).toBe('mock-access-token');
      expect(cookieSpy).toHaveBeenCalledWith('refresh_token', expect.any(String), expect.any(Object));
    });
  });

  describe('changePassword', () => {
    it('should increment failedLoginAttempts and throw BadRequestException if current password does not match', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('correctpassword'));
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        passwordHash: mockPasswordHash,
        failedLoginAttempts: 1,
        lockedUntil: null,
      });
      prismaMock.user.update.mockResolvedValue({});

      const resMock: any = { cookie: vi.fn() };
      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'wrongpassword', newPassword: 'newsecurepass' },
          resMock,
        ),
      ).rejects.toThrow('Current password is incorrect. 3 attempt(s) remaining.');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { failedLoginAttempts: 2 },
      });
    });

    it('should lock account for 30 minutes on 5th consecutive wrong current password', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('correctpassword'));
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        passwordHash: mockPasswordHash,
        failedLoginAttempts: 4,
        lockedUntil: null,
      });
      prismaMock.user.update.mockResolvedValue({});

      const resMock: any = { cookie: vi.fn() };
      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'wrongpassword', newPassword: 'newsecurepass' },
          resMock,
        ),
      ).rejects.toThrow(
        'Account is temporarily locked due to too many failed attempts. Please try again in 30 minutes.',
      );

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: expect.any(Date),
        },
      });
    });

    it('should reject changePassword while account is locked', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        failedLoginAttempts: 0,
        lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
      });

      const resMock: any = { cookie: vi.fn() };
      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'any', newPassword: 'newsecurepass' },
          resMock,
        ),
      ).rejects.toThrow(/Account is temporarily locked.*15 minutes/);
    });

    it('should update password hash, revoke tokens, set cookie, and return new access token', async () => {
      const mockPasswordHash = await import('@node-rs/argon2').then((m) => m.hash('currentpass'));
      const mockUser = {
        id: 'user-1',
        email: 'user@example.com',
        passwordHash: mockPasswordHash,
      };
      prismaMock.user.findUnique.mockResolvedValue(mockUser);
      prismaMock.$transaction.mockImplementation(async (callback: any) => {
        const txMock = {
          user: { update: vi.fn().mockResolvedValue(mockUser) },
          refreshToken: {
            updateMany: vi.fn().mockResolvedValue({ count: 2 }),
            create: vi.fn().mockResolvedValue({ id: 'rt-new' }),
          },
        };
        return callback(txMock);
      });

      const cookieSpy = vi.fn();
      const resMock: any = { cookie: cookieSpy };

      const result = await service.changePassword(
        'user-1',
        { currentPassword: 'currentpass', newPassword: 'newpassword123' },
        resMock,
      );

      expect(result.accessToken).toBe('mock-access-token');
      expect(cookieSpy).toHaveBeenCalledWith('refresh_token', expect.any(String), expect.any(Object));
    });
  });

  describe('logout', () => {
    it('should revoke refresh token and clear cookie', async () => {
      prismaMock.refreshToken = {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      };
      const clearSpy = vi.fn();
      const resMock: any = { clearCookie: clearSpy };

      const result = await service.logout('raw-token', resMock);
      expect(result).toEqual({ success: true });
      expect(clearSpy).toHaveBeenCalledWith('refresh_token', expect.any(Object));
      expect(prismaMock.refreshToken.updateMany).toHaveBeenCalled();
    });
  });

  describe('verifyEmail', () => {
    it('should throw BadRequestException if token is empty', async () => {
      await expect(service.verifyEmail({ token: '   ' })).rejects.toThrow(
        'Verification token is required.',
      );
    });

    it('should throw BadRequestException if token is not found or expired', async () => {
      verificationTokenRepoMock.findValidToken.mockResolvedValue(null);

      await expect(service.verifyEmail({ token: 'invalid-or-expired-token' })).rejects.toThrow(
        'Invalid or expired verification token.',
      );
    });

    it('should mark email as verified and delete token if valid', async () => {
      verificationTokenRepoMock.findValidToken.mockResolvedValue({
        id: 'token-123',
        userId: 'user-123',
        tokenHash: 'hash-abc',
        user: {
          id: 'user-123',
          email: 'jane@example.com',
          name: 'Jane',
          isEmailVerified: false,
        },
      });

      const result = await service.verifyEmail({ token: 'valid-raw-token' });

      expect(verificationTokenRepoMock.verifyUserEmail).toHaveBeenCalledWith(
        'user-123',
        'token-123',
      );
      expect(result).toEqual({ message: 'Email verified successfully.' });
    });

    it('should delete token and return success if user was already verified', async () => {
      verificationTokenRepoMock.findValidToken.mockResolvedValue({
        id: 'token-456',
        userId: 'user-456',
        tokenHash: 'hash-def',
        user: {
          id: 'user-456',
          email: 'jane@example.com',
          name: 'Jane',
          isEmailVerified: true,
        },
      });

      const result = await service.verifyEmail({ token: 'valid-token' });

      expect(verificationTokenRepoMock.deleteTokenById).toHaveBeenCalledWith('token-456');
      expect(verificationTokenRepoMock.verifyUserEmail).not.toHaveBeenCalled();
      expect(result).toEqual({ message: 'Email verified successfully.' });
    });
  });

  describe('resendVerification', () => {
    it('should return success message without error if user does not exist (anti-enumeration)', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      const result = await service.resendVerification({ email: 'nonexistent@example.com' });

      expect(result).toEqual({
        message: 'If an unverified account exists with that email, a new verification link has been sent.',
      });
      expect(verificationTokenRepoMock.createToken).not.toHaveBeenCalled();
      expect(emailServiceMock.sendVerificationEmail).not.toHaveBeenCalled();
    });

    it('should return success message without sending email if user is already verified', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-verified',
        email: 'verified@example.com',
        isEmailVerified: true,
      });

      const result = await service.resendVerification({ email: 'verified@example.com' });

      expect(result).toEqual({
        message: 'If an unverified account exists with that email, a new verification link has been sent.',
      });
      expect(verificationTokenRepoMock.createToken).not.toHaveBeenCalled();
      expect(emailServiceMock.sendVerificationEmail).not.toHaveBeenCalled();
    });

    it('should invalidate old tokens, generate fresh token, and dispatch email for unverified user', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-unverified',
        email: 'unverified@example.com',
        name: 'Alex',
        isEmailVerified: false,
      });

      const result = await service.resendVerification({ email: 'unverified@example.com' });

      expect(verificationTokenRepoMock.deleteTokensByUserId).toHaveBeenCalledWith('user-unverified');
      expect(verificationTokenRepoMock.createToken).toHaveBeenCalledWith(
        'user-unverified',
        expect.any(String),
        expect.any(Date),
      );
      expect(emailServiceMock.sendVerificationEmail).toHaveBeenCalledWith(
        'unverified@example.com',
        'Alex',
        expect.stringMatching(/^http:\/\/localhost:4200\/verify-email\?token=[a-f0-9]{64}$/),
        24,
      );
      expect(result).toEqual({
        message: 'If an unverified account exists with that email, a new verification link has been sent.',
      });
    });

    it('should handle email dispatch error gracefully during resend', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-unverified',
        email: 'unverified@example.com',
        name: 'Alex',
        isEmailVerified: false,
      });

      emailServiceMock.sendVerificationEmail.mockRejectedValue(new Error('SES Down'));

      const result = await service.resendVerification({ email: 'unverified@example.com' });

      expect(result).toEqual({
        message: 'If an unverified account exists with that email, a new verification link has been sent.',
      });
    });
  });

  describe('requestPasswordReset', () => {
    it('should return generic success message without sending email when user does not exist', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      const result = await service.requestPasswordReset({ email: 'nonexistent@example.com' });

      expect(result).toEqual({
        message: 'If an account exists with that email address, a password reset link has been sent.',
      });
      expect(passwordResetTokenRepoMock.deleteTokensByUserId).not.toHaveBeenCalled();
      expect(passwordResetTokenRepoMock.createToken).not.toHaveBeenCalled();
      expect(emailServiceMock.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('should invalidate old tokens, create a 1-hour reset token, and dispatch email when user exists', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-reset-1',
        email: 'user@example.com',
        name: 'Jordan',
      });

      const result = await service.requestPasswordReset({ email: '  USER@EXAMPLE.COM  ' });

      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'user@example.com' },
        select: { id: true, email: true, name: true },
      });
      expect(passwordResetTokenRepoMock.deleteTokensByUserId).toHaveBeenCalledWith('user-reset-1');
      expect(passwordResetTokenRepoMock.createToken).toHaveBeenCalledWith(
        'user-reset-1',
        expect.any(String),
        expect.any(Date),
      );
      expect(emailServiceMock.sendPasswordResetEmail).toHaveBeenCalledWith(
        'user@example.com',
        'Jordan',
        expect.stringMatching(/^http:\/\/localhost:4200\/reset-password\?token=[a-f0-9]{64}$/),
        1,
      );
      expect(result).toEqual({
        message: 'If an account exists with that email address, a password reset link has been sent.',
      });
    });

    it('should catch email dispatch errors gracefully and still return generic message', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-reset-1',
        email: 'user@example.com',
        name: 'Jordan',
      });

      emailServiceMock.sendPasswordResetEmail.mockRejectedValue(new Error('SES Outage'));

      const result = await service.requestPasswordReset({ email: 'user@example.com' });

      expect(result).toEqual({
        message: 'If an account exists with that email address, a password reset link has been sent.',
      });
    });
  });

  describe('resetPassword', () => {
    it('should throw BadRequestException if token is empty', async () => {
      await expect(
        service.resetPassword({ token: '   ', newPassword: 'NewSecurePassword123!' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if token is invalid or expired', async () => {
      passwordResetTokenRepoMock.findValidToken.mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: 'invalid-or-expired-token', newPassword: 'NewSecurePassword123!' }),
      ).rejects.toThrow(BadRequestException);

      expect(passwordResetTokenRepoMock.findValidToken).toHaveBeenCalled();
      expect(passwordResetTokenRepoMock.resetUserPasswordAndRevokeSessions).not.toHaveBeenCalled();
    });

    it('should reset password, consume token, and revoke active sessions when token is valid', async () => {
      const mockTokenRecord = {
        id: 'reset-tok-123',
        userId: 'user-reset-99',
        tokenHash: 'hashed-token-value',
        expiresAt: new Date(Date.now() + 100000),
        user: {
          id: 'user-reset-99',
          email: 'jordan@example.com',
          name: 'Jordan',
        },
      };

      passwordResetTokenRepoMock.findValidToken.mockResolvedValue(mockTokenRecord);
      passwordResetTokenRepoMock.resetUserPasswordAndRevokeSessions.mockResolvedValue(undefined);

      const result = await service.resetPassword({
        token: 'valid-token-abcdef1234567890abcdef1234567890',
        newPassword: 'BrandNewSecurePassword123!',
      });

      expect(passwordResetTokenRepoMock.findValidToken).toHaveBeenCalledWith(expect.any(String));
      expect(passwordResetTokenRepoMock.resetUserPasswordAndRevokeSessions).toHaveBeenCalledWith(
        'user-reset-99',
        'reset-tok-123',
        expect.any(String), // argon2 hash
      );
      expect(result).toEqual({
        message: 'Your password has been successfully reset. Please sign in with your new password.',
      });
    });
  });

  describe('Two-Factor Authentication Lifecycle', () => {
    describe('login with 2FA', () => {
      it('should issue scoped preAuthToken and send OTP email when user has 2FA enabled', async () => {
        const hashedPassword = await (await import('@node-rs/argon2')).hash('password123');
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'u-2fa',
          email: '2fa@example.com',
          name: 'Sam',
          lastName: 'Smith',
          passwordHash: hashedPassword,
          isEmailVerified: true,
          isTwoFactorEnabled: true,
        });

        jwtMock.signAsync.mockResolvedValue('pre-auth-token-123');
        const resMock: any = { cookie: vi.fn() };

        const result = await service.login(
          { email: '2fa@example.com', password: 'password123' },
          resMock,
        );

        expect(result).toEqual({
          requiresTwoFactor: true,
          preAuthToken: 'pre-auth-token-123',
        });
        expect(twoFactorServiceMock.generateAndSendOtp).toHaveBeenCalledWith({
          id: 'u-2fa',
          email: '2fa@example.com',
          name: 'Sam',
        });
        expect(resMock.cookie).not.toHaveBeenCalled();
      });
    });

    describe('verifyTwoFactor', () => {
      it('should throw UnauthorizedException if preAuthToken is invalid or not pre_auth type', async () => {
        jwtMock.verifyAsync.mockRejectedValue(new Error('Invalid token'));
        const resMock: any = { cookie: vi.fn() };

        await expect(
          service.verifyTwoFactor({ preAuthToken: 'bad-token', otp: '123456' }, resMock),
        ).rejects.toThrow('Invalid or expired pre-authentication session.');
      });

      it('should throw BadRequestException when OTP verification fails with remaining attempts', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u-1', email: 'test@example.com' });
        twoFactorServiceMock.verifyOtp.mockResolvedValue({
          success: false,
          reason: 'INVALID_CODE',
          attemptsRemaining: 3,
        });
        const resMock: any = { cookie: vi.fn() };

        await expect(
          service.verifyTwoFactor({ preAuthToken: 'valid-pre-token', otp: '000000' }, resMock),
        ).rejects.toThrow('Invalid verification code. 3 attempt(s) remaining.');
      });

      it('should lock account for 30 minutes and throw 429 HttpException when max attempts exceeded', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'u-1',
          email: 'test@example.com',
          lockedUntil: null,
        });
        prismaMock.user.update.mockResolvedValue({});
        twoFactorServiceMock.verifyOtp.mockResolvedValue({
          success: false,
          reason: 'MAX_ATTEMPTS_EXCEEDED',
          attemptsRemaining: 0,
        });
        const resMock: any = { cookie: vi.fn() };

        await expect(
          service.verifyTwoFactor({ preAuthToken: 'valid-pre-token', otp: '000000' }, resMock),
        ).rejects.toThrow('Too many invalid attempts. Your account has been locked for 30 minutes.');

        expect(prismaMock.user.update).toHaveBeenCalledWith({
          where: { id: 'u-1' },
          data: {
            failedLoginAttempts: 0,
            lockedUntil: expect.any(Date),
          },
        });
      });

      it('should reject verifyTwoFactor when account is already locked', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'u-1',
          email: 'test@example.com',
          lockedUntil: new Date(Date.now() + 25 * 60 * 1000),
        });
        const resMock: any = { cookie: vi.fn() };

        await expect(
          service.verifyTwoFactor({ preAuthToken: 'valid-pre-token', otp: '123456' }, resMock),
        ).rejects.toThrow(/Account is temporarily locked.*25 minutes/);
      });

      it('should successfully verify 2FA OTP, issue tokens, and return user payload', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'u-1',
          name: 'Jordan',
          lastName: 'Davis',
          email: 'test@example.com',
          isEmailVerified: true,
          isTwoFactorEnabled: true,
        });
        twoFactorServiceMock.verifyOtp.mockResolvedValue({
          success: true,
          attemptsRemaining: 5,
        });

        prismaMock.$transaction.mockImplementation(async (cb: any) => {
          const tx = {
            user: { update: vi.fn() },
            refreshToken: { create: vi.fn() },
          };
          return cb(tx);
        });

        jwtMock.signAsync.mockResolvedValue('final-access-token');
        const resMock: any = { cookie: vi.fn() };

        const result = await service.verifyTwoFactor(
          { preAuthToken: 'valid-pre-token', otp: '123456' },
          resMock,
        );

        expect(result.accessToken).toBe('final-access-token');
        expect(result.user).toEqual({
          id: 'u-1',
          name: 'Jordan',
          lastName: 'Davis',
          email: 'test@example.com',
          isEmailVerified: true,
          isTwoFactorEnabled: true,
        });
        expect(resMock.cookie).toHaveBeenCalled();
      });
    });

    describe('resendTwoFactor', () => {
      it('should reject resendTwoFactor when account is locked', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'u-1',
          email: 'test@example.com',
          name: 'Jordan',
          lockedUntil: new Date(Date.now() + 20 * 60 * 1000),
        });

        await expect(
          service.resendTwoFactor({ preAuthToken: 'valid-pre-token' }),
        ).rejects.toThrow(/Account is temporarily locked.*20 minutes/);
      });

      it('should throw 429 HttpException when cooldown is still active', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u-1', email: 'test@example.com', name: 'Jordan' });

        // Created 20 seconds ago (cooldown is 60s)
        twoFactorCodeRepoMock.findActiveCodeByUserId.mockResolvedValue({
          id: 'c-1',
          createdAt: new Date(Date.now() - 20000),
        });

        await expect(
          service.resendTwoFactor({ preAuthToken: 'valid-pre-token' }),
        ).rejects.toThrow('Please wait');
      });

      it('should resend OTP when cooldown timer has elapsed', async () => {
        jwtMock.verifyAsync.mockResolvedValue({ sub: 'u-1', email: 'test@example.com', type: 'pre_auth' });
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u-1', email: 'test@example.com', name: 'Jordan' });

        // Created 70 seconds ago (cooldown is 60s)
        twoFactorCodeRepoMock.findActiveCodeByUserId.mockResolvedValue({
          id: 'c-1',
          createdAt: new Date(Date.now() - 70000),
        });

        const result = await service.resendTwoFactor({ preAuthToken: 'valid-pre-token' });

        expect(twoFactorServiceMock.generateAndSendOtp).toHaveBeenCalledWith({
          id: 'u-1',
          email: 'test@example.com',
          name: 'Jordan',
        });
        expect(result).toEqual({ message: 'Verification code resent successfully.' });
      });
    });

    describe('toggleTwoFactor', () => {
      it('should update user isTwoFactorEnabled setting', async () => {
        prismaMock.user.update.mockResolvedValue({ isTwoFactorEnabled: true });

        const result = await service.toggleTwoFactor('user-1', true);

        expect(prismaMock.user.update).toHaveBeenCalledWith({
          where: { id: 'user-1' },
          data: { isTwoFactorEnabled: true },
          select: { isTwoFactorEnabled: true },
        });
        expect(result).toEqual({ isTwoFactorEnabled: true });
      });
    });
  });
});



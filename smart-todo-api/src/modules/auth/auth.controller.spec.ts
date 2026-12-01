import { Test, TestingModule } from '@nestjs/testing';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService, AuthResult, RefreshResult } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

describe('AuthController', () => {
  let controller: AuthController;
  let authServiceMock: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    verifyEmail: ReturnType<typeof vi.fn>;
    resendVerification: ReturnType<typeof vi.fn>;
    requestPasswordReset: ReturnType<typeof vi.fn>;
    resetPassword: ReturnType<typeof vi.fn>;
    verifyTwoFactor: ReturnType<typeof vi.fn>;
    resendTwoFactor: ReturnType<typeof vi.fn>;
    toggleTwoFactor: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authServiceMock = {
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      changePassword: vi.fn(),
      logout: vi.fn(),
      verifyEmail: vi.fn(),
      resendVerification: vi.fn(),
      requestPasswordReset: vi.fn(),
      resetPassword: vi.fn(),
      verifyTwoFactor: vi.fn(),
      resendTwoFactor: vi.fn(),
      toggleTwoFactor: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should delegate to authService.register', async () => {
      const dto: RegisterDto = {
        name: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        password: 'password123',
      };
      const resMock: any = {};
      const mockResult: AuthResult = {
        accessToken: 'access-token',
        user: {
          id: 'u-1',
          name: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          isEmailVerified: false,
        },
      };

      authServiceMock.register.mockResolvedValue(mockResult);

      const result = await controller.register(dto, resMock);
      expect(authServiceMock.register).toHaveBeenCalledWith(dto, resMock);
      expect(result).toEqual(mockResult);
    });
  });

  describe('login', () => {
    it('should delegate to authService.login', async () => {
      const dto: LoginDto = {
        email: 'jane@example.com',
        password: 'password123',
      };
      const resMock: any = {};
      const mockResult: AuthResult = {
        accessToken: 'access-token',
        user: {
          id: 'u-1',
          name: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          isEmailVerified: true,
        },
      };

      authServiceMock.login.mockResolvedValue(mockResult);

      const result = await controller.login(dto, resMock);
      expect(authServiceMock.login).toHaveBeenCalledWith(dto, resMock);
      expect(result).toEqual(mockResult);
    });
  });

  describe('getAuthenticated', () => {
    it('should return authenticated true', () => {
      expect(controller.getAuthenticated()).toEqual({ authenticated: true });
    });
  });

  describe('refresh', () => {
    it('should delegate to authService.refresh extracting cookie', async () => {
      const reqMock: any = { cookies: { refresh_token: 'cookie-rt' } };
      const resMock: any = {};
      const mockResult: RefreshResult = { accessToken: 'new-access-token' };

      authServiceMock.refresh.mockResolvedValue(mockResult);

      const result = await controller.refresh(reqMock, resMock);
      expect(authServiceMock.refresh).toHaveBeenCalledWith('cookie-rt', resMock);
      expect(result).toEqual(mockResult);
    });
  });

  describe('changePassword', () => {
    it('should delegate to authService.changePassword', async () => {
      const dto: ChangePasswordDto = {
        currentPassword: 'old-password',
        newPassword: 'new-password',
      };
      const resMock: any = {};
      const mockResult: RefreshResult = { accessToken: 'new-access-token' };

      authServiceMock.changePassword.mockResolvedValue(mockResult);

      const result = await controller.changePassword('user-1', dto, resMock);
      expect(authServiceMock.changePassword).toHaveBeenCalledWith('user-1', dto, resMock);
      expect(result).toEqual(mockResult);
    });
  });

  describe('logout', () => {
    it('should delegate to authService.logout extracting cookie', async () => {
      const reqMock: any = { cookies: { refresh_token: 'cookie-rt' } };
      const resMock: any = {};

      authServiceMock.logout.mockResolvedValue({ success: true });

      const result = await controller.logout(reqMock, resMock);
      expect(authServiceMock.logout).toHaveBeenCalledWith('cookie-rt', resMock);
      expect(result).toEqual({ success: true });
    });
  });

  describe('verifyEmail', () => {
    it('should delegate to authService.verifyEmail', async () => {
      const dto: VerifyEmailDto = { token: 'valid-token' };
      authServiceMock.verifyEmail.mockResolvedValue({ message: 'Email verified successfully.' });

      const result = await controller.verifyEmail(dto);
      expect(authServiceMock.verifyEmail).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ message: 'Email verified successfully.' });
    });
  });

  describe('resendVerification', () => {
    it('should delegate to authService.resendVerification', async () => {
      const dto: ResendVerificationDto = { email: 'alex@example.com' };
      const mockMsg = {
        message: 'If an unverified account exists with that email, a new verification link has been sent.',
      };
      authServiceMock.resendVerification.mockResolvedValue(mockMsg);

      const result = await controller.resendVerification(dto);
      expect(authServiceMock.resendVerification).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockMsg);
    });
  });

  describe('forgotPassword', () => {
    it('should delegate to authService.requestPasswordReset', async () => {
      const dto: ForgotPasswordDto = { email: 'user@example.com' };
      const mockMsg = {
        message: 'If an account exists with that email address, a password reset link has been sent.',
      };
      authServiceMock.requestPasswordReset.mockResolvedValue(mockMsg);

      const result = await controller.forgotPassword(dto);
      expect(authServiceMock.requestPasswordReset).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockMsg);
    });
  });

  describe('resetPassword', () => {
    it('should delegate to authService.resetPassword', async () => {
      const dto: ResetPasswordDto = {
        token: 'test-token-12345',
        newPassword: 'BrandNewSecurePassword123!',
      };
      const mockMsg = {
        message: 'Your password has been successfully reset. Please sign in with your new password.',
      };
      authServiceMock.resetPassword.mockResolvedValue(mockMsg);

      const result = await controller.resetPassword(dto);
      expect(authServiceMock.resetPassword).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockMsg);
    });
  });

  describe('verifyTwoFactor', () => {
    it('should delegate to authService.verifyTwoFactor', async () => {
      const dto = { preAuthToken: 'token-123', otp: '123456' };
      const resMock: any = {};
      const mockResult: AuthResult = {
        accessToken: 'access-token-jwt',
        user: {
          id: 'u-1',
          name: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          isEmailVerified: true,
          isTwoFactorEnabled: true,
        },
      };

      authServiceMock.verifyTwoFactor.mockResolvedValue(mockResult);

      const result = await controller.verifyTwoFactor(dto, resMock);
      expect(authServiceMock.verifyTwoFactor).toHaveBeenCalledWith(dto, resMock);
      expect(result).toEqual(mockResult);
    });
  });

  describe('resendTwoFactor', () => {
    it('should delegate to authService.resendTwoFactor', async () => {
      const dto = { preAuthToken: 'token-123' };
      const mockResult = { message: 'Verification code resent successfully.' };

      authServiceMock.resendTwoFactor.mockResolvedValue(mockResult);

      const result = await controller.resendTwoFactor(dto);
      expect(authServiceMock.resendTwoFactor).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockResult);
    });
  });

  describe('toggleTwoFactor', () => {
    it('should delegate to authService.toggleTwoFactor', async () => {
      authServiceMock.toggleTwoFactor.mockResolvedValue({ isTwoFactorEnabled: true });

      const result = await controller.toggleTwoFactor('user-1', { enabled: true });
      expect(authServiceMock.toggleTwoFactor).toHaveBeenCalledWith('user-1', true);
      expect(result).toEqual({ isTwoFactorEnabled: true });
    });
  });
});

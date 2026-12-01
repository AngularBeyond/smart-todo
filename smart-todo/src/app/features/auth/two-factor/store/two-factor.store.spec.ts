import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { Dispatcher } from '@ngrx/signals/events';
import { HTTP_ERROR_MESSAGES } from '@core';
import { AppStore } from '../../../../core/store/app.store';
import { userAuthenticated } from '../../../../core/store/events/auth.events';
import { TwoFactorService } from '../services/two-factor.service';
import { TwoFactorStore } from './two-factor.store';

describe('TwoFactorStore', () => {
  let store: InstanceType<typeof TwoFactorStore>;
  let twoFactorServiceMock: {
    verifyTwoFactor: ReturnType<typeof vi.fn>;
    resendTwoFactor: ReturnType<typeof vi.fn>;
  };
  let routerMock: {
    navigate: ReturnType<typeof vi.fn>;
  };
  let dispatcherMock: {
    dispatch: ReturnType<typeof vi.fn>;
  };
  let appStoreMock: {
    setAccessToken: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    twoFactorServiceMock = {
      verifyTwoFactor: vi.fn(),
      resendTwoFactor: vi.fn(),
    };
    routerMock = {
      navigate: vi.fn(),
    };
    dispatcherMock = {
      dispatch: vi.fn(),
    };
    appStoreMock = {
      setAccessToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        TwoFactorStore,
        { provide: TwoFactorService, useValue: twoFactorServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: Dispatcher, useValue: dispatcherMock },
        { provide: AppStore, useValue: appStoreMock },
      ],
    });

    store = TestBed.inject(TwoFactorStore);
  });

  describe('Initial State', () => {
    it('should initialize with empty code array, 5 attempts, and idle request status', () => {
      expect(store.code()).toEqual(['', '', '', '', '', '']);
      expect(store.attemptsRemaining()).toBe(5);
      expect(store.cooldownSeconds()).toBe(0);
      expect(store.isCountingDown()).toBe(false);
      expect(store.resendSuccessMessage()).toBeNull();
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBeNull();
      expect(store.isCodeComplete()).toBe(false);
      expect(store.isSubmitDisabled()).toBe(true);
      expect(store.isResendDisabled()).toBe(false);
    });
  });

  describe('setDigit & pasteDigits', () => {
    it('should set digit at specified index', () => {
      store.setDigit(0, '4');
      expect(store.code()[0]).toBe('4');
      expect(store.fullCode()).toBe('4');
      expect(store.isCodeComplete()).toBe(false);
    });

    it('should paste 6 digits across the code array', () => {
      store.pasteDigits('123456');
      expect(store.code()).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(store.fullCode()).toBe('123456');
      expect(store.isCodeComplete()).toBe(true);
      expect(store.isSubmitDisabled()).toBe(false);
    });

    it('should strip non-digits when pasting', () => {
      store.pasteDigits('12-ab34cd56');
      expect(store.code()).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(store.fullCode()).toBe('123456');
    });

    it('should clear digits', () => {
      store.pasteDigits('123456');
      expect(store.isCodeComplete()).toBe(true);
      store.clearDigits();
      expect(store.code()).toEqual(['', '', '', '', '', '']);
      expect(store.isCodeComplete()).toBe(false);
    });
  });

  describe('Cooldown Timer logic', () => {
    it('should start, decrement, and reset cooldown', () => {
      store.startCooldown(3);
      expect(store.cooldownSeconds()).toBe(3);
      expect(store.isCountingDown()).toBe(true);
      expect(store.isResendDisabled()).toBe(true);

      store.decrementCooldown();
      expect(store.cooldownSeconds()).toBe(2);

      store.decrementCooldown();
      expect(store.cooldownSeconds()).toBe(1);

      store.decrementCooldown();
      expect(store.cooldownSeconds()).toBe(0);
      expect(store.isCountingDown()).toBe(false);
      expect(store.isResendDisabled()).toBe(false);
    });

    it('should explicitly reset cooldown', () => {
      store.startCooldown(60);
      expect(store.isCountingDown()).toBe(true);
      store.resetCooldown();
      expect(store.cooldownSeconds()).toBe(0);
      expect(store.isCountingDown()).toBe(false);
    });
  });

  describe('verify', () => {
    it('should successfully verify 2FA code, set access token, dispatch auth event and navigate to root', () => {
      const mockSuccessResponse = {
        success: true,
        data: {
          accessToken: 'valid-jwt-token',
          user: {
            id: 'u-1',
            name: 'Jordan',
            lastName: 'Davis',
            email: 'jordan@example.com',
          },
        },
      };
      twoFactorServiceMock.verifyTwoFactor.mockReturnValue(of(mockSuccessResponse));
      store.pasteDigits('654321');

      store.verify({ preAuthToken: 'pre-auth-token-123' });

      expect(twoFactorServiceMock.verifyTwoFactor).toHaveBeenCalledWith({
        preAuthToken: 'pre-auth-token-123',
        otp: '654321',
      });
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
      expect(appStoreMock.setAccessToken).toHaveBeenCalledWith('valid-jwt-token');
      expect(dispatcherMock.dispatch).toHaveBeenCalledWith(userAuthenticated());
      expect(routerMock.navigate).toHaveBeenCalledWith(['/']);
    });

    it('should handle verification failure with attempts remaining parsed from message', () => {
      const errorResponse = new HttpErrorResponse({
        status: 400,
        error: { message: 'Invalid verification code. 3 attempt(s) remaining.' },
      });
      twoFactorServiceMock.verifyTwoFactor.mockReturnValue(throwError(() => errorResponse));
      store.pasteDigits('000000');

      store.verify({ preAuthToken: 'pre-auth-token-123' });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBe('Invalid verification code. 3 attempt(s) remaining.');
      expect(store.attemptsRemaining()).toBe(3);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('should set attemptsRemaining to 0 on 429 account lockout response', () => {
      const errorResponse = new HttpErrorResponse({
        status: 429,
        error: {
          message: 'Too many invalid attempts. Your account has been locked for 30 minutes.',
        },
      });
      twoFactorServiceMock.verifyTwoFactor.mockReturnValue(throwError(() => errorResponse));
      store.pasteDigits('000000');

      store.verify({ preAuthToken: 'pre-auth-token-123' });

      expect(store.error()).toBe(
        'Too many invalid attempts. Your account has been locked for 30 minutes.',
      );
      expect(store.attemptsRemaining()).toBe(0);
    });

    it('should fallback to UNKNOWN_ERROR if server error is empty', () => {
      const errorResponse = new HttpErrorResponse({
        status: 500,
        error: null,
      });
      twoFactorServiceMock.verifyTwoFactor.mockReturnValue(throwError(() => errorResponse));
      store.pasteDigits('111111');

      store.verify({ preAuthToken: 'pre-auth-token-123' });

      expect(store.error()).toBe(HTTP_ERROR_MESSAGES.UNKNOWN_ERROR);
    });

    it('should maintain stream resilience after failure', () => {
      const errorResponse = new HttpErrorResponse({ status: 500 });
      twoFactorServiceMock.verifyTwoFactor.mockReturnValueOnce(throwError(() => errorResponse));
      store.pasteDigits('123456');

      store.verify({ preAuthToken: 'token' });
      expect(store.error()).not.toBeNull();

      twoFactorServiceMock.verifyTwoFactor.mockReturnValueOnce(
        of({
          success: true,
          data: {
            accessToken: 'token',
            user: { id: '1', name: 'A', lastName: 'B', email: 'a@b.com' },
          },
        }),
      );

      store.verify({ preAuthToken: 'token' });
      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
    });
  });

  describe('resend', () => {
    it('should successfully resend code, set message, and start 60s cooldown', () => {
      const mockResendResponse = {
        success: true,
        data: { message: 'Verification code resent successfully.' },
      };
      twoFactorServiceMock.resendTwoFactor.mockReturnValue(of(mockResendResponse));

      store.resend({ preAuthToken: 'pre-auth-token-123' });

      expect(twoFactorServiceMock.resendTwoFactor).toHaveBeenCalledWith({
        preAuthToken: 'pre-auth-token-123',
      });
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(true);
      expect(store.resendSuccessMessage()).toBe('Verification code resent successfully.');
      expect(store.cooldownSeconds()).toBe(60);
      expect(store.isCountingDown()).toBe(true);
    });

    it('should capture error on resend failure', () => {
      const errorResponse = new HttpErrorResponse({
        status: 429,
        error: { message: 'Please wait before requesting a new code.' },
      });
      twoFactorServiceMock.resendTwoFactor.mockReturnValue(throwError(() => errorResponse));

      store.resend({ preAuthToken: 'pre-auth-token-123' });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBe('Please wait before requesting a new code.');
      expect(store.resendSuccessMessage()).toBeNull();
    });
  });

  describe('clearError', () => {
    it('should reset error state to idle', () => {
      const errorResponse = new HttpErrorResponse({
        status: 400,
        error: { message: 'Failed' },
      });
      twoFactorServiceMock.verifyTwoFactor.mockReturnValue(throwError(() => errorResponse));

      store.verify({ preAuthToken: 'token' });
      expect(store.error()).toBe('Failed');

      store.clearError();
      expect(store.error()).toBeNull();
    });
  });
});

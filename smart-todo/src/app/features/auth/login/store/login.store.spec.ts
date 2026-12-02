import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { Dispatcher } from '@ngrx/signals/events';
import { HTTP_ERROR_MESSAGES, HttpService } from '@core';
import { AppStore } from '../../../../core/store/app.store';
import { userAuthenticated } from '../../../../core/store/events/auth.events';
import { LoginStore } from './login.store';

describe('LoginStore', () => {
  let store: InstanceType<typeof LoginStore>;
  let httpServiceMock: {
    post: ReturnType<typeof vi.fn>;
  };
  let routerMock: {
    navigate: ReturnType<typeof vi.fn>;
  };
  let dispatcherMock: {
    dispatch: ReturnType<typeof vi.fn>;
  };
  let appStoreMock: {
    setAccessToken: ReturnType<typeof vi.fn>;
    setPreAuthToken: ReturnType<typeof vi.fn>;
  };

  const mockAuthResponse = {
    success: true,
    data: {
      accessToken: 'mock-access-token',
      user: {
        id: 'u-1',
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
      },
    },
  };

  beforeEach(() => {
    httpServiceMock = {
      post: vi.fn(),
    };
    routerMock = {
      navigate: vi.fn(),
    };
    dispatcherMock = {
      dispatch: vi.fn(),
    };
    appStoreMock = {
      setAccessToken: vi.fn(),
      setPreAuthToken: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        LoginStore,
        { provide: HttpService, useValue: httpServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: Dispatcher, useValue: dispatcherMock },
        { provide: AppStore, useValue: appStoreMock },
      ],
    });

    store = TestBed.inject(LoginStore);
  });

  describe('Initial State', () => {
    it('should initialize with idle request status and hidden password', () => {
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBeNull();
      expect(store.showPassword()).toBe(false);
    });
  });

  describe('toggleShowPassword', () => {
    it('should toggle password visibility flag', () => {
      expect(store.showPassword()).toBe(false);
      store.toggleShowPassword();
      expect(store.showPassword()).toBe(true);
      store.toggleShowPassword();
      expect(store.showPassword()).toBe(false);
    });
  });

  describe('login', () => {
    it('should successfully log in, set access token, dispatch event and navigate to root', () => {
      httpServiceMock.post.mockReturnValue(of(mockAuthResponse));

      store.login({ email: 'jordan@example.com', password: 'password123' });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
      expect(appStoreMock.setAccessToken).toHaveBeenCalledWith('mock-access-token');
      expect(dispatcherMock.dispatch).toHaveBeenCalledWith(userAuthenticated());
      expect(routerMock.navigate).toHaveBeenCalledWith(['/']);
    });

    it('should handle requiresTwoFactor response by setting preAuthToken and navigating to /verify', () => {
      const mock2faResponse = {
        success: true,
        data: {
          requiresTwoFactor: true,
          preAuthToken: 'mock-pre-auth-token',
        },
      };
      httpServiceMock.post.mockReturnValue(of(mock2faResponse));

      store.login({ email: 'jordan@example.com', password: 'password123' });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
      expect(appStoreMock.setPreAuthToken).toHaveBeenCalledWith('mock-pre-auth-token');
      expect(routerMock.navigate).toHaveBeenCalledWith(['/verify']);
      expect(appStoreMock.setAccessToken).not.toHaveBeenCalled();
      expect(dispatcherMock.dispatch).not.toHaveBeenCalled();
    });

    it('should capture backend error message and remaining attempts metadata on failure', () => {
      const errorResponse = new HttpErrorResponse({
        status: 401,
        error: {
          message: 'Invalid email or password.',
          attemptsRemaining: 3,
          maxAttempts: 5,
        },
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.login({ email: 'wrong@example.com', password: 'wrong' });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBe('Invalid email or password.');
      expect(store.isLockedOut()).toBe(false);
      expect(store.attemptsRemaining()).toBe(3);
      expect(store.maxAttempts()).toBe(5);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('should mark account as locked out with 0 attempts remaining on 429 lockout response and reset on clearError', () => {
      const lockoutMessage =
        'Account is temporarily locked due to too many failed attempts. Please try again in 30 minutes.';
      const errorResponse = new HttpErrorResponse({
        status: 429,
        error: {
          message: lockoutMessage,
          attemptsRemaining: 0,
          maxAttempts: 5,
        },
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.login({ email: 'locked@example.com', password: 'wrong' });

      expect(store.isLockedOut()).toBe(true);
      expect(store.attemptsRemaining()).toBe(0);
      expect(store.error()).toBe(lockoutMessage);

      store.clearError();
      expect(store.isLockedOut()).toBe(false);
      expect(store.attemptsRemaining()).toBeNull();
      expect(store.error()).toBeNull();
    });

    it('should detect EMAIL_NOT_VERIFIED and allow resending verification email', () => {
      const errorResponse = new HttpErrorResponse({
        status: 403,
        error: {
          message: 'Please verify your email address before signing in.',
          errorCode: 'EMAIL_NOT_VERIFIED',
        },
      });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => errorResponse));

      store.login({ email: 'pending@example.com', password: 'password123' });

      expect(store.isEmailUnverified()).toBe(true);
      expect(store.unverifiedEmail()).toBe('pending@example.com');
      expect(store.isLockedOut()).toBe(false);
      expect(store.error()).toBe('Please verify your email address before signing in.');

      httpServiceMock.post.mockReturnValueOnce(
        of({
          success: true,
          data: { message: 'A new verification link has been sent.' },
        }),
      );

      store.resendVerification();

      expect(httpServiceMock.post).toHaveBeenLastCalledWith(
        '/api/v1/auth/resend-verification',
        { email: 'pending@example.com' },
      );
      expect(store.isResendingVerification()).toBe(false);
      expect(store.resendVerificationMessage()).toBe('A new verification link has been sent.');
      expect(store.resendVerificationError()).toBeNull();
    });

    it('should capture resendVerificationError on 429 cooldown', () => {
      const loginErr = new HttpErrorResponse({
        status: 403,
        error: {
          message: 'Please verify your email address before signing in.',
          errorCode: 'EMAIL_NOT_VERIFIED',
        },
      });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => loginErr));
      store.login({ email: 'pending@example.com', password: 'password123' });

      const cooldownErr = new HttpErrorResponse({
        status: 429,
        error: { message: 'Too many verification requests. Please wait 5 minutes before trying again.' },
      });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => cooldownErr));

      store.resendVerification();

      expect(store.isResendingVerification()).toBe(false);
      expect(store.resendVerificationError()).toBe(
        'Too many verification requests. Please wait 5 minutes before trying again.',
      );
    });

    it('should fallback to UNKNOWN_ERROR if server error body is empty', () => {
      const errorResponse = new HttpErrorResponse({
        status: 500,
        error: null,
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.login({ email: 'test@example.com', password: 'password123' });

      expect(store.error()).toBe(HTTP_ERROR_MESSAGES.UNKNOWN_ERROR);
    });

    it('should maintain stream resilience after failure', () => {
      const errorResponse = new HttpErrorResponse({ status: 500 });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => errorResponse));

      store.login({ email: 'test@example.com', password: 'password123' });
      expect(store.error()).not.toBeNull();

      httpServiceMock.post.mockReturnValueOnce(of(mockAuthResponse));
      store.login({ email: 'test@example.com', password: 'password123' });

      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
    });
  });

  describe('clearError', () => {
    it('should reset error state to idle', () => {
      const errorResponse = new HttpErrorResponse({
        status: 400,
        error: { message: 'Failed' },
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.login({ email: 'test@example.com', password: 'password' });
      expect(store.error()).toBe('Failed');

      store.clearError();
      expect(store.error()).toBeNull();
      expect(store.isPending()).toBe(false);
    });
  });
});

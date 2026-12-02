import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { HTTP_ERROR_MESSAGES, HttpService } from '@core';
import { RegisterStore } from './register.store';

describe('RegisterStore', () => {
  let store: InstanceType<typeof RegisterStore>;
  let httpServiceMock: {
    post: ReturnType<typeof vi.fn>;
  };

  const mockRegisterResponse = {
    success: true,
    data: {
      message: 'Verification email sent. Please check your inbox to activate your account.',
      email: 'jordan@example.com',
    },
  };

  beforeEach(() => {
    httpServiceMock = {
      post: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        RegisterStore,
        { provide: HttpService, useValue: httpServiceMock },
      ],
    });

    store = TestBed.inject(RegisterStore);
  });

  describe('Initial State', () => {
    it('should initialize with idle request status, null submittedEmail, and hidden password', () => {
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.error()).toBeNull();
      expect(store.showPassword()).toBe(false);
      expect(store.submittedEmail()).toBeNull();
      expect(store.isResending()).toBe(false);
      expect(store.resendMessage()).toBeNull();
      expect(store.resendError()).toBeNull();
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

  describe('register', () => {
    it('should store submittedEmail and set fulfilled state without navigating or issuing tokens', () => {
      httpServiceMock.post.mockReturnValue(of(mockRegisterResponse));

      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
        password: 'password123',
      });

      expect(httpServiceMock.post).toHaveBeenCalledWith('/api/v1/auth/register', {
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
        password: 'password123',
      });
      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(true);
      expect(store.submittedEmail()).toBe('jordan@example.com');
      expect(store.error()).toBeNull();
    });

    it('should capture backend error message on failure', () => {
      const errorResponse = new HttpErrorResponse({
        status: 409,
        error: { message: 'An account with this email already exists.' },
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'existing@example.com',
        password: 'password123',
      });

      expect(store.isPending()).toBe(false);
      expect(store.isFulfilled()).toBe(false);
      expect(store.submittedEmail()).toBeNull();
      expect(store.error()).toBe('An account with this email already exists.');
    });

    it('should fallback to UNKNOWN_ERROR if server error body is empty', () => {
      const errorResponse = new HttpErrorResponse({
        status: 500,
        error: null,
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'test@example.com',
        password: 'password123',
      });

      expect(store.error()).toBe(HTTP_ERROR_MESSAGES.UNKNOWN_ERROR);
    });

    it('should maintain stream resilience after failure', () => {
      const errorResponse = new HttpErrorResponse({ status: 500 });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => errorResponse));

      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'test@example.com',
        password: 'password123',
      });
      expect(store.error()).not.toBeNull();

      httpServiceMock.post.mockReturnValueOnce(of(mockRegisterResponse));
      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'test@example.com',
        password: 'password123',
      });

      expect(store.isFulfilled()).toBe(true);
      expect(store.error()).toBeNull();
    });
  });

  describe('resendVerification', () => {
    it('should call resend-verification with submittedEmail and display confirmation message', () => {
      httpServiceMock.post.mockReturnValueOnce(of(mockRegisterResponse));
      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
        password: 'password123',
      });

      httpServiceMock.post.mockReturnValueOnce(
        of({
          success: true,
          data: { message: 'A new verification link has been sent.' },
        }),
      );

      store.resendVerification();

      expect(httpServiceMock.post).toHaveBeenLastCalledWith(
        '/api/v1/auth/resend-verification',
        { email: 'jordan@example.com' },
      );
      expect(store.isResending()).toBe(false);
      expect(store.resendMessage()).toBe('A new verification link has been sent.');
      expect(store.resendError()).toBeNull();
    });

    it('should surface 429 cooldown error in resendError', () => {
      httpServiceMock.post.mockReturnValueOnce(of(mockRegisterResponse));
      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
        password: 'password123',
      });

      const cooldownError = new HttpErrorResponse({
        status: 429,
        error: { message: 'Too many verification requests. Please wait 5 minutes before trying again.' },
      });
      httpServiceMock.post.mockReturnValueOnce(throwError(() => cooldownError));

      store.resendVerification();

      expect(store.isResending()).toBe(false);
      expect(store.resendMessage()).toBeNull();
      expect(store.resendError()).toBe(
        'Too many verification requests. Please wait 5 minutes before trying again.',
      );
    });
  });

  describe('clearError & resetState', () => {
    it('should reset error state to idle on clearError', () => {
      const errorResponse = new HttpErrorResponse({
        status: 400,
        error: { message: 'Failed' },
      });
      httpServiceMock.post.mockReturnValue(throwError(() => errorResponse));

      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'test@example.com',
        password: 'password123',
      });
      expect(store.error()).toBe('Failed');

      store.clearError();
      expect(store.error()).toBeNull();
      expect(store.isPending()).toBe(false);
    });

    it('should clear submittedEmail and resend feedback on resetState', () => {
      httpServiceMock.post.mockReturnValue(of(mockRegisterResponse));
      store.register({
        name: 'Jordan',
        lastName: 'Davis',
        email: 'jordan@example.com',
        password: 'password123',
      });
      expect(store.isFulfilled()).toBe(true);

      store.resetState();

      expect(store.isFulfilled()).toBe(false);
      expect(store.submittedEmail()).toBeNull();
      expect(store.resendMessage()).toBeNull();
      expect(store.resendError()).toBeNull();
    });
  });
});

import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ForgotPasswordService } from '../services/forgot-password.service';
import { ForgotPasswordStore } from './forgot-password.store';
import { FORGOT_PASSWORD_MESSAGES } from '../constants';

describe('ForgotPasswordStore', () => {
  let store: InstanceType<typeof ForgotPasswordStore>;
  let forgotPasswordServiceMock: {
    requestPasswordReset: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    forgotPasswordServiceMock = {
      requestPasswordReset: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ForgotPasswordStore,
        { provide: ForgotPasswordService, useValue: forgotPasswordServiceMock },
      ],
    });

    store = TestBed.inject(ForgotPasswordStore);
  });

  it('should initialize with idle status and empty email', () => {
    expect(store.submittedEmail()).toBeNull();
    expect(store.isPending()).toBe(false);
    expect(store.isFulfilled()).toBe(false);
    expect(store.isLoading()).toBe(false);
    expect(store.isSuccess()).toBe(false);
    expect(store.isError()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('should request reset successfully and update state', () => {
    forgotPasswordServiceMock.requestPasswordReset.mockReturnValue(
      of({
        success: true,
        data: { message: FORGOT_PASSWORD_MESSAGES.SUCCESS },
      }),
    );

    store.requestReset('  user@example.com  ');

    expect(forgotPasswordServiceMock.requestPasswordReset).toHaveBeenCalledWith('user@example.com');
    expect(store.submittedEmail()).toBe('user@example.com');
    expect(store.isFulfilled()).toBe(true);
    expect(store.isSuccess()).toBe(true);
    expect(store.isPending()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('should handle request failure and set error state', () => {
    const errorResponse = new HttpErrorResponse({
      status: 500,
      error: { message: 'Failed to send email.' },
    });
    forgotPasswordServiceMock.requestPasswordReset.mockReturnValue(throwError(() => errorResponse));

    store.requestReset('user@example.com');

    expect(store.isPending()).toBe(false);
    expect(store.isError()).toBe(true);
    expect(store.error()).toBe('Failed to send email.');
  });

  it('should clear error when clearError is called', () => {
    const errorResponse = new HttpErrorResponse({
      status: 400,
      error: { message: 'Invalid email.' },
    });
    forgotPasswordServiceMock.requestPasswordReset.mockReturnValue(throwError(() => errorResponse));

    store.requestReset('user@example.com');
    expect(store.error()).toBe('Invalid email.');

    store.clearError();
    expect(store.error()).toBeNull();
    expect(store.isError()).toBe(false);
  });

  it('should reset state back to initial when resetState is called', () => {
    forgotPasswordServiceMock.requestPasswordReset.mockReturnValue(
      of({ success: true, data: { message: 'Sent' } }),
    );

    store.requestReset('user@example.com');
    expect(store.submittedEmail()).toBe('user@example.com');
    expect(store.isSuccess()).toBe(true);

    store.resetState();
    expect(store.submittedEmail()).toBeNull();
    expect(store.isSuccess()).toBe(false);
    expect(store.isPending()).toBe(false);
  });
});

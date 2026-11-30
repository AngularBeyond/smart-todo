import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ResetPasswordService } from '../services/reset-password.service';
import { ResetPasswordStore } from './reset-password.store';
import { RESET_PASSWORD_MESSAGES } from '../constants';

describe('ResetPasswordStore', () => {
  let store: InstanceType<typeof ResetPasswordStore>;
  let resetServiceMock: {
    resetPassword: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    resetServiceMock = {
      resetPassword: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ResetPasswordStore,
        { provide: ResetPasswordService, useValue: resetServiceMock },
      ],
    });

    store = TestBed.inject(ResetPasswordStore);
  });

  it('should initialize with idle status, null token, and false visibility flags', () => {
    expect(store.token()).toBeNull();
    expect(store.hasToken()).toBe(false);
    expect(store.showPassword()).toBe(false);
    expect(store.showConfirmPassword()).toBe(false);
    expect(store.isPending()).toBe(false);
    expect(store.isFulfilled()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('should set token and clear error when token is valid', () => {
    store.setToken('valid-token-123');
    expect(store.token()).toBe('valid-token-123');
    expect(store.hasToken()).toBe(true);
    expect(store.error()).toBeNull();
  });

  it('should set error when setting an empty or null token', () => {
    store.setToken('');
    expect(store.token()).toBeNull();
    expect(store.hasToken()).toBe(false);
    expect(store.error()).toBe(RESET_PASSWORD_MESSAGES.MISSING_TOKEN);
  });

  it('should toggle password visibility flags', () => {
    expect(store.showPassword()).toBe(false);
    store.toggleShowPassword();
    expect(store.showPassword()).toBe(true);

    expect(store.showConfirmPassword()).toBe(false);
    store.toggleShowConfirmPassword();
    expect(store.showConfirmPassword()).toBe(true);
  });

  it('should reset password successfully and update state to fulfilled', () => {
    resetServiceMock.resetPassword.mockReturnValue(
      of({
        success: true,
        data: { message: 'Password reset' },
      }),
    );

    store.resetPassword({ token: 'test-token', newPassword: 'NewPassword123!' });

    expect(resetServiceMock.resetPassword).toHaveBeenCalledWith({
      token: 'test-token',
      newPassword: 'NewPassword123!',
    });
    expect(store.isFulfilled()).toBe(true);
    expect(store.isPending()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('should fail with error if token is missing when resetPassword is called', () => {
    store.resetPassword({ token: '', newPassword: 'NewPassword123!' });

    expect(resetServiceMock.resetPassword).not.toHaveBeenCalled();
    expect(store.error()).toBe(RESET_PASSWORD_MESSAGES.MISSING_TOKEN);
  });

  it('should handle service error and set error state', () => {
    const errorResponse = new HttpErrorResponse({
      status: 400,
      error: { message: 'Token has expired.' },
    });
    resetServiceMock.resetPassword.mockReturnValue(throwError(() => errorResponse));

    store.resetPassword({ token: 'expired-token', newPassword: 'NewPassword123!' });

    expect(store.isPending()).toBe(false);
    expect(store.isError()).toBe(true);
    expect(store.error()).toBe('Token has expired.');
  });
});

import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Dispatcher } from '@ngrx/signals/events';
import { AppStore } from '@core';
import { VerifyEmailService } from '../services/verify-email.service';
import { VerifyEmailStore } from './verify-email.store';
import { VERIFY_EMAIL_MESSAGES } from '../constants';

describe('VerifyEmailStore', () => {
  let store: InstanceType<typeof VerifyEmailStore>;
  let verifyServiceMock: {
    verifyEmail: ReturnType<typeof vi.fn>;
    resendVerification: ReturnType<typeof vi.fn>;
  };
  let appStoreMock: {
    profile: ReturnType<typeof vi.fn>;
    isAuthenticated: ReturnType<typeof vi.fn>;
  };
  let dispatcherMock: {
    dispatch: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    verifyServiceMock = {
      verifyEmail: vi.fn(),
      resendVerification: vi.fn(),
    };
    appStoreMock = {
      profile: vi.fn().mockReturnValue(null),
      isAuthenticated: vi.fn().mockReturnValue(false),
    };
    dispatcherMock = {
      dispatch: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        VerifyEmailStore,
        { provide: VerifyEmailService, useValue: verifyServiceMock },
        { provide: AppStore, useValue: appStoreMock },
        { provide: Dispatcher, useValue: dispatcherMock },
      ],
    });

    store = TestBed.inject(VerifyEmailStore);
  });

  it('should initialize with idle status and empty state', () => {
    expect(store.status()).toBe('idle');
    expect(store.token()).toBeNull();
    expect(store.errorMessage()).toBeNull();
    expect(store.successMessage()).toBeNull();
    expect(store.isVerifying()).toBe(false);
    expect(store.isSuccess()).toBe(false);
    expect(store.isError()).toBe(false);
  });

  it('should fail with error if token is empty or whitespace', () => {
    store.verify('   ');

    expect(store.status()).toBe('error');
    expect(store.errorMessage()).toBe(VERIFY_EMAIL_MESSAGES.NO_TOKEN);
    expect(store.isError()).toBe(true);
    expect(verifyServiceMock.verifyEmail).not.toHaveBeenCalled();
  });

  it('should verify token successfully and update state', () => {
    const mockSuccessResponse = {
      success: true,
      data: { message: 'Email verified successfully.' },
    };
    verifyServiceMock.verifyEmail.mockReturnValue(of(mockSuccessResponse));

    store.verify('valid-token-123');

    expect(verifyServiceMock.verifyEmail).toHaveBeenCalledWith('valid-token-123');
    expect(store.status()).toBe('success');
    expect(store.isSuccess()).toBe(true);
    expect(store.successMessage()).toBe('Email verified successfully.');
    expect(store.errorMessage()).toBeNull();
  });

  it('should dispatch profileSynced event if user is currently authenticated when verification succeeds', () => {
    const existingProfile = {
      id: 'user-1',
      name: 'Alex',
      lastName: 'Morgan',
      email: 'alex@example.com',
      isEmailVerified: false,
    };
    appStoreMock.profile.mockReturnValue(existingProfile);
    appStoreMock.isAuthenticated.mockReturnValue(true);

    const mockSuccessResponse = {
      success: true,
      data: { message: 'Email verified successfully.' },
    };
    verifyServiceMock.verifyEmail.mockReturnValue(of(mockSuccessResponse));

    store.verify('valid-token-123');

    expect(dispatcherMock.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '[Profile] Profile Synced',
        payload: {
          profile: {
            ...existingProfile,
            isEmailVerified: true,
          },
        },
      }),
    );
  });

  it('should not dispatch profileSynced event if user is not authenticated', () => {
    appStoreMock.isAuthenticated.mockReturnValue(false);
    appStoreMock.profile.mockReturnValue(null);

    const mockSuccessResponse = {
      success: true,
      data: { message: 'Email verified successfully.' },
    };
    verifyServiceMock.verifyEmail.mockReturnValue(of(mockSuccessResponse));

    store.verify('valid-token-123');

    expect(verifyServiceMock.verifyEmail).toHaveBeenCalledWith('valid-token-123');
    expect(store.status()).toBe('success');
    expect(dispatcherMock.dispatch).not.toHaveBeenCalled();
  });

  it('should handle verification API failure and set error state', () => {
    const errorResponse = new HttpErrorResponse({
      status: 400,
      error: { message: 'Invalid or expired verification token.' },
    });
    verifyServiceMock.verifyEmail.mockReturnValue(throwError(() => errorResponse));

    store.verify('bad-token');

    expect(store.status()).toBe('error');
    expect(store.isError()).toBe(true);
    expect(store.errorMessage()).toBe('Invalid or expired verification token.');
  });
});

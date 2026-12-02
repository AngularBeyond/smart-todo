import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { Dispatcher } from '@ngrx/signals/events';
import { tapResponse } from '@ngrx/operators';
import { EMPTY, pipe, switchMap, tap } from 'rxjs';
import {
  HTTP_ERROR_MESSAGES,
  HttpService,
  setError,
  setFulfilled,
  setIdle,
  setPending,
  withRequestStatus,
} from '@core';
import { userAuthenticated } from '../../../../core/store/events/auth.events';
import { AppStore } from '../../../../core/store/app.store';
import { LoginCredentials, LoginFeatureState } from '../models';

export interface AuthSuccessPayload {
  requiresTwoFactor?: boolean;
  preAuthToken?: string;
  accessToken?: string;
  user?: {
    id: string;
    name: string;
    lastName: string;
    email: string;
  };
}

const initialLoginState: LoginFeatureState = {
  showPassword: false,
  isLockedOut: false,
  isEmailUnverified: false,
  unverifiedEmail: null,
  isResendingVerification: false,
  resendVerificationMessage: null,
  resendVerificationError: null,
  attemptsRemaining: null,
  maxAttempts: 5,
};

export const LoginStore = signalStore(
  withState<LoginFeatureState>(initialLoginState),
  withRequestStatus(),
  withMethods(
    (
      store,
      http = inject(HttpService),
      router = inject(Router),
      dispatcher = inject(Dispatcher),
      appStore = inject(AppStore),
    ) => ({
      toggleShowPassword(): void {
        patchState(store, { showPassword: !store.showPassword() });
      },
      clearError(): void {
        patchState(
          store,
          {
            isLockedOut: false,
            isEmailUnverified: false,
            unverifiedEmail: null,
            resendVerificationMessage: null,
            resendVerificationError: null,
            attemptsRemaining: null,
          },
          setIdle(),
        );
      },
      login: rxMethod<LoginCredentials>(
        pipe(
          tap(() =>
            patchState(
              store,
              {
                isLockedOut: false,
                isEmailUnverified: false,
                unverifiedEmail: null,
                resendVerificationMessage: null,
                resendVerificationError: null,
              },
              setPending(),
            ),
          ),
          switchMap((credentials) =>
            http.post<AuthSuccessPayload>('/api/v1/auth/login', credentials).pipe(
              tapResponse({
                next: (response) => {
                  patchState(
                    store,
                    {
                      isLockedOut: false,
                      isEmailUnverified: false,
                      unverifiedEmail: null,
                      resendVerificationMessage: null,
                      resendVerificationError: null,
                      attemptsRemaining: null,
                    },
                    setFulfilled(),
                  );
                  if (response.data.requiresTwoFactor && response.data.preAuthToken) {
                    appStore.setPreAuthToken(response.data.preAuthToken);
                    void router.navigate(['/verify']);
                    return;
                  }
                  if (response.data.accessToken) {
                    appStore.setAccessToken(response.data.accessToken);
                  }
                  dispatcher.dispatch(userAuthenticated());
                  void router.navigate(['/']);
                },
                error: (error: HttpErrorResponse) => {
                  const message =
                    error.error?.message ||
                    (typeof error.error === 'string' ? error.error : null) ||
                    HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                  const errorCode = error.error?.errorCode;
                  const isEmailUnverified = errorCode === 'EMAIL_NOT_VERIFIED';
                  const isLockedOut = !isEmailUnverified && (error.status === 429 || /locked/i.test(message));
                  const maxAttempts =
                    typeof error.error?.maxAttempts === 'number'
                      ? error.error.maxAttempts
                      : store.maxAttempts();
                  const attemptsRemaining = isLockedOut
                    ? 0
                    : typeof error.error?.attemptsRemaining === 'number'
                      ? error.error.attemptsRemaining
                      : null;

                  patchState(
                    store,
                    {
                      isLockedOut,
                      isEmailUnverified,
                      unverifiedEmail: isEmailUnverified ? credentials.email : null,
                      attemptsRemaining,
                      maxAttempts,
                    },
                    setError(message),
                  );
                },
              }),
            ),
          ),
        ),
      ),
      resendVerification: rxMethod<void>(
        pipe(
          tap(() =>
            patchState(store, {
              isResendingVerification: true,
              resendVerificationMessage: null,
              resendVerificationError: null,
            }),
          ),
          switchMap(() => {
            const email = store.unverifiedEmail();
            if (!email) {
              patchState(store, { isResendingVerification: false });
              return EMPTY;
            }
            return http
              .post<{ message: string }>('/api/v1/auth/resend-verification', { email })
              .pipe(
                tapResponse({
                  next: (response) => {
                    patchState(store, {
                      isResendingVerification: false,
                      resendVerificationMessage:
                        response.data?.message ||
                        'A new verification link has been sent to your email.',
                      resendVerificationError: null,
                    });
                  },
                  error: (error: HttpErrorResponse) => {
                    const message =
                      error.error?.message ||
                      (typeof error.error === 'string' ? error.error : null) ||
                      HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                    patchState(store, {
                      isResendingVerification: false,
                      resendVerificationMessage: null,
                      resendVerificationError: message,
                    });
                  },
                }),
              );
          }),
        ),
      ),
    }),
  ),
);


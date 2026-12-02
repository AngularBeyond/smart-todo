import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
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
import {
  RegisterFeatureState,
  RegisterRequest,
  RegisterResponsePayload,
  ResendVerificationResponsePayload,
} from '../models';

const initialRegisterState: RegisterFeatureState = {
  showPassword: false,
  submittedEmail: null,
  isResending: false,
  resendMessage: null,
  resendError: null,
};

export const RegisterStore = signalStore(
  withState<RegisterFeatureState>(initialRegisterState),
  withRequestStatus(),
  withMethods((store, http = inject(HttpService)) => ({
    toggleShowPassword(): void {
      patchState(store, { showPassword: !store.showPassword() });
    },
    clearError(): void {
      patchState(store, { resendError: null }, setIdle());
    },
    resetState(): void {
      patchState(
        store,
        {
          submittedEmail: null,
          isResending: false,
          resendMessage: null,
          resendError: null,
        },
        setIdle(),
      );
    },
    register: rxMethod<RegisterRequest>(
      pipe(
        tap(() =>
          patchState(
            store,
            { resendMessage: null, resendError: null },
            setPending(),
          ),
        ),
        switchMap((request) =>
          http.post<RegisterResponsePayload>('/api/v1/auth/register', request).pipe(
            tapResponse({
              next: (response) => {
                patchState(
                  store,
                  {
                    submittedEmail: response.data?.email || request.email,
                    resendMessage: null,
                    resendError: null,
                  },
                  setFulfilled(),
                );
              },
              error: (error: HttpErrorResponse) => {
                const message =
                  error.error?.message ||
                  (typeof error.error === 'string' ? error.error : null) ||
                  HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                patchState(store, setError(message));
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
            isResending: true,
            resendMessage: null,
            resendError: null,
          }),
        ),
        switchMap(() => {
          const email = store.submittedEmail();
          if (!email) {
            patchState(store, { isResending: false });
            return EMPTY;
          }
          return http
            .post<ResendVerificationResponsePayload>('/api/v1/auth/resend-verification', {
              email,
            })
            .pipe(
              tapResponse({
                next: (response) => {
                  patchState(store, {
                    isResending: false,
                    resendMessage:
                      response.data?.message ||
                      'A new verification link has been sent to your inbox.',
                    resendError: null,
                  });
                },
                error: (error: HttpErrorResponse) => {
                  const message =
                    error.error?.message ||
                    (typeof error.error === 'string' ? error.error : null) ||
                    HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                  patchState(store, {
                    isResending: false,
                    resendMessage: null,
                    resendError: message,
                  });
                },
              }),
            );
        }),
      ),
    ),
  })),
);


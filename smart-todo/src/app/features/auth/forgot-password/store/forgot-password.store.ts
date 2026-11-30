import { computed, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { tapResponse } from '@ngrx/operators';
import { pipe, switchMap, tap } from 'rxjs';
import {
  setError,
  setFulfilled,
  setIdle,
  setPending,
  withRequestStatus,
} from '@core';
import { ForgotPasswordService } from '../services/forgot-password.service';
import { ForgotPasswordState } from '../models';
import { FORGOT_PASSWORD_MESSAGES } from '../constants';

const initialForgotPasswordState: ForgotPasswordState = {
  submittedEmail: null,
};

export const ForgotPasswordStore = signalStore(
  withState<ForgotPasswordState>(initialForgotPasswordState),
  withRequestStatus(),
  withComputed(({ isPending, isFulfilled, error }) => ({
    isLoading: computed(() => isPending()),
    isSuccess: computed(() => isFulfilled()),
    isError: computed(() => !!error()),
  })),
  withMethods((store, forgotPasswordService = inject(ForgotPasswordService)) => ({
    clearError(): void {
      patchState(store, setIdle());
    },
    resetState(): void {
      patchState(store, initialForgotPasswordState, setIdle());
    },
    requestReset: rxMethod<string>(
      pipe(
        tap(() => patchState(store, setPending())),
        switchMap((email) => {
          const trimmedEmail = email ? email.trim() : '';
          return forgotPasswordService.requestPasswordReset(trimmedEmail).pipe(
            tapResponse({
              next: () => {
                patchState(store, { submittedEmail: trimmedEmail }, setFulfilled());
              },
              error: (err: HttpErrorResponse) => {
                const message =
                  err.error?.message ||
                  (typeof err.error === 'string' ? err.error : null) ||
                  FORGOT_PASSWORD_MESSAGES.DEFAULT_ERROR;
                patchState(store, setError(message));
              },
            }),
          );
        }),
      ),
    ),
  })),
);

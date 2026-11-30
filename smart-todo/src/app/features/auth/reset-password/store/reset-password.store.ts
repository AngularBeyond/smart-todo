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
import { ResetPasswordService } from '../services/reset-password.service';
import { ResetPasswordRequest, ResetPasswordState } from '../models';
import { RESET_PASSWORD_MESSAGES } from '../constants';

const initialResetPasswordState: ResetPasswordState = {
  token: null,
  showPassword: false,
  showConfirmPassword: false,
};

export const ResetPasswordStore = signalStore(
  withState<ResetPasswordState>(initialResetPasswordState),
  withRequestStatus(),
  withComputed(({ token, isPending, isFulfilled, error }) => ({
    hasToken: computed(() => !!token()),
    isLoading: computed(() => isPending()),
    isSuccess: computed(() => isFulfilled()),
    isError: computed(() => !!error()),
  })),
  withMethods((store, resetPasswordService = inject(ResetPasswordService)) => ({
    setToken(token: string | null): void {
      const trimmed = token ? token.trim() : null;
      patchState(store, { token: trimmed });
      if (!trimmed) {
        patchState(store, setError(RESET_PASSWORD_MESSAGES.MISSING_TOKEN));
      } else {
        patchState(store, setIdle());
      }
    },
    toggleShowPassword(): void {
      patchState(store, { showPassword: !store.showPassword() });
    },
    toggleShowConfirmPassword(): void {
      patchState(store, { showConfirmPassword: !store.showConfirmPassword() });
    },
    clearError(): void {
      patchState(store, setIdle());
    },
    resetPassword: rxMethod<ResetPasswordRequest>(
      pipe(
        tap(() => patchState(store, setPending())),
        switchMap((payload) => {
          if (!payload.token || !payload.token.trim()) {
            patchState(store, setError(RESET_PASSWORD_MESSAGES.MISSING_TOKEN));
            return [];
          }

          return resetPasswordService.resetPassword(payload).pipe(
            tapResponse({
              next: () => {
                patchState(store, setFulfilled());
              },
              error: (err: HttpErrorResponse) => {
                const message =
                  err.error?.message ||
                  (typeof err.error === 'string' ? err.error : null) ||
                  RESET_PASSWORD_MESSAGES.DEFAULT_ERROR;
                patchState(store, setError(message));
              },
            }),
          );
        }),
      ),
    ),
  })),
);

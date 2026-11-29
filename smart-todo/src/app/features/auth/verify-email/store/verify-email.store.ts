import { computed, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { Dispatcher } from '@ngrx/signals/events';
import { tapResponse } from '@ngrx/operators';
import { pipe, switchMap, tap } from 'rxjs';
import { AppStore, profileSynced } from '@core';
import { VerifyEmailService } from '../services/verify-email.service';
import { VerifyEmailState } from '../models';
import { VERIFY_EMAIL_MESSAGES } from '../constants';

const initialVerifyEmailState: VerifyEmailState = {
  token: null,
  status: 'idle',
  errorMessage: null,
  successMessage: null,
};

export const VerifyEmailStore = signalStore(
  withState<VerifyEmailState>(initialVerifyEmailState),
  withComputed(({ status }) => ({
    isVerifying: computed(() => status() === 'verifying'),
    isSuccess: computed(() => status() === 'success'),
    isError: computed(() => status() === 'error'),
  })),
  withMethods(
    (
      store,
      verifyService = inject(VerifyEmailService),
      appStore = inject(AppStore),
      dispatcher = inject(Dispatcher),
    ) => ({
      setToken(token: string | null): void {
        patchState(store, { token });
      },
      verify: rxMethod<string>(
        pipe(
          tap((token) => {
            const trimmed = token ? token.trim() : '';
            if (!trimmed) {
              patchState(store, {
                status: 'error',
                errorMessage: VERIFY_EMAIL_MESSAGES.NO_TOKEN,
                successMessage: null,
              });
              return;
            }
            patchState(store, {
              token: trimmed,
              status: 'verifying',
              errorMessage: null,
              successMessage: null,
            });
          }),
          switchMap((token) => {
            const trimmed = token ? token.trim() : '';
            if (!trimmed) {
              return [];
            }
            return verifyService.verifyEmail(trimmed).pipe(
              tapResponse({
                next: (res) => {
                  patchState(store, {
                    status: 'success',
                    successMessage: res.data?.message || VERIFY_EMAIL_MESSAGES.SUCCESS,
                    errorMessage: null,
                  });

                  // If user is currently authenticated in the app, sync global profile state
                  const currentProfile = appStore.profile();
                  if (currentProfile) {
                    dispatcher.dispatch(
                      profileSynced({
                        profile: {
                          ...currentProfile,
                          isEmailVerified: true,
                        },
                      }),
                    );
                  }
                },
                error: (err: HttpErrorResponse) => {
                  const message =
                    err.error?.message ||
                    (typeof err.error === 'string' ? err.error : null) ||
                    VERIFY_EMAIL_MESSAGES.DEFAULT_ERROR;
                  patchState(store, {
                    status: 'error',
                    errorMessage: message,
                    successMessage: null,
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

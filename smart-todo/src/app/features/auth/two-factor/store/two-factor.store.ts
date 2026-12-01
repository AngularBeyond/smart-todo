import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { Dispatcher } from '@ngrx/signals/events';
import { tapResponse } from '@ngrx/operators';
import { pipe, switchMap, tap } from 'rxjs';
import {
  HTTP_ERROR_MESSAGES,
  setError,
  setFulfilled,
  setIdle,
  setPending,
  withRequestStatus,
} from '@core';
import { AppStore } from '../../../../core/store/app.store';
import { userAuthenticated } from '../../../../core/store/events/auth.events';
import { TwoFactorService } from '../services/two-factor.service';
import { TwoFactorFeatureState } from '../models';

export const initialTwoFactorState: TwoFactorFeatureState = {
  code: ['', '', '', '', '', ''],
  attemptsRemaining: 5,
  cooldownSeconds: 0,
  isCountingDown: false,
  resendSuccessMessage: null,
};

export const TwoFactorStore = signalStore(
  withState<TwoFactorFeatureState>(initialTwoFactorState),
  withRequestStatus(),
  withComputed((store) => {
    const isCodeComplete = computed(() =>
      store.code().every((digit) => digit.length === 1 && /^\d$/.test(digit)),
    );
    const fullCode = computed(() => store.code().join(''));

    return {
      isCodeComplete,
      fullCode,
      isSubmitDisabled: computed(
        () => !isCodeComplete() || store.isPending(),
      ),
      isResendDisabled: computed(
        () => store.isCountingDown() || store.isPending(),
      ),
    };
  }),
  withMethods(
    (
      store,
      twoFactorService = inject(TwoFactorService),
      router = inject(Router),
      dispatcher = inject(Dispatcher),
      appStore = inject(AppStore),
    ) => ({
      setDigit(index: number, value: string): void {
        const cleaned = value.replace(/\D/g, '').slice(-1);
        const currentCode = [...store.code()];
        currentCode[index] = cleaned;
        patchState(store, {
          code: currentCode,
          resendSuccessMessage: null,
        });
        if (store.error()) {
          patchState(store, setIdle());
        }
      },
      pasteDigits(pasted: string): void {
        const digits = pasted.replace(/\D/g, '').slice(0, 6);
        const newCode = ['', '', '', '', '', ''];
        for (let i = 0; i < digits.length; i++) {
          newCode[i] = digits[i];
        }
        patchState(store, {
          code: newCode,
          resendSuccessMessage: null,
        });
        if (store.error()) {
          patchState(store, setIdle());
        }
      },
      clearDigits(): void {
        patchState(store, { code: ['', '', '', '', '', ''] });
      },
      clearError(): void {
        patchState(store, setIdle());
      },
      startCooldown(seconds = 60): void {
        patchState(store, {
          cooldownSeconds: seconds,
          isCountingDown: true,
        });
      },
      decrementCooldown(): void {
        const current = store.cooldownSeconds();
        if (current > 1) {
          patchState(store, { cooldownSeconds: current - 1 });
        } else {
          patchState(store, {
            cooldownSeconds: 0,
            isCountingDown: false,
          });
        }
      },
      resetCooldown(): void {
        patchState(store, {
          cooldownSeconds: 0,
          isCountingDown: false,
        });
      },
      verify: rxMethod<{ preAuthToken: string }>(
        pipe(
          tap(() =>
            patchState(store, setPending(), { resendSuccessMessage: null }),
          ),
          switchMap(({ preAuthToken }) =>
            twoFactorService
              .verifyTwoFactor({
                preAuthToken,
                otp: store.fullCode(),
              })
              .pipe(
                tapResponse({
                  next: (response) => {
                    patchState(store, setFulfilled());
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

                    let remaining = store.attemptsRemaining();
                    if (error.status === 429 || /locked/i.test(message)) {
                      remaining = 0;
                    } else if (typeof error.error?.attemptsRemaining === 'number') {
                      remaining = error.error.attemptsRemaining;
                    } else {
                      const match = message.match(
                        /(\d+)\s+attempt(?:\(s\)|s)?\s+remaining/i,
                      );
                      if (match) {
                        remaining = parseInt(match[1], 10);
                      } else if (remaining > 0) {
                        remaining = remaining - 1;
                      }
                    }

                    patchState(store, setError(message), {
                      attemptsRemaining: Math.max(0, remaining),
                    });
                  },
                }),
              ),
          ),
        ),
      ),
      resend: rxMethod<{ preAuthToken: string }>(
        pipe(
          tap(() =>
            patchState(store, setPending(), { resendSuccessMessage: null }),
          ),
          switchMap(({ preAuthToken }) =>
            twoFactorService.resendTwoFactor({ preAuthToken }).pipe(
              tapResponse({
                next: (response) => {
                  patchState(store, setFulfilled(), {
                    resendSuccessMessage:
                      response.data?.message ||
                      'Verification code resent successfully.',
                    cooldownSeconds: 60,
                    isCountingDown: true,
                  });
                },
                error: (error: HttpErrorResponse) => {
                  const message =
                    error.error?.message ||
                    (typeof error.error === 'string' ? error.error : null) ||
                    HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;

                  const match = message.match(/wait\s+(\d+)\s+seconds/i);
                  if (match) {
                    const remaining = parseInt(match[1], 10);
                    patchState(store, setError(message), {
                      cooldownSeconds: remaining,
                      isCountingDown: true,
                    });
                  } else if (/locked/i.test(message)) {
                    patchState(store, setError(message), {
                      attemptsRemaining: 0,
                    });
                  } else {
                    patchState(store, setError(message));
                  }
                },
              }),
            ),
          ),
        ),
      ),
    }),
  ),
);

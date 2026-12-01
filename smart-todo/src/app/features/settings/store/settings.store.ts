import { computed, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { Dispatcher, Events, withEventHandlers } from '@ngrx/signals/events';
import { tapResponse } from '@ngrx/operators';
import { EMPTY, pipe, switchMap, tap } from 'rxjs';
import {
  apiErrorOccurred,
  apiSuccessOccurred,
  AppStore,
  HTTP_ERROR_MESSAGES,
  HttpService,
  profileSynced,
  setError,
  setFulfilled,
  setPending,
  themeChanged,
  ThemeMode,
  ThemeService,
  withRequestStatus,
} from '@core';
import { ToggleTwoFactorResponseData, WorkspaceSettings } from '../models';
import { DEFAULT_SETTINGS, SETTINGS_MESSAGES } from '../constants';

export interface SettingsState {
  settings: WorkspaceSettings;
  saved: boolean;
  twoFactorOverride: boolean | null;
}

const initialSettingsState: SettingsState = {
  settings: DEFAULT_SETTINGS,
  saved: true,
  twoFactorOverride: null,
};

export const SettingsStore = signalStore(
  withState<SettingsState>(initialSettingsState),
  withRequestStatus(),
  withComputed((store, appStore = inject(AppStore, { optional: true })) => ({
    isTwoFactorEnabled: computed(
      () => store.twoFactorOverride() ?? appStore?.profile?.()?.isTwoFactorEnabled ?? false,
    ),
  })),
  withEventHandlers((store, events = inject(Events)) => ({
    syncTheme$: events.on(themeChanged).pipe(
      tap(({ payload }) => {
        if (store.settings().appearance !== payload.mode) {
          patchState(store, {
            settings: {
              ...store.settings(),
              appearance: payload.mode,
            },
          });
        }
      }),
    ),
  })),
  withMethods(
    (
      store,
      dispatcher = inject(Dispatcher, { optional: true }),
      themeService = inject(ThemeService, { optional: true }),
      http = inject(HttpService, { optional: true }),
      appStore = inject(AppStore, { optional: true }),
    ) => ({
      toggleNotifications(): void {
        patchState(store, {
          settings: {
            ...store.settings(),
            notifications: !store.settings().notifications,
          },
          saved: true,
        });
      },
      setNotifications(notifications: boolean): void {
        patchState(store, {
          settings: {
            ...store.settings(),
            notifications,
          },
          saved: true,
        });
      },
      toggleTwoFactor: rxMethod<boolean>(
        pipe(
          tap((enabled) => patchState(store, { twoFactorOverride: enabled }, setPending())),
          switchMap((enabled) => {
            if (!http) {
              patchState(store, { twoFactorOverride: enabled }, setFulfilled());
              return EMPTY;
            }
            return http
              .patch<ToggleTwoFactorResponseData>('/api/v1/auth/two-factor', { enabled })
              .pipe(
                tapResponse({
                  next: (res) => {
                    const isTwoFactorEnabled = res.data.isTwoFactorEnabled;
                    patchState(store, { twoFactorOverride: isTwoFactorEnabled }, setFulfilled());
                    const currentProfile = appStore?.profile?.();
                    if (currentProfile) {
                      dispatcher?.dispatch(
                        profileSynced({
                          profile: {
                            ...currentProfile,
                            isTwoFactorEnabled,
                          },
                        }),
                      );
                    }
                    dispatcher?.dispatch(
                      apiSuccessOccurred({
                        message: isTwoFactorEnabled
                          ? SETTINGS_MESSAGES.TWO_FACTOR_ENABLED
                          : SETTINGS_MESSAGES.TWO_FACTOR_DISABLED,
                      }),
                    );
                  },
                  error: (error: HttpErrorResponse) => {
                    const message =
                      error.error?.message ||
                      (typeof error.error === 'string' ? error.error : null) ||
                      HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                    patchState(store, { twoFactorOverride: null }, setError(message));
                    dispatcher?.dispatch(apiErrorOccurred({ message }));
                  },
                }),
              );
          }),
        ),
      ),
      setAppearance(appearance: 'light' | 'dark' | 'system'): void {
        patchState(store, {
          settings: {
            ...store.settings(),
            appearance,
          },
          saved: true,
        });
        if (appearance === 'light' || appearance === 'dark') {
          dispatcher?.dispatch(themeChanged({ mode: appearance }));
          themeService?.applyTheme(appearance);
        }
      },
      toggleAppearance(): void {
        const current = store.settings().appearance === 'dark' ? 'dark' : 'light';
        const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
        this.setAppearance(next);
      },
      setDefaultList(defaultList: string): void {
        patchState(store, {
          settings: {
            ...store.settings(),
            defaultList,
          },
          saved: true,
        });
      },
      setDailyTaskLimit(dailyTaskLimit: number): void {
        patchState(store, {
          settings: {
            ...store.settings(),
            dailyTaskLimit,
          },
          saved: true,
        });
      },
      toggleStartOfWeek(): void {
        const next = store.settings().startOfWeek === 'Monday' ? 'Sunday' : 'Monday';
        patchState(store, {
          settings: {
            ...store.settings(),
            startOfWeek: next,
          },
          saved: true,
        });
      },
      markSaved(): void {
        patchState(store, { saved: true });
      },
    }),
  ),
  withHooks({
    onInit(store) {
      const themeService = inject(ThemeService, { optional: true });
      if (themeService) {
        const storedTheme = themeService.getStoredTheme();
        if (store.settings().appearance !== storedTheme) {
          patchState(store, {
            settings: {
              ...store.settings(),
              appearance: storedTheme,
            },
          });
        }
      }
    },
  }),
);

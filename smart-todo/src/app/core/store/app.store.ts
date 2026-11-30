import { computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { Dispatcher, Events, withEventHandlers } from '@ngrx/signals/events';
import { catchError, EMPTY, filter, switchMap, tap } from 'rxjs';
import { HTTP_ERROR_MESSAGES } from '../http/http-error-messages.constants';
import { HttpService } from '../http/http.service';
import {
  setError,
  setFulfilled,
  setIdle,
  setPending,
  withRequestStatus,
} from './custom-features/request-status.feature';
import { ToastService } from '../services/toast.service';
import {
  apiErrorOccurred,
  apiInfoOccurred,
  apiSuccessOccurred,
  profileSynced,
  selectTodoList,
  setMobileSidebarOpen,
  themeChanged,
  toggleMobileSidebar,
  userAuthenticated,
  userLogout,
} from './events';
import { UserProfile } from '../models/user-profile.model';
import { ThemeMode, ThemeService } from '../services/theme.service';

export interface AppState {
  profile: UserProfile | null;
  isAuthenticated: boolean;
  accessToken: string | null;
  theme: ThemeMode;
  isMobileSidebarOpen: boolean;
  isVerificationBannerDismissed: boolean;
  preAuthToken: string | null;
}

export const initialAppState: AppState = {
  profile: null,
  isAuthenticated: false,
  accessToken: null,
  theme: 'light',
  isMobileSidebarOpen: false,
  isVerificationBannerDismissed: false,
  preAuthToken:
    typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('pre_auth_token') : null,
};

/**
 * Global Signal Store provided at root level.
 * Manages user profile, authentication state, access token, and global theme.
 */
export const AppStore = signalStore(
  { providedIn: 'root' },
  withState<AppState>(initialAppState),
  withRequestStatus(),
  withComputed(({ profile, isAuthenticated, theme }) => ({
    userDisplayName: computed(() => {
      const p = profile();
      return p ? `${p.name ?? ''} ${p.lastName ?? ''}`.trim() || p.email : 'Guest';
    }),
    userInitials: computed(() => {
      const p = profile();
      if (!p) return 'JD';
      const first = p.name ? p.name.charAt(0).toUpperCase() : '';
      const last = p.lastName ? p.lastName.charAt(0).toUpperCase() : '';
      return `${first}${last}` || p.email.charAt(0).toUpperCase();
    }),
    isReady: computed(() => isAuthenticated() && profile() !== null),
    isEmailVerified: computed(() => {
      const p = profile();
      return p ? (p.isEmailVerified ?? false) : true;
    }),
  })),
  withEventHandlers(
    (
      store,
      events = inject(Events),
      httpService = inject(HttpService),
      themeService = inject(ThemeService),
      router = inject(Router),
      toastService = inject(ToastService),
    ) => {
      return {
      handleApiError$: events.on(apiErrorOccurred).pipe(
        tap((evt) => {
          toastService.error(evt.payload.message || HTTP_ERROR_MESSAGES.UNKNOWN_ERROR, {
            position: 'top-center',
          });
        }),
      ),

      handleApiSuccess$: events.on(apiSuccessOccurred).pipe(
        tap((evt) => {
          toastService.success(evt.payload.message, {
            position: 'top-center',
          });
        }),
      ),

      handleApiInfo$: events.on(apiInfoOccurred).pipe(
        tap((evt) => {
          toastService.show(evt.payload.message, {
            position: 'top-center',
          });
        }),
      ),

      loadProfile$: events.on(userAuthenticated).pipe(
        tap(() => patchState(store, { isAuthenticated: true }, setPending())),
        switchMap(() =>
          httpService.get<{ profile: UserProfile }>('/api/v1/profile').pipe(
            tap({
              next: (res) => {
                const profile = res.data.profile;
                patchState(store, { profile }, setFulfilled());
              },
              error: (err: HttpErrorResponse) => {
                const message =
                  err.error?.message ||
                  (typeof err.error === 'string' ? err.error : null) ||
                  HTTP_ERROR_MESSAGES.UNKNOWN_ERROR;
                patchState(store, setError(message));
              },
            }),
            catchError(() => EMPTY),
          ),
        ),
      ),

      logout$: events.on(userLogout).pipe(
        tap(() => patchState(store, setPending())),
        switchMap(() =>
          httpService.post<{ loggedOut: boolean }>('/api/v1/auth/logout', {}).pipe(
            tap({
              next: (res) => {
                if (res.success) {
                  patchState(store, { ...initialAppState, theme: store.theme() }, setIdle());
                  void router.navigate(['/login']);
                } else {
                  patchState(store, setIdle());
                }
              },
              error: () => {
                patchState(store, { ...initialAppState, theme: store.theme() }, setIdle());
                void router.navigate(['/login']);
              },
            }),
            catchError(() => EMPTY),
          ),
        ),
      ),

      profileSynced$: events.on(profileSynced).pipe(
        tap(({ payload }) => {
          patchState(store, { profile: payload.profile });
        }),
      ),

      themeChanged$: events.on(themeChanged).pipe(
        tap(({ payload }) => {
          themeService.applyTheme(payload.mode);
          patchState(store, { theme: payload.mode });
        }),
      ),

      toggleMobileSidebar$: events.on(toggleMobileSidebar).pipe(
        tap(() => {
          patchState(store, { isMobileSidebarOpen: !store.isMobileSidebarOpen() });
        }),
      ),

      setMobileSidebarOpen$: events.on(setMobileSidebarOpen).pipe(
        tap(({ payload }) => {
          patchState(store, { isMobileSidebarOpen: payload.isOpen });
        }),
      ),

      autoCloseMobileSidebarOnSelect$: events.on(selectTodoList).pipe(
        tap(() => {
          if (store.isMobileSidebarOpen()) {
            patchState(store, { isMobileSidebarOpen: false });
          }
        }),
      ),
    };
  }),
  withMethods(
    (
      store,
      themeService = inject(ThemeService),
      dispatcher = inject(Dispatcher),
    ) => {
      return {
        setAccessToken(accessToken: string | null): void {
          patchState(store, { accessToken, isAuthenticated: !!accessToken, preAuthToken: null });
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem('pre_auth_token');
          }
        },
        setPreAuthToken(preAuthToken: string | null): void {
          patchState(store, { preAuthToken });
          if (typeof sessionStorage !== 'undefined') {
            if (preAuthToken) {
              sessionStorage.setItem('pre_auth_token', preAuthToken);
            } else {
              sessionStorage.removeItem('pre_auth_token');
            }
          }
        },
        setAuthenticated(isAuthenticated: boolean): void {
          patchState(store, { isAuthenticated });
        },
        setTheme(theme: ThemeMode): void {
          dispatcher.dispatch(themeChanged({ mode: theme }));
        },
        toggleTheme(): void {
          const nextTheme: ThemeMode = store.theme() === 'dark' ? 'light' : 'dark';
          dispatcher.dispatch(themeChanged({ mode: nextTheme }));
        },
        toggleMobileSidebar(): void {
          dispatcher.dispatch(toggleMobileSidebar());
        },
        setMobileSidebarOpen(isOpen: boolean): void {
          dispatcher.dispatch(setMobileSidebarOpen({ isOpen }));
        },
        dismissVerificationBanner(): void {
          patchState(store, { isVerificationBannerDismissed: true });
        },
        clear(): void {
          patchState(store, initialAppState, setIdle());
        },
      };
    },
  ),
  withHooks({
    onInit(store) {
      const themeService = inject(ThemeService);
      const router = inject(Router);
      const destroyRef = inject(DestroyRef);

      const storedTheme = themeService.getStoredTheme();
      if (storedTheme !== store.theme()) {
        patchState(store, { theme: storedTheme });
      }
      themeService.applyTheme(storedTheme);

      router.events
        .pipe(
          filter((event): event is NavigationEnd => event instanceof NavigationEnd),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe(() => {
          if (store.isMobileSidebarOpen()) {
            patchState(store, { isMobileSidebarOpen: false });
          }
        });
    },
  }),
);

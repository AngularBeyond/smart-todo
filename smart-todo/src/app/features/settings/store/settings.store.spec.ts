import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Dispatcher, provideDispatcher } from '@ngrx/signals/events';
import {
  apiErrorOccurred,
  apiSuccessOccurred,
  AppStore,
  HttpService,
  profileSynced,
  THEME_STORAGE_KEY,
  ThemeService,
  themeChanged,
  UserProfile,
} from '@core';
import { SettingsStore } from './settings.store';
import { DEFAULT_SETTINGS, SETTINGS_MESSAGES } from '../constants';

describe('SettingsStore', () => {
  let store: InstanceType<typeof SettingsStore>;
  let dispatcher: Dispatcher;
  let httpServiceMock: {
    patch: ReturnType<typeof vi.fn>;
  };
  let mockProfileSignal: ReturnType<typeof signal<UserProfile | null>>;

  const baseProfile: UserProfile = {
    id: 'user-1',
    name: 'Jordan',
    lastName: 'Davis',
    email: 'jordan@example.com',
    isEmailVerified: true,
    isTwoFactorEnabled: false,
  };

  beforeEach(() => {
    localStorage.clear();
    httpServiceMock = {
      patch: vi.fn(),
    };
    mockProfileSignal = signal<UserProfile | null>(baseProfile);

    TestBed.configureTestingModule({
      providers: [
        provideDispatcher(),
        SettingsStore,
        ThemeService,
        { provide: HttpService, useValue: httpServiceMock },
        { provide: AppStore, useValue: { profile: mockProfileSignal.asReadonly() } },
      ],
    });
    dispatcher = TestBed.inject(Dispatcher);
    vi.spyOn(dispatcher, 'dispatch');
    store = TestBed.inject(SettingsStore);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize with default settings and saved true', () => {
    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(store.saved()).toBe(true);
    expect(store.isPending()).toBe(false);
    expect(store.isFulfilled()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('should toggle notifications flag', () => {
    expect(store.settings().notifications).toBe(true);
    store.toggleNotifications();
    expect(store.settings().notifications).toBe(false);
    expect(store.saved()).toBe(true);

    store.toggleNotifications();
    expect(store.settings().notifications).toBe(true);
  });

  it('should set notifications flag directly', () => {
    store.setNotifications(false);
    expect(store.settings().notifications).toBe(false);
    expect(store.saved()).toBe(true);

    store.setNotifications(true);
    expect(store.settings().notifications).toBe(true);
  });

  it('should set appearance mode and dispatch themeChanged event', () => {
    store.setAppearance('dark');
    expect(store.settings().appearance).toBe('dark');
    expect(store.saved()).toBe(true);
    expect(dispatcher.dispatch).toHaveBeenCalledWith(themeChanged({ mode: 'dark' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    store.setAppearance('system');
    expect(store.settings().appearance).toBe('system');
  });

  it('should toggle appearance between light and dark', () => {
    expect(store.settings().appearance).toBe('light');

    store.toggleAppearance();
    expect(store.settings().appearance).toBe('dark');
    expect(dispatcher.dispatch).toHaveBeenCalledWith(themeChanged({ mode: 'dark' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    store.toggleAppearance();
    expect(store.settings().appearance).toBe('light');
    expect(dispatcher.dispatch).toHaveBeenCalledWith(themeChanged({ mode: 'light' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('should synchronize appearance when themeChanged event is dispatched', () => {
    dispatcher.dispatch(themeChanged({ mode: 'dark' }));
    expect(store.settings().appearance).toBe('dark');

    dispatcher.dispatch(themeChanged({ mode: 'light' }));
    expect(store.settings().appearance).toBe('light');
  });

  it('should initialize appearance from localStorage if present', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideDispatcher(), SettingsStore, ThemeService],
    });
    const darkStore = TestBed.inject(SettingsStore);
    expect(darkStore.settings().appearance).toBe('dark');
  });

  it('should toggle start of week between Monday and Sunday', () => {
    expect(store.settings().startOfWeek).toBe('Monday');
    store.toggleStartOfWeek();
    expect(store.settings().startOfWeek).toBe('Sunday');
    expect(store.saved()).toBe(true);

    store.toggleStartOfWeek();
    expect(store.settings().startOfWeek).toBe('Monday');
  });

  it('should update default list', () => {
    expect(store.settings().defaultList).toBe('My Tasks');
    store.setDefaultList('Work');
    expect(store.settings().defaultList).toBe('Work');
    expect(store.saved()).toBe(true);
  });

  it('should update daily task limit', () => {
    expect(store.settings().dailyTaskLimit).toBe(40);
    store.setDailyTaskLimit(20);
    expect(store.settings().dailyTaskLimit).toBe(20);
    expect(store.saved()).toBe(true);
  });

  it('should mark saved state', () => {
    store.markSaved();
    expect(store.saved()).toBe(true);
  });

  describe('two-factor authentication', () => {
    it('should derive isTwoFactorEnabled from AppStore profile by default', () => {
      expect(store.isTwoFactorEnabled()).toBe(false);

      mockProfileSignal.set({ ...baseProfile, isTwoFactorEnabled: true });
      expect(store.isTwoFactorEnabled()).toBe(true);
    });

    it('should enable 2FA via API, sync profile, and dispatch success notification', () => {
      httpServiceMock.patch.mockReturnValue(
        of({ success: true, data: { isTwoFactorEnabled: true } }),
      );

      store.toggleTwoFactor(true);

      expect(httpServiceMock.patch).toHaveBeenCalledWith('/api/v1/auth/two-factor', {
        enabled: true,
      });
      expect(store.isTwoFactorEnabled()).toBe(true);
      expect(store.isFulfilled()).toBe(true);
      expect(dispatcher.dispatch).toHaveBeenCalledWith(
        profileSynced({
          profile: { ...baseProfile, isTwoFactorEnabled: true },
        }),
      );
      expect(dispatcher.dispatch).toHaveBeenCalledWith(
        apiSuccessOccurred({ message: SETTINGS_MESSAGES.TWO_FACTOR_ENABLED }),
      );
    });

    it('should disable 2FA via API and dispatch disabled notification', () => {
      mockProfileSignal.set({ ...baseProfile, isTwoFactorEnabled: true });
      httpServiceMock.patch.mockReturnValue(
        of({ success: true, data: { isTwoFactorEnabled: false } }),
      );

      store.toggleTwoFactor(false);

      expect(httpServiceMock.patch).toHaveBeenCalledWith('/api/v1/auth/two-factor', {
        enabled: false,
      });
      expect(store.isTwoFactorEnabled()).toBe(false);
      expect(dispatcher.dispatch).toHaveBeenCalledWith(
        apiSuccessOccurred({ message: SETTINGS_MESSAGES.TWO_FACTOR_DISABLED }),
      );
    });

    it('should revert optimistic toggle and dispatch error event on API failure', () => {
      httpServiceMock.patch.mockReturnValue(
        throwError(() => new HttpErrorResponse({ error: { message: 'Failed to update 2FA.' } })),
      );

      store.toggleTwoFactor(true);

      expect(store.isTwoFactorEnabled()).toBe(false);
      expect(store.error()).toBe('Failed to update 2FA.');
      expect(dispatcher.dispatch).toHaveBeenCalledWith(
        apiErrorOccurred({ message: 'Failed to update 2FA.' }),
      );
    });
  });
});

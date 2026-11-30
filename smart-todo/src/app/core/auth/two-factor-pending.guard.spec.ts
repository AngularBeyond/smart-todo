import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { twoFactorPendingGuard } from './two-factor-pending.guard';
import { AppStore } from '../store/app.store';

describe('twoFactorPendingGuard', () => {
  let appStoreMock: {
    preAuthToken: ReturnType<typeof signal<string | null>>;
  };
  let routerMock: {
    createUrlTree: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    appStoreMock = {
      preAuthToken: signal<string | null>(null),
    };
    routerMock = {
      createUrlTree: vi.fn().mockImplementation((commands: any[]) => commands as unknown as UrlTree),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AppStore, useValue: appStoreMock },
        { provide: Router, useValue: routerMock },
      ],
    });
  });

  it('should redirect to /login when preAuthToken is absent', () => {
    appStoreMock.preAuthToken.set(null);

    const result = TestBed.runInInjectionContext(() => twoFactorPendingGuard({} as any, {} as any));

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login']);
    expect(result).toEqual(['/login']);
  });

  it('should allow access when preAuthToken is present', () => {
    appStoreMock.preAuthToken.set('valid-pre-auth-token-123');

    const result = TestBed.runInInjectionContext(() => twoFactorPendingGuard({} as any, {} as any));

    expect(result).toBe(true);
    expect(routerMock.createUrlTree).not.toHaveBeenCalled();
  });
});

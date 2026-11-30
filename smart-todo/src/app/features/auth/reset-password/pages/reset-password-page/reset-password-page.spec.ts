import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ResetPasswordPage } from './reset-password-page';
import { ResetPasswordStore } from '../../store/reset-password.store';

describe('ResetPasswordPage', () => {
  let fixture: ComponentFixture<ResetPasswordPage>;
  let component: ResetPasswordPage;
  let element: HTMLElement;

  let storeMock: {
    token: ReturnType<typeof signal<string | null>>;
    hasToken: ReturnType<typeof signal<boolean>>;
    showPassword: ReturnType<typeof signal<boolean>>;
    showConfirmPassword: ReturnType<typeof signal<boolean>>;
    isPending: ReturnType<typeof signal<boolean>>;
    isFulfilled: ReturnType<typeof signal<boolean>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    isSuccess: ReturnType<typeof signal<boolean>>;
    isError: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    setToken: ReturnType<typeof vi.fn>;
    toggleShowPassword: ReturnType<typeof vi.fn>;
    toggleShowConfirmPassword: ReturnType<typeof vi.fn>;
    clearError: ReturnType<typeof vi.fn>;
    resetPassword: ReturnType<typeof vi.fn>;
  };

  const createComponent = async (queryToken: string | null = 'test-token-xyz') => {
    storeMock = {
      token: signal<string | null>(queryToken),
      hasToken: signal<boolean>(!!queryToken),
      showPassword: signal<boolean>(false),
      showConfirmPassword: signal<boolean>(false),
      isPending: signal<boolean>(false),
      isFulfilled: signal<boolean>(false),
      isLoading: signal<boolean>(false),
      isSuccess: signal<boolean>(false),
      isError: signal<boolean>(false),
      error: signal<string | null>(null),
      setToken: vi.fn(),
      toggleShowPassword: vi.fn(() => storeMock.showPassword.update((v) => !v)),
      toggleShowConfirmPassword: vi.fn(() => storeMock.showConfirmPassword.update((v) => !v)),
      clearError: vi.fn(),
      resetPassword: vi.fn(),
    };

    const mockActivatedRoute = {
      snapshot: {
        queryParamMap: convertToParamMap(queryToken ? { token: queryToken } : {}),
      },
    };

    await TestBed.configureTestingModule({
      imports: [ResetPasswordPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
      ],
    })
      .overrideComponent(ResetPasswordPage, {
        set: {
          providers: [{ provide: ResetPasswordStore, useValue: storeMock }],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ResetPasswordPage);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await createComponent('test-token-xyz');
  });

  it('should create the component and pass query param token to store', () => {
    expect(component).toBeTruthy();
    expect(storeMock.setToken).toHaveBeenCalledWith('test-token-xyz');
  });

  it('should render missing token warning when store has no token', async () => {
    storeMock.hasToken.set(false);
    fixture.detectChanges();
    await fixture.whenStable();

    const title = element.querySelector('h2');
    expect(title?.textContent).toContain('Invalid or missing token');
  });

  it('should not show validation errors initially', () => {
    const errorMsg = element.querySelector('p.text-destructive');
    expect(errorMsg).toBeNull();
  });

  it('should show error when submitting an empty form', async () => {
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.passwordControl.touched).toBe(true);
    expect(storeMock.resetPassword).not.toHaveBeenCalled();

    const errors = element.querySelectorAll('p.text-destructive');
    expect(errors.length).toBeGreaterThanOrEqual(1);
  });

  it('should show error when password is shorter than 8 characters', async () => {
    component.passwordControl.setValue('short');
    component.confirmPasswordControl.setValue('short');
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    const minLengthError = Array.from(element.querySelectorAll('p.text-destructive')).find((p) =>
      p.textContent?.includes('Password must be at least 8 characters.'),
    );
    expect(minLengthError).toBeTruthy();
  });

  it('should show error when passwords do not match', async () => {
    component.passwordControl.setValue('ValidPassword123!');
    component.confirmPasswordControl.setValue('DifferentPassword123!');
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    const mismatchError = Array.from(element.querySelectorAll('p.text-destructive')).find((p) =>
      p.textContent?.includes('Passwords do not match.'),
    );
    expect(mismatchError).toBeTruthy();
  });

  it('should calculate live password strength when typing', async () => {
    component.passwordControl.setValue('StrongPass123!');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.strength().label).toBe('Strong');
    expect(element.textContent).toContain('Strong');
  });

  it('should call store.resetPassword when submitting a valid form', async () => {
    component.passwordControl.setValue('ValidPassword123!');
    component.confirmPasswordControl.setValue('ValidPassword123!');
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.resetPassword).toHaveBeenCalledWith({
      token: 'test-token-xyz',
      newPassword: 'ValidPassword123!',
    });
  });

  it('should show error alert when store.error has value and allow dismissal', async () => {
    storeMock.error.set('Token has expired');
    fixture.detectChanges();
    await fixture.whenStable();

    const alertEl = element.querySelector('[hlmAlert]');
    expect(alertEl).toBeTruthy();
    expect(alertEl?.textContent).toContain('Token has expired');

    const dismissBtn = element.querySelector<HTMLButtonElement>('button[aria-label="Dismiss error"]');
    dismissBtn?.click();
    expect(storeMock.clearError).toHaveBeenCalled();
  });

  it('should render success confirmation card when reset succeeds', async () => {
    storeMock.isFulfilled.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const heading = element.querySelector('h2');
    expect(heading?.textContent).toContain('Password reset successful');

    const loginLink = element.querySelector('a[routerLink="/login"]');
    expect(loginLink).toBeTruthy();
  });

  it('should toggle password visibility flags', async () => {
    const toggleButtons = element.querySelectorAll<HTMLButtonElement>('button[aria-label="Show password"]');
    expect(toggleButtons.length).toBe(2);

    toggleButtons[0]?.click();
    expect(storeMock.toggleShowPassword).toHaveBeenCalled();

    toggleButtons[1]?.click();
    expect(storeMock.toggleShowConfirmPassword).toHaveBeenCalled();
  });
});

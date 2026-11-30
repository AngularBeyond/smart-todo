import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ForgotPasswordPage } from './forgot-password-page';
import { ForgotPasswordStore } from '../../store/forgot-password.store';

describe('ForgotPasswordPage', () => {
  let fixture: ComponentFixture<ForgotPasswordPage>;
  let component: ForgotPasswordPage;
  let element: HTMLElement;

  let storeMock: {
    submittedEmail: ReturnType<typeof signal<string | null>>;
    isPending: ReturnType<typeof signal<boolean>>;
    isFulfilled: ReturnType<typeof signal<boolean>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    isSuccess: ReturnType<typeof signal<boolean>>;
    isError: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    clearError: ReturnType<typeof vi.fn>;
    resetState: ReturnType<typeof vi.fn>;
    requestReset: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    storeMock = {
      submittedEmail: signal<string | null>(null),
      isPending: signal<boolean>(false),
      isFulfilled: signal<boolean>(false),
      isLoading: signal<boolean>(false),
      isSuccess: signal<boolean>(false),
      isError: signal<boolean>(false),
      error: signal<string | null>(null),
      clearError: vi.fn(),
      resetState: vi.fn(),
      requestReset: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ForgotPasswordPage],
      providers: [provideRouter([])],
    })
      .overrideComponent(ForgotPasswordPage, {
        set: {
          providers: [{ provide: ForgotPasswordStore, useValue: storeMock }],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ForgotPasswordPage);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should not display validation errors initially', () => {
    const errorMsg = element.querySelector('p.text-destructive');
    expect(errorMsg).toBeNull();
  });

  it('should display error message on submit when email is empty', async () => {
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.forgotPasswordForm.controls.email.touched).toBe(true);
    expect(storeMock.requestReset).not.toHaveBeenCalled();

    const errorMsg = element.querySelector('p.text-destructive');
    expect(errorMsg?.textContent).toContain('Email is required.');
  });

  it('should display error message on submit when email is invalid', async () => {
    component.forgotPasswordForm.controls.email.setValue('invalid-email');
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.requestReset).not.toHaveBeenCalled();
    const errorMsg = element.querySelector('p.text-destructive');
    expect(errorMsg?.textContent).toContain('Please enter a valid email address.');
  });

  it('should call store.requestReset with trimmed email when valid form is submitted', async () => {
    component.forgotPasswordForm.controls.email.setValue('User@Example.com');
    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.requestReset).toHaveBeenCalledWith('user@example.com');
  });

  it('should show error alert when store.error has a message and call clearError on dismiss', async () => {
    storeMock.error.set('Something went wrong');
    fixture.detectChanges();
    await fixture.whenStable();

    const alertEl = element.querySelector('[hlmAlert]');
    expect(alertEl).toBeTruthy();
    expect(alertEl?.textContent).toContain('Something went wrong');

    const dismissBtn = element.querySelector<HTMLButtonElement>('button[aria-label="Dismiss error"]');
    dismissBtn?.click();
    expect(storeMock.clearError).toHaveBeenCalled();
  });

  it('should render confirmation card when request succeeds', async () => {
    storeMock.isFulfilled.set(true);
    storeMock.submittedEmail.set('user@example.com');
    fixture.detectChanges();
    await fixture.whenStable();

    const title = element.querySelector('h2');
    expect(title?.textContent).toContain('Check your email');
    expect(element.textContent).toContain('user@example.com');

    const tryAnotherBtn = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Try another address'),
    );
    tryAnotherBtn?.click();
    expect(storeMock.resetState).toHaveBeenCalled();
  });
});

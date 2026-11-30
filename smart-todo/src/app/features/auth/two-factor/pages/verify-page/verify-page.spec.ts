import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppStore } from '@core';
import { VerifyPage } from './verify-page';
import { TwoFactorStore } from '../../store/two-factor.store';

describe('VerifyPage', () => {
  let fixture: ComponentFixture<VerifyPage>;
  let component: VerifyPage;
  let element: HTMLElement;
  let router: Router;

  let storeMock: {
    code: ReturnType<typeof signal<string[]>>;
    attemptsRemaining: ReturnType<typeof signal<number>>;
    cooldownSeconds: ReturnType<typeof signal<number>>;
    isCountingDown: ReturnType<typeof signal<boolean>>;
    resendSuccessMessage: ReturnType<typeof signal<string | null>>;
    isPending: ReturnType<typeof signal<boolean>>;
    isFulfilled: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    isCodeComplete: ReturnType<typeof signal<boolean>>;
    isSubmitDisabled: ReturnType<typeof signal<boolean>>;
    isResendDisabled: ReturnType<typeof signal<boolean>>;
    setDigit: ReturnType<typeof vi.fn>;
    pasteDigits: ReturnType<typeof vi.fn>;
    clearDigits: ReturnType<typeof vi.fn>;
    clearError: ReturnType<typeof vi.fn>;
    decrementCooldown: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
    resend: ReturnType<typeof vi.fn>;
  };

  let appStoreMock: {
    preAuthToken: ReturnType<typeof signal<string | null>>;
  };

  beforeEach(async () => {
    storeMock = {
      code: signal<string[]>(['', '', '', '', '', '']),
      attemptsRemaining: signal<number>(5),
      cooldownSeconds: signal<number>(0),
      isCountingDown: signal<boolean>(false),
      resendSuccessMessage: signal<string | null>(null),
      isPending: signal<boolean>(false),
      isFulfilled: signal<boolean>(false),
      error: signal<string | null>(null),
      isCodeComplete: signal<boolean>(false),
      isSubmitDisabled: signal<boolean>(true),
      isResendDisabled: signal<boolean>(false),
      setDigit: vi.fn((index: number, val: string) => {
        const next = [...storeMock.code()];
        next[index] = val;
        storeMock.code.set(next);
      }),
      pasteDigits: vi.fn((pasted: string) => {
        const digits = pasted.replace(/\D/g, '').slice(0, 6);
        const next = ['', '', '', '', '', ''];
        for (let i = 0; i < digits.length; i++) {
          next[i] = digits[i];
        }
        storeMock.code.set(next);
      }),
      clearDigits: vi.fn(() => {
        storeMock.code.set(['', '', '', '', '', '']);
      }),
      clearError: vi.fn(() => {
        storeMock.error.set(null);
      }),
      decrementCooldown: vi.fn(),
      verify: vi.fn(),
      resend: vi.fn(),
    };

    appStoreMock = {
      preAuthToken: signal<string | null>('valid-pre-auth-token'),
    };

    await TestBed.configureTestingModule({
      imports: [VerifyPage],
      providers: [
        provideRouter([]),
        { provide: AppStore, useValue: appStoreMock },
      ],
    })
      .overrideComponent(VerifyPage, {
        set: {
          providers: [{ provide: TwoFactorStore, useValue: storeMock }],
        },
      })
      .compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate');

    fixture = TestBed.createComponent(VerifyPage);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should render 6 segmented inputs', () => {
    const inputs = element.querySelectorAll<HTMLInputElement>('input[data-testid="otp-input"]');
    expect(inputs.length).toBe(6);
  });

  describe('Input Navigation & Auto-Advance', () => {
    it('should set digit and focus next input on numeric input', () => {
      const inputs = element.querySelectorAll<HTMLInputElement>('input[data-testid="otp-input"]');
      const focusSpy = vi.spyOn(inputs[1], 'focus');

      inputs[0].value = '7';
      inputs[0].dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(storeMock.setDigit).toHaveBeenCalledWith(0, '7');
      expect(focusSpy).toHaveBeenCalled();
    });

    it('should navigate back and clear previous digit on Backspace when current input is empty', () => {
      const inputs = element.querySelectorAll<HTMLInputElement>('input[data-testid="otp-input"]');
      const focusSpy = vi.spyOn(inputs[0], 'focus');

      inputs[1].value = '';
      const backspaceEvent = new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true });
      inputs[1].dispatchEvent(backspaceEvent);
      fixture.detectChanges();

      expect(storeMock.setDigit).toHaveBeenCalledWith(0, '');
      expect(focusSpy).toHaveBeenCalled();
    });

    it('should navigate between inputs with ArrowLeft and ArrowRight keys', () => {
      const inputs = element.querySelectorAll<HTMLInputElement>('input[data-testid="otp-input"]');
      const leftFocusSpy = vi.spyOn(inputs[0], 'focus');
      const rightFocusSpy = vi.spyOn(inputs[2], 'focus');

      const arrowLeftEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
      inputs[1].dispatchEvent(arrowLeftEvent);
      expect(leftFocusSpy).toHaveBeenCalled();

      const arrowRightEvent = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
      inputs[1].dispatchEvent(arrowRightEvent);
      expect(rightFocusSpy).toHaveBeenCalled();
    });
  });

  describe('Clipboard Paste Distribution', () => {
    it('should distribute pasted text into boxes and call pasteDigits', () => {
      const inputs = element.querySelectorAll<HTMLInputElement>('input[data-testid="otp-input"]');
      const lastInputFocusSpy = vi.spyOn(inputs[5], 'focus');

      const pasteEvent = new Event('paste', {
        bubbles: true,
        cancelable: true,
      }) as unknown as ClipboardEvent;

      Object.defineProperty(pasteEvent, 'clipboardData', {
        value: {
          getData: vi.fn((format: string) => (format === 'text' ? '987654' : '')),
        },
      });

      inputs[0].dispatchEvent(pasteEvent);
      fixture.detectChanges();

      expect(storeMock.pasteDigits).toHaveBeenCalledWith('987654');
      expect(lastInputFocusSpy).toHaveBeenCalled();
    });
  });

  describe('Verification Submission', () => {
    it('should submit verification with preAuthToken when form is submitted', () => {
      storeMock.isSubmitDisabled.set(false);
      fixture.detectChanges();

      component.handleVerify();

      expect(storeMock.verify).toHaveBeenCalledWith({
        preAuthToken: 'valid-pre-auth-token',
      });
    });

    it('should redirect to /login if preAuthToken is missing on submit', () => {
      appStoreMock.preAuthToken.set(null);
      storeMock.isSubmitDisabled.set(false);
      fixture.detectChanges();

      component.handleVerify();

      expect(storeMock.verify).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
    });

    it('should not submit if isSubmitDisabled is true', () => {
      storeMock.isSubmitDisabled.set(true);
      fixture.detectChanges();

      component.handleVerify();

      expect(storeMock.verify).not.toHaveBeenCalled();
    });
  });

  describe('Resend Action & Cooldown', () => {
    it('should request resend with preAuthToken when resend button is clicked', () => {
      storeMock.isResendDisabled.set(false);
      fixture.detectChanges();

      component.handleResend();

      expect(storeMock.resend).toHaveBeenCalledWith({
        preAuthToken: 'valid-pre-auth-token',
      });
    });

    it('should show cooldown seconds when isCountingDown is true', () => {
      storeMock.isCountingDown.set(true);
      storeMock.cooldownSeconds.set(42);
      fixture.detectChanges();

      const resendBtn = element.querySelector<HTMLButtonElement>('[data-testid="resend-otp-button"]');
      expect(resendBtn?.textContent).toContain('Resend in 42s');
    });

    it('should redirect to /login if preAuthToken is missing on resend', () => {
      appStoreMock.preAuthToken.set(null);
      storeMock.isResendDisabled.set(false);
      fixture.detectChanges();

      component.handleResend();

      expect(storeMock.resend).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
    });
  });

  describe('Error & Feedback Banners', () => {
    it('should display error banner with attempts remaining', () => {
      storeMock.error.set('Invalid authentication code.');
      storeMock.attemptsRemaining.set(3);
      fixture.detectChanges();

      expect(element.textContent).toContain('Invalid authentication code.');
      expect(element.textContent).toContain('Attempts remaining: 3');
    });

    it('should display account lockout message when attemptsRemaining is 0', () => {
      storeMock.error.set('Account temporarily locked.');
      storeMock.attemptsRemaining.set(0);
      fixture.detectChanges();

      expect(element.textContent).toContain('Account locked out due to excessive failed attempts.');
    });

    it('should display success banner when resendSuccessMessage is present', () => {
      storeMock.resendSuccessMessage.set('A new verification code has been dispatched.');
      fixture.detectChanges();

      expect(element.textContent).toContain('A new verification code has been dispatched.');
    });
  });
});

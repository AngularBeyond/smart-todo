import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { filter, interval } from 'rxjs';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideCircleAlert,
  LucideLoader2,
  LucideRefreshCw,
  LucideShieldCheck,
  LucideSparkles,
  LucideX,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { AppStore } from '@core';
import { TwoFactorStore } from '../../store/two-factor.store';

@Component({
  selector: 'app-verify-page',
  imports: [
    RouterLink,
    LucideSparkles,
    LucideCheck,
    LucideShieldCheck,
    LucideCircleAlert,
    LucideLoader2,
    LucideArrowRight,
    LucideArrowLeft,
    LucideRefreshCw,
    LucideX,
    HlmButton,
    HlmAlertImports,
  ],
  providers: [TwoFactorStore],
  styleUrl: './verify-page.scss',
  templateUrl: './verify-page.html',
})
export class VerifyPage implements AfterViewInit {
  protected readonly store = inject(TwoFactorStore);
  protected readonly appStore = inject(AppStore);
  private readonly router = inject(Router);

  readonly otpInputs = viewChildren<ElementRef<HTMLInputElement>>('otpInput');

  readonly features = [
    'Proactive task prioritization & breakdown',
    'AG-UI contextual agent presence in Angular',
    'Safe A2UI action dispatching & rollbacks',
  ];

  constructor() {
    interval(1000)
      .pipe(
        filter(() => this.store.isCountingDown()),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.store.decrementCooldown();
      });
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.focusInput(0);
    });
  }

  focusInput(index: number): void {
    const inputs = this.otpInputs();
    if (inputs && inputs[index]) {
      inputs[index].nativeElement.focus();
      inputs[index].nativeElement.select();
    }
  }

  onInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    const digit = value.replace(/\D/g, '').slice(-1);

    this.store.setDigit(index, digit);
    input.value = digit;

    if (digit && index < 5) {
      this.focusInput(index + 1);
    }
  }

  onKeyDown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Backspace') {
      const currentVal = this.store.code()[index];
      if (!currentVal && index > 0) {
        event.preventDefault();
        this.store.setDigit(index - 1, '');
        const inputs = this.otpInputs();
        if (inputs && inputs[index - 1]) {
          inputs[index - 1].nativeElement.value = '';
        }
        this.focusInput(index - 1);
      } else if (currentVal) {
        this.store.setDigit(index, '');
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      this.focusInput(index - 1);
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      this.focusInput(index + 1);
    }
  }

  onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const pastedData = event.clipboardData?.getData('text') ?? '';
    const digits = pastedData.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;

    this.store.pasteDigits(digits);

    const inputs = this.otpInputs();
    inputs.forEach((inputRef, i) => {
      inputRef.nativeElement.value = this.store.code()[i] || '';
    });

    const nextIndex = Math.min(digits.length, 5);
    this.focusInput(nextIndex);
  }

  handleVerify(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    if (this.store.isSubmitDisabled()) {
      return;
    }
    const preAuthToken = this.appStore.preAuthToken();
    if (!preAuthToken) {
      void this.router.navigate(['/login']);
      return;
    }
    this.store.verify({ preAuthToken });
  }

  handleResend(): void {
    if (this.store.isResendDisabled()) {
      return;
    }
    const preAuthToken = this.appStore.preAuthToken();
    if (!preAuthToken) {
      void this.router.navigate(['/login']);
      return;
    }
    this.store.resend({ preAuthToken });
  }
}

import { Component, inject, signal } from '@angular/core';
import { LucideCircleAlert, LucideLoader2, LucideSend, LucideX } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { AppStore, ToastService, VerificationService } from '@core';

@Component({
  selector: 'app-unverified-email-banner',
  imports: [
    LucideCircleAlert,
    LucideLoader2,
    LucideSend,
    LucideX,
    HlmButton,
  ],
  styleUrl: './unverified-email-banner.scss',
  templateUrl: './unverified-email-banner.html',
})
export class UnverifiedEmailBannerComponent {
  protected readonly appStore = inject(AppStore);
  private readonly verificationService = inject(VerificationService);
  private readonly toastService = inject(ToastService);

  readonly isResending = signal(false);
  readonly cooldown = signal(false);

  resendVerification(): void {
    const email = this.appStore.profile()?.email;
    if (!email || this.isResending() || this.cooldown()) {
      return;
    }

    this.isResending.set(true);

    this.verificationService.resendVerification(email).subscribe({
      next: (res) => {
        this.isResending.set(false);
        this.cooldown.set(true);
        this.toastService.success(
          res.data?.message || 'Verification email sent! Please check your inbox.',
        );
        setTimeout(() => this.cooldown.set(false), 60000);
      },
      error: (err) => {
        this.isResending.set(false);
        const msg = err.error?.message || 'Failed to resend verification email. Please try again.';
        this.toastService.error(msg);
      },
    });
  }

  dismiss(): void {
    this.appStore.dismissVerificationBanner();
  }
}

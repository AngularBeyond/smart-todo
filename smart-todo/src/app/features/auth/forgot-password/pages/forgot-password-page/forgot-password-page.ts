import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideSparkles,
  LucideCheck,
  LucideMailCheck,
  LucideCircleAlert,
  LucideLoader2,
  LucideArrowRight,
  LucideX,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { ForgotPasswordStore } from '../../store/forgot-password.store';

@Component({
  selector: 'app-forgot-password-page',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideSparkles,
    LucideCheck,
    LucideMailCheck,
    LucideCircleAlert,
    LucideLoader2,
    LucideArrowRight,
    LucideX,
    HlmButton,
    HlmInput,
    HlmAlertImports,
  ],
  providers: [ForgotPasswordStore],
  styleUrl: './forgot-password-page.scss',
  templateUrl: './forgot-password-page.html',
})
export class ForgotPasswordPage {
  protected readonly store = inject(ForgotPasswordStore);

  readonly forgotPasswordForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  readonly features = [
    'Proactive task prioritization & breakdown',
    'AG-UI contextual agent presence in Angular',
    'Safe A2UI action dispatching & rollbacks',
  ];

  handleSubmit(): void {
    if (this.forgotPasswordForm.invalid) {
      this.forgotPasswordForm.markAllAsTouched();
      return;
    }
    const val = this.forgotPasswordForm.getRawValue();
    this.store.requestReset(val.email.trim().toLowerCase());
  }
}

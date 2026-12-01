import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideSparkles,
  LucideCheck,
  LucideCircleCheck,
  LucideCircleAlert,
  LucideLoader2,
  LucideArrowRight,
  LucideX,
  LucideEye,
  LucideEyeOff,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { PasswordStrengthMeterComponent } from '@ui';
import { ResetPasswordStore } from '../../store/reset-password.store';
import { calculatePasswordStrength } from '../../pure-functions/password-strength';

@Component({
  selector: 'app-reset-password-page',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideSparkles,
    LucideCheck,
    LucideCircleCheck,
    LucideCircleAlert,
    LucideLoader2,
    LucideArrowRight,
    LucideX,
    LucideEye,
    LucideEyeOff,
    HlmButton,
    HlmInput,
    HlmAlertImports,
    PasswordStrengthMeterComponent,
  ],
  providers: [ResetPasswordStore],
  styleUrl: './reset-password-page.scss',
  templateUrl: './reset-password-page.html',
})
export class ResetPasswordPage {
  protected readonly store = inject(ResetPasswordStore);
  private readonly route = inject(ActivatedRoute);

  readonly passwordControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(8)],
  });

  readonly confirmPasswordControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });

  readonly resetPasswordForm = new FormGroup(
    {
      password: this.passwordControl,
      confirmPassword: this.confirmPasswordControl,
    },
    {
      validators: (group) => {
        const pass = group.get('password')?.value;
        const confirm = group.get('confirmPassword')?.value;
        return pass && confirm && pass !== confirm ? { passwordMismatch: true } : null;
      },
    },
  );

  protected readonly passwordValue = toSignal(this.passwordControl.valueChanges, {
    initialValue: '',
  });

  readonly strength = computed(() => calculatePasswordStrength(this.passwordValue()));

  readonly features = [
    'Proactive task prioritization & breakdown',
    'AG-UI contextual agent presence in Angular',
    'Safe A2UI action dispatching & rollbacks',
  ];

  constructor() {
    const token = this.route.snapshot.queryParamMap.get('token');
    this.store.setToken(token);
  }

  handleSubmit(): void {
    if (this.resetPasswordForm.invalid) {
      this.resetPasswordForm.markAllAsTouched();
      return;
    }
    const token = this.store.token();
    if (!token) {
      return;
    }
    this.store.resetPassword({
      token,
      newPassword: this.passwordControl.value,
    });
  }
}

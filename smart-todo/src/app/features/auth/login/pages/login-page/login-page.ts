import { Component, computed, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideSparkles,
  LucideCheck,
  LucideEye,
  LucideEyeOff,
  LucideArrowRight,
  LucideCircleAlert,
  LucideX,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { LoginStore } from '../../store/login.store';

@Component({
  selector: 'app-login-page',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideSparkles,
    LucideCheck,
    LucideEye,
    LucideEyeOff,
    LucideArrowRight,
    LucideCircleAlert,
    LucideX,
    HlmButton,
    HlmInput,
    HlmAlertImports,
  ],
  providers: [LoginStore],
  styleUrl: './login-page.scss',
  templateUrl: './login-page.html',
})
export class LoginPage {
  protected readonly store = inject(LoginStore);

  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly features = [
    'Proactive task prioritization & breakdown',
    'AG-UI contextual agent presence in Angular',
    'Safe A2UI action dispatching & rollbacks',
  ];

  readonly attemptSteps = computed(() =>
    Array.from({ length: this.store.maxAttempts() }, (_, i) => i + 1),
  );

  readonly failedAttempts = computed(() => {
    const remaining = this.store.attemptsRemaining();
    if (remaining === null) return 0;
    return Math.max(0, this.store.maxAttempts() - remaining);
  });

  handleSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const val = this.loginForm.getRawValue();
    this.store.login({
      email: val.email.trim().toLowerCase(),
      password: val.password,
    });
  }
}


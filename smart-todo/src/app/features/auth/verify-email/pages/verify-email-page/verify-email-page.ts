import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideSparkles,
  LucideCheck,
  LucideCircleAlert,
  LucideLoader2,
  LucideArrowRight,
} from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { AppStore } from '@core';
import { VerifyEmailStore } from '../../store/verify-email.store';

@Component({
  selector: 'app-verify-email-page',
  imports: [
    RouterLink,
    LucideSparkles,
    LucideCheck,
    LucideCircleAlert,
    LucideLoader2,
    LucideArrowRight,
    HlmButton,
    HlmAlertImports,
  ],
  providers: [VerifyEmailStore],
  styleUrl: './verify-email-page.scss',
  templateUrl: './verify-email-page.html',
})
export class VerifyEmailPageComponent implements OnInit {
  protected readonly store = inject(VerifyEmailStore);
  protected readonly appStore = inject(AppStore);
  private readonly route = inject(ActivatedRoute);

  readonly features = [
    'Proactive task prioritization & breakdown',
    'AG-UI contextual agent presence in Angular',
    'Safe A2UI action dispatching & rollbacks',
  ];

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (token) {
      this.store.verify(token);
    } else {
      this.store.verify('');
    }
  }

  retryVerification(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (token) {
      this.store.verify(token);
    }
  }
}

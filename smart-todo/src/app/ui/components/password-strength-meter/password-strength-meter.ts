import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { calculatePasswordStrength } from './password-strength';

@Component({
  selector: 'app-password-strength-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (password()) {
      <div class="mt-1 space-y-2" data-testid="password-strength-meter">
        <div class="flex items-center justify-between text-xs">
          <span class="text-muted-foreground">Password strength:</span>
          <span
            class="font-medium"
            [class.text-emerald-500]="strength().score >= 4"
            [class.text-destructive]="strength().score <= 1"
          >
            {{ strength().label }}
          </span>
        </div>
        <div class="grid h-1.5 grid-cols-4 gap-1.5" aria-hidden="true">
          @for (level of levels; track level) {
            <div
              class="h-full rounded-full transition-colors duration-200"
              [class]="strength().score >= level ? strength().colorClass : 'bg-muted'"
            ></div>
          }
        </div>
      </div>
    }
  `,
})
export class PasswordStrengthMeterComponent {
  readonly password = input<string>('');
  protected readonly levels = [1, 2, 3, 4] as const;
  readonly strength = computed(() => calculatePasswordStrength(this.password()));
}

import { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class TwoFactorPage extends BasePage {
  readonly otpInputs: Locator;
  readonly submitButton: Locator;
  readonly resendButton: Locator;
  readonly errorAlert: Locator;
  readonly successAlert: Locator;
  readonly backToSignInLink: Locator;

  constructor(page: Page) {
    super(page);

    this.otpInputs = page.locator('input[data-testid="otp-input"]');
    this.submitButton = page.locator('button[data-testid="verify-submit-button"]');
    this.resendButton = page.locator('button[data-testid="resend-otp-button"]');
    this.errorAlert = page.locator('[hlmAlert][variant="destructive"]');
    this.successAlert = page.locator('[hlmAlert]:not([variant="destructive"])');
    this.backToSignInLink = page.getByRole('link', { name: /Back to sign in/i });
  }

  async goto(): Promise<void> {
    await super.goto('/verify');
  }

  async enterDigit(index: number, digit: string): Promise<void> {
    const input = this.otpInputs.nth(index);
    await input.fill(digit);
  }

  async fillCode(code: string): Promise<void> {
    const digits = code.split('').slice(0, 6);
    for (let i = 0; i < digits.length; i++) {
      await this.otpInputs.nth(i).fill(digits[i]);
    }
  }

  async verify(code: string): Promise<void> {
    await this.fillCode(code);
    await this.submitButton.click();
  }
}

import { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class ForgotPasswordPage extends BasePage {
  readonly emailInput: Locator;
  readonly submitButton: Locator;
  readonly errorAlert: Locator;
  readonly confirmationHeading: Locator;
  readonly confirmationCard: Locator;
  readonly backToSignInLink: Locator;
  readonly tryAnotherAddressButton: Locator;

  constructor(page: Page) {
    super(page);

    this.emailInput = page.locator('#email');
    this.submitButton = page.getByRole('button', { name: /Send reset link|Sending reset link/i });
    this.errorAlert = page.locator('[hlmAlert]');
    this.confirmationHeading = page.getByRole('heading', { name: 'Check your email' });
    this.confirmationCard = page.locator('div.border.border-border:has(h2:has-text("Check your email"))');
    this.backToSignInLink = page.getByRole('link', { name: /Back to sign in/i });
    this.tryAnotherAddressButton = page.getByRole('button', { name: /Try another address/i });
  }

  async goto(): Promise<void> {
    await super.goto('/forgot-password');
  }

  async requestReset(email: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.submitButton.click();
  }
}

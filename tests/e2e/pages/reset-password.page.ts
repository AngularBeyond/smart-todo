import { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class ResetPasswordPage extends BasePage {
  readonly newPasswordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly submitButton: Locator;
  readonly strengthLabel: Locator;
  readonly errorAlert: Locator;
  readonly invalidTokenHeading: Locator;
  readonly requestNewLinkButton: Locator;
  readonly successHeading: Locator;
  readonly signInWithNewPasswordLink: Locator;

  constructor(page: Page) {
    super(page);

    this.newPasswordInput = page.locator('#password');
    this.confirmPasswordInput = page.locator('#confirmPassword');
    this.submitButton = page.getByRole('button', { name: /Update password|Resetting password/i });
    this.strengthLabel = page.locator('span.font-medium');
    this.errorAlert = page.locator('[hlmAlert]');
    this.invalidTokenHeading = page.getByRole('heading', { name: 'Invalid or missing token' });
    this.requestNewLinkButton = page.getByRole('link', { name: 'Request new reset link' });
    this.successHeading = page.getByRole('heading', { name: 'Password reset successful' });
    this.signInWithNewPasswordLink = page.getByRole('link', { name: /Sign in with new password/i });
  }

  async gotoWithToken(token: string): Promise<void> {
    await this.goto(`/reset-password?token=${encodeURIComponent(token)}`);
  }

  async gotoWithoutToken(): Promise<void> {
    await this.goto('/reset-password');
  }

  async resetPassword(newPassword: string, confirmPassword?: string): Promise<void> {
    await this.newPasswordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(confirmPassword !== undefined ? confirmPassword : newPassword);
    await this.submitButton.click();
  }
}

import { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class VerifyEmailPage extends BasePage {
  readonly loadingHeading: Locator;
  readonly successHeading: Locator;
  readonly errorHeading: Locator;
  readonly successMessage: Locator;
  readonly errorMessage: Locator;

  readonly goToTasksLink: Locator;
  readonly continueToSignInLink: Locator;
  readonly returnToTasksLink: Locator;
  readonly backToSignInLink: Locator;
  readonly createAccountLink: Locator;

  constructor(page: Page) {
    super(page);

    this.loadingHeading = page.getByRole('heading', { name: 'Verifying your email' });
    this.successHeading = page.getByRole('heading', { name: 'Email verified!' });
    this.errorHeading = page.getByRole('heading', { name: 'Verification failed' });

    this.successMessage = page.locator('section p.text-sm.text-muted-foreground');
    this.errorMessage = page.locator('section p.text-sm.text-muted-foreground');

    this.goToTasksLink = page.getByRole('link', { name: 'Go to My Tasks' });
    this.continueToSignInLink = page.getByRole('link', { name: 'Continue to Sign In' });
    this.returnToTasksLink = page.getByRole('link', { name: 'Return to Tasks' });
    this.backToSignInLink = page.getByRole('link', { name: 'Back to Sign In' });
    this.createAccountLink = page.getByRole('link', { name: 'Create a New Account' });
  }

  async gotoWithToken(token: string): Promise<void> {
    await this.goto(`/verify-email?token=${encodeURIComponent(token)}`);
  }

  async gotoWithoutToken(): Promise<void> {
    await this.goto('/verify-email');
  }
}

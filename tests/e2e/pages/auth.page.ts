import { Locator, Page } from '@playwright/test';
import { BasePage } from './base.page';
import { TwoFactorPage } from './two-factor.page';
import { TestUser } from '../fixtures/test-data';
import { createPendingVerificationToken, createTwoFactorCodeForUser } from '../fixtures/db';

export class AuthPage extends BasePage {
  // Login Locators
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginSubmitButton: Locator;
  readonly loginResendVerificationButton: Locator;
  readonly registerSubmitButton: Locator;
  readonly alertBanner: Locator;
  readonly alertDescription: Locator;

  // Register Locators
  readonly nameInput: Locator;
  readonly lastNameInput: Locator;
  readonly createAccountLink: Locator;
  readonly signInLink: Locator;
  readonly registerConfirmationCard: Locator;
  readonly checkEmailHeading: Locator;
  readonly resendVerificationButton: Locator;
  readonly useAnotherEmailButton: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.locator('#email');
    this.passwordInput = page.locator('#password');
    this.nameInput = page.locator('#name');
    this.lastNameInput = page.locator('#lastName');
    this.loginSubmitButton = page.locator('form button[type="submit"]');
    this.loginResendVerificationButton = page.locator('[data-testid="login-resend-verification-button"]');
    this.registerSubmitButton = page.locator('form button[type="submit"]');
    this.alertBanner = page.locator('[hlmAlert]');
    this.alertDescription = page.locator('[hlmAlertDescription]');
    this.createAccountLink = page.locator('a[routerLink="/signup"]');
    this.signInLink = page.locator('a[routerLink="/login"]');
    this.registerConfirmationCard = page.locator('[data-testid="register-confirmation-card"]');
    this.checkEmailHeading = page.getByRole('heading', { name: 'Check your email' });
    this.resendVerificationButton = page.locator('[data-testid="resend-verification-button"]');
    this.useAnotherEmailButton = page.getByRole('button', { name: 'Used the wrong email? Try another address' });
  }

  async gotoLogin(): Promise<void> {
    await this.goto('/login');
  }

  async gotoRegister(): Promise<void> {
    await this.goto('/signup');
  }

  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.loginSubmitButton.click();
  }

  async loginWithTwoFactor(email: string, password: string, code = '123456'): Promise<string> {
    await this.login(email, password);
    await this.page.waitForURL(/\/verify/);
    const otpCode = await createTwoFactorCodeForUser(email, code);
    const twoFactorPage = new TwoFactorPage(this.page);
    const verifyPromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/verify-2fa') && res.request().method() === 'POST',
    );
    await twoFactorPage.verify(otpCode);
    const verifyRes = await verifyPromise;
    const verifyJson = await verifyRes.json();
    await this.page.waitForURL(/\/(\?.*)?$/);
    return verifyJson.data.accessToken as string;
  }

  async register(user: TestUser): Promise<void> {
    await this.nameInput.fill(user.name);
    await this.lastNameInput.fill(user.lastName);
    await this.emailInput.fill(user.email);
    await this.passwordInput.fill(user.password);
    await this.registerSubmitButton.click();
  }

  async registerAndAuthenticate(user: TestUser): Promise<string> {
    await this.gotoRegister();
    await this.register(user);
    await this.checkEmailHeading.waitFor({ state: 'visible' });

    const rawToken = await createPendingVerificationToken(user.email);
    await this.goto(`/verify-email?token=${encodeURIComponent(rawToken)}`);
    await this.page.getByRole('heading', { name: 'Email verified!' }).waitFor({ state: 'visible' });

    await this.gotoLogin();
    return this.loginWithTwoFactor(user.email, user.password);
  }
}

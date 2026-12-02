import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { VerifyEmailPage } from '../../pages/verify-email.page';
import { TwoFactorPage } from '../../pages/two-factor.page';
import { generateUser } from '../../fixtures/test-data';
import {
  createPendingVerificationToken,
  createTwoFactorCodeForUser,
  getUserVerificationStatus,
  closeE2EDb,
} from '../../fixtures/db';

test.describe('Email Verification & Account Security E2E', () => {
  test.afterAll(async () => {
    await closeE2EDb();
  });

  test('completes full signup -> Check your email -> /verify-email -> /login -> default 2FA -> dashboard', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const verifyPage = new VerifyEmailPage(page);
    const twoFactorPage = new TwoFactorPage(page);
    const user = generateUser('verify_full_flow');

    // 1. Register on /signup -> Check your email card
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(authPage.checkEmailHeading).toBeVisible();

    // 2. Seed a known verification token on PendingRegistration
    const rawToken = await createPendingVerificationToken(user.email);

    // 3. Visit /verify-email?token=... -> Email verified!
    await verifyPage.gotoWithToken(rawToken);
    await expect(verifyPage.successHeading).toBeVisible();
    await expect(verifyPage.successMessage).toContainText('Email verified successfully');

    // 4. DB state: user is now created with isEmailVerified = true
    const verifiedStatus = await getUserVerificationStatus(user.email);
    expect(verifiedStatus).toBe(true);

    // 5. Click Continue to Sign In -> /login -> default 2FA -> /verify
    await verifyPage.continueToSignInLink.click();
    await expect(page).toHaveURL(/\/login/);
    await authPage.login(user.email, user.password);
    await expect(page).toHaveURL(/\/verify$/);

    // 6. Complete 2FA verification -> lands on dashboard with seeded "My Tasks"
    const otpCode = await createTwoFactorCodeForUser(user.email, '123456');
    await twoFactorPage.verify(otpCode);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await expect(page.locator('app-list-header h1, h1')).toContainText('My Tasks');
    await expect(page.locator('app-todo-item-row')).toHaveCount(4);
    await expect(page.locator('app-completed-section [hlmBadge]')).toHaveText('1');
    await expect(page.getByText('1/5')).toBeVisible();
  });

  test('blocks unverified email login with error banner and allows inline resend verification email', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('unverified_login');

    // 1. Register pending user (not yet verified)
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(authPage.checkEmailHeading).toBeVisible();

    // 2. Attempt login with valid credentials before verifying email
    await authPage.gotoLogin();
    await authPage.login(user.email, user.password);

    // 3. Should stay on /login and display unverified alert + inline resend button
    await expect(page).toHaveURL(/\/login/);
    await expect(authPage.alertBanner).toBeVisible();
    await expect(authPage.alertBanner).toContainText('Email not verified');
    await expect(authPage.loginResendVerificationButton).toBeVisible();

    // 4. Click inline resend verification email
    await authPage.loginResendVerificationButton.click();
    await expect(authPage.alertBanner).toContainText(/sent|verification/i);
  });

  test('displays verification error when token is missing', async ({ page }) => {
    const verifyPage = new VerifyEmailPage(page);

    await verifyPage.gotoWithoutToken();

    // Should render error state
    await expect(verifyPage.errorHeading).toBeVisible();
    await expect(verifyPage.errorMessage).toContainText('No verification token provided');
    await expect(verifyPage.backToSignInLink).toBeVisible();
    await expect(verifyPage.createAccountLink).toBeVisible();

    // Clicking back to sign in navigates to /login
    await verifyPage.backToSignInLink.click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('displays verification error when token is invalid or expired', async ({ page }) => {
    const verifyPage = new VerifyEmailPage(page);

    await verifyPage.gotoWithToken('invalid-or-expired-token-12345');

    // Should render error state
    await expect(verifyPage.errorHeading).toBeVisible();
    await expect(verifyPage.errorMessage).toContainText('Invalid or expired verification token');
    await expect(verifyPage.createAccountLink).toBeVisible();
  });
});

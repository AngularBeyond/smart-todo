import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { VerifyEmailPage } from '../../pages/verify-email.page';
import { generateUser } from '../../fixtures/test-data';
import { createVerificationTokenForUser, getUserVerificationStatus, closeE2EDb } from '../../fixtures/db';

test.describe('Email Verification & Account Security E2E', () => {
  test.afterAll(async () => {
    await closeE2EDb();
  });

  test('displays unverified banner on dashboard after user registration', async ({ page }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('unverified_banner');

    await authPage.gotoRegister();
    await authPage.register(user);

    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // Unverified email banner should be visible
    await expect(authPage.unverifiedBanner).toBeVisible();
    await expect(authPage.unverifiedBanner).toContainText('Please verify your email address');
    await expect(authPage.resendVerificationButton).toBeVisible();
    await expect(authPage.resendVerificationButton).toBeEnabled();
  });

  test('triggers resend verification email with cooldown feedback', async ({ page }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('resend_verification');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // Click Resend Email button
    await authPage.resendVerificationButton.click();

    // Button should transition into cooldown state
    await expect(authPage.unverifiedBanner.locator('button:has-text("Sent! (Wait 60s)")')).toBeVisible();
    await expect(authPage.unverifiedBanner.locator('button:has-text("Sent! (Wait 60s)")')).toBeDisabled();
  });

  test('dismisses the unverified email banner upon user action', async ({ page }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('dismiss_banner');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await expect(authPage.unverifiedBanner).toBeVisible();

    // Click dismiss button
    await authPage.dismissBannerButton.click();

    // Banner should disappear
    await expect(authPage.unverifiedBanner).not.toBeVisible();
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

  test('successfully verifies email with valid token and hides banner from workspace', async ({ page }) => {
    const authPage = new AuthPage(page);
    const verifyPage = new VerifyEmailPage(page);
    const user = generateUser('verify_success');

    // 1. Register a new user
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);
    await expect(authPage.unverifiedBanner).toBeVisible();

    // 2. Initial DB state: isEmailVerified must be false
    const initialStatus = await getUserVerificationStatus(user.email);
    expect(initialStatus).toBe(false);

    // 3. Issue a fresh verification token in the test database
    const rawToken = await createVerificationTokenForUser(user.email);

    // 4. Navigate to verification URL with valid token
    await verifyPage.gotoWithToken(rawToken);

    // 5. Verification status card should display success state
    await expect(verifyPage.successHeading).toBeVisible();
    await expect(verifyPage.successMessage).toContainText('Email verified successfully');

    // 6. DB state: isEmailVerified must now be true
    const verifiedStatus = await getUserVerificationStatus(user.email);
    expect(verifiedStatus).toBe(true);

    // 7. Follow completion action to return to dashboard
    if (await verifyPage.goToTasksLink.isVisible()) {
      await verifyPage.goToTasksLink.click();
    } else {
      await verifyPage.continueToSignInLink.click();
      await page.waitForURL(/\/login/);
      await authPage.login(user.email, user.password);
    }
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // 8. The unverified email banner must no longer be present
    await expect(authPage.unverifiedBanner).not.toBeVisible();
  });
});

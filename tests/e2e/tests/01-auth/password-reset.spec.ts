import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { ForgotPasswordPage } from '../../pages/forgot-password.page';
import { ResetPasswordPage } from '../../pages/reset-password.page';
import { generateUser } from '../../fixtures/test-data';
import { createPasswordResetTokenForUser, closeE2EDb } from '../../fixtures/db';

test.describe('Self-Service Forgot Password & Reset E2E', () => {
  test.afterAll(async () => {
    await closeE2EDb();
  });

  test('displays confirmation card on forgot password submission for existing user', async ({ page }) => {
    const authPage = new AuthPage(page);
    const forgotPage = new ForgotPasswordPage(page);
    const user = generateUser('forgot_user');

    // 1. Register a user so they exist in the database
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // 2. Navigate to forgot password page
    await forgotPage.goto();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // 3. Submit password reset request
    await forgotPage.requestReset(user.email);

    // 4. Confirmation card should appear with user's email
    await expect(forgotPage.confirmationHeading).toBeVisible();
    await expect(forgotPage.confirmationCard).toContainText(user.email);
    await expect(forgotPage.backToSignInLink).toBeVisible();
  });

  test('displays generic confirmation card for non-existent email (timing-attack protection)', async ({ page }) => {
    const forgotPage = new ForgotPasswordPage(page);
    const nonExistentEmail = `unknown_agent_${Date.now()}@example.com`;

    await forgotPage.goto();
    await forgotPage.requestReset(nonExistentEmail);

    // Timing-attack safe generic response
    await expect(forgotPage.confirmationHeading).toBeVisible();
    await expect(forgotPage.confirmationCard).toContainText(nonExistentEmail);
  });

  test('shows invalid/missing token warning when navigating to /reset-password without a token', async ({ page }) => {
    const resetPage = new ResetPasswordPage(page);

    await resetPage.gotoWithoutToken();

    await expect(resetPage.invalidTokenHeading).toBeVisible();
    await expect(resetPage.requestNewLinkButton).toBeVisible();

    await resetPage.requestNewLinkButton.click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });

  test('successfully resets password with valid token and logs in with new credentials', async ({ page }) => {
    const authPage = new AuthPage(page);
    const resetPage = new ResetPasswordPage(page);
    const user = generateUser('pwd_reset_flow');
    const oldPassword = user.password;
    const newPassword = 'NewSecretPassword999!';

    // 1. Register user
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // 2. Create password reset token in test database
    const token = await createPasswordResetTokenForUser(user.email);

    // 3. Navigate to reset password page with token
    await resetPage.gotoWithToken(token);
    await expect(resetPage.newPasswordInput).toBeVisible();

    // 4. Type new password and observe strength indicator
    await resetPage.newPasswordInput.fill(newPassword);
    await expect(resetPage.strengthLabel).toBeVisible();

    // 5. Confirm password and submit
    await resetPage.confirmPasswordInput.fill(newPassword);
    await resetPage.submitButton.click();

    // 6. Success state card appears
    await expect(resetPage.successHeading).toBeVisible();

    // 7. Click sign in with new password
    await resetPage.signInWithNewPasswordLink.click();
    await expect(page).toHaveURL(/\/login$/);

    // 8. Attempt login with old password -> should fail
    await authPage.login(user.email, oldPassword);
    await expect(authPage.alertBanner).toBeVisible();

    // 9. Login with new password -> should succeed
    await authPage.login(user.email, newPassword);
    await expect(page).toHaveURL(/\/(\?.*)?$/);
  });

  test('rejects expired reset token with error alert', async ({ page }) => {
    const authPage = new AuthPage(page);
    const resetPage = new ResetPasswordPage(page);
    const user = generateUser('expired_pwd_reset');

    // 1. Register user
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // 2. Create expired password reset token
    const expiredToken = await createPasswordResetTokenForUser(user.email, true);

    // 3. Navigate to reset password page with expired token
    await resetPage.gotoWithToken(expiredToken);

    // 4. Try to submit a new password
    await resetPage.resetPassword('NewValidPassword123!');

    // 5. Error alert should be visible
    await expect(resetPage.errorAlert).toBeVisible();
    await expect(resetPage.errorAlert).toContainText(/expired|invalid/i);
  });
});

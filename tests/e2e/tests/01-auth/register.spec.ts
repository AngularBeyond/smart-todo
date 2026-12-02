import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { generateUser } from '../../fixtures/test-data';
import { getPendingRegistration, closeE2EDb } from '../../fixtures/db';

test.describe('Registration & Pre-Verification E2E', () => {
  test.afterAll(async () => {
    await closeE2EDb();
  });

  test('displays "Create account" CTA, creates pending registration, and shows "Check your email" card', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('reg_pending');

    await authPage.gotoRegister();
    await expect(authPage.registerSubmitButton).toContainText('Create account');

    await authPage.register(user);

    // Confirmation card should appear instead of immediate workspace redirect
    await expect(page).toHaveURL(/\/signup/);
    await expect(authPage.registerConfirmationCard).toBeVisible();
    await expect(authPage.checkEmailHeading).toBeVisible();
    await expect(authPage.registerConfirmationCard).toContainText(user.email);
    await expect(authPage.resendVerificationButton).toBeVisible();

    const pending = await getPendingRegistration(user.email);
    expect(pending).not.toBeNull();
    expect(pending?.attempts).toBe(1);
  });

  test('re-registering with same unverified email overwrites pending data, rotates token, and enforces 3-attempt 5-minute 429 cooldown', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('reg_cooldown');

    // Attempt 1
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(authPage.checkEmailHeading).toBeVisible();

    const firstPending = await getPendingRegistration(user.email);
    expect(firstPending).not.toBeNull();
    expect(firstPending?.attempts).toBe(1);

    // Attempt 2: re-register with updated name and same email
    await authPage.useAnotherEmailButton.click();
    await authPage.register({ ...user, name: 'UpdatedName' });
    await expect(authPage.checkEmailHeading).toBeVisible();

    const secondPending = await getPendingRegistration(user.email);
    expect(secondPending).not.toBeNull();
    expect(secondPending?.name).toBe('UpdatedName');
    expect(secondPending?.tokenHash).not.toBe(firstPending?.tokenHash);
    expect(secondPending?.attempts).toBe(2);

    // Attempt 3
    await authPage.useAnotherEmailButton.click();
    await authPage.register({ ...user, name: 'ThirdAttempt' });
    await expect(authPage.checkEmailHeading).toBeVisible();

    const thirdPending = await getPendingRegistration(user.email);
    expect(thirdPending?.attempts).toBe(3);
    expect(thirdPending?.cooldownUntil).not.toBeNull();

    // Attempt 4: exceeds 3 attempts -> blocked with 429 cooldown alert
    await authPage.useAnotherEmailButton.click();
    await authPage.register({ ...user, name: 'FourthAttempt' });

    await expect(authPage.alertBanner).toBeVisible();
    await expect(authPage.alertDescription).toContainText(/wait|cooldown|too many/i);
  });

  test('rejects duplicate verified email registration with a 409 Conflict alert banner', async ({ page, context }) => {
    const authPage = new AuthPage(page);
    const user = generateUser('duplicate');

    // Register, verify email, and authenticate first user
    await authPage.registerAndAuthenticate(user);

    // Create a new browser tab/page without cookies to attempt duplicate registration
    const newPage = await context.newPage();
    const newAuthPage = new AuthPage(newPage);

    await newAuthPage.gotoRegister();
    await newAuthPage.register(user);

    // Should stay on signup and show error banner
    await expect(newPage).toHaveURL(/\/signup/);
    await expect(newAuthPage.alertBanner).toBeVisible();
    await expect(newAuthPage.alertDescription).toContainText('An account with this email already exists.');

    await newPage.close();
  });

  test('disables register button when required fields are empty', async ({ page }) => {
    const authPage = new AuthPage(page);
    await authPage.gotoRegister();

    // Form button should be disabled initially
    await expect(authPage.registerSubmitButton).toBeDisabled();

    // Fill only name
    await authPage.nameInput.fill('Alex');
    await expect(authPage.registerSubmitButton).toBeDisabled();

    // Fill invalid email
    await authPage.emailInput.fill('invalid-email');
    await expect(authPage.registerSubmitButton).toBeDisabled();

    // Fill short password (< 8 chars)
    await authPage.passwordInput.fill('short');
    await expect(authPage.registerSubmitButton).toBeDisabled();
  });
});

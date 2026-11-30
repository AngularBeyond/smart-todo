import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { TwoFactorPage } from '../../pages/two-factor.page';
import { generateUser } from '../../fixtures/test-data';
import {
  setTwoFactorForUser,
  createTwoFactorCodeForUser,
  expireTwoFactorCooldownForUser,
  closeE2EDb,
} from '../../fixtures/db';

test.describe('Two-Factor Authentication (2FA) E2E', () => {
  test.afterAll(async () => {
    await closeE2EDb();
  });

  test('twoFactorPendingGuard redirects to /login when navigating directly to /verify without session', async ({
    page,
  }) => {
    const twoFactorPage = new TwoFactorPage(page);
    await twoFactorPage.goto();

    await expect(page).toHaveURL(/\/login$/);
  });

  test('redirects 2FA-enabled user to /verify on login and completes authentication with valid OTP', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const twoFactorPage = new TwoFactorPage(page);
    const user = generateUser('2fa_user');

    // 1. Register a user in the test database
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // 2. Enable 2FA on the user and logout
    await setTwoFactorForUser(user.email, true);
    await authPage.logout();
    await expect(page).toHaveURL(/\/login$/);

    // 3. User logs in with email and password -> redirected to /verify
    await authPage.login(user.email, user.password);
    await expect(page).toHaveURL(/\/verify$/);

    // 4. Verify segmented inputs are visible and empty
    await expect(twoFactorPage.otpInputs).toHaveCount(6);
    await expect(twoFactorPage.submitButton).toBeDisabled();

    // 5. Seed a known valid 2FA code in the test DB
    const validOtp = '789123';
    await createTwoFactorCodeForUser(user.email, validOtp);

    // 6. Enter the 6-digit code and submit
    await twoFactorPage.verify(validOtp);

    // 7. Successfully authenticated and landed in the workspace
    await expect(page).toHaveURL(/\/(\?.*)?$/);
  });

  test('displays error banner and decrements attempt counter on invalid OTP', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const twoFactorPage = new TwoFactorPage(page);
    const user = generateUser('2fa_invalid');

    // 1. Register user & enable 2FA
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await setTwoFactorForUser(user.email, true);
    await authPage.logout();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Login -> redirect to /verify
    await authPage.login(user.email, user.password);
    await expect(page).toHaveURL(/\/verify$/);

    // 3. Seed an active code in DB
    await createTwoFactorCodeForUser(user.email, '654321');

    // 4. Submit an incorrect code
    await twoFactorPage.verify('000000');

    // 5. Error banner should display attempt decrement
    await expect(twoFactorPage.errorAlert).toBeVisible();
    await expect(twoFactorPage.errorAlert).toContainText(/attempts? remaining/i);
  });

  test('triggers resend and initiates 60-second cooldown timer', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const twoFactorPage = new TwoFactorPage(page);
    const user = generateUser('2fa_resend');

    // 1. Register user & enable 2FA
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await setTwoFactorForUser(user.email, true);
    await authPage.logout();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Login -> redirect to /verify
    await authPage.login(user.email, user.password);
    await expect(page).toHaveURL(/\/verify$/);

    // 3. Expire the cooldown on the newly created code
    await expireTwoFactorCooldownForUser(user.email);

    // 4. Click resend button
    await expect(twoFactorPage.resendButton).toBeEnabled();
    await twoFactorPage.resendButton.click();

    // 5. Success message appears and button shows countdown (e.g. Resend in 60s or 59s)
    await expect(twoFactorPage.resendButton).toBeDisabled();
    await expect(twoFactorPage.resendButton).toContainText(/Resend in \d+s/i);
  });

  test('locks out submission on 5th failed attempt', async ({
    page,
  }) => {
    const authPage = new AuthPage(page);
    const twoFactorPage = new TwoFactorPage(page);
    const user = generateUser('2fa_lockout');

    // 1. Register user & enable 2FA
    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await setTwoFactorForUser(user.email, true);
    await authPage.logout();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Login -> redirect to /verify
    await authPage.login(user.email, user.password);
    await expect(page).toHaveURL(/\/verify$/);

    // 3. Seed active code
    await createTwoFactorCodeForUser(user.email, '888999');

    // 4. Fail 5 times
    for (let i = 1; i <= 5; i++) {
      await twoFactorPage.verify('000000');
      await expect(twoFactorPage.errorAlert).toBeVisible();
    }

    // 5. On the 5th attempt, lockout banner should be visible and inputs disabled
    await expect(twoFactorPage.errorAlert).toContainText(/locked out|Too many failed attempts/i);
    await expect(twoFactorPage.submitButton).toBeDisabled();
  });
});

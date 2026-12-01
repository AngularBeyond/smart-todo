import { test, expect } from '@playwright/test';
import { AuthPage } from '../../pages/auth.page';
import { SettingsPage } from '../../pages/settings.page';
import { generateUser } from '../../fixtures/test-data';

test.describe('Settings & Theme Persistence E2E', () => {
  test('toggles theme in Settings page appearance section and persists across page reloads', async ({ page }) => {
    const authPage = new AuthPage(page);
    const settingsPage = new SettingsPage(page);
    const user = generateUser('theme_settings');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    // Navigate to /settings
    await settingsPage.gotoSettings();
    await expect(page).toHaveURL(/\/settings/);
    await expect(settingsPage.heading).toBeVisible();

    const html = page.locator('html');

    // Initially light theme: <html> should not contain 'dark'
    await expect(html).not.toHaveClass(/dark/);

    // Select Dark theme in appearance options
    await settingsPage.selectTheme('dark');
    await expect(html).toHaveClass(/dark/);
    await expect(settingsPage.darkThemeButton).toHaveClass(/border-primary/);

    // Reload page to verify theme persistence
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(html).toHaveClass(/dark/);
    await expect(settingsPage.darkThemeButton).toHaveClass(/border-primary/);

    // Switch back to Light theme
    await settingsPage.selectTheme('light');
    await expect(html).not.toHaveClass(/dark/);
    await expect(settingsPage.lightThemeButton).toHaveClass(/border-primary/);

    // Reload page again to verify light theme persistence
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(html).not.toHaveClass(/dark/);
    await expect(settingsPage.lightThemeButton).toHaveClass(/border-primary/);
  });

  test('toggles theme via top header icon button and retains state across workspace navigation', async ({ page }) => {
    const authPage = new AuthPage(page);
    const settingsPage = new SettingsPage(page);
    const user = generateUser('theme_header');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    const html = page.locator('html');

    // Initially light theme
    await expect(html).not.toHaveClass(/dark/);

    // Toggle theme to dark via header button
    await settingsPage.themeToggleButton.click();
    await expect(html).toHaveClass(/dark/);

    // Reload workspace
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(html).toHaveClass(/dark/);

    // Toggle back to light via header button
    await settingsPage.themeToggleButton.click();
    await expect(html).not.toHaveClass(/dark/);
  });

  test('toggles workspace notification preference switch in settings page', async ({ page }) => {
    const authPage = new AuthPage(page);
    const settingsPage = new SettingsPage(page);
    const user = generateUser('settings_notif');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await settingsPage.gotoSettings();

    // Check initial state
    const initialChecked = await settingsPage.notificationsSwitch.getAttribute('aria-checked');
    const expectedToggledChecked = initialChecked === 'true' ? 'false' : 'true';

    // Click to toggle
    await settingsPage.toggleNotifications();
    await expect(settingsPage.notificationsSwitch).toHaveAttribute('aria-checked', expectedToggledChecked);

    // Click again to toggle back
    await settingsPage.toggleNotifications();
    await expect(settingsPage.notificationsSwitch).toHaveAttribute('aria-checked', initialChecked || 'false');
  });

  test('renders redesigned task defaults and verifies absence of privacy & security section', async ({ page }) => {
    const authPage = new AuthPage(page);
    const settingsPage = new SettingsPage(page);
    const user = generateUser('settings_defaults');

    await authPage.gotoRegister();
    await authPage.register(user);
    await expect(page).toHaveURL(/\/(\?.*)?$/);

    await settingsPage.gotoSettings();

    // Verify Task Defaults card and quotas
    await expect(settingsPage.taskDefaultsCard).toBeVisible();
    await expect(settingsPage.allowedListsBadge).toHaveText('3 lists');
    await expect(settingsPage.dailyTaskLimitBadge).toHaveText('40 tasks');

    // Verify Privacy & security section is completely absent
    await expect(page.locator('text=Privacy & security')).toBeHidden();
    await expect(page.locator('text=Account security')).toBeHidden();

    // Verify Preferences Saved button is absent
    await expect(page.locator('button:has-text("Preferences saved")')).toBeHidden();
  });
});

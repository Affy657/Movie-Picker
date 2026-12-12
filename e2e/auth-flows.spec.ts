import { test, expect } from '@playwright/test';
import { registerAccount, uniqueEmail, asciiSlug, TEST_PASSWORD } from './helpers';

test.describe('Authentication journey', () => {
  test('signs up, signs out, then signs back in from a page opened without an account (returnTo)', async ({
    page,
  }) => {
    const displayName = 'AuthE2E';
    const email = uniqueEmail(asciiSlug(displayName));

    await page.goto('/register');
    await page.getByLabel('E-mail', { exact: true }).fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page).toHaveURL(/\/bienvenue/);
    await expect(page.getByRole('heading', { name: 'Votre nom et votre pseudo' })).toBeVisible();
    await expect(page.getByLabel('Nom affiché')).toHaveValue('Authe2e');
    await page.getByRole('link', { name: 'Terminer plus tard' }).click();
    await expect(page.getByRole('heading', { name: 'Finir mon profil' })).toBeVisible();

    await page.getByRole('button', { name: 'Menu du compte' }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
    await expect(page.getByRole('button', { name: 'Menu du compte' })).toBeHidden();

    await page.goto('/new');
    await expect(page).toHaveURL(/\/new$/);
    await page.getByRole('main').getByRole('link', { name: 'J’ai déjà un compte' }).click();
    await expect(page).toHaveURL(/\/login\?returnTo=/);

    await page.getByLabel('E-mail', { exact: true }).fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await page.getByRole('button', { name: 'Plus tard', exact: true }).click();
    await expect(page).toHaveURL(/\/new$/, { timeout: 15_000 });
  });

  test('deletes the account (GDPR) from the settings page', async ({ page }) => {
    await registerAccount(page, 'DeleteE2E');

    await page.goto('/settings/donnees');
    await page.getByRole('button', { name: 'Supprimer mon compte' }).click();
    await page.getByLabel('Saisissez votre mot de passe pour confirmer').fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
    await expect(page).toHaveURL(/\/\/[^/]+\/$/, { timeout: 15_000 });

    await page.goto('/new');
    await expect(page).toHaveURL(/\/new$/);
    await expect(
      page.getByRole('main').getByRole('link', { name: 'J’ai déjà un compte' })
    ).toBeVisible();
  });
});

import { test, expect, type BrowserContext } from '@playwright/test';
import {
  STUB_MOVIE,
  TEST_PASSWORD,
  addStubMovie,
  asciiSlug,
  createEvent,
  registerAccount,
  uniqueEmail,
} from './helpers';

test.describe('Invitation to a movie night', () => {
  test('a visitor joins with a first name, votes, then keeps the place in a new account', async ({
    browser,
  }) => {
    let hostContext: BrowserContext | undefined;
    let guestContext: BrowserContext | undefined;

    try {
      test.setTimeout(150_000);
      hostContext = await browser.newContext({ locale: 'fr-FR' });
      guestContext = await browser.newContext({ locale: 'fr-FR' });
      const hostPage = await hostContext.newPage();
      const guestPage = await guestContext.newPage();

      await registerAccount(hostPage, 'HôteInvit');
      const slug = await createEvent(hostPage, 'Soirée invitation E2E');
      await addStubMovie(hostPage);

      await guestPage.goto(`/e/${slug}`);
      const card = guestPage.getByRole('region', { name: 'Rejoindre la soirée' });
      await expect(
        card.getByText('HôteInvit vous invite à « Soirée invitation E2E ».')
      ).toBeVisible();

      await guestPage
        .getByRole('button', { name: new RegExp(`voter pour ${STUB_MOVIE}`, 'i') })
        .first()
        .click();
      await expect(card.getByRole('status')).toHaveText('Pour voter, rejoignez d’abord la soirée.');

      const firstName = card.getByRole('textbox', { name: 'Votre prénom' });
      await expect(firstName).toBeFocused();
      await expect(card.getByRole('link', { name: 'Se connecter' })).toBeVisible();
      await firstName.fill('InvitéE2E');
      await card.getByRole('button', { name: 'Rejoindre' }).click();

      const joined = guestPage.getByRole('region', { name: 'Vous avez rejoint la soirée' });
      await expect(joined).toBeVisible({ timeout: 15_000 });
      await expect(joined.getByRole('button', { name: 'Copier mon lien' })).toBeVisible();
      await expect(guestPage.getByRole('heading', { name: 'Rejoindre la soirée' })).toBeHidden();
      await guestPage
        .getByRole('button', { name: new RegExp(`voter pour ${STUB_MOVIE}`, 'i') })
        .first()
        .click();

      await hostPage.reload();
      await hostPage.getByTestId('participants-toggle').click();
      const hostDialog = hostPage.getByRole('dialog');
      await expect(hostDialog.getByText('InvitéE2E')).toBeVisible();
      await expect(hostDialog.getByText('invité', { exact: true })).toBeVisible();

      await joined.getByRole('link', { name: 'Créer un compte' }).click();
      await expect(guestPage).toHaveURL(/\/register\?returnTo=/);
      await expect(
        guestPage.getByText('Votre soirée, vos votes et vos notes passent dans le compte.')
      ).toBeVisible();
      await guestPage
        .getByLabel('E-mail', { exact: true })
        .fill(uniqueEmail(asciiSlug('InvitéE2E')));
      await guestPage.getByLabel('Mot de passe', { exact: true }).fill(TEST_PASSWORD);
      await guestPage.getByRole('button', { name: 'Créer mon compte' }).click();
      await expect(guestPage).toHaveURL(/\/bienvenue\?returnTo=/);
      await guestPage.getByLabel('Nom affiché').fill('InvitéE2E');
      await guestPage.getByRole('button', { name: 'Continuer' }).click();

      await expect(guestPage).toHaveURL(new RegExp(`/e/${slug}$`), { timeout: 15_000 });
      await expect(guestPage.getByRole('heading', { name: 'Rejoindre la soirée' })).toBeHidden();
      await expect(guestPage.getByRole('button', { name: 'Menu du compte' })).toBeVisible();

      await hostPage.reload();
      await hostPage.getByTestId('participants-toggle').click();
      await expect(hostPage.getByRole('dialog').getByText('InvitéE2E')).toBeVisible();
      await expect(hostPage.getByRole('dialog').getByText('invité', { exact: true })).toBeHidden();
    } finally {
      await hostContext?.close();
      await guestContext?.close();
    }
  });
});

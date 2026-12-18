import { test, expect, type BrowserContext } from '@playwright/test';
import { registerAccount, STUB_MOVIE } from './helpers';

test.describe('Shared list', () => {
  test('a friend joins a list through its link and adds a film the owner then sees', async ({
    browser,
  }) => {
    let ownerContext: BrowserContext | undefined;
    let friendContext: BrowserContext | undefined;

    try {
      ownerContext = await browser.newContext({ locale: 'fr-FR' });
      friendContext = await browser.newContext({ locale: 'fr-FR' });
      const owner = await ownerContext.newPage();
      const friend = await friendContext.newPage();

      await registerAccount(owner, 'ProprioListe');
      await owner.goto('/listes');
      await owner.getByRole('button', { name: 'Nouvelle liste' }).first().click();
      const createDialog = owner.getByRole('dialog', { name: 'Nouvelle liste' });
      await createDialog.getByLabel('Nom de la liste').fill('Liste partagée E2E');
      await createDialog.getByRole('button', { name: 'Créer la liste' }).click();
      await expect(
        owner.getByRole('heading', { level: 1, name: 'Liste partagée E2E' })
      ).toBeVisible({ timeout: 15_000 });
      const listPath = new URL(owner.url()).pathname;

      await owner.getByRole('button', { name: 'Actions de la liste' }).click();
      await owner.getByRole('menuitem', { name: 'Membres' }).click();
      const membersDialog = owner.getByRole('dialog', {
        name: 'Membres de « Liste partagée E2E »',
      });
      await membersDialog.getByRole('button', { name: 'Créer un lien d’invitation' }).click();
      const inviteLink = membersDialog.getByRole('textbox', { name: 'Lien d’invitation' });
      await expect(inviteLink).toHaveValue(/\/l\/[^/]+\/rejoindre$/, { timeout: 15_000 });
      const invitePath = new URL(await inviteLink.inputValue()).pathname;
      await membersDialog.getByRole('button', { name: 'Terminé' }).click();

      await registerAccount(friend, 'AmieListe');
      await friend.goto(invitePath);
      await expect(
        friend.getByText('ProprioListe vous invite à rejoindre cette liste.')
      ).toBeVisible({ timeout: 15_000 });
      await friend.getByRole('button', { name: 'Rejoindre la liste' }).click();
      await expect(
        friend.getByRole('heading', { level: 1, name: 'Liste partagée E2E' })
      ).toBeVisible({ timeout: 15_000 });

      await friend.getByRole('button', { name: 'Ajouter un film' }).first().click();
      await friend
        .getByRole('searchbox', { name: 'Rechercher un film à ajouter à ma liste' })
        .fill('stub');
      const result = friend
        .getByRole('list', { name: 'Résultats de la recherche' })
        .getByRole('listitem')
        .filter({ hasText: STUB_MOVIE });
      await result.getByRole('button', { name: `Ajouter « ${STUB_MOVIE} »` }).click();
      await expect(result.getByRole('button', { name: `Ajouter « ${STUB_MOVIE} »` })).toHaveCount(
        0,
        { timeout: 15_000 }
      );

      await owner.goto(listPath);
      const films = owner.getByRole('list', { name: 'Films de « Liste partagée E2E »' });
      await expect(films.getByText(STUB_MOVIE)).toBeVisible({ timeout: 15_000 });
      await expect(films.getByRole('img', { name: 'Ajouté par AmieListe' })).toBeVisible();
    } finally {
      await ownerContext?.close();
      await friendContext?.close();
    }
  });
});

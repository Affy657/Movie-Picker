import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  addStubMovie,
  createEvent,
  isoDateDaysFromNow,
  registerAccount,
  STUB_MOVIE,
} from './helpers';

async function rateTheNightFilm(page: Page, stars: number): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Noter ce film' });
  const rateButton = page.getByRole('button', {
    name: /^(Donner la première note|Noter ce film)$/,
  });
  await expect(dialog.or(rateButton).first()).toBeVisible({ timeout: 15_000 });
  if (!(await dialog.isVisible())) await rateButton.first().click();
  const star = dialog.getByRole('button', { name: `Noter ${stars} étoiles` });
  const box = await star.boundingBox();
  if (!box) throw new Error(`star ${stars} has no box`);
  await star.click({ position: { x: box.width - 2, y: box.height / 2 } });
  await expect(dialog.getByRole('status')).toHaveText('Enregistré', { timeout: 15_000 });
  await dialog.getByRole('button', { name: 'Voir les notes' }).click();
  await expect(dialog).toBeHidden();
}

test.describe('Rating after the night', () => {
  test('the host and a guest rate the film of the night and both notes add up', async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    let hostContext: BrowserContext | undefined;
    let guestContext: BrowserContext | undefined;

    try {
      hostContext = await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' });
      guestContext = await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' });
      const host = await hostContext.newPage();
      const guest = await guestContext.newPage();

      await registerAccount(host, 'HoteNotes');
      const slug = await createEvent(host, 'Soirée notes E2E', isoDateDaysFromNow(-1));
      await addStubMovie(host);

      await guest.goto(`/e/${slug}`);
      const joinCard = guest.getByRole('region', { name: 'Rejoindre la soirée' });
      await joinCard.getByRole('textbox', { name: 'Votre prénom' }).fill('InvitéNotes');
      await joinCard.getByRole('button', { name: 'Rejoindre' }).click();
      await expect(guest.getByRole('region', { name: 'Vous avez rejoint la soirée' })).toBeVisible({
        timeout: 15_000,
      });

      await host.reload();
      await host.getByRole('button', { name: 'Autre façon de choisir le film' }).click();
      await host.getByRole('menuitem', { name: 'Choisir moi-même' }).click();
      await host
        .getByRole('button', { name: `${STUB_MOVIE} : désigner ce film comme gagnant` })
        .click();
      const winnerDialog = host.getByRole('dialog').filter({ hasText: /film choisi par l.hôte/i });
      await expect(winnerDialog).toBeVisible({ timeout: 20_000 });
      await winnerDialog.getByRole('button', { name: /c.est parti/i }).click();
      await expect(winnerDialog).toBeHidden();

      await rateTheNightFilm(host, 4);

      await guest.reload();
      await rateTheNightFilm(guest, 2);

      await host.reload();
      const notes = host.getByRole('region', { name: 'Les notes de la soirée' });
      await expect(notes).toContainText('InvitéNotes', { timeout: 15_000 });
      await expect(notes).toContainText('Moyenne 3,0/5');
    } finally {
      await hostContext?.close();
      await guestContext?.close();
    }
  });
});

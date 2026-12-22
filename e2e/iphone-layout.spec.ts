import { devices, expect, test, type Page } from '@playwright/test';
import {
  addStubMovie,
  asciiSlug,
  createEvent,
  registerAccount,
  TEST_PASSWORD,
  uniqueEmail,
} from './helpers';

const IPHONES = ['iPhone SE', 'iPhone 12 Mini', 'iPhone 11', 'iPhone X landscape'] as const;
const PUBLIC_PAGES = [
  '/',
  '/decouvrir',
  '/login',
  '/register',
  '/statut',
  '/nouveautes',
  '/films/themes',
] as const;
const IOS_ZOOM_FREE_FONT_SIZE_PX = 16;

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() =>
    localStorage.setItem('moviepicker-consent', JSON.stringify({ decided: true, analytics: false }))
  );
});

async function horizontalOverflow(page: Page): Promise<number> {
  await page.addStyleTag({ content: 'html, body, .page { overflow-x: visible !important; }' });
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function smallestFieldFontSize(page: Page): Promise<number> {
  return page.evaluate(() => {
    const fields = [...document.querySelectorAll<HTMLElement>('input, textarea, select')].filter(
      (field) => field.getClientRects().length > 0 && (field as HTMLInputElement).type !== 'hidden'
    );
    return Math.min(...fields.map((field) => Number.parseFloat(getComputedStyle(field).fontSize)));
  });
}

async function boxOutsideViewport(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((element) => {
    const box = element.getBoundingClientRect();
    return Math.max(
      0,
      -box.top,
      -box.left,
      box.bottom - window.innerHeight,
      box.right - window.innerWidth
    );
  });
}

for (const iphone of IPHONES) {
  test.describe(iphone, () => {
    const { defaultBrowserType: _browser, ...device } = devices[iphone];
    test.use(device);

    for (const path of PUBLIC_PAGES)
      test(`${path} never scrolls sideways`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('main')).toBeVisible();
        if (path === '/')
          await expect(page.getByTestId('movie-preview-rail').first()).toBeVisible({
            timeout: 20_000,
          });
        if (path === '/statut') await expect(page.getByText('Tout fonctionne')).toBeVisible();
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      });

    test('the sign-up fields are large enough for iOS not to zoom in', async ({ page }) => {
      await page.goto('/register');
      await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
      expect(await smallestFieldFontSize(page)).toBeGreaterThanOrEqual(IOS_ZOOM_FREE_FONT_SIZE_PX);
    });

    test('a dialog opened from the footer fits the screen', async ({ page }) => {
      await page.goto('/login');
      const trigger = page.getByRole('button', { name: 'Signaler un problème' });
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: /signaler un problème/i });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('link', { name: /ouvrir ma messagerie/i })).toBeInViewport();
      await expect.poll(() => boxOutsideViewport(page, 'dialog[open]')).toBeLessThanOrEqual(1);
    });

    test('the search and actions window fits the screen without zooming', async ({ page }) => {
      await page.goto('/statut');
      await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
      const palette = page.getByRole('dialog', { name: 'Rechercher ou agir' });
      await expect(palette.getByRole('link', { name: 'Se connecter' })).toBeInViewport();
      await expect.poll(() => boxOutsideViewport(page, 'dialog[open]')).toBeLessThanOrEqual(1);
      expect(await smallestFieldFontSize(page)).toBeGreaterThanOrEqual(IOS_ZOOM_FREE_FONT_SIZE_PX);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('the presentation video opens in a window that fits the screen', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Voir la vidéo (2 min)' }).click();
      const dialog = page.getByRole('dialog', { name: 'Movie Picker en 2 minutes' });
      await expect(dialog.locator('video')).toBeVisible();
      await expect.poll(() => boxOutsideViewport(page, 'dialog[open]')).toBeLessThanOrEqual(1);
    });
  });
}

test.describe('iPhone SE, signed in', () => {
  const { defaultBrowserType: _browser, ...device } = devices['iPhone SE'];
  test.use(device);

  test('the onboarding of a new account fits the screen at every step', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeInViewport();
    await page.getByLabel('E-mail', { exact: true }).fill(uniqueEmail(asciiSlug('Petit ecran')));
    await page.getByLabel('Mot de passe', { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByRole('heading', { name: 'Votre nom et votre pseudo' })).toBeVisible();

    for (const title of ['Votre photo', 'Votre bannière', 'Vos réglages']) {
      await page.getByRole('button', { name: 'Passer' }).click();
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      expect(await smallestFieldFontSize(page)).toBeGreaterThanOrEqual(IOS_ZOOM_FREE_FONT_SIZE_PX);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
      await expect
        .poll(() => boxOutsideViewport(page, 'main >> role=button[name="Continuer"]'))
        .toBeLessThanOrEqual(1);
    }
  });

  test('a night never scrolls sideways and its sheet fits', async ({ page }) => {
    await registerAccount(page, 'iPhone SE');
    await createEvent(page, 'Soirée petit écran');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: /proposer un film/i }).click();
    const sheet = page.getByRole('dialog', { name: /proposer un film/i });
    await expect(sheet).toBeVisible();
    await expect.poll(() => boxOutsideViewport(page, 'dialog[open]')).toBeLessThanOrEqual(1);
  });

  test('the name of a proposer stops before the score', async ({ page }) => {
    await registerAccount(page, 'Maximilien Vandenbroucke');
    await createEvent(page, 'Soirée au nom long');
    await addStubMovie(page);

    const card = page.getByRole('listitem').filter({ hasText: 'Proposé par' }).first();
    const [proposer, score] = await Promise.all([
      card.getByText('Maximilien Vandenbroucke', { exact: true }).first().boundingBox(),
      card.getByText('Score', { exact: true }).boundingBox(),
    ]);
    expect(proposer!.x + proposer!.width).toBeLessThanOrEqual(score!.x);
  });

  test('a bio of three lines shows in full in the settings', async ({ page }) => {
    await registerAccount(page, 'Bio de trois lignes');
    await page.goto('/settings/profil');
    const bio = page.getByLabel('Bio', { exact: true });
    await bio.fill('Une ligne\nPuis une autre\nEt une dernière');
    expect(await bio.evaluate((field) => field.scrollHeight - field.clientHeight)).toBe(0);
  });
});

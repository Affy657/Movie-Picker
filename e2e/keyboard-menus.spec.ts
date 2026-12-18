import { test, expect, type Page } from '@playwright/test';
import {
  addStubMovie,
  createEvent,
  OTHER_STUB_MOVIE,
  registerAccount,
  STUB_MOVIE,
} from './helpers';

async function openNightWithTwoFilms(page: Page, host: string) {
  await registerAccount(page, host);
  await createEvent(page, 'Soirée clavier E2E');
  await addStubMovie(page, STUB_MOVIE);
  await addStubMovie(page, OTHER_STUB_MOVIE);
  await expect(page.getByText('2 films', { exact: true })).toBeVisible({ timeout: 15_000 });
}

async function openWithKeyboard(page: Page, trigger: ReturnType<Page['getByRole']>) {
  await trigger.focus();
  await page.keyboard.press('Enter');
}

test.describe('Menus driven from the keyboard, with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('moves the focus into each menu it opens and gives it back on Escape', async ({ page }) => {
    test.setTimeout(120_000);
    await openNightWithTwoFilms(page, 'HoteClavier');

    const filmMenu = page
      .getByRole('button', { name: new RegExp(`plus d.actions pour « ${OTHER_STUB_MOVIE} »`, 'i') })
      .first();
    await openWithKeyboard(page, filmMenu);
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(filmMenu).toBeFocused();

    const sortMenu = page.getByRole('button', { name: 'Trier par film' });
    await openWithKeyboard(page, sortMenu);
    await expect(
      page.getByRole('menu', { name: 'Trier par film' }).getByRole('menuitemradio').first()
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sortMenu).toBeFocused();

    const accountMenu = page.getByRole('button', { name: /^Menu du compte/ });
    await openWithKeyboard(page, accountMenu);
    await expect(page.getByRole('menu', { name: 'Menu du compte' }).locator(':focus')).toHaveCount(
      1
    );
    await page.keyboard.press('Escape');
    await expect(accountMenu).toBeFocused();
  });
});

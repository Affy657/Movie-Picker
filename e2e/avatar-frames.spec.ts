import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { addStubMovie, createEvent, registerAccount } from './helpers';

const FRAME = 'flame';

function wearFrames(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(wearFrames);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      key === 'avatarFrame' ? FRAME : wearFrames(entry),
    ])
  );
}

async function giveEveryoneAFrame(page: Page): Promise<void> {
  await page.route(/\/api\/v1\/(auth\/me|events|users)/, async (route) => {
    const isStream = route.request().headers()['accept']?.includes('text/event-stream');
    if (isStream || route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    if (!response.headers()['content-type']?.includes('application/json')) {
      return route.fulfill({ response });
    }
    return route.fulfill({ response, json: wearFrames(await response.json()) });
  });
}

function cutFrames(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) => {
    const TOLERANCE = 0.5;
    const rings = [...root.querySelectorAll('svg[data-frame]')]
      .filter((ring) => ring.checkVisibility())
      .map((ring) => {
        const box = ring.getBoundingClientRect();
        const drawn = [...ring.querySelectorAll('path, circle, text')].map((part) =>
          part.getBoundingClientRect()
        );
        return {
          ring,
          radius: (box.width * 47.5) / 120,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          top: Math.min(...drawn.map((part) => part.top)),
        };
      });
    const cuts: string[] = [];
    for (const { ring, radius, x, y, top } of rings) {
      for (let box = ring.parentElement; box; box = box.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(box);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const edge = box.getBoundingClientRect();
        const hidden = Math.max(edge.left - (x - radius), x + radius - edge.right, edge.top - top);
        if (hidden > TOLERANCE) cuts.push(`${box.className} hides ${hidden.toFixed(1)}px`);
      }
    }
    rings.forEach((one, index) => {
      for (const other of rings.slice(index + 1)) {
        const gap = Math.hypot(one.x - other.x, one.y - other.y) - one.radius - other.radius;
        if (gap < -TOLERANCE) cuts.push(`two frames overlap by ${(-gap).toFixed(1)}px`);
      }
    });
    return cuts;
  });
}

test('an avatar frame is never cut on a movie night', async ({ browser }) => {
  let hostContext: BrowserContext | undefined;
  let friendContext: BrowserContext | undefined;
  try {
    hostContext = await browser.newContext({ locale: 'fr-FR' });
    friendContext = await browser.newContext({ locale: 'fr-FR' });
    const host = await hostContext.newPage();
    const friend = await friendContext.newPage();

    await registerAccount(friend, 'AmiCadre');
    await friend.getByRole('button', { name: 'Menu du compte' }).click();
    await friend.getByRole('menuitem', { name: 'Voir mon profil public' }).click();
    await friend.waitForURL(/\/u\/[^/?]+/);

    await registerAccount(host, 'HoteCadre');
    await host.goto(new URL(friend.url()).pathname);
    await host.getByRole('button', { name: 'Suivre' }).click();
    await expect(host.getByRole('button', { name: 'Ne plus suivre' })).toBeVisible();

    const slug = await createEvent(host, 'Soirée cadres E2E');
    await addStubMovie(host);

    await friend.goto(`/e/${slug}`);
    await friend.getByRole('button', { name: /^rejoindre/i }).click();
    await expect(friend.getByTestId('participants-toggle')).toContainText('2 participants');

    await giveEveryoneAFrame(host);
    await host.goto(`/e/${slug}`);
    await expect(host.getByTestId('participants-toggle')).toContainText('2 participants');
    const page = host.locator('main');
    await expect(page.locator('svg[data-frame]')).not.toHaveCount(0);
    expect(await cutFrames(page)).toEqual([]);

    await host.getByRole('button', { name: 'Partager' }).click();
    const share = host.getByRole('dialog', { name: 'Partager la soirée' });
    await expect(share.locator('svg[data-frame]')).not.toHaveCount(0);
    expect(await cutFrames(share)).toEqual([]);
  } finally {
    await hostContext?.close();
    await friendContext?.close();
  }
});

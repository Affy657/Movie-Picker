import { test, expect, type Locator, type Page } from '@playwright/test';

const EDGE_STEP_PX = 12;
const EDGE_INSET_PX = 2;
const GAP_FILLING_SCALE = 1.12;

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1745, height: 860 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
  { width: 768, height: 1024 },
] as const;

const PHONES = [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 767, height: 1024 },
] as const;

const PAGES = ['/', '/login'] as const;

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

async function serveTrendingPosters(page: Page): Promise<void> {
  await page.route('https://image.tmdb.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: ONE_PIXEL_PNG })
  );
  await page.route('**/api/v1/movies/showcase?*', async (route) => {
    const response = await route.fetch();
    if (new URL(route.request().url()).searchParams.get('section') !== 'trending') {
      await route.fulfill({ response });
      return;
    }
    const showcase = (await response.json()) as { items: Array<{ posterPath: string | null }> };
    const items = showcase.items.map((item, index) => ({
      ...item,
      posterPath: `https://image.tmdb.org/t/p/w500/e2e-wall-${index}.jpg`,
    }));
    await route.fulfill({ response, json: { ...showcase, items } });
  });
}

test.use({ serviceWorkers: 'block' });

async function showWallTilesToHitTesting(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      [data-testid='poster-wall'] * { pointer-events: auto !important; }
      [data-testid='poster-wall']::after { pointer-events: none !important; }
      [data-testid='poster-wall'] img { scale: ${GAP_FILLING_SCALE}; }
    `,
  });
}

async function holdDrift(wall: Locator, progress: number): Promise<void> {
  await wall.evaluate((element, at) => {
    for (const animation of element.getAnimations({ subtree: true })) {
      animation.pause();
      const duration = Number(animation.effect?.getComputedTiming().duration ?? 0);
      animation.currentTime = Math.max(0, duration * at - 1);
    }
  }, progress);
}

async function uncoveredEdgePoints(wall: Locator): Promise<string[]> {
  return wall.evaluate(
    (element, { step, inset }) => {
      const box = element.getBoundingClientRect();
      const left = Math.max(box.left, 0) + inset;
      const top = Math.max(box.top, 0) + inset;
      const right = Math.min(box.right, window.innerWidth) - inset;
      const bottom = Math.min(box.bottom, window.innerHeight) - inset;
      const points: Array<[number, number]> = [];
      for (let x = left; x < right; x += step) points.push([x, top], [x, bottom]);
      for (let y = top; y < bottom; y += step) points.push([left, y], [right, y]);
      points.push([right, top], [right, bottom]);
      const missesEveryTile = ([x, y]: [number, number]) => {
        const hits = document.elementsFromPoint(x, y);
        const underAScrollbar = hits.length === 0;
        return (
          !underAScrollbar && !hits.some((hit) => hit.tagName === 'IMG' && element.contains(hit))
        );
      };
      return points.filter(missesEveryTile).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
    },
    { step: EDGE_STEP_PX, inset: EDGE_INSET_PX }
  );
}

async function expectWallCoversItsBox(page: Page, path: string): Promise<void> {
  await serveTrendingPosters(page);
  await page.goto(path);
  const wall = page.getByTestId('poster-wall');
  await expect(wall.locator('img').first()).toBeAttached({ timeout: 20_000 });
  await showWallTilesToHitTesting(page);
  for (const progress of [0, 1]) {
    await holdDrift(wall, progress);
    expect(await uncoveredEdgePoints(wall), `${path} at drift ${progress}`).toEqual([]);
  }
}

test.describe('Poster wall on a computer', () => {
  for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport });

      for (const path of PAGES) {
        test(`the posters reach every edge of ${path}`, async ({ page }) => {
          await expectWallCoversItsBox(page, path);
        });
      }
    });
  }
});

test.describe('Poster wall on a phone', () => {
  for (const viewport of PHONES) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport, isMobile: true, hasTouch: true });

      for (const path of PAGES) {
        test(`the posters reach every edge of ${path}`, async ({ page }) => {
          await expectWallCoversItsBox(page, path);
        });
      }
    });
  }
});

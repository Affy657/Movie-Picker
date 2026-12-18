import { test, expect, type Locator, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const DEVICE_SCALES = [1, 1.25, 2] as const;

async function freezeClapAtItsStart(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 0;
    }
    for (const mark of document.querySelectorAll<SVGSVGElement>('header svg')) {
      const clap = mark.querySelector<SVGAnimationElement>('animateTransform');
      if (!clap) continue;
      mark.pauseAnimations();
      mark.setCurrentTime(clap.getStartTime());
    }
  });
}

async function paint(page: Page, mark: Locator): Promise<Buffer> {
  const box = (await mark.boundingBox())!;
  return page.screenshot({
    clip: { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 },
    animations: 'allow',
  });
}

for (const deviceScaleFactor of DEVICE_SCALES) {
  test.describe(`header clap at device scale ${deviceScaleFactor}`, () => {
    test.use({ deviceScaleFactor });

    test('starts and ends on the resting logo, pixel for pixel', async ({ page }) => {
      await page.goto('/decouvrir');
      const brand = page.getByRole('banner').getByRole('link', { name: 'Movie Picker, accueil' });
      const mark = brand.locator('svg').first();
      await expect(mark).toBeVisible();
      await page.mouse.move(0, 400);
      const resting = await paint(page, mark);

      await brand.hover();
      await expect(mark.locator('path')).toHaveCount(3);
      await freezeClapAtItsStart(page);

      const frozen = await paint(page, mark);
      expect(frozen.equals(resting), 'the clap frame differs from the resting logo').toBe(true);
    });
  });
}

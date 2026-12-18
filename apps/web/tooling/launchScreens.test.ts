import { describe, expect, it, vi } from 'vitest';
import { BRAND_COLORS } from '../src/shared/brand/brandArt';
import {
  LAUNCH_SCREENS,
  launchScreenFiles,
  launchScreenLinks,
  launchScreensPlugin,
  renderLaunchScreenSvg,
} from './launchScreens';

const sharpInputs = vi.hoisted(() => [] as string[]);

vi.mock('sharp', () => ({
  default: (input: Buffer) => {
    sharpInputs.push(input.toString('utf8'));
    return {
      png: () => ({ toBuffer: async () => Buffer.from(`png:${sharpInputs.length}`) }),
    };
  },
}));

interface EmittedAsset {
  type: string;
  fileName: string;
  source: Buffer;
}

type GenerateBundle = (this: { emitFile: (file: EmittedAsset) => void }) => Promise<void>;
type IndexHtmlTransform = { order: string; handler: (html: string) => string };

const iphone13 = LAUNCH_SCREENS.find((screen) => screen.width === 390 && screen.height === 844);

describe('LAUNCH_SCREENS', () => {
  it('covers the iPhones still on the iOS 15.4 floor, from the first SE to the largest Pro Max', () => {
    const phones = LAUNCH_SCREENS.filter((screen) => screen.device === 'phone');
    expect(phones.map((screen) => `${screen.width}x${screen.height}@${screen.ratio}`)).toEqual(
      expect.arrayContaining([
        '320x568@2',
        '375x667@2',
        '375x812@3',
        '390x844@3',
        '393x852@3',
        '402x874@3',
        '414x896@2',
        '430x932@3',
        '440x956@3',
      ])
    );
  });

  it('gives each screen its own size in pixels, so no two images share a file', () => {
    const names = launchScreenFiles().map((file) => file.fileName);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('launchScreenFiles', () => {
  it('draws phones upright only and tablets both ways, in the light and the dark theme', () => {
    const files = launchScreenFiles();
    const phones = LAUNCH_SCREENS.filter((screen) => screen.device === 'phone').length;
    const tablets = LAUNCH_SCREENS.length - phones;
    expect(files).toHaveLength((phones + tablets * 2) * 2);
    expect(files.map((file) => file.fileName)).toEqual(
      expect.arrayContaining(['launch/light-1170x2532.png', 'launch/dark-1170x2532.png'])
    );
    expect(files.map((file) => file.fileName)).toEqual(
      expect.arrayContaining(['launch/dark-2048x2732.png', 'launch/dark-2732x2048.png'])
    );
  });
});

describe('launchScreenLinks', () => {
  it('points each device, orientation and theme at its image', () => {
    const links = launchScreenLinks();
    expect(links).toContain(
      '<link rel="apple-touch-startup-image" href="/launch/dark-1170x2532.png" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)" />'
    );
    expect(links).toContain(
      '<link rel="apple-touch-startup-image" href="/launch/light-1170x2532.png" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)" />'
    );
    expect(links.match(/<link /g)).toHaveLength(launchScreenFiles().length);
  });
});

describe('renderLaunchScreenSvg', () => {
  it('fills the whole screen with the background of the loading screen of each theme', () => {
    const dark = renderLaunchScreenSvg(iphone13!, 'portrait', 'dark');
    const light = renderLaunchScreenSvg(iphone13!, 'portrait', 'light');
    expect(dark).toContain('width="1170" height="2532"');
    expect(dark).toContain(`<rect width="390" height="844" fill="${BRAND_COLORS.tile}"/>`);
    expect(light).toContain(`<rect width="390" height="844" fill="${BRAND_COLORS.page}"/>`);
  });

  it('puts the clap and the wordmark where the loading screen of the page paints them', () => {
    const svg = renderLaunchScreenSvg(iphone13!, 'portrait', 'dark');
    expect(svg).toContain(
      '<g transform="translate(159 366) scale(1.3333333333333333) translate(-5 -5)">'
    );
    expect(svg).toContain(
      `<g transform="translate(123.76409185803757 454) scale(0.025052192066805846)">`
    );
    expect(svg).toContain(`fill="${BRAND_COLORS.clapOnDark}"`);
    expect(svg).toContain(`fill="${BRAND_COLORS.wordOnDark}"`);
  });

  it('turns the tablet sideways in landscape', () => {
    const ipad = LAUNCH_SCREENS.find((screen) => screen.width === 1024 && screen.height === 1366);
    const svg = renderLaunchScreenSvg(ipad!, 'landscape', 'light');
    expect(svg).toContain('width="2732" height="2048"');
    expect(svg).toContain(`fill="${BRAND_COLORS.clap}"`);
  });
});

describe('launchScreensPlugin', () => {
  it('runs only for the build', () => {
    expect(launchScreensPlugin().apply).toBe('build');
  });

  it('declares every launch screen in the head of the shell, after the other tags', () => {
    const transform = launchScreensPlugin().transformIndexHtml as unknown as IndexHtmlTransform;
    const html = transform.handler(
      '<html><head><title>Movie Picker</title></head><body></body></html>'
    );
    expect(transform.order).toBe('post');
    expect(html).toBe(
      `<html><head><title>Movie Picker</title>${launchScreenLinks()}\n</head><body></body></html>`
    );
  });

  it('emits one PNG per screen, orientation and theme, rendered from its own drawing', async () => {
    sharpInputs.length = 0;
    const emitted: EmittedAsset[] = [];
    const hook = launchScreensPlugin().generateBundle as unknown as GenerateBundle;
    await hook.call({ emitFile: (file) => emitted.push(file) });
    const files = launchScreenFiles();
    expect(emitted.map((asset) => asset.fileName)).toEqual(files.map((file) => file.fileName));
    expect(emitted.every((asset) => asset.type === 'asset')).toBe(true);
    expect(sharpInputs).toEqual(
      files.map(({ screen, orientation, theme }) =>
        renderLaunchScreenSvg(screen, orientation, theme)
      )
    );
  });
});

import type { Plugin } from 'vite';
import {
  BRAND_COLORS,
  renderClapShapes,
  renderWordmarkShapes,
} from '../src/shared/brand/brandArt.ts';

export type LaunchScreen = {
  readonly device: 'phone' | 'tablet';
  readonly width: number;
  readonly height: number;
  readonly ratio: number;
};

export type LaunchOrientation = 'portrait' | 'landscape';

export type LaunchTheme = 'light' | 'dark';

export type LaunchScreenFile = {
  readonly screen: LaunchScreen;
  readonly orientation: LaunchOrientation;
  readonly theme: LaunchTheme;
  readonly fileName: string;
};

const phone = (width: number, height: number, ratio: number): LaunchScreen => ({
  device: 'phone',
  width,
  height,
  ratio,
});

const tablet = (width: number, height: number): LaunchScreen => ({
  device: 'tablet',
  width,
  height,
  ratio: 2,
});

export const LAUNCH_SCREENS: readonly LaunchScreen[] = [
  phone(320, 568, 2),
  phone(375, 667, 2),
  phone(414, 736, 3),
  phone(375, 812, 3),
  phone(414, 896, 2),
  phone(414, 896, 3),
  phone(390, 844, 3),
  phone(428, 926, 3),
  phone(393, 852, 3),
  phone(430, 932, 3),
  phone(402, 874, 3),
  phone(420, 912, 3),
  phone(440, 956, 3),
  tablet(768, 1024),
  tablet(744, 1133),
  tablet(810, 1080),
  tablet(820, 1180),
  tablet(834, 1112),
  tablet(834, 1194),
  tablet(834, 1210),
  tablet(1024, 1366),
  tablet(1032, 1376),
];

const THEMES: readonly LaunchTheme[] = ['light', 'dark'];

const MARK_SIZE = 72;
const MARK_VIEW_BOX = { origin: 5, size: 54 };
const BRAND_GAP = 16;
const WORDMARK_HEIGHT = 24;
const WORDMARK_VIEW_BOX = { width: 5687, height: 958 };

const PAINT = {
  light: {
    background: BRAND_COLORS.page,
    clap: BRAND_COLORS.clap,
    word: BRAND_COLORS.word,
    picker: BRAND_COLORS.picker,
  },
  dark: {
    background: BRAND_COLORS.tile,
    clap: BRAND_COLORS.clapOnDark,
    word: BRAND_COLORS.wordOnDark,
    picker: BRAND_COLORS.pickerOnDark,
  },
} as const;

function orientedSize(screen: LaunchScreen, orientation: LaunchOrientation) {
  return orientation === 'portrait'
    ? { width: screen.width, height: screen.height }
    : { width: screen.height, height: screen.width };
}

function orientationsOf(screen: LaunchScreen): readonly LaunchOrientation[] {
  return screen.device === 'phone' ? ['portrait'] : ['portrait', 'landscape'];
}

export function launchScreenFiles(): LaunchScreenFile[] {
  return LAUNCH_SCREENS.flatMap((screen) =>
    orientationsOf(screen).flatMap((orientation) =>
      THEMES.map((theme) => {
        const { width, height } = orientedSize(screen, orientation);
        return {
          screen,
          orientation,
          theme,
          fileName: `launch/${theme}-${width * screen.ratio}x${height * screen.ratio}.png`,
        };
      })
    )
  );
}

export function launchScreenLinks(): string {
  return launchScreenFiles()
    .map(({ screen, orientation, theme, fileName }) => {
      const media = [
        `(device-width: ${screen.width}px)`,
        `(device-height: ${screen.height}px)`,
        `(-webkit-device-pixel-ratio: ${screen.ratio})`,
        `(orientation: ${orientation})`,
        `(prefers-color-scheme: ${theme})`,
      ].join(' and ');
      return `<link rel="apple-touch-startup-image" href="/${fileName}" media="${media}" />`;
    })
    .join('\n');
}

export function renderLaunchScreenSvg(
  screen: LaunchScreen,
  orientation: LaunchOrientation,
  theme: LaunchTheme
): string {
  const { width, height } = orientedSize(screen, orientation);
  const paint = PAINT[theme];
  const markTop = (height - (MARK_SIZE + BRAND_GAP + WORDMARK_HEIGHT)) / 2;
  const markLeft = (width - MARK_SIZE) / 2;
  const markScale = MARK_SIZE / MARK_VIEW_BOX.size;
  const wordScale = WORDMARK_HEIGHT / WORDMARK_VIEW_BOX.height;
  const wordLeft = (width - WORDMARK_VIEW_BOX.width * wordScale) / 2;
  const wordTop = markTop + MARK_SIZE + BRAND_GAP;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * screen.ratio}" height="${height * screen.ratio}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${paint.background}"/>` +
    `<g transform="translate(${markLeft} ${markTop}) scale(${markScale}) translate(-${MARK_VIEW_BOX.origin} -${MARK_VIEW_BOX.origin})">` +
    renderClapShapes(paint.clap) +
    `</g>` +
    `<g transform="translate(${wordLeft} ${wordTop}) scale(${wordScale})">` +
    renderWordmarkShapes({ word: paint.word, picker: paint.picker, dot: BRAND_COLORS.dot }) +
    `</g></svg>`
  );
}

export function launchScreensPlugin(): Plugin {
  return {
    name: 'moviepicker-launch-screens',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace('</head>', `${launchScreenLinks()}\n</head>`),
    },
    async generateBundle() {
      const { default: sharp } = await import('sharp');
      for (const { screen, orientation, theme, fileName } of launchScreenFiles()) {
        const svg = renderLaunchScreenSvg(screen, orientation, theme);
        const source = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

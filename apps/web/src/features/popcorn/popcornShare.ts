import { readCssToken } from '@/shared/utils/cssToken';
import { drawPopcornBucket } from './drawPopcornActors';
import { roundRect } from './drawPopcornShapes';
import { readPopcornPalette, readPopcornSkinPalette } from './popcornPalette';
import { POPCORN_PLAYER } from './popcornRun';
import type { PopcornSkinId } from './popcornSkins';

export const POPCORN_SHARE_FILE = 'pop-corn.png';

const WIDTH = 540;
const HEIGHT = 675;
const DENSITY = 2;
const BUCKET_SCALE = 4;
const BUCKET_GROUND = 96;

export type PopcornShareText = { score: string; caption: string; footer: string };

export type PopcornShareInput = {
  text: PopcornShareText;
  highlight: boolean;
  skin: PopcornSkinId;
  element: Element;
};

export function drawPopcornShareImage(ctx: CanvasRenderingContext2D, input: PopcornShareInput) {
  const palette = readPopcornPalette(input.element);
  const body = readCssToken('--font-body', input.element) || 'sans-serif';
  const mono = readCssToken('--font-mono', input.element) || 'monospace';
  const background = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  background.addColorStop(0, palette.skyTop);
  background.addColorStop(1, palette.sky);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const beam = ctx.createLinearGradient(WIDTH, 0, WIDTH * 0.3, HEIGHT * 0.6);
  beam.addColorStop(0, palette.beam);
  beam.addColorStop(1, palette.beamFade);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(WIDTH, 0);
  ctx.lineTo(WIDTH * 0.1, HEIGHT * 0.18);
  ctx.lineTo(WIDTH * 0.1, HEIGHT * 0.52);
  ctx.closePath();
  ctx.fill();
  const stripTop = HEIGHT * 0.56;
  ctx.fillStyle = palette.strip;
  ctx.fillRect(0, stripTop, WIDTH, 22);
  ctx.fillStyle = palette.hole;
  for (let x = 6; x < WIDTH; x += 24) roundRect(ctx, x, stripTop + 6, 10, 6, 2);
  ctx.save();
  ctx.translate(
    WIDTH / 2 - BUCKET_SCALE * (POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2),
    stripTop - BUCKET_SCALE * BUCKET_GROUND
  );
  ctx.scale(BUCKET_SCALE, BUCKET_SCALE);
  drawPopcornBucket(
    ctx,
    palette,
    readPopcornSkinPalette(input.skin, input.element),
    { phase: 'ready', groundY: BUCKET_GROUND, y: 0, vy: 0, squash: 0, deathTime: 0 },
    0
  );
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.text;
  ctx.font = `800 92px ${mono}`;
  ctx.fillText(input.text.score, WIDTH / 2, HEIGHT * 0.76);
  ctx.font = `700 22px ${body}`;
  ctx.fillStyle = input.highlight ? palette.highlight : palette.textDim;
  ctx.fillText(input.text.caption, WIDTH / 2, HEIGHT * 0.76 + 40);
  ctx.font = `600 17px ${body}`;
  ctx.fillStyle = palette.textDim;
  ctx.fillText(input.text.footer, WIDTH / 2, HEIGHT * 0.94);
}

export function renderPopcornShareImage(input: PopcornShareInput): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * DENSITY;
  canvas.height = HEIGHT * DENSITY;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.scale(DENSITY, DENSITY);
  drawPopcornShareImage(ctx, input);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

import { drawPopcornBucket } from './drawPopcornActors';
import type { PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import { POPCORN_PLAYER } from './popcornRun';

export const POPCORN_RUNNER = { width: 32, height: 32, scale: 0.45, hop: 9, feet: 2 } as const;

const HOP_EVERY_SECONDS = 2.6;
const HOP_SECONDS = 0.42;
const SQUASH_SECONDS = 0.12;

export type PopcornRunnerColors = {
  palette: PopcornPalette;
  skin: PopcornSkinPalette;
};

export function popcornRunnerPose(time: number): { y: number; squash: number } {
  const local = time % HOP_EVERY_SECONDS;
  if (local < HOP_SECONDS)
    return { y: -Math.sin((local / HOP_SECONDS) * Math.PI) * POPCORN_RUNNER.hop, squash: 0 };
  const landed = local - HOP_SECONDS;
  return { y: 0, squash: landed < SQUASH_SECONDS ? 0.5 * (1 - landed / SQUASH_SECONDS) : 0 };
}

export function drawPopcornRunner(
  ctx: CanvasRenderingContext2D,
  { palette, skin }: PopcornRunnerColors,
  time: number
) {
  const { width, height, scale, feet } = POPCORN_RUNNER;
  ctx.clearRect(0, 0, width, height);
  const { y, squash } = popcornRunnerPose(time);
  ctx.save();
  ctx.translate(width / 2, height);
  ctx.scale(scale, scale);
  ctx.translate(-(POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2), -feet / scale);
  drawPopcornBucket(
    ctx,
    palette,
    skin,
    { phase: 'play', groundY: 0, y, vy: y < 0 ? -1 : 0, squash, deathTime: 0 },
    time
  );
  ctx.restore();
}

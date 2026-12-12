import { drawPopcornBucket } from './drawPopcornActors';
import type { PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import { POPCORN_PLAYER } from './popcornRun';

export const POPCORN_RUNNER = { width: 96, height: 48, hop: 7 } as const;

const GROUND_Y = POPCORN_RUNNER.height - 3;
const HOP_EVERY_SECONDS = 2.6;
const HOP_SECONDS = 0.42;
const SQUASH_SECONDS = 0.12;
const FLOOR_SPEED = 64;
const DASH = { length: 6, gap: 8, thickness: 1 } as const;

export type PopcornRunnerColors = {
  palette: PopcornPalette;
  skin: PopcornSkinPalette;
  ground: string;
};

export function popcornRunnerPose(time: number): { y: number; squash: number } {
  const local = time % HOP_EVERY_SECONDS;
  if (local < HOP_SECONDS)
    return { y: -Math.sin((local / HOP_SECONDS) * Math.PI) * POPCORN_RUNNER.hop, squash: 0 };
  const landed = local - HOP_SECONDS;
  return { y: 0, squash: landed < SQUASH_SECONDS ? 0.5 * (1 - landed / SQUASH_SECONDS) : 0 };
}

function drawFloor(ctx: CanvasRenderingContext2D, color: string, time: number) {
  const period = DASH.length + DASH.gap;
  const offset = (time * FLOOR_SPEED) % period;
  ctx.fillStyle = color;
  for (let left = -offset; left < POPCORN_RUNNER.width; left += period)
    ctx.fillRect(left, GROUND_Y + 2, DASH.length, DASH.thickness);
}

export function drawPopcornRunner(
  ctx: CanvasRenderingContext2D,
  { palette, skin, ground }: PopcornRunnerColors,
  time: number
) {
  ctx.clearRect(0, 0, POPCORN_RUNNER.width, POPCORN_RUNNER.height);
  drawFloor(ctx, ground, time);
  const { y, squash } = popcornRunnerPose(time);
  ctx.save();
  ctx.translate((POPCORN_RUNNER.width - POPCORN_PLAYER.width) / 2 - POPCORN_PLAYER.x, 0);
  drawPopcornBucket(
    ctx,
    palette,
    skin,
    { phase: 'play', groundY: GROUND_Y, y, vy: y < 0 ? -1 : 0, squash, deathTime: 0 },
    time
  );
  ctx.restore();
}

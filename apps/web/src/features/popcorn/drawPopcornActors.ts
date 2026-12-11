import { CLAP } from '@/shared/brand/brandArt';
import { dot, FULL_TURN, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import type { PopcornLayers } from './popcornLayers';
import type { PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import {
  POPCORN_PLAYER,
  type PopcornKernel,
  type PopcornObstacle,
  type PopcornPhase,
} from './popcornRun';

export type PopcornBucketPose = {
  phase: PopcornPhase;
  groundY: number;
  y: number;
  vy: number;
  squash: number;
  deathTime: number;
};

const CROWN: ReadonlyArray<readonly [number, number, number]> = [
  [5, 13, 6],
  [11, 9, 7],
  [18, 8, 7],
  [25, 11, 6],
  [29, 15, 5],
  [3, 16, 5],
  [15, 13, 6],
];

const DEATH_TILT = 1.15;
const DEATH_TILT_SECONDS = 0.22;
const BLINK_PERIOD = 3.2;
const BLINK_SECONDS = 0.12;
const SPRITE_MARGIN = 10;
const KERNEL_GLOW = 14;

let clapPaths: { play: Path2D; stripes: Path2D } | null = null;

function brandPaths() {
  clapPaths ??= { play: new Path2D(CLAP.play), stripes: new Path2D(CLAP.stripes) };
  return clapPaths;
}

function groundShadow(ctx: Ctx, palette: PopcornPalette, x: number, y: number, radius: number) {
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, 2.5, 0, 0, FULL_TURN);
  ctx.fill();
}

function drawClap(ctx: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle, top: number) {
  const paths = brandPaths();
  const { body, bar } = CLAP;
  const scale = obstacle.width / body.width;
  ctx.save();
  ctx.translate(Math.round(obstacle.x), top - 2);
  ctx.scale(scale, scale);
  ctx.translate(-body.x, -bar.y + 2.5);
  ctx.fillStyle = palette.clap;
  roundRect(ctx, body.x, body.y, body.width, body.height, body.rx);
  ctx.fillStyle = palette.clapInk;
  ctx.fill(paths.play);
  ctx.save();
  ctx.translate(body.x, body.y - 1);
  ctx.rotate(-0.19);
  ctx.translate(-body.x, -(body.y - 1));
  ctx.fillStyle = palette.clap;
  roundRect(ctx, bar.x, bar.y, bar.width, bar.height, bar.rx);
  ctx.fillStyle = palette.clapInk;
  ctx.fill(paths.stripes);
  ctx.restore();
  ctx.restore();
}

function trapezoid(
  ctx: Ctx,
  left: number,
  right: number,
  top: number,
  base: number,
  inset: number
) {
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right - inset, base);
  ctx.lineTo(left + inset, base);
  ctx.closePath();
  ctx.fill();
}

function drawCup(
  ctx: Ctx,
  palette: PopcornPalette,
  obstacle: PopcornObstacle,
  top: number,
  base: number
) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  ctx.fillStyle = palette.cup;
  trapezoid(ctx, x, x + width, top + 7, base, 4);
  ctx.fillStyle = palette.cupLight;
  ctx.fillRect(x + 2, top + 18, width - 4, 4);
  ctx.fillStyle = palette.shade;
  ctx.beginPath();
  ctx.moveTo(x + width * 0.62, top + 7);
  ctx.lineTo(x + width, top + 7);
  ctx.lineTo(x + width - 4, base);
  ctx.lineTo(x + width * 0.6, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.lid;
  roundRect(ctx, x - 2, top + 3, width + 4, 5, 2);
  ctx.fillRect(x + width * 0.62, top - 8, 3, 12);
  ctx.fillRect(x + width * 0.62, top - 8, 7, 3);
}

function drawReels(ctx: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle, base: number) {
  const centreX = Math.round(obstacle.x) + obstacle.width / 2;
  for (let index = 0; index < 2; index++) {
    const centreY = base - 14 - index * 27;
    ctx.fillStyle = palette.reel;
    dot(ctx, centreX, centreY, 14);
    ctx.fillStyle = palette.reelHole;
    for (let hole = 0; hole < 6; hole++) {
      const angle = hole * (FULL_TURN / 6) + index;
      dot(ctx, centreX + Math.cos(angle) * 8, centreY + Math.sin(angle) * 8, 2.8);
    }
    dot(ctx, centreX, centreY, 2.4);
  }
}

function drawViewer(ctx: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle, top: number) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  const centreX = x + width / 2;
  const body = Math.max(0, obstacle.height - 12);
  ctx.fillStyle = palette.viewerRim;
  roundRect(ctx, x - 1.5, top + 10.5, width + 3, body + 1.5, 10);
  dot(ctx, centreX, top + 8, 10);
  ctx.fillStyle = palette.viewer;
  roundRect(ctx, x, top + 12, width, body, 9);
  ctx.fillStyle = palette.viewerHead;
  dot(ctx, centreX, top + 8, 8.5);
  if (body > 10) {
    ctx.fillStyle = palette.viewerShade;
    roundRect(ctx, x + width * 0.62, top + 14, width * 0.38 - 1, body - 3, 6);
  }
  ctx.fillStyle = palette.eyeWhite;
  dot(ctx, centreX - 3, top + 7, 2.2);
  dot(ctx, centreX + 3, top + 7, 2.2);
  ctx.fillStyle = palette.eye;
  dot(ctx, centreX - 2.4, top + 7.4, 1.1);
  dot(ctx, centreX + 3.6, top + 7.4, 1.1);
}

function paintTicket(ctx: Ctx, palette: PopcornPalette, width: number, height: number) {
  ctx.fillStyle = palette.ticket;
  roundRect(ctx, -width / 2, -height / 2, width, height, 3);
  ctx.fillStyle = palette.sky;
  ctx.beginPath();
  ctx.arc(-width / 2, 0, 3, 0, FULL_TURN);
  ctx.arc(width / 2, 0, 3, 0, FULL_TURN);
  ctx.fill();
  ctx.fillStyle = palette.ticketInk;
  ctx.fillRect(-9, -3, 10, 2);
  ctx.fillRect(-9, 1, 7, 2);
  ctx.fillRect(6, -6, 1, 12);
}

function drawTicket(
  ctx: Ctx,
  palette: PopcornPalette,
  obstacle: PopcornObstacle,
  top: number,
  time: number,
  layers: PopcornLayers
) {
  const { width, height } = obstacle;
  ctx.save();
  ctx.translate(Math.round(obstacle.x) + width / 2, top + height / 2);
  ctx.rotate(Math.sin(time * 9) * 0.18);
  layers.draw(
    ctx,
    {
      key: `ticket:${width}x${height}`,
      width: width + SPRITE_MARGIN * 2,
      height: height + SPRITE_MARGIN * 2,
      paint: (layer) => {
        layer.translate(width / 2 + SPRITE_MARGIN, height / 2 + SPRITE_MARGIN);
        paintTicket(layer, palette, width, height);
      },
    },
    -width / 2 - SPRITE_MARGIN,
    -height / 2 - SPRITE_MARGIN
  );
  ctx.restore();
}

function paintStillObstacle(layer: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle) {
  const top = SPRITE_MARGIN;
  const base = top + obstacle.height;
  const placed = { ...obstacle, x: SPRITE_MARGIN };
  if (obstacle.kind === 'clap') drawClap(layer, palette, placed, top);
  else if (obstacle.kind === 'cup') drawCup(layer, palette, placed, top, base);
  else drawReels(layer, palette, placed, base);
}

export function drawPopcornObstacle(
  ctx: Ctx,
  palette: PopcornPalette,
  obstacle: PopcornObstacle,
  groundY: number,
  time: number,
  layers: PopcornLayers
) {
  const base = groundY - obstacle.lift;
  const top = base - obstacle.height;
  if (obstacle.kind !== 'ticket')
    groundShadow(
      ctx,
      palette,
      Math.round(obstacle.x) + obstacle.width / 2,
      groundY + 1,
      obstacle.width * 0.55
    );
  switch (obstacle.kind) {
    case 'viewer':
      drawViewer(ctx, palette, obstacle, top);
      return;
    case 'ticket':
      drawTicket(ctx, palette, obstacle, top, time, layers);
      return;
    default:
      layers.draw(
        ctx,
        {
          key: `${obstacle.kind}:${obstacle.width}x${obstacle.height}`,
          width: obstacle.width + SPRITE_MARGIN * 2,
          height: obstacle.height + SPRITE_MARGIN * 2,
          paint: (layer) => paintStillObstacle(layer, palette, obstacle),
        },
        Math.round(obstacle.x) - SPRITE_MARGIN,
        top - SPRITE_MARGIN
      );
  }
}

function paintKernel(layer: Ctx, palette: PopcornPalette) {
  const x = KERNEL_GLOW;
  const y = KERNEL_GLOW;
  const glow = layer.createRadialGradient(x, y, 1, x, y, KERNEL_GLOW);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, palette.glowFade);
  layer.fillStyle = glow;
  layer.fillRect(0, 0, KERNEL_GLOW * 2, KERNEL_GLOW * 2);
  layer.fillStyle = palette.kernelShade;
  dot(layer, x - 3, y + 1, 4.2);
  dot(layer, x + 3, y + 1, 4.2);
  layer.fillStyle = palette.kernel;
  dot(layer, x, y - 2, 4.6);
  dot(layer, x - 3, y, 3.6);
  dot(layer, x + 3, y, 3.6);
  layer.fillStyle = palette.kernelLight;
  dot(layer, x - 1.5, y - 3.5, 1.4);
}

export function drawPopcornKernel(
  ctx: Ctx,
  palette: PopcornPalette,
  kernel: PopcornKernel,
  y: number,
  layers: PopcornLayers
) {
  layers.draw(
    ctx,
    {
      key: 'kernel',
      width: KERNEL_GLOW * 2,
      height: KERNEL_GLOW * 2,
      paint: (layer) => paintKernel(layer, palette),
    },
    kernel.x - KERNEL_GLOW,
    y - KERNEL_GLOW
  );
}

function drawCrown(ctx: Ctx, skin: PopcornSkinPalette, x: number, y: number) {
  ctx.fillStyle = skin.cornShade;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy + 1, radius);
  ctx.fillStyle = skin.corn;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy - 0.5, radius - 0.8);
  ctx.fillStyle = skin.cornLight;
  for (const [dx, dy] of CROWN.slice(0, 4)) dot(ctx, x + dx - 1.5, y + dy - 2.5, 1.6);
}

function drawStripes(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  x: number,
  top: number,
  bottom: number
) {
  const { width, height } = POPCORN_PLAYER;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 1, top);
  ctx.lineTo(x + width + 1, top);
  ctx.lineTo(x + width - 3, bottom);
  ctx.quadraticCurveTo(x + width - 4, bottom + 1, x + width - 6, bottom + 1);
  ctx.lineTo(x + 6, bottom + 1);
  ctx.quadraticCurveTo(x + 4, bottom + 1, x + 3, bottom);
  ctx.closePath();
  ctx.clip();
  const stripe = (width + 2) / 6;
  for (let index = 0; index < 6; index++) {
    ctx.fillStyle = index % 2 ? skin.stripeAlt : skin.stripe;
    ctx.fillRect(x - 1 + index * stripe, top, stripe, height);
  }
  ctx.fillStyle = palette.shade;
  ctx.fillRect(x + width * 0.68, top, width, height);
  ctx.restore();
}

function drawEyes(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  pose: PopcornBucketPose,
  x: number,
  eyeY: number,
  time: number
) {
  const eyes = [x + 11, x + 20];
  if (pose.phase === 'over') {
    ctx.strokeStyle = palette.eye;
    ctx.lineWidth = 1.6;
    for (const eye of eyes) {
      ctx.beginPath();
      ctx.moveTo(eye - 2.2, eyeY - 2.2);
      ctx.lineTo(eye + 2.2, eyeY + 2.2);
      ctx.moveTo(eye + 2.2, eyeY - 2.2);
      ctx.lineTo(eye - 2.2, eyeY + 2.2);
      ctx.stroke();
    }
    return;
  }
  if (skin.glasses) {
    ctx.fillStyle = palette.glasses;
    roundRect(ctx, x + 5, eyeY - 4, 22, 8, 3);
    ctx.fillStyle = palette.lensLeft;
    roundRect(ctx, x + 6.5, eyeY - 2.8, 8, 5.6, 2);
    ctx.fillStyle = palette.lensRight;
    roundRect(ctx, x + 17.5, eyeY - 2.8, 8, 5.6, 2);
    return;
  }
  const blink = time % BLINK_PERIOD < BLINK_SECONDS;
  for (const eye of eyes) {
    ctx.fillStyle = palette.eyeWhite;
    ctx.beginPath();
    ctx.ellipse(eye, eyeY, 3, blink ? 0.6 : 3.4, 0, 0, FULL_TURN);
    ctx.fill();
    if (blink) continue;
    ctx.fillStyle = palette.eye;
    dot(ctx, eye + 0.8, eyeY + (pose.vy < 0 ? -0.6 : 0.6), 1.7);
  }
}

export function drawPopcornBucket(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  pose: PopcornBucketPose,
  time: number
) {
  const { x, width, height } = POPCORN_PLAYER;
  const airborne = pose.y < 0;
  const bob = pose.phase === 'ready' ? Math.round(Math.sin(time * 4) * 1.5) : 0;
  const y = Math.round(pose.groundY - height + pose.y) + bob;
  groundShadow(
    ctx,
    palette,
    x + width / 2,
    pose.groundY + 1,
    width * 0.42 * Math.max(0.4, 1 + pose.y / 160)
  );
  const over = pose.phase === 'over';
  const feet = y + height;
  ctx.save();
  if (over) {
    const tilt = Math.min(pose.deathTime / DEATH_TILT_SECONDS, 1) * DEATH_TILT;
    ctx.translate(x + width, feet);
    ctx.rotate(tilt);
    ctx.translate(-(x + width), -feet);
  }
  const centreX = x + width / 2;
  ctx.translate(centreX, feet);
  ctx.scale(1 - 0.14 * pose.squash, 1 + 0.16 * pose.squash);
  ctx.translate(-centreX, -feet);
  const top = y + 11;
  const bottom = y + height - 4;
  if (!over) drawCrown(ctx, skin, x, y);
  drawStripes(ctx, palette, skin, x, top, bottom);
  ctx.fillStyle = skin.rim;
  roundRect(ctx, x - 2, top - 1, width + 4, 4, 2);
  drawEyes(ctx, palette, skin, pose, x, top + 9, time);
  const stride = pose.phase === 'play' && !airborne ? Math.sin(time * 26) * 2.5 : 0;
  ctx.fillStyle = skin.rim;
  roundRect(ctx, x + 7 + stride, bottom, 6, 4, 2);
  roundRect(ctx, x + width - 13 - stride, bottom, 6, 4, 2);
  ctx.restore();
}

export function drawPopcornParticle(
  ctx: Ctx,
  color: string,
  particle: { x: number; y: number; radius: number; life: number; max: number }
) {
  ctx.fillStyle = color;
  withAlpha(ctx, particle.life / particle.max, () =>
    dot(ctx, particle.x, particle.y, particle.radius)
  );
}
